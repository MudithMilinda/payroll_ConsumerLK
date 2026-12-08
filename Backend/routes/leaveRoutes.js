const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const { allowedBranchIds, appendEmployeeBranchScope } = require("../utils/branchFeatureScope");
const { isMonthLocked } = require("../utils/checkPayrolllock");
const { getSalaryPeriodForDate } = require("../utils/salaryCycleHelper");
const { isProbationLeave, allowancePeriod, probationEnd, availableAllowance, carryForwardFits, loadProbationLeavePolicy } = require("../utils/probationLeavePolicy");
const { getProbationStart } = require("../utils/rejoinProbation");

// Leave records are employee data. In user-wise mode a Leave branch must be
// selected before any leave endpoint can expose or modify those records.
router.use(authMiddleware, (req, res, next) => {
  const branchIds = allowedBranchIds(req, "leave");
  if (branchIds !== null && !branchIds.length) {
    return res.status(403).json({
      code: "LEAVE_BRANCH_ACCESS_REQUIRED",
      message: "No branch access has been assigned for Leave Management",
    });
  }
  next();
});

function getEligibilityStartDate(joinDate, probationMonths) {
  const joined = new Date(joinDate);
  return new Date(
    joined.getFullYear(),
    joined.getMonth() + Number(probationMonths || 6),
    1,
  );
}

