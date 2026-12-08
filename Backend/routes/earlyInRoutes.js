
// Tracks and manages deductions/records for employees clocking IN early
// (before their shift's scheduled start time). Mirrors routes/earlyOut.js.
//
// REQUIRES the migration in earlyIn_migration.sql to be run first:
//   - attendance.early_in_minutes column
//   - company_settings.early_in_calculation_type column
//   - early_in_deductions table
//   - early_in_records table

const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");

router.use(authMiddleware);
const { isMonthLocked } = require("../utils/checkPayrolllock");
const { calculateSalaryPeriodDates, getSalaryPeriodForDate } = require("../utils/salaryCycleHelper");
const { getAdditionalBasicsForEmployee } = require("../utils/additionalBasicsHelper");
const { appendEmployeeBranchScope, canAccessEmployeeBranch } = require("../utils/branchFeatureScope");

const TIME_ZONE = "Asia/Colombo";

function toLocalDateString(d) {
  if (!d) return "";
  const date = new Date(d);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function getDayType(dateStr) {
  const date = new Date(`${dateStr}T12:00:00`);
  const weekday = date.toLocaleString("en-US", {
    timeZone: TIME_ZONE,
    weekday: "long",
  });
  return weekday === "Saturday" ? "saturday" : "weekday";
}

async function getCompanySettings() {
  const [rows] = await pool.query(
    `SELECT weekday_start, weekday_end, saturday_start, saturday_end,
            early_in_calculation_type,
            salary_start_day,
            salary_end_day
     FROM company_settings
     LIMIT 1`
  );
  if (!rows || rows.length === 0)
    return {
      weekday_start: null,
      weekday_end: null,
      saturday_start: null,
      saturday_end: null,
      early_in_calculation_type: 'tier',
      salary_start_day: 1,
      salary_end_day: null
    };
  const res = rows[0];
  if (!res.early_in_calculation_type) res.early_in_calculation_type = 'tier';
  return res;
}

async function getSalaryPeriodDates(month, year) {
  const settings = await getCompanySettings();
  const salaryStartDay = Number(settings.salary_start_day) || 1;
  const salaryEndDay = Number(settings.salary_end_day) || new Date(year, month, 0).getDate();

  const result = calculateSalaryPeriodDates(month, year, salaryStartDay, salaryEndDay);
  return {
    startDate: result.startDateStr,
    endDate: result.endDateStr
  };
}

async function getEarlyInTiers() {
  const [rows] = await pool.query(`SELECT start_minutes, end_minutes, amount FROM early_in_deductions ORDER BY start_minutes ASC`);
  return (rows || []).map((r) => ({
    start: Number(r.start_minutes),
    end: r.end_minutes === null ? Infinity : Number(r.end_minutes),
    amount: Number(r.amount) || 0,
  }));
}

function calculateEarlyInAmount(earlyMins, tiers) {
  earlyMins = Number(earlyMins) || 0;
  if (earlyMins <= 0) return 0;
  for (const t of tiers) if (earlyMins >= t.start && earlyMins <= t.end) return t.amount;
  return 0;
}

async function isMonthInitialized(month, year) {
  const monthStr = `${year}-${String(month).padStart(2, "0")}-01`;
  const [rows] = await pool.query("SELECT COUNT(*) AS cnt FROM early_in_records WHERE month_year=?", [monthStr]);
  return rows[0].cnt > 0;
}

router.post("/initialize-monthly", requirePermission("early_in", "create"), async (req, res) => {
  const { month, year, dateFrom, dateTo } = req.body;
  const userId = req.user?.id;
  const userRole = req.user?.role;

  let startDate, endDate;
  if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
  } else {
    if (!month || !year) return res.status(400).json({ error: "month & year required" });
    const salaryPeriod = await getSalaryPeriodDates(month, year);
    startDate = salaryPeriod.startDate;
    endDate = salaryPeriod.endDate;
  }

  try {
    if ((await isMonthLocked(startDate)) && userRole !== "admin")
      return res.status(403).json({ error: "Period is locked – only admin can initialise" });

    const settings = await getCompanySettings();
    const tiers = await getEarlyInTiers();

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      await conn.query(
        "DELETE FROM early_in_records WHERE is_manual = 0 AND status != 'approved' AND date BETWEEN ? AND ?",
        [startDate, endDate]
      );

      // Resolve monthYear for allowances
      const periodInfo = getSalaryPeriodForDate(startDate, settings.salary_start_day, settings.salary_end_day);
      const periodMonthYear = `${periodInfo.year}-${String(periodInfo.month).padStart(2, '0')}-01`;

      const employeeBasicsCache = {};
      const getEmployeeBasicsCached = async (empId) => {
        if (employeeBasicsCache[empId]) return employeeBasicsCache[empId];
        const res = await getAdditionalBasicsForEmployee(empId, periodMonthYear, conn);
        employeeBasicsCache[empId] = res;
        return res;
      };

      const [employeeSalaries] = await conn.query(
        `SELECT 
            e.id AS internal_id,
            e.employeeId,
            bs.salary_type,
            bs.basic_salary,
            bs.daily_rate,
            bs.shift_rate,
            bs.base_amount
         FROM employees e
         LEFT JOIN (
            SELECT s1.* FROM basic_salaries s1
            INNER JOIN (
                SELECT employee_id, MAX(id) as max_id 
                FROM basic_salaries 
                WHERE effective_from <= ?
                GROUP BY employee_id
            ) s2 ON s1.id = s2.max_id
         ) bs ON e.employeeId = bs.employee_id
         WHERE e.id IN (SELECT DISTINCT employee_id FROM attendance WHERE date BETWEEN ? AND ?)`,
        [endDate, startDate, endDate]
      );

      // NOTE: mirrors early-out's leave handling — skip generating an early-in
      // deduction for any date covered by an approved leave (half-day or full-day).
      const [attendances] = await conn.query(
        `SELECT 
            a.id, a.employee_id, a.date, a.shift_id, a.early_in_minutes,
            l.day_type AS leave_day_type
         FROM attendance a
         LEFT JOIN leaves l
           ON l.employee_id = a.employee_id
          AND LOWER(l.status) = 'approved'
          AND a.date >= l.start_date AND a.date <= l.end_date
         WHERE a.date BETWEEN ? AND ?`,
        [startDate, endDate]
      );

      const empMap = {};
      employeeSalaries.forEach(s => { empMap[s.internal_id] = s; });

      for (const att of attendances) {
        const emp = empMap[att.employee_id];
        if (!emp || emp.salary_type === 'Hybrid') continue;

        const dateStr = toLocalDateString(att.date);

        if (att.leave_day_type) {
          await conn.query(
            `DELETE FROM early_in_records
             WHERE employee_id = ? AND date = ? AND is_manual = 0`,
            [att.employee_id, dateStr]
          );
          continue;
        }

        const dayType = getDayType(dateStr);
        let earlyInRate = 0, earlyInAmount = 0;

        const basics = await getEmployeeBasicsCached(att.employee_id);
        const earlyInAllowance = Number(basics.early_in_allowance) || 0;

        switch (emp.salary_type) {
          case 'Monthly': {
            const monthlyBasic = (Number(emp.base_amount) || Number(emp.basic_salary) || 0) + earlyInAllowance;
            earlyInRate = monthlyBasic / 240;
            break;
          }
          case 'Daily': {
            earlyInRate = Number(emp.daily_rate) / 8;
            break;
          }
          case 'Shift': {
            earlyInRate = Number(emp.shift_rate) / 8;
            break;
          }
        }

        if (Number(att.early_in_minutes) > 0) {
          if (settings.early_in_calculation_type === 'rate') {
            earlyInAmount = earlyInRate * (Number(att.early_in_minutes) / 60);
          } else {
            earlyInAmount = calculateEarlyInAmount(att.early_in_minutes, tiers);
            earlyInRate = 0;
          }

          await conn.query(
            `INSERT INTO early_in_records
              (employee_id, shift_id, date, month_year, deduction_value, rate, amount, status, created_by, updated_by)
             VALUES(?,?,?,?,?,?,?,?,?,?)
             ON DUPLICATE KEY UPDATE
              status = IF(is_manual=0 AND (deduction_value != VALUES(deduction_value) OR rate != VALUES(rate) OR amount != VALUES(amount)), 'pending', status),
              deduction_value = IF(is_manual=0, VALUES(deduction_value), deduction_value),
              rate = IF(is_manual=0, VALUES(rate), rate),
              amount = IF(is_manual=0, VALUES(amount), amount),
              updated_by = VALUES(updated_by)`,
            [att.employee_id, att.shift_id, dateStr, startDate, att.early_in_minutes, earlyInRate, earlyInAmount, "pending", userId, userId]
          );
        }
      }

      await conn.commit();
      res.json({ message: "Month initialised successfully with salary-type based rates." });
    } catch (err) {
      await conn.rollback();
      console.error("initialize-monthly transaction error:", err);
      res.status(500).json({ error: err.message });
    } finally {
      conn.release();
    }
  } catch (err) {
    console.error("initialize-monthly error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.get("/overview", requirePermission("early_in", "view"), async (req, res) => {
  const { month, year, dateFrom, dateTo } = req.query;

  let startDate, endDate;
  if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
  } else {
    if (!month || !year) return res.status(400).json({ error: "month & year required" });
    const salaryPeriod = await getSalaryPeriodDates(month, year);
    startDate = salaryPeriod.startDate;
    endDate = salaryPeriod.endDate;
  }

  try {
    let query = `SELECT e.id, COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName,' ',e.lastName)) AS name,
              d.name AS department,
              SUM(eir.deduction_value) AS totalEarlyInMins,
              SUM(eir.amount) AS totalEarlyInAmount,
              CASE 
                WHEN COUNT(eir.id) = 0 THEN 'pending'
                WHEN MIN(eir.status) = MAX(eir.status) THEN MIN(eir.status)
                ELSE 'mixed'
              END AS status
       FROM employees e
       JOIN early_in_records eir ON eir.employee_id = e.id
       LEFT JOIN departments d ON d.id = e.departmentId
       WHERE eir.date BETWEEN ? AND ?
         AND (e.status = 'active' OR e.deactivation_date >= ?)`;
    let params = [startDate, endDate, startDate];
    ({ query, params } = appendEmployeeBranchScope(req, "early_in", query, params));
    query += " GROUP BY e.id, e.firstName, e.lastName, d.name";
    const [rows] = await pool.query(query, params);

    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load overview" });
  }
});

router.get("/employees", requirePermission("early_in", "view"), async (req, res) => {
  try {
    let query = `
      SELECT e.id, e.employeeId, e.status, d.name AS department,
             COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.title, ' ', e.firstName, ' ', e.lastName)) AS name
      FROM employees e
      LEFT JOIN departments d ON d.id = e.departmentId
      WHERE e.status = 'active'
    `;
    let params = [];
    ({ query, params } = appendEmployeeBranchScope(req, "early_in", query, params));
    query += " ORDER BY e.employeeId ASC";
    const [employees] = await pool.query(query, params);
    res.json(employees);
  } catch (err) {
    console.error("GET /earlyin/employees error:", err);
    res.status(500).json({ error: "Failed to fetch early-in employees" });
  }
});

router.get("/employee/:employeeId", requirePermission("early_in", "view"), async (req, res) => {
  const { employeeId } = req.params;
  const { month, year, dateFrom, dateTo } = req.query;

  let startDate, endDate;
  if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
  } else {
    if (!month || !year) return res.status(400).json({ error: "month & year required" });
    const salaryPeriod = await getSalaryPeriodDates(month, year);
    startDate = salaryPeriod.startDate;
    endDate = salaryPeriod.endDate;
  }

  try {
    if (!await canAccessEmployeeBranch(pool, req, "early_in", employeeId)) {
      return res.status(403).json({ error: "This employee is outside your Early In branch access" });
    }
    const [empRows] = await pool.query(
      `SELECT e.id, COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS name, e.employeeId,
      d.name AS department
       FROM employees e
       LEFT JOIN departments d ON e.departmentId = d.id
       WHERE e.id = ? `,
      [employeeId]
    );
    if (!empRows.length) return res.status(404).json({ error: "Employee not found" });
    const emp = empRows[0];

    const [saved] = await pool.query(
      `SELECT id, date, shift_id, deduction_value, rate, amount, status, created_by, updated_by
       FROM early_in_records
       WHERE employee_id = ?
      AND date BETWEEN ? AND ?
        ORDER BY date ASC`,
      [employeeId, startDate, endDate]
    );

    const log = saved.map((r) => ({
      id: r.id,
      date: toLocalDateString(r.date),
      shift_id: r.shift_id,
      deductionValue: Number(r.deduction_value),
      rate: Number(r.rate),
      amount: Number(r.amount),
      status: r.status,
      created_by: r.created_by,
      updated_by: r.updated_by,
    }));

    res.json({ ...emp, attendanceLog: log });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/approve/:employeeId", requirePermission("early_in", "approve"), async (req, res) => {
  const { employeeId } = req.params;
  const { month, year, dateFrom, dateTo } = req.body;
  const userId = req.user?.id;

  let startDate, endDate;
  if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
  } else {
    const salaryPeriod = await getSalaryPeriodDates(month, year);
    startDate = salaryPeriod.startDate;
    endDate = salaryPeriod.endDate;
  }

  try {
    if (!await canAccessEmployeeBranch(pool, req, "early_in", employeeId)) {
      return res.status(403).json({ error: "This employee is outside your Early In branch access" });
    }
    await pool.query(
      "UPDATE early_in_records SET status='approved', updated_by=?, updated_at=CURRENT_TIMESTAMP WHERE employee_id = ? AND date BETWEEN ? AND ?",
      [userId, employeeId, startDate, endDate]
    );
    res.json({ message: "Approved successfully" });
  } catch (err) {
    console.error("approve error:", err);
    res.status(500).json({ error: "Failed to approve" });
  }
});