// A day counts towards a leave request only if it's an actual working day:
// Saturday and Sunday count only when company settings mark them as workdays.
function calculateWorkingDays(
  startDateStr,
  endDateStr,
  isSaturdayWorkday,
  isSundayWorkday,
) {
  const start = new Date(startDateStr);
  const end = new Date(endDateStr);
  if (end < start) return 0;

  let count = 0;
  const cursor = new Date(start);
  while (cursor <= end) {
    const day = cursor.getDay(); // 0 = Sunday, 6 = Saturday
    if (day === 0) {
      if (isSundayWorkday) count += 1;
    } else if (day === 6) {
      if (isSaturdayWorkday) count += 1;
    } else {
      count += 1;
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return count;
}

async function acquireProbationLock(employeeId, leaveTypeId) {
  const [[type]] = await pool.query("SELECT name FROM leave_types WHERE id = ? LIMIT 1", [leaveTypeId]);
  if (!isProbationLeave(type?.name)) return null;
  const connection = await pool.getConnection();
  const name = `probation-leave:${Number(employeeId)}`;
  try {
    const [[result]] = await connection.query("SELECT GET_LOCK(?, 10) AS acquired", [name]);
    if (Number(result?.acquired) !== 1) throw new Error("Could not lock probation leave balance.");
    return { connection, name };
  } catch (error) {
    connection.release();
    throw error;
  }
}
async function releaseProbationLock(lock) {
  if (!lock) return;
  try { await lock.connection.query("SELECT RELEASE_LOCK(?)", [lock.name]); }
  finally { lock.connection.release(); }
}

async function probationLeaveBalance(employeeId, leaveTypeId, referenceDate, excludeId = null) {
  const policy = await loadProbationLeavePolicy(pool);
  const [[employee]] = await pool.query("SELECT DATE_FORMAT(dateJoined, '%Y-%m-%d') AS join_date FROM employees WHERE id = ? LIMIT 1", [employeeId]);
  const [[company]] = await pool.query("SELECT COALESCE(probation_months, 6) AS probation_months FROM company_settings LIMIT 1");
  const rejoin = await getProbationStart(pool, employeeId, referenceDate, employee?.join_date);
  if (employee) employee.join_date = rejoin.start;
  const months = rejoin.months ?? company?.probation_months;
  const applicable = policy.enabled && employee?.join_date && referenceDate >= employee.join_date && referenceDate < probationEnd(employee.join_date, months);
  let used = 0;
  if (applicable) {
    const bounds = allowancePeriod(employee.join_date, referenceDate, policy.period, months, policy.carryForward);
    const [[usage]] = await pool.query("SELECT COALESCE(SUM(total_days), 0) AS used FROM leaves WHERE employee_id = ? AND leave_type_id = ? AND status IN ('pending', 'approved') AND start_date BETWEEN ? AND ? AND (? IS NULL OR id <> ?)", [employeeId, leaveTypeId, bounds.start, bounds.end, excludeId || null, excludeId || null]);
    used = Number(usage.used);
  }
  const days = applicable ? availableAllowance(policy, employee.join_date, referenceDate) : 0;
  return { days, used_days: used, remaining_days: Math.max(0, days - used) };
}

async function validateProbationLeaveRule(
  employeeId,
  leaveTypeId,
  leaveStartDate,
  request = {},
) {
  const db = request.db || pool;
  const [[employee]] = await db.query(
    "SELECT DATE_FORMAT(dateJoined, '%Y-%m-%d') AS dateJoined FROM employees WHERE id = ? LIMIT 1",
    [employeeId],
  );
  const [[company]] = await db.query(
    "SELECT COALESCE(probation_months, 6) AS probation_months FROM company_settings LIMIT 1",
  );
  const [[leaveType]] = await db.query(
    "SELECT name FROM leave_types WHERE id = ? LIMIT 1",
    [leaveTypeId],
  );

  if (!leaveType?.name) {
    return { ok: false, message: "Invalid leave type selected" };
  }

  const normalized = leaveType.name.toLowerCase().replace(/\s/g, "");
  const rejoin = await getProbationStart(db, employeeId, String(leaveStartDate).slice(0, 10), employee?.dateJoined);
  if (employee) employee.dateJoined = rejoin.start;
  const months = rejoin.months ?? company?.probation_months ?? 6;
  if (isProbationLeave(leaveType.name)) {
    if (!["pending", "approved", "rejected"].includes(request.status || "pending")) return { ok: false, message: "Invalid probation leave status." };
    if (!employee?.dateJoined) return { ok: false, message: "Employee joining date is required for probation paid leave." };
    const policy = await loadProbationLeavePolicy(db);
    if (!policy.enabled) return { ok: false, message: "Probation paid leave is not enabled." };
    const start = String(leaveStartDate).slice(0, 10), end = String(request.endDate || leaveStartDate).slice(0, 10);
    const eligibleUntil = probationEnd(employee.dateJoined, months);
    if (start < employee.dateJoined || end < start || end >= eligibleUntil) return { ok: false, message: "Probation paid leave must be within the employee's probation period." };
    if (request.dayType !== "full" && start !== end) return { ok: false, message: "A half-day request must be for a single day." };
    const period = allowancePeriod(employee.dateJoined, start, policy.period, months, policy.carryForward);
    if (end > period.end) return { ok: false, message: "Submit separate probation leave requests for each allowance period." };
    if (!Number.isFinite(request.days) || request.days <= 0) return { ok: false, message: "Choose at least one eligible leave day." };
    const [overlapping] = await db.query(
      "SELECT day_type FROM leaves WHERE employee_id = ? AND leave_type_id = ? AND status IN ('pending', 'approved') AND start_date <= ? AND end_date >= ? AND (? IS NULL OR id <> ?)",
      [employeeId, leaveTypeId, end, start, request.excludeId || null, request.excludeId || null],
    );
    if (overlapping.some(leave => request.dayType === "full" || leave.day_type === "full" || leave.day_type === request.dayType)) return { ok: false, message: "A probation paid leave request already exists for this day or half-day." };
    const [[used]] = await db.query(
      "SELECT COALESCE(SUM(total_days), 0) AS used FROM leaves WHERE employee_id = ? AND leave_type_id = ? AND status IN ('pending', 'approved') AND start_date BETWEEN ? AND ? AND (? IS NULL OR id <> ?)",
      [employeeId, leaveTypeId, period.start, period.end, request.excludeId || null, request.excludeId || null],
    );
    const remaining = Math.max(0, availableAllowance(policy, employee.dateJoined, start) - Number(used.used));
    if (request.days > remaining + 0.00001) return { ok: false, message: `Only ${remaining} paid leave day(s) remain for this probation allowance period.` };
    if (policy.period === "monthly" && policy.carryForward && request.status !== "rejected") {
      const [reservations] = await db.query(
        "SELECT DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date, total_days FROM leaves WHERE employee_id = ? AND leave_type_id = ? AND status IN ('pending', 'approved') AND start_date >= ? AND start_date < ? AND (? IS NULL OR id <> ?)",
        [employeeId, leaveTypeId, employee.dateJoined, eligibleUntil, request.excludeId || null, request.excludeId || null],
      );
      const entries = reservations.map(leave => ({ date: leave.start_date, days: Number(leave.total_days) }));
      entries.push({ date: start, days: request.days });
      if (!carryForwardFits(policy, employee.dateJoined, entries)) return { ok: false, message: "This leave would exceed the allowance reserved for a later month." };
    }
    return { ok: true };
  }
  if (!employee?.dateJoined) return { ok: true };
  const isNoPay = normalized.includes("nopay");
  if (isNoPay) {
    return { ok: true };
  }

  const eligibleFrom = rejoin.rejoin
    ? new Date(`${probationEnd(employee.dateJoined, months)}T00:00:00`)
    : getEligibilityStartDate(employee.dateJoined, months);
  const requestedStart = new Date(leaveStartDate);

  if (requestedStart < eligibleFrom) {
    return {
      ok: false,
      message:
        "Employee is in probation for this month. Only No Pay leave can be applied.",
    };
  }

  return { ok: true };
}

router.get("/all-balances", authMiddleware, requirePermission("leave", "view"), async (req, res) => {
  try {
    const { year, month } = req.query;
    const now = new Date();
    const currentYear = Number(year) || now.getFullYear();
    const asOfMonth =
      Number(month) ||
      (currentYear === now.getFullYear() ? now.getMonth() + 1 : 12);

    const [prorationCols] = await pool.query(
      `SELECT COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'leave_type_proration'
         AND COLUMN_NAME IN ('eligible_from_month', 'joining_month')`,
    );
    const hasEligibleFromMonth = prorationCols.some(
      (c) => c.COLUMN_NAME === "eligible_from_month",
    );
    const hasJoiningMonth = prorationCols.some(
      (c) => c.COLUMN_NAME === "joining_month",
    );

    let prorationMonthColumn = "joining_month";
    if (hasEligibleFromMonth && hasJoiningMonth) {
      const [[eligibleCountRow]] = await pool.query(
        "SELECT COUNT(*) AS total FROM leave_type_proration WHERE eligible_from_month IS NOT NULL",
      );
      const [[joiningCountRow]] = await pool.query(
        "SELECT COUNT(*) AS total FROM leave_type_proration WHERE joining_month IS NOT NULL",
      );
      prorationMonthColumn =
        Number(eligibleCountRow.total) >= Number(joiningCountRow.total)
          ? "eligible_from_month"
          : "joining_month";
    } else if (hasEligibleFromMonth) {
      prorationMonthColumn = "eligible_from_month";
    } else if (hasJoiningMonth) {
      prorationMonthColumn = "joining_month";
    }

    const query = `
      SELECT 
        e.id AS employee_id,
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstname, ' ', e.lastname)) AS employee_name,
        e.employeeId AS employeeId,
        e.dateJoined AS joinDate,
        DATE_FORMAT(e.dateJoined, '%Y-%m-%d') AS probation_join_date,
        lt.id AS leave_type_id,
        lt.name AS leave_type,
        CASE 
          -- Case 1: Always give full days for "No Pay" leave types (identified by name)
          WHEN LOWER(REPLACE(lt.name, ' ', '')) LIKE '%nopay%' THEN COALESCE(lt.days, 0)

          -- Case 2: In years after probation completion year, give full annual days
          WHEN ? > YEAR(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
            THEN IF(
              lt.is_prorated = 1,
              COALESCE(NULLIF(lt.days, 0), pr_max.max_eligible_days, 0),
              COALESCE(lt.days, 0)
            )

          -- Case 3: In probation completion year, allow only after eligible month starts
          WHEN ? = YEAR(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
               AND ? >= MONTH(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
            THEN IFNULL(pr.eligible_days, 0)

          -- Case 4: Before eligibility month/year
          ELSE 0 
        END AS days,
        IFNULL(SUM(CASE WHEN l.status = 'approved' AND YEAR(l.start_date) = ? THEN l.total_days ELSE 0 END), 0) AS used_days,
        GREATEST((CASE 
          WHEN LOWER(REPLACE(lt.name, ' ', '')) LIKE '%nopay%' THEN COALESCE(lt.days, 0)
          WHEN ? > YEAR(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
            THEN IF(
              lt.is_prorated = 1,
              COALESCE(NULLIF(lt.days, 0), pr_max.max_eligible_days, 0),
              COALESCE(lt.days, 0)
            )
          WHEN ? = YEAR(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
               AND ? >= MONTH(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
            THEN IFNULL(pr.eligible_days, 0)
          ELSE 0 
        END - IFNULL(SUM(CASE WHEN l.status = 'approved' AND YEAR(l.start_date) = ? THEN l.total_days ELSE 0 END), 0)), 0) AS remaining_days
      FROM employees e
      CROSS JOIN leave_types lt
      LEFT JOIN leave_type_proration pr 
        ON pr.leave_type_id = lt.id 
        AND pr.${prorationMonthColumn} = ?
      LEFT JOIN (
        SELECT leave_type_id, MAX(eligible_days) AS max_eligible_days
        FROM leave_type_proration
        GROUP BY leave_type_id
      ) pr_max ON pr_max.max_eligible_days = lt.id
      LEFT JOIN leaves l 
        ON l.leave_type_id = lt.id AND l.employee_id = e.id
      WHERE e.status = 'active'
      GROUP BY e.id, e.firstname, e.lastname, e.nickname, e.employeeId, e.dateJoined, lt.id, lt.name, lt.is_prorated, lt.days, pr.eligible_days, pr_max.max_eligible_days
    `;

    const [rows] = await pool.query(query, [
      currentYear,
      currentYear,
      asOfMonth,
      currentYear,
      currentYear,
      currentYear,
      asOfMonth,
      currentYear,
      asOfMonth,
    ]);

    const refDay = currentYear === now.getFullYear() && asOfMonth === now.getMonth() + 1 ? now.getDate() : new Date(currentYear, asOfMonth, 0).getDate();
    const reference = `${currentYear}-${String(asOfMonth).padStart(2, "0")}-${String(refDay).padStart(2, "0")}`;
    const [[probationCompany]] = await pool.query("SELECT COALESCE(probation_months, 6) AS probation_months FROM company_settings LIMIT 1");
    const employeeProbations = new Map();
    for (const row of rows) {
      if (!employeeProbations.has(row.employee_id)) employeeProbations.set(row.employee_id, await getProbationStart(pool, row.employee_id, reference, row.probation_join_date));
      const period = employeeProbations.get(row.employee_id);
      row.probation_join_date = period.start;
      row.probation_months = period.months ?? probationCompany?.probation_months;
      if (period.rejoin && period.start && reference >= period.start && reference < probationEnd(period.start, row.probation_months) && !String(row.leave_type).toLowerCase().replace(/\s/g, "").includes("nopay")) {
        row.days = 0;
        row.remaining_days = 0;
      }
    }
    const probationRows = rows.filter(row => isProbationLeave(row.leave_type));
    if (probationRows.length) {
      const policy = await loadProbationLeavePolicy(pool);
      const typeId = probationRows[0].leave_type_id;
      const applicableRows = probationRows.filter(row => policy.enabled && row.probation_join_date && reference >= row.probation_join_date && reference < probationEnd(row.probation_join_date, row.probation_months));
      const starts = applicableRows.map(row => row.probation_join_date).sort();
      const ends = applicableRows.map(row => probationEnd(row.probation_join_date, row.probation_months)).sort();
      const [usage] = applicableRows.length ? await pool.query("SELECT employee_id, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date, total_days FROM leaves WHERE employee_id IN (?) AND leave_type_id = ? AND status IN ('pending', 'approved') AND start_date BETWEEN ? AND ?", [applicableRows.map(row => row.employee_id), typeId, starts[0], ends[ends.length - 1]]) : [[]];
      const byEmployee = new Map();
      for (const leave of usage) {
        const list = byEmployee.get(leave.employee_id) || [];
        list.push(leave); byEmployee.set(leave.employee_id, list);
      }
      for (const row of probationRows) {
        const joined = row.probation_join_date;
        const months = row.probation_months;
        const applicable = policy.enabled && joined && reference >= joined && reference < probationEnd(joined, months);
        let used = 0;
        if (applicable) {
          const bounds = allowancePeriod(joined, reference, policy.period, months, policy.carryForward);
          used = (byEmployee.get(row.employee_id) || []).filter(leave => leave.start_date >= bounds.start && leave.start_date <= bounds.end).reduce((sum, leave) => sum + Number(leave.total_days), 0);
        }
        row.days = applicable ? availableAllowance(policy, joined, reference) : 0;
        row.used_days = used;
        row.remaining_days = Math.max(0, row.days - used);
        delete row.probation_join_date;
      }
    }
    for (const row of rows) { delete row.probation_join_date; delete row.probation_months; }
    res.json(rows);
  } catch (err) {
    console.error("Error in GET /leave/all-balances:", err);
    res.status(500).json({ error: err.message });
  }
});

router.get("/pending-leaves", authMiddleware, requirePermission("leave", "view"), async (req, res) => {
  try {
    const query = `
      SELECT 
        l.id,
        e.id AS employee_id,
        e.firstname AS employee_firstname,
        e.lastname AS employee_lastname,
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstname, ' ', e.lastname)) AS employee_name,
        e.employeeId,
        e.dateJoined AS joinDate,
        lt.id AS leave_type_id,
        lt.name AS leave_type,
        lt.days AS leave_type_days,
        l.start_date,
        l.applied_on,
        l.end_date,
        l.total_days,
        l.reason,
        l.transfer_to_employee_id,
        l.work_transfer_notes,
        COALESCE(NULLIF(TRIM(te.nickname), ''), CONCAT(te.firstname, ' ', te.lastname)) AS transfer_to_name,
        te.employeeId AS transfer_to_employeeId,
        l.status
      FROM leaves l
      JOIN employees e ON l.employee_id = e.id
      LEFT JOIN employees te ON l.transfer_to_employee_id = te.id
      JOIN leave_types lt ON l.leave_type_id = lt.id
      WHERE l.status = 'pending'
    `;
    const [pending] = await pool.query(query);

    const [prorationCols] = await pool.query(
      `SELECT COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'leave_type_proration'
         AND COLUMN_NAME IN ('eligible_from_month', 'joining_month')`,
    );
    const hasEligibleFromMonth = prorationCols.some(
      (c) => c.COLUMN_NAME === "eligible_from_month",
    );
    const hasJoiningMonth = prorationCols.some(
      (c) => c.COLUMN_NAME === "joining_month",
    );

    let prorationMonthColumn = "joining_month";
    if (hasEligibleFromMonth && hasJoiningMonth) {
      const [[eligibleCountRow]] = await pool.query(
        "SELECT COUNT(*) AS total FROM leave_type_proration WHERE eligible_from_month IS NOT NULL",
      );
      const [[joiningCountRow]] = await pool.query(
        "SELECT COUNT(*) AS total FROM leave_type_proration WHERE joining_month IS NOT NULL",
      );
      prorationMonthColumn =
        Number(eligibleCountRow.total) >= Number(joiningCountRow.total)
          ? "eligible_from_month"
          : "joining_month";
    } else if (hasEligibleFromMonth) {
      prorationMonthColumn = "eligible_from_month";
    } else if (hasJoiningMonth) {
      prorationMonthColumn = "joining_month";
    }

    const cache = {};
    const getBalances = async (empId, yr, mth) => {
      const cacheKey = `${empId}_${yr}_${mth}`;
      if (cache[cacheKey]) return cache[cacheKey];

      const [rows] = await pool.query(
        `
        SELECT 
          lt.id,
          CASE 
            WHEN LOWER(REPLACE(lt.name, ' ', '')) LIKE '%nopay%' THEN COALESCE(lt.days, 0)
            WHEN ? > YEAR(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
              THEN IF(
                lt.is_prorated = 1,
                COALESCE(NULLIF(lt.days, 0), pr_max.max_eligible_days, 0),
                COALESCE(lt.days, 0)
              )
            WHEN ? = YEAR(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
                 AND ? >= MONTH(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
              THEN IFNULL(pr.eligible_days, 0)
            ELSE 0 
          END AS days,
          IFNULL(SUM(CASE WHEN l.status = 'approved' AND YEAR(l.start_date) = ? THEN l.total_days ELSE 0 END), 0) AS used_days
        FROM leave_types lt
        CROSS JOIN employees e ON e.id = ?
        LEFT JOIN leave_type_proration pr 
          ON pr.leave_type_id = lt.id 
          AND pr.${prorationMonthColumn} = ?
        LEFT JOIN (
          SELECT leave_type_id, MAX(eligible_days) AS max_eligible_days
          FROM leave_type_proration
          GROUP BY leave_type_id
        ) pr_max ON pr_max.max_eligible_days = lt.id
        LEFT JOIN leaves l 
          ON l.leave_type_id = lt.id AND l.employee_id = e.id
        GROUP BY lt.id, lt.name, lt.is_prorated, lt.days, pr.eligible_days, pr_max.max_eligible_days, e.dateJoined
        `,
        [yr, yr, mth, yr, empId, mth],
      );
      cache[cacheKey] = rows;
      return rows;
    };

    const enriched = [];
    for (const l of pending) {
      const startDate = new Date(l.start_date);
      const yr = startDate.getFullYear();
      const mth = startDate.getMonth() + 1;
      const balances = await getBalances(l.employee_id, yr, mth);
      const matched = balances.find((b) => b.id === l.leave_type_id);

      let total_days = matched ? matched.days : l.leave_type_days || 0;
      let used_days = matched ? matched.used_days : 0;
      let remaining_days = Math.max(total_days - used_days, 0);
      if (isProbationLeave(l.leave_type)) {
        const reference = `${yr}-${String(mth).padStart(2, "0")}-${String(startDate.getDate()).padStart(2, "0")}`;
        const balance = await probationLeaveBalance(l.employee_id, l.leave_type_id, reference, l.status === "pending" ? l.id : null);
        total_days = balance.days;
        used_days = balance.used_days;
        remaining_days = balance.remaining_days;
      }

      enriched.push({
        ...l,
        leave_type_total_days: total_days,
        remaining_days: remaining_days,
      });
    }

    res.json(enriched);
  } catch (err) {
    console.error("Error in GET /leave/pending-leaves:", err);
    res.status(500).json({ error: err.message });
  }
});

router.get("/transfers", authMiddleware, async (req, res) => {
  try {
    const { month, year, search, employee_id, transfer_to_employee_id, status } = req.query;
    let query = `
      SELECT 
        l.id,
        l.employee_id,
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employee_name,
        e.employeeId AS employee_code,
        ed.name AS employee_department,
        l.transfer_to_employee_id,
        COALESCE(NULLIF(TRIM(te.nickname), ''), CONCAT(te.firstName, ' ', te.lastName)) AS transfer_to_name,
        te.employeeId AS transfer_to_code,
        ted.name AS transfer_to_department,
        l.leave_type_id,
        lt.name AS leave_type,
        l.day_type,
        l.start_date,
        l.end_date,
        l.applied_on,
        l.total_days,
        l.reason,
        l.work_transfer_notes,
        l.status,
        l.created_at
      FROM leaves l
      JOIN employees e ON l.employee_id = e.id
      JOIN employees te ON l.transfer_to_employee_id = te.id
      JOIN leave_types lt ON l.leave_type_id = lt.id
      LEFT JOIN departments ed ON e.departmentId = ed.id
      LEFT JOIN departments ted ON te.departmentId = ted.id
      WHERE l.transfer_to_employee_id IS NOT NULL
    `;
    const params = [];
    if (month && year) {
      query += ` AND MONTH(l.start_date) = ? AND YEAR(l.start_date) = ?`;
      params.push(month, year);
    } else if (year) {
      query += ` AND YEAR(l.start_date) = ?`;
      params.push(year);
    }
    if (employee_id && employee_id !== "all") {
      query += ` AND l.employee_id = ?`;
      params.push(employee_id);
    }
    if (transfer_to_employee_id && transfer_to_employee_id !== "all") {
      query += ` AND l.transfer_to_employee_id = ?`;
      params.push(transfer_to_employee_id);
    }
    if (status && status !== "all") {
      query += ` AND l.status = ?`;
      params.push(status);
    }
    if (search && search.trim()) {
      query += ` AND (
        CONCAT(e.firstname, ' ', e.lastname) LIKE ? 
        OR e.employeeId LIKE ? 
        OR CONCAT(te.firstname, ' ', te.lastname) LIKE ? 
        OR te.employeeId LIKE ? 
        OR l.work_transfer_notes LIKE ?
        OR l.reason LIKE ?
      )`;
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term, term, term);
    }
    query += ` ORDER BY l.start_date DESC, l.id DESC`;

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    console.error("GET /leave/transfers error:", err);
    res.status(500).json({ error: "Failed to fetch work transfer records" });
  }
});

router.get("/", authMiddleware, requirePermission("leave", "view"), async (req, res) => {
  try {
    const { month, year } = req.query;
    let query = `
      SELECT 
        l.id,
        e.id AS employee_id,
        e.firstname AS employee_firstname,
        e.lastname AS employee_lastname,
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstname, ' ', e.lastname)) AS employee_name,
        e.employeeId,
        lt.id AS leave_type_id,
        lt.name AS leave_type,
        lt.days AS leave_type_days,
        l.day_type,
        l.start_date,
        l.applied_on,
        l.end_date,
        l.total_days,
        l.reason,
        l.transfer_to_employee_id,
        l.work_transfer_notes,
        COALESCE(NULLIF(TRIM(te.nickname), ''), CONCAT(te.firstname, ' ', te.lastname)) AS transfer_to_name,
        te.employeeId AS transfer_to_employeeId,
        l.status
      FROM leaves l
      JOIN employees e ON l.employee_id = e.id
      LEFT JOIN employees te ON l.transfer_to_employee_id = te.id
      JOIN leave_types lt ON l.leave_type_id = lt.id
    `;
    let queryParams = [];

    if (month && year) {
      query += ` WHERE MONTH(l.start_date) = ? AND YEAR(l.start_date) = ?`;
      queryParams = [month, year];
    } else {
      return res.status(400).json({ error: "Month and year are required" });
    }

    ({ query, params: queryParams } = appendEmployeeBranchScope(req, "leave", query, queryParams));

    const [results] = await pool.query(query, queryParams);

    const [prorationCols] = await pool.query(
      `SELECT COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'leave_type_proration'
         AND COLUMN_NAME IN ('eligible_from_month', 'joining_month')`,
    );
    const hasEligibleFromMonth = prorationCols.some(
      (c) => c.COLUMN_NAME === "eligible_from_month",
    );
    const hasJoiningMonth = prorationCols.some(
      (c) => c.COLUMN_NAME === "joining_month",
    );

    let prorationMonthColumn = "joining_month";
    if (hasEligibleFromMonth && hasJoiningMonth) {
      const [[eligibleCountRow]] = await pool.query(
        "SELECT COUNT(*) AS total FROM leave_type_proration WHERE eligible_from_month IS NOT NULL",
      );
      const [[joiningCountRow]] = await pool.query(
        "SELECT COUNT(*) AS total FROM leave_type_proration WHERE joining_month IS NOT NULL",
      );
      prorationMonthColumn =
        Number(eligibleCountRow.total) >= Number(joiningCountRow.total)
          ? "eligible_from_month"
          : "joining_month";
    } else if (hasEligibleFromMonth) {
      prorationMonthColumn = "eligible_from_month";
    } else if (hasJoiningMonth) {
      prorationMonthColumn = "joining_month";
    }

    const cache = {};
    const getBalances = async (empId, yr, mth) => {
      const cacheKey = `${empId}_${yr}_${mth}`;
      if (cache[cacheKey]) return cache[cacheKey];

      const [rows] = await pool.query(
        `
        SELECT 
          lt.id,
          CASE 
            WHEN LOWER(REPLACE(lt.name, ' ', '')) LIKE '%nopay%' THEN COALESCE(lt.days, 0)
            WHEN ? > YEAR(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
              THEN IF(
                lt.is_prorated = 1,
                COALESCE(NULLIF(lt.days, 0), pr_max.max_eligible_days, 0),
                COALESCE(lt.days, 0)
              )
            WHEN ? = YEAR(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
                 AND ? >= MONTH(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
              THEN IFNULL(pr.eligible_days, 0)
            ELSE 0 
          END AS days,
          IFNULL(SUM(CASE WHEN l.status = 'approved' AND YEAR(l.start_date) = ? THEN l.total_days ELSE 0 END), 0) AS used_days
        FROM leave_types lt
        CROSS JOIN employees e ON e.id = ?
        LEFT JOIN leave_type_proration pr 
          ON pr.leave_type_id = lt.id 
          AND pr.${prorationMonthColumn} = ?
        LEFT JOIN (
          SELECT leave_type_id, MAX(eligible_days) AS max_eligible_days
          FROM leave_type_proration
          GROUP BY leave_type_id
        ) pr_max ON pr_max.leave_type_id = lt.id
        LEFT JOIN leaves l 
          ON l.leave_type_id = lt.id AND l.employee_id = e.id
        GROUP BY lt.id, lt.name, lt.is_prorated, lt.days, pr.eligible_days, pr_max.max_eligible_days, e.dateJoined
        `,
        [yr, yr, mth, yr, empId, mth],
      );
      cache[cacheKey] = rows;
      return rows;
    };

    const enriched = [];
    for (const l of results) {
      const startDate = new Date(l.start_date);
      const yr = startDate.getFullYear();
      const mth = startDate.getMonth() + 1;
      const balances = await getBalances(l.employee_id, yr, mth);
      const matched = balances.find((b) => b.id === l.leave_type_id);

      let total_days = matched ? matched.days : l.leave_type_days || 0;
      let used_days = matched ? matched.used_days : 0;
      let remaining_days = Math.max(total_days - used_days, 0);
      if (isProbationLeave(l.leave_type)) {
        const reference = `${yr}-${String(mth).padStart(2, "0")}-${String(startDate.getDate()).padStart(2, "0")}`;
        const balance = await probationLeaveBalance(l.employee_id, l.leave_type_id, reference, l.status === "pending" ? l.id : null);
        total_days = balance.days;
        used_days = balance.used_days;
        remaining_days = balance.remaining_days;
      }

      enriched.push({
        ...l,
        leave_type_total_days: total_days,
        remaining_days: remaining_days,
      });
    }

    res.json(enriched);
  } catch (err) {
    console.error("GET /leave error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/create", authMiddleware, requirePermission("leave", "create"), async (req, res) => {
  const {
    employee_id,
    leave_type_id,
    day_type,
    start_date,
    end_date,
    total_days,
    reason,
    transfer_to_employee_id,
    work_transfer_notes,
    status,
  } = req.body;
  const userRole = req.user.role;

  if (!employee_id || !leave_type_id || !start_date || !end_date || !reason) {
    return res.status(400).json({ message: "All fields are required." });
  }


  const resolvedTransferToId = transfer_to_employee_id ? Number(transfer_to_employee_id) : null;
  if (resolvedTransferToId && Number(resolvedTransferToId) === Number(employee_id)) {
    return res.status(400).json({ error: "Cannot transfer work to the same employee." });
  }


  const allowedDayTypes = ["full", "half_morning", "half_afternoon"];
  const resolvedDayType = allowedDayTypes.includes(day_type)
    ? day_type
    : "full";

  let probationLock;
  try {
    const locked = await isMonthLocked(end_date);
    if (locked && userRole !== "admin") {
      return res
        .status(403)
        .json({ error: "This month is locked. Only admin can create leave." });
    }

    const [companySettings] = await pool.query(
      "SELECT salary_start_day, salary_end_day, is_saturday_workday, is_sunday_workday FROM company_settings LIMIT 1",
    );
    const {
      salary_start_day,
      salary_end_day,
      is_saturday_workday,
      is_sunday_workday,
    } = companySettings[0];
    const period = getSalaryPeriodForDate(
      end_date,
      salary_start_day,
      salary_end_day,
    );
    const monthYearStr = `${period.year}-${String(period.month).padStart(2, "0")}-01`;

    // Enforce total_days server-side: 0.5 for half days, calculated working
    // days for full days (never trust whatever the client sent)
    const resolvedTotalDays =
      resolvedDayType === "full"
        ? calculateWorkingDays(
            start_date,
            end_date,
            is_saturday_workday,
            is_sunday_workday,
          )
        : 0.5;

    probationLock = await acquireProbationLock(employee_id, leave_type_id);
    if (probationLock && status && status !== "pending" && String(req.user.role || "").toLowerCase() !== "superadmin" && !(req.user.permissions || []).includes(status === "approved" ? "leave.approve" : "leave.reject")) return res.status(403).json({ error: "Approval permission is required to set this leave status." });
    const probationCheck = await validateProbationLeaveRule(employee_id, leave_type_id, start_date, {
      endDate: end_date, dayType: resolvedDayType, days: resolvedTotalDays, status, db: probationLock?.connection,
    });
    if (!probationCheck.ok) return res.status(400).json({ error: probationCheck.message });

    const [result] = await (probationLock?.connection || pool).query(
      `INSERT INTO leaves (
        employee_id,
        leave_type_id,
        day_type,
        applied_on,
        start_date,
        end_date,
        month_year,
        total_days,
        reason,
        transfer_to_employee_id,
        work_transfer_notes,
        status
       ) VALUES (?, ?, ?, CURDATE(), ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        employee_id,
        leave_type_id,
        resolvedDayType,
        start_date,
        end_date,
        monthYearStr,
        resolvedTotalDays,
        reason,
        resolvedTransferToId,
        work_transfer_notes || null,
        status || "pending",
      ],
    );
    await releaseProbationLock(probationLock);
    probationLock = null;

     // If work transfer is assigned, notify substitute employee
    if (resolvedTransferToId) {
      try {
        const [[emp]] = await pool.query(
          "SELECT CONCAT(firstname, ' ', lastname) AS name FROM employees WHERE id = ? LIMIT 1",
          [employee_id]
        );
        createNotification({
          sender_type: "employee",
          sender_id: employee_id,
          receiver_type: "employee",
          receiver_id: resolvedTransferToId,
          title: "📋 Work Transfer Assigned",
          message: `${emp?.name || "A colleague"} has assigned work handover to you during their leave (${start_date} to ${end_date}).`,
          type: "leave",
          reference_table: "leaves",
          reference_id: result.insertId,
        }).catch((e) => console.error("Error creating work transfer notification:", e));
      } catch (notifErr) {
        console.error("Work transfer notification error:", notifErr);
      }
    }

    res
      .status(201)
      .json({ message: "Leave created successfully", id: result.insertId });
  } catch (error) {
    console.error("Error creating leave:", error);
    res.status(500).json({ message: "Failed to create leave" });
  } finally {
    await releaseProbationLock(probationLock);
  }
});

router.put("/:id/status", authMiddleware, async (req, res) => {
  const leaveId = req.params.id;
  const { status } = req.body;
  const userRole = req.user?.role ? req.user.role.toLowerCase() : '';

  if (userRole !== 'superadmin') {
    const permissions = req.user?.permissions || [];
    if (status === 'approved' || status === 'rejected') {
      if (!permissions.includes('leave.approve') && !permissions.includes('leave.reject')) {
        return res.status(403).json({ error: "Forbidden: Missing approve/reject permission for leave" });
      }
    } else {
      if (!permissions.includes('leave.edit')) {
        return res.status(403).json({ error: "Forbidden: Missing edit permission for leave" });
      }
    }
  }

  try {
    const [[existing]] = await pool.query("SELECT l.status, lt.name FROM leaves l JOIN leave_types lt ON lt.id = l.leave_type_id WHERE l.id = ?", [leaveId]);
    if (existing && isProbationLeave(existing.name) && !["pending", "approved", "rejected"].includes(status)) return res.status(400).json({ error: "Invalid probation leave status." });
    if (existing && isProbationLeave(existing.name) && existing.status === "rejected" && status !== "rejected") return res.status(400).json({ error: "Edit the rejected probation leave to check the current balance before reactivating it." });
    await pool.query("UPDATE leaves SET status = ? WHERE id = ?", [
      status,
      leaveId,
    ]);
    res.json({ message: "Leave status updated successfully" });
  } catch (err) {
    console.error("Error updating leave status:", err);
    res.status(500).json({ error: "Failed to update leave status" });
  }
});

router.put("/change-date/:id", authMiddleware, requirePermission("leave", "edit"), async (req, res) => {
  const leaveId = req.params.id;
  const { start_date, end_date, total_days } = req.body;
  const userRole = req.user.role;

  if (!start_date || !end_date || !total_days) {
    return res
      .status(400)
      .json({ error: "Start date, end date, and total days are required." });
  }

  try {
    const [[leaveType]] = await pool.query("SELECT lt.name FROM leaves l JOIN leave_types lt ON lt.id = l.leave_type_id WHERE l.id = ?", [leaveId]);
    if (isProbationLeave(leaveType?.name)) return res.status(400).json({ error: "Use Edit Leave to change probation leave dates and recalculate the allowance." });
    const locked = await isMonthLocked(end_date);
    if (locked && userRole !== "admin") {
      return res.status(403).json({
        error: "This month is locked. Only admin can edit leave dates.",
      });
    }

    const [companySettings] = await pool.query(
      "SELECT salary_start_day, salary_end_day FROM company_settings LIMIT 1",
    );
    const { salary_start_day, salary_end_day } = companySettings[0];
    const period = getSalaryPeriodForDate(
      end_date,
      salary_start_day,
      salary_end_day,
    );
    const monthYearStr = `${period.year}-${String(period.month).padStart(2, "0")}-01`;

    const [result] = await pool.query(
      "UPDATE leaves SET start_date = ?, end_date = ?, month_year = ?, total_days = ? WHERE id = ?",
      [start_date, end_date, monthYearStr, total_days, leaveId],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Leave record not found" });
    }

    res.json({ message: "Leave date updated successfully" });
  } catch (err) {
    console.error("Error updating leave date:", err);
    res.status(500).json({ error: "Failed to update leave date" });
  }
});

router.post("/jsoncount", authMiddleware, requirePermission("leave", "view"), async (req, res) => {
  try {
    const { employee_id, year, month, reference_date, exclude_leave_id } = req.body;
    if (!employee_id) {
      return res.status(400).json({ error: "employee_id required" });
    }

    const [prorationCols] = await pool.query(
      `SELECT COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'leave_type_proration'
         AND COLUMN_NAME IN ('eligible_from_month', 'joining_month')`,
    );
    const hasEligibleFromMonth = prorationCols.some(
      (c) => c.COLUMN_NAME === "eligible_from_month",
    );
    const hasJoiningMonth = prorationCols.some(
      (c) => c.COLUMN_NAME === "joining_month",
    );

    let prorationMonthColumn = "joining_month";
    if (hasEligibleFromMonth && hasJoiningMonth) {
      const [[eligibleCountRow]] = await pool.query(
        "SELECT COUNT(*) AS total FROM leave_type_proration WHERE eligible_from_month IS NOT NULL",
      );
      const [[joiningCountRow]] = await pool.query(
        "SELECT COUNT(*) AS total FROM leave_type_proration WHERE joining_month IS NOT NULL",
      );
      prorationMonthColumn =
        Number(eligibleCountRow.total) >= Number(joiningCountRow.total)
          ? "eligible_from_month"
          : "joining_month";
    } else if (hasEligibleFromMonth) {
      prorationMonthColumn = "eligible_from_month";
    } else if (hasJoiningMonth) {
      prorationMonthColumn = "joining_month";
    }

    const now = new Date();
    const currentYear = Number(year) || now.getFullYear();
    const asOfMonth =
      Number(month) ||
      (currentYear === now.getFullYear() ? now.getMonth() + 1 : 12);

    const [rows] = await pool.query(
      `
      SELECT 
        lt.id,
        lt.name,
        CASE 
          -- Case 1: Always give full days for "No Pay" leave types (identified by name)
          WHEN LOWER(REPLACE(lt.name, ' ', '')) LIKE '%nopay%' THEN COALESCE(lt.days, 0)

          -- Case 2: In years after probation completion year, give full annual days
          WHEN ? > YEAR(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
            THEN IF(
              lt.is_prorated = 1,
              COALESCE(NULLIF(lt.days, 0), pr_max.max_eligible_days, 0),
              COALESCE(lt.days, 0)
            )

          -- Case 3: In probation completion year, allow only after eligible month starts
          WHEN ? = YEAR(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
               AND ? >= MONTH(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
            THEN IFNULL(pr.eligible_days, 0)

          -- Case 4: Before eligibility month/year
          ELSE 0 
        END AS days,
        IFNULL(SUM(CASE WHEN l.status = 'approved' AND YEAR(l.start_date) = ? THEN l.total_days ELSE 0 END), 0) AS used_days,
        GREATEST((CASE 
          WHEN LOWER(REPLACE(lt.name, ' ', '')) LIKE '%nopay%' THEN COALESCE(lt.days, 0)
          WHEN ? > YEAR(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
            THEN IF(
              lt.is_prorated = 1,
              COALESCE(NULLIF(lt.days, 0), pr_max.max_eligible_days, 0),
              COALESCE(lt.days, 0)
            )
          WHEN ? = YEAR(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
               AND ? >= MONTH(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
            THEN IFNULL(pr.eligible_days, 0)
          ELSE 0 
        END - IFNULL(SUM(CASE WHEN l.status = 'approved' AND YEAR(l.start_date) = ? THEN l.total_days ELSE 0 END), 0)), 0) AS remaining_days
      FROM leave_types lt
      CROSS JOIN employees e ON e.id = ?
      LEFT JOIN leave_type_proration pr 
        ON pr.leave_type_id = lt.id 
        AND pr.${prorationMonthColumn} = ?
      LEFT JOIN (
        SELECT leave_type_id, MAX(eligible_days) AS max_eligible_days
        FROM leave_type_proration
        GROUP BY leave_type_id
      ) pr_max ON pr_max.leave_type_id = lt.id
      LEFT JOIN leaves l 
        ON l.leave_type_id = lt.id AND l.employee_id = e.id
      GROUP BY lt.id, lt.name, lt.is_prorated, lt.days, pr.eligible_days, pr_max.max_eligible_days, e.dateJoined
      `,
      [
        currentYear,
        currentYear,
        asOfMonth,
        currentYear,
        currentYear,
        currentYear,
        asOfMonth,
        currentYear,
        employee_id,
        asOfMonth,
      ],
    );

    const reference = /^\d{4}-\d{2}-\d{2}$/.test(String(reference_date || "")) ? reference_date : `${currentYear}-${String(asOfMonth).padStart(2, "0")}-01`;
    const [[employee]] = await pool.query("SELECT DATE_FORMAT(dateJoined, '%Y-%m-%d') AS join_date FROM employees WHERE id = ?", [employee_id]);
    const [[company]] = await pool.query("SELECT COALESCE(probation_months, 6) AS probation_months FROM company_settings LIMIT 1");
    const probation = await getProbationStart(pool, employee_id, reference, employee?.join_date);
    const inProbation = Boolean(probation.start && reference >= probation.start && reference < probationEnd(probation.start, probation.months ?? company?.probation_months));
    for (const row of rows) {
      row.is_probation = inProbation;
      if (probation.rejoin && inProbation && !String(row.name).toLowerCase().replace(/\s/g, "").includes("nopay")) {
        row.days = 0;
        row.remaining_days = 0;
      }
    }
    const probationRow = rows.find(row => isProbationLeave(row.name));
    if (probationRow) {
      Object.assign(probationRow, await probationLeaveBalance(employee_id, probationRow.id, reference, exclude_leave_id));
    }
    res.json(rows);
  } catch (err) {
    console.error("Error in /api/leave/jsoncount:", err);
    res.status(500).json({ error: "Server error" });
  }
});


router.put("/:id", authMiddleware, requirePermission("leave", "edit"), async (req, res) => {


  const { id } = req.params;
  const {
    employee_id,
    leave_type_id,
    day_type,
    start_date,
    end_date,
    total_days,
    reason,
    transfer_to_employee_id,
    work_transfer_notes,
    status,
  } = req.body;
  const userRole = req.user.role;

  const resolvedTransferToId = transfer_to_employee_id ? Number(transfer_to_employee_id) : null;
  if (resolvedTransferToId && Number(resolvedTransferToId) === Number(employee_id)) {
    return res.status(400).json({ error: "Cannot transfer work to the same employee." });
  }


  const allowedDayTypes = ["full", "half_morning", "half_afternoon"];
  const resolvedDayType = allowedDayTypes.includes(day_type)
    ? day_type
    : "full";

  let probationLock;
  try {
    const locked = await isMonthLocked(end_date);
    if (locked && userRole !== "admin") {
      return res
        .status(403)
        .json({ error: "This month is locked. Only admin can update leave." });
    }

    // ---- NEW: fetch settings & recalculate total_days and salary month ----
    const [[companySettingsRow]] = await pool.query(
      "SELECT salary_start_day, salary_end_day, is_saturday_workday, is_sunday_workday FROM company_settings LIMIT 1",
    );
    const resolvedTotalDays =
      resolvedDayType === "full"
        ? calculateWorkingDays(
            start_date,
            end_date,
            companySettingsRow?.is_saturday_workday,
            companySettingsRow?.is_sunday_workday,
          )
        : 0.5;

    probationLock = await acquireProbationLock(employee_id, leave_type_id);
    if (probationLock && status && status !== "pending" && String(req.user.role || "").toLowerCase() !== "superadmin") {
      const [[existing]] = await probationLock.connection.query("SELECT status FROM leaves WHERE id = ?", [id]);
      if (existing?.status !== status && !(req.user.permissions || []).includes(status === "approved" ? "leave.approve" : "leave.reject")) return res.status(403).json({ error: "Approval permission is required to change this leave status." });
    }
    const probationCheck = await validateProbationLeaveRule(employee_id, leave_type_id, start_date, {
      endDate: end_date, dayType: resolvedDayType, days: resolvedTotalDays, status, excludeId: id, db: probationLock?.connection,
    });
    if (!probationCheck.ok) return res.status(400).json({ error: probationCheck.message });

    const period = getSalaryPeriodForDate(
      end_date,
      companySettingsRow?.salary_start_day,
      companySettingsRow?.salary_end_day,
    );
    const monthYearStr = `${period.year}-${String(period.month).padStart(2, "0")}-01`;

    await (probationLock?.connection || pool).query(
      `UPDATE leaves 
       SET employee_id = ?, leave_type_id = ?, day_type = ?, start_date = ?, end_date = ?, month_year = DATE_FORMAT(?, '%Y-%m-01'), total_days = ?, reason = ?, transfer_to_employee_id = ?, work_transfer_notes = ?, status = ?  
       WHERE id = ?`,
      [
        employee_id,
        leave_type_id,
        resolvedDayType,
        start_date,
        end_date,
        monthYearStr,
        resolvedTotalDays,
        reason,
        resolvedTransferToId,
        work_transfer_notes || null,
        status,
        id,
      ],
    );
    res.json({ message: "Leave updated successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update leave" });
  } finally {
    await releaseProbationLock(probationLock);
  }
});

// ---------------------------------------------------------------------------
// DELETE /leave/:id
// ---------------------------------------------------------------------------
router.delete("/:id", authMiddleware, requirePermission("leave", "delete"), async (req, res) => {
  const { id } = req.params;
  const userRole = req.user.role;

  try {
    const [[leave]] = await pool.query(
      "SELECT id, end_date FROM leaves WHERE id = ?",
      [id],
    );
    if (!leave) {
      return res.status(404).json({ error: "Leave record not found" });
    }

    const locked = await isMonthLocked(leave.end_date);
    if (locked && userRole !== "admin") {
      return res
        .status(403)
        .json({ error: "This month is locked. Only admin can delete leave." });
    }

    const [result] = await pool.query("DELETE FROM leaves WHERE id = ?", [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Leave record not found" });
    }

    res.json({ message: "Leave deleted successfully" });
  } catch (err) {
    console.error("Error deleting leave:", err);
    res.status(500).json({ error: err.message || "Failed to delete leave" });
  }
});

// ---------------------------------------------------------------------------
// POST /leave/bulk-import  — bulk import leave records from Excel
//
// - By default (no `confirm` flag on a row) this endpoint only VALIDATES
//   each row (employee exists, leave type exists, probation rule, computes
//   total_days, checks for duplicates, checks balance) and returns the
//   outcome. Nothing is written to the DB.
// - A row is only actually inserted when it is re-sent with `confirm: true`.
// - If the row is a DUPLICATE (same employee + same leave type + overlapping
//   dates already exists, and isn't rejected) or is OVER-BALANCE, it also
//   needs `force: true` (sent when the admin clicks "Import Anyway").
//
// Row result shape:
//  - success: true            -> actually inserted (only possible when confirm:true)
//  - needsConfirmation: true  -> duplicate and/or exceeds balance, needs "Import Anyway"/"Skip"
//  - isDuplicate: true        -> set alongside needsConfirmation when the cause is a duplicate
//  - readyToImport: true      -> valid row, not inserted yet, needs "Add" click
//  - skipped: true            -> admin chose to skip (frontend-only state)
//  - none of the above        -> real validation failure, can never be imported as-is
// ---------------------------------------------------------------------------
router.post("/bulk-import", authMiddleware, async (req, res) => {
  const rows = req.body;

  if (!Array.isArray(rows) || rows.length === 0) {
    return res.status(400).json({ error: "No data provided" });
  }

  const results = [];
  let successCount = 0;
  let readyCount = 0;
  let needsReviewCount = 0;

  try {
    const [companySettingsRows] = await pool.query(
      "SELECT salary_start_day, salary_end_day, is_saturday_workday, is_sunday_workday FROM company_settings LIMIT 1",
    );
    const {
      salary_start_day,
      salary_end_day,
      is_saturday_workday,
      is_sunday_workday,
    } = companySettingsRows[0] || {};

    const [prorationCols] = await pool.query(
      `SELECT COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'leave_type_proration'
         AND COLUMN_NAME IN ('eligible_from_month', 'joining_month')`,
    );
    const hasEligibleFromMonth = prorationCols.some(
      (c) => c.COLUMN_NAME === "eligible_from_month",
    );
    const hasJoiningMonth = prorationCols.some(
      (c) => c.COLUMN_NAME === "joining_month",
    );

    let prorationMonthColumn = "joining_month";
    if (hasEligibleFromMonth && hasJoiningMonth) {
      const [[eligibleCountRow]] = await pool.query(
        "SELECT COUNT(*) AS total FROM leave_type_proration WHERE eligible_from_month IS NOT NULL",
      );
      const [[joiningCountRow]] = await pool.query(
        "SELECT COUNT(*) AS total FROM leave_type_proration WHERE joining_month IS NOT NULL",
      );
      prorationMonthColumn =
        Number(eligibleCountRow.total) >= Number(joiningCountRow.total)
          ? "eligible_from_month"
          : "joining_month";
    } else if (hasEligibleFromMonth) {
      prorationMonthColumn = "eligible_from_month";
    } else if (hasJoiningMonth) {
      prorationMonthColumn = "joining_month";
    }

    // Fetch a single employee+leaveType balance for a given year/month —
    // same calculation used by /jsoncount and /pending-leaves.
    const getBalance = async (empId, leaveTypeId, yr, mth) => {
      const [balRows] = await pool.query(
        `
        SELECT 
          lt.id,
          CASE 
            WHEN LOWER(REPLACE(lt.name, ' ', '')) LIKE '%nopay%' THEN COALESCE(lt.days, 0)
            WHEN ? > YEAR(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
              THEN IF(
                lt.is_prorated = 1,
                COALESCE(NULLIF(lt.days, 0), pr_max.max_eligible_days, 0),
                COALESCE(lt.days, 0)
              )
            WHEN ? = YEAR(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
                 AND ? >= MONTH(DATE_ADD(e.dateJoined, INTERVAL (SELECT COALESCE(probation_months, 6) FROM company_settings LIMIT 1) MONTH))
              THEN IFNULL(pr.eligible_days, 0)
            ELSE 0 
          END AS days,
          IFNULL(SUM(CASE WHEN l.status = 'approved' AND YEAR(l.start_date) = ? THEN l.total_days ELSE 0 END), 0) AS used_days
        FROM leave_types lt
        CROSS JOIN employees e ON e.id = ?
        LEFT JOIN leave_type_proration pr 
          ON pr.leave_type_id = lt.id 
          AND pr.${prorationMonthColumn} = ?
        LEFT JOIN (
          SELECT leave_type_id, MAX(eligible_days) AS max_eligible_days
          FROM leave_type_proration
          GROUP BY leave_type_id
        ) pr_max ON pr_max.leave_type_id = lt.id
        LEFT JOIN leaves l 
          ON l.leave_type_id = lt.id AND l.employee_id = e.id
        WHERE lt.id = ?
        GROUP BY lt.id, lt.name, lt.is_prorated, lt.days, pr.eligible_days, pr_max.max_eligible_days, e.dateJoined
        `,
        [yr, yr, mth, yr, empId, mth, leaveTypeId],
      );
      return balRows[0] || null;
    };

    // Duplicate check: same employee + same leave type + date range that
    // overlaps an existing (non-rejected) leave record. Overlap formula:
    // existing.start_date <= new.end_date AND existing.end_date >= new.start_date
    const findDuplicate = async (empId, leaveTypeId, startDate, endDate) => {
      const [dupRows] = await pool.query(
        `SELECT id, start_date, end_date, status
         FROM leaves
         WHERE employee_id = ?
           AND leave_type_id = ?
           AND status != 'rejected'
           AND start_date <= ?
           AND end_date >= ?
         LIMIT 1`,
        [empId, leaveTypeId, endDate, startDate],
      );
      return dupRows[0] || null;
    };

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const forceImport = row.force === true; // admin clicked "Import Anyway"
      const confirmImport = row.confirm === true; // admin clicked "Add" / "Import Anyway"

      const rowResult = {
        row: row.row || i + 2, // +2 => account for header row in Excel; keep original row number if re-sent
        employeeId: row.employeeId || "",
        leave_type: row.leave_type || "",
        start_date: row.start_date || "",
        end_date: row.end_date || "",
        reason: row.reason || "",
        requested_days: null,
        status: "pending",
        success: false,
        needsConfirmation: false,
        readyToImport: false,
        isDuplicate: false,
        message: "",
        employee_name: "",
        total_days: null,
        used_days: null,
        remaining_days: null,
      };

      try {
        const { employeeId, leave_type, start_date, end_date, reason } = row;

        if (!employeeId || !leave_type || !start_date || !end_date) {
          rowResult.message =
            "Missing Employee ID, Leave Type, Start Date or End Date";
          results.push(rowResult);
          continue;
        }

        const [[employee]] = await pool.query(
          "SELECT id, CONCAT(firstname, ' ', lastname) AS name FROM employees WHERE employeeId = ? LIMIT 1",
          [employeeId],
        );
        if (!employee) {
          rowResult.message = `Employee "${employeeId}" not found`;
          results.push(rowResult);
          continue;
        }
        rowResult.employee_name = employee.name;

        // Match the leave type ignoring case and spaces, so "nopay",
        // "No Pay", "NO PAY", "no-pay"-ish entries in the Excel file all
        // resolve to whatever the system's actual leave type name is
        // (e.g. "No Pay"). We then display the SYSTEM's name back, not
        // whatever the user typed in the sheet.
        const [[leaveType]] = await pool.query(
          `SELECT id, name FROM leave_types 
           WHERE LOWER(REPLACE(name, ' ', '')) = LOWER(REPLACE(?, ' ', '')) 
           LIMIT 1`,
          [leave_type],
        );
        if (!leaveType) {
          rowResult.message = `Leave type "${leave_type}" not found`;
          results.push(rowResult);
          continue;
        }
        if (isProbationLeave(leaveType.name)) {
          rowResult.message = "Add probation paid leave through the leave form so the allowance can be checked.";
          results.push(rowResult);
          continue;
        }
        // Show the system's actual leave type name in the results, not the
        // raw text that was typed in the Excel file.
        rowResult.leave_type = leaveType.name;

        // Status is always "pending" for bulk-imported records — never taken
        // from the Excel file.
        const resolvedStatus = "pending";
        rowResult.status = resolvedStatus;

        // total_days is always calculated the same way /create does — never
        // trust an Excel-provided value.
        const resolvedTotalDays = calculateWorkingDays(
          start_date,
          end_date,
          is_saturday_workday,
          is_sunday_workday,
        );
        rowResult.requested_days = resolvedTotalDays;

        const startDateObj = new Date(start_date);
        const yr = startDateObj.getFullYear();
        const mth = startDateObj.getMonth() + 1;

        const probationCheck = await validateProbationLeaveRule(
          employee.id,
          leaveType.id,
          start_date,
        );
        if (!probationCheck.ok) {
          rowResult.message = probationCheck.message;
          results.push(rowResult);
          continue;
        }

        // ---- Duplicate check BEFORE balance check ----
        const duplicate = await findDuplicate(
          employee.id,
          leaveType.id,
          start_date,
          end_date,
        );

        if (duplicate && !forceImport) {
          const balForMsg = await getBalance(employee.id, leaveType.id, yr, mth);
          const remainingForMsg = balForMsg
            ? Math.max(balForMsg.days - balForMsg.used_days, 0)
            : null;

          rowResult.needsConfirmation = true;
          rowResult.isDuplicate = true;
          rowResult.success = false;
          rowResult.total_days = balForMsg ? balForMsg.days : null;
          rowResult.used_days = balForMsg ? balForMsg.used_days : null;
          rowResult.remaining_days = remainingForMsg;
          rowResult.message = `Duplicate: this employee already has a ${duplicate.status} "${leaveType.name}" leave from ${duplicate.start_date instanceof Date ? duplicate.start_date.toISOString().split("T")[0] : duplicate.start_date} to ${duplicate.end_date instanceof Date ? duplicate.end_date.toISOString().split("T")[0] : duplicate.end_date} that overlaps these dates`;
          results.push(rowResult);
          needsReviewCount++;
          continue;
        }

        // ---- Balance check ----
        const balBefore = await getBalance(employee.id, leaveType.id, yr, mth);
        const remainingBefore = balBefore
          ? Math.max(balBefore.days - balBefore.used_days, 0)
          : null;
        const isOverBalance =
          remainingBefore !== null && resolvedTotalDays > remainingBefore;

        if (isOverBalance && !forceImport) {
          // Always needs an explicit "Import Anyway" — never auto-inserted,
          // whether this is the first pass or a later "Add" click.
          rowResult.needsConfirmation = true;
          rowResult.success = false;
          rowResult.total_days = balBefore.days;
          rowResult.used_days = balBefore.used_days;
          rowResult.remaining_days = remainingBefore;
          rowResult.message = `Requested ${resolvedTotalDays} day(s) exceeds remaining balance (${remainingBefore} / ${balBefore.days} days)`;
          results.push(rowResult);
          needsReviewCount++;
          continue;
        }

        if (!confirmImport) {
          // Valid row, no duplicate, not over balance (or already forced) —
          // but the admin hasn't clicked "Add" yet. Don't insert.
          rowResult.readyToImport = true;
          rowResult.success = false;
          rowResult.total_days = balBefore ? balBefore.days : null;
          rowResult.used_days = balBefore ? balBefore.used_days : null;
          rowResult.remaining_days = remainingBefore;
          rowResult.message = "Ready to import — click Add to confirm";
          results.push(rowResult);
          readyCount++;
          continue;
        }

        // ---- Actually insert (only reached when confirm:true) ----
        const period = getSalaryPeriodForDate(
          end_date,
          salary_start_day,
          salary_end_day,
        );
        const monthYearStr = `${period.year}-${String(period.month).padStart(2, "0")}-01`;

        await pool.query(
          `INSERT INTO leaves (
            employee_id, leave_type_id, day_type, applied_on,
            start_date, end_date, month_year, total_days, reason, status
          ) VALUES (?, ?, 'full', CURDATE(), ?, ?, ?, ?, ?, ?)`,
          [
            employee.id,
            leaveType.id,
            start_date,
            end_date,
            monthYearStr,
            resolvedTotalDays,
            reason || "",
            resolvedStatus,
          ],
        );

        successCount++;
        rowResult.success = true;
        rowResult.needsConfirmation = false;
        rowResult.readyToImport = false;
        rowResult.message =
          forceImport && duplicate
            ? "Imported successfully (duplicate, approved by admin)"
            : forceImport
            ? "Imported successfully (over balance, approved by admin)"
            : "Imported successfully";

        // Fetch the balance AFTER this insert so the modal can show the
        // up-to-date "remaining / total" days for this employee + leave type.
        const bal = await getBalance(employee.id, leaveType.id, yr, mth);
        if (bal) {
          rowResult.total_days = bal.days;
          rowResult.used_days = bal.used_days;
          rowResult.remaining_days = Math.max(bal.days - bal.used_days, 0);
        }

        results.push(rowResult);
      } catch (rowErr) {
        rowResult.message = rowErr.message;
        results.push(rowResult);
      }
    }

    res.json({
      message:
        successCount > 0
          ? `Imported ${successCount} of ${rows.length} record(s) successfully`
          : `Validated ${rows.length} record(s) — ${readyCount} ready to import, ${needsReviewCount} need review`,
      results,
    });
  } catch (err) {
    console.error("Error in POST /leave/bulk-import:", err);
    res.status(500).json({ error: "Server error during import" });
  }
});

// ---------------------------------------------------------------------------
// POST /leave/import-balances — bulk import "already taken" leave day
// counts for a given year (opening balance), SUPERADMIN ONLY.
//
// Body: { year, rows: [ { employeeId, counts: { [leaveTypeId]: days } } ] }
//
// For each employeeId + leaveTypeId pair with days > 0, an "approved"
// leave record dated Jan 1 of `year` is created — or updated if one from
// an earlier import already exists (matched by a fixed `reason` marker).
// Because it's status='approved', it's automatically picked up by the
// existing used_days / remaining_days calculations everywhere else in
// this file (/all-balances, /pending-leaves, /jsoncount, /) — no other
// code needs to change.
// ---------------------------------------------------------------------------
const IMPORT_BALANCE_REASON = "Opening Balance Import";

router.post("/import-balances", authMiddleware, async (req, res) => {
  const userRole = (req.user?.role || "").toLowerCase();
  if (userRole !== "superadmin") {
    return res
      .status(403)
      .json({ error: "Only superadmin can import leave balances" });
  }

  const { year, rows } = req.body;
  const targetYear = Number(year) || new Date().getFullYear();

  if (!Array.isArray(rows) || rows.length === 0) {
    return res.status(400).json({ error: "No data provided" });
  }

  const markerDate = `${targetYear}-01-01`;
  const results = [];
  let createdCount = 0;
  let updatedCount = 0;

  try {
    for (const row of rows) {
      const employeeId = String(row.employeeId || "").trim();
      const counts = row.counts || {};
      if (!employeeId) continue;

      const [[employee]] = await pool.query(
        "SELECT id, CONCAT(firstname, ' ', lastname) AS name FROM employees WHERE employeeId = ? LIMIT 1",
        [employeeId],
      );
      if (!employee) {
        results.push({ employeeId, message: `Employee "${employeeId}" not found` });
        continue;
      }

      for (const [leaveTypeIdStr, rawDays] of Object.entries(counts)) {
        const leaveTypeId = Number(leaveTypeIdStr);
        const days = Number(rawDays);
        if (!leaveTypeId || !Number.isFinite(days) || days <= 0) continue;
        const [[leaveType]] = await pool.query("SELECT name FROM leave_types WHERE id = ?", [leaveTypeId]);
        if (isProbationLeave(leaveType?.name)) {
          results.push({ employeeId, message: "Probation paid leave cannot be imported as an opening balance." });
          continue;
        }

        const [[existing]] = await pool.query(
          `SELECT id FROM leaves
           WHERE employee_id = ? AND leave_type_id = ? AND reason = ?
             AND YEAR(start_date) = ? LIMIT 1`,
          [employee.id, leaveTypeId, IMPORT_BALANCE_REASON, targetYear],
        );

        if (existing) {
          await pool.query("UPDATE leaves SET total_days = ? WHERE id = ?", [
            days,
            existing.id,
          ]);
          updatedCount++;
        } else {
          await pool.query(
            `INSERT INTO leaves (
              employee_id, leave_type_id, day_type, applied_on,
              start_date, end_date, month_year, total_days, reason, status
            ) VALUES (?, ?, 'full', CURDATE(), ?, ?, ?, ?, ?, 'approved')`,
            [
              employee.id,
              leaveTypeId,
              markerDate,
              markerDate,
              markerDate,
              days,
              IMPORT_BALANCE_REASON,
            ],
          );
          createdCount++;
        }
      }
    }

    res.json({
      message: `Imported balances — ${createdCount} created, ${updatedCount} updated`,
      results,
    });
  } catch (err) {
    console.error("Error in POST /leave/import-balances:", err);
    res.status(500).json({ error: "Server error during balance import" });
  }
});

module.exports = router;