router.post("/reject/:employeeId", requirePermission("early_in", "approve"), async (req, res) => {
  const { employeeId } = req.params;
  const { month, year, dateFrom, dateTo } = req.body;
  const userId = req.user?.id;

  let startDate, endDate;
  if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
  } else {
    const salaryPeriod = await getSalaryPeriodDates(month, year);
    startDate = salaryPeriod.startDate;
    endDate = salaryPeriod.endDate;
  }

  try {
    if (!await canAccessEmployeeBranch(pool, req, "early_in", employeeId)) {
      return res.status(403).json({ error: "This employee is outside your Early In branch access" });
    }
    await pool.query(
      "UPDATE early_in_records SET status='rejected', updated_by=?, updated_at=CURRENT_TIMESTAMP WHERE employee_id = ? AND date BETWEEN ? AND ?",
      [userId, employeeId, startDate, endDate]
    );
    res.json({ message: "Rejected successfully" });
  } catch (err) {
    console.error("reject error:", err);
    res.status(500).json({ error: "Failed to reject" });
  }
});

router.put("/update/:employeeId", requirePermission("early_in", "edit"), async (req, res) => {
  const { date, value, shift_id } = req.body;
  const { employeeId } = req.params;
  const userId = req.user?.id;
  if (!date) return res.status(400).json({ error: "date required" });

  try {
    if (!await canAccessEmployeeBranch(pool, req, "early_in", employeeId)) {
      return res.status(403).json({ error: "This employee is outside your Early In branch access" });
    }
    const [sal] = await pool.query(
      `SELECT bs.salary_type, bs.basic_salary, bs.daily_rate, bs.shift_rate, bs.base_amount
       FROM basic_salaries bs
       JOIN employees e ON bs.employee_id = e.employeeId
       WHERE e.id = ? AND bs.effective_from <= ?
      ORDER BY bs.id DESC LIMIT 1`,
      [employeeId, date]
    );

    const emp = sal[0];
    if (!emp || emp.salary_type === 'Hybrid') {
      return res.status(400).json({ error: "No salary configuration found or Hybrid employees skip deductions." });
    }

    const settings = await getCompanySettings();
    const tiers = await getEarlyInTiers();

    let amount = 0, rate = 0;
    const dateStr = toLocalDateString(new Date(date));

    const period = getSalaryPeriodForDate(dateStr, settings.salary_start_day, settings.salary_end_day);
    const monthYearStr = `${period.year}-${String(period.month).padStart(2, '0')}-01`;
    const basics = await getAdditionalBasicsForEmployee(employeeId, monthYearStr, pool);
    const earlyInAllowance = Number(basics.early_in_allowance) || 0;

    if (settings.early_in_calculation_type === 'rate') {
      switch (emp.salary_type) {
        case 'Monthly':
          rate = ((Number(emp.base_amount) || Number(emp.basic_salary)) + earlyInAllowance) / 240;
          break;
        case 'Daily':
          rate = Number(emp.daily_rate) / 8;
          break;
        case 'Shift':
          rate = Number(emp.shift_rate) / 8;
          break;
      }
      amount = rate * (Number(value) / 60);
    } else {
      amount = calculateEarlyInAmount(value, tiers);
    }

    await pool.query(
      `UPDATE early_in_records
       SET deduction_value =?, amount =?, rate =?, status = 'pending', is_manual = 1, updated_by =?, updated_at = CURRENT_TIMESTAMP
       WHERE employee_id =? AND date =? AND (shift_id =? OR shift_id IS NULL)`,
      [value, amount, rate, userId, employeeId, dateStr, shift_id || null]
    );

    res.json({ message: "Updated successfully", amount, rate });
  } catch (err) {
    console.error("update record error:", err);
    res.status(500).json({ error: "Failed to update" });
  }
});

router.get("/manual", requirePermission("early_in", "view"), async (req, res) => {
  const { month, year } = req.query;
  if (!month || !year) return res.status(400).json({ error: "month & year required" });
  try {
    let query = `SELECT eir.id, eir.date, eir.deduction_value, eir.amount, eir.status,
              e.employeeId, COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employeeName, d.name AS department
       FROM early_in_records eir JOIN employees e ON e.id = eir.employee_id
       LEFT JOIN departments d ON d.id = e.departmentId
       WHERE eir.is_manual = 1 AND MONTH(eir.date) = ? AND YEAR(eir.date) = ?`;
    let params = [month, year];
    ({ query, params } = appendEmployeeBranchScope(req, "early_in", query, params));
    query += " ORDER BY eir.date DESC, employeeName ASC";
    const [rows] = await pool.query(query, params);
    res.json(rows.map((row) => ({ ...row, date: toLocalDateString(row.date) })));
  } catch (error) {
    res.status(500).json({ error: "Failed to load manual early-in entries" });
  }
});

router.post("/manual", requirePermission("early_in", "create"), async (req, res) => {
  const { employeeId, date, value } = req.body;
  const userId = req.user?.id;
  if (!employeeId || !date || !Number(value) || Number(value) <= 0) {
    return res.status(400).json({ error: "employee, date, and positive minutes are required" });
  }

  try {
    if (!await canAccessEmployeeBranch(pool, req, "early_in", employeeId)) {
      return res.status(403).json({ error: "This employee is outside your Early In branch access" });
    }
    const dateStr = toLocalDateString(new Date(date));
    const [sal] = await pool.query(
      `SELECT bs.salary_type, bs.basic_salary, bs.daily_rate, bs.shift_rate, bs.base_amount
       FROM basic_salaries bs JOIN employees e ON bs.employee_id = e.employeeId
       WHERE e.id = ? AND bs.effective_from <= ? ORDER BY bs.id DESC LIMIT 1`,
      [employeeId, dateStr]
    );
    const emp = sal[0];
    if (!emp || emp.salary_type === "Hybrid") {
      return res.status(400).json({ error: "No eligible salary configuration found" });
    }

    const settings = await getCompanySettings();
    const period = getSalaryPeriodForDate(dateStr, settings.salary_start_day, settings.salary_end_day);
    const monthYear = `${period.year}-${String(period.month).padStart(2, "0")}-01`;
    const basics = await getAdditionalBasicsForEmployee(employeeId, monthYear, pool);
    let rate = 0;
    let amount = 0;
    if (settings.early_in_calculation_type === "rate") {
      rate = emp.salary_type === "Monthly"
        ? ((Number(emp.base_amount) || Number(emp.basic_salary)) + (Number(basics.early_in_allowance) || 0)) / 240
        : emp.salary_type === "Daily" ? Number(emp.daily_rate) / 8 : Number(emp.shift_rate) / 8;
      amount = rate * (Number(value) / 60);
    } else {
      amount = calculateEarlyInAmount(value, await getEarlyInTiers());
    }

    const [result] = await pool.query(
      `INSERT INTO early_in_records (employee_id, shift_id, date, month_year, deduction_value, rate, amount, status, is_manual, created_by, updated_by)
       VALUES (?, NULL, ?, ?, ?, ?, ?, 'approved', 1, ?, ?)`,
      [employeeId, dateStr, monthYear, Number(value), rate, amount, userId, userId]
    );
    res.status(201).json({ id: result.insertId, message: "Manual early-in entry created" });
  } catch (error) {
    res.status(500).json({ error: error.message || "Failed to create manual early-in entry" });
  }
});

router.delete("/:id", requirePermission("early_in", "delete"), async (req, res) => {
  const { id } = req.params;
  try {
    const [records] = await pool.query(
      "SELECT employee_id FROM early_in_records WHERE id = ?",
      [id]
    );
    if (!records.length) return res.status(404).json({ error: "Early In record not found" });
    if (!await canAccessEmployeeBranch(pool, req, "early_in", records[0].employee_id)) {
      return res.status(403).json({ error: "This employee is outside your Early In branch access" });
    }
    await pool.query(`DELETE FROM early_in_records WHERE id =? `, [id]);
    res.json({ id });
  } catch (err) {
    console.error("delete record error:", err);
    res.status(500).json({ error: "Failed to delete" });
  }
});

router.get("/reports", requirePermission("early_in", "view"), async (req, res) => {
  const { month, year, dateFrom, dateTo } = req.query;

  let startDate, endDate;
  if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
  } else {
    if (!month || !year) return res.status(400).json({ error: "month & year required" });
    const salaryPeriod = await getSalaryPeriodDates(month, year);
    startDate = salaryPeriod.startDate;
    endDate = salaryPeriod.endDate;
  }

  try {
    let query = `SELECT SUM(eir.deduction_value) AS totalValue, COUNT(DISTINCT eir.employee_id) AS employeesInvolved, SUM(eir.amount) AS totalAmount
       FROM early_in_records eir JOIN employees e ON e.id = eir.employee_id WHERE eir.date BETWEEN ? AND ?`;
    let params = [startDate, endDate];
    ({ query, params } = appendEmployeeBranchScope(req, "early_in", query, params));
    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    console.error("reports error:", err);
    res.status(500).json({ error: "Failed to fetch reports" });
  }
});

router.get("/reports/details", requirePermission("early_in", "view"), async (req, res) => {
  const { month, year, dateFrom, dateTo } = req.query;

  let startDate, endDate;
  if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
  } else {
    if (!month || !year) return res.status(400).json({ error: "month & year required" });
    const salaryPeriod = await getSalaryPeriodDates(month, year);
    startDate = salaryPeriod.startDate;
    endDate = salaryPeriod.endDate;
  }

  try {
    let query = `SELECT eir.*, COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employeeName, e.employeeId, e.branchId AS branch_id, e.departmentId AS department_id, b.name AS branch_name, d.name AS department
       FROM early_in_records eir
       JOIN employees e ON eir.employee_id = e.id
       LEFT JOIN branches b ON e.branchId = b.id
       LEFT JOIN departments d ON e.departmentId = d.id
       WHERE eir.date BETWEEN ? AND ?`;
    let params = [startDate, endDate];
    ({ query, params } = appendEmployeeBranchScope(req, "early_in", query, params));
    query += " ORDER BY eir.date ASC";
    const [rows] = await pool.query(query, params);

    const normalized = rows.map((r) => ({ ...r, date: toLocalDateString(r.date) }));
    res.json(normalized);
  } catch (err) {
    console.error("reports details error:", err);
    res.status(500).json({ error: "Failed to fetch details" });
  }
});

router.get("/period/list", requirePermission("early_in", "view"), async (req, res) => {
  const { dateFrom, dateTo, employeeId } = req.query;

  if (!dateFrom || !dateTo) {
    return res.status(400).json({ error: "dateFrom and dateTo are required" });
  }

  try {
    let query = `
    SELECT
    eir.id,
      eir.employee_id,
      e.employeeId,
      COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employeeName,
        d.name AS department,
          eir.date,
          eir.deduction_value,
          eir.amount,
          eir.status,
          eir.created_at
      FROM early_in_records eir
      LEFT JOIN employees e ON eir.employee_id = e.id
      LEFT JOIN departments d ON e.departmentId = d.id
      WHERE DATE(CONVERT_TZ(eir.date, '+00:00', '+05:30')) BETWEEN ? AND ?
      `;
    let params = [dateFrom, dateTo];

    if (employeeId) {
      query += " AND eir.employee_id = ?";
      params.push(employeeId);
    }

    ({ query, params } = appendEmployeeBranchScope(req, "early_in", query, params));

    query += " ORDER BY eir.date DESC";

    const [rows] = await pool.query(query, params);
    const normalized = rows.map((r) => ({
      ...r,
      date: r.date ? toLocalDateString(r.date) : null
    }));
    res.json(normalized);
  } catch (err) {
    console.error("GET /period/list error:", err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
