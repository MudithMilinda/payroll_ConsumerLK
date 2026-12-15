const express = require("express");
const router = express.Router();

const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");

router.use(authMiddleware);
const { isMonthLocked } = require("../utils/checkPayrolllock");
const { calculateSalaryPeriodDates, getSalaryPeriodForDate } = require("../utils/salaryCycleHelper");
const { getAdditionalBasicsForEmployee } = require("../utils/additionalBasicsHelper");
const { appendEmployeeBranchScope, canAccessEmployeeBranch, allowedBranchIds } = require("../utils/branchFeatureScope");
const { computeMetrics, convertSriLankaStrToUTC } = require("../services/attendance/attendanceLegacyHelper.service");
const { classifyApprovedLeave, absentRecordStatus } = require("../utils/leaveAbsentPolicy");

const TIME_ZONE = "Asia/Colombo";

// A record's own type is authoritative for record-level mutations.
const requireDeductionPermission = (action) => async (req, res, next) => {
  try {
    let type = req.method === "GET" ? req.query.type : req.body?.type;
    const recordId = req.params.recordId || req.params.id;
    if (recordId) {
      const [rows] = await pool.query("SELECT type, employee_id FROM late_absent_records WHERE id = ?", [recordId]);
      if (!rows.length) return res.status(404).json({ error: "Record not found" });
      type = rows[0].type;
      if (!await canAccessEmployeeBranch(pool, req, type, rows[0].employee_id)) {
        return res.status(403).json({ error: "Employee is outside your branch access" });
      }
    }
    if (!["late", "absent"].includes(type)) return res.status(400).json({ error: "type must be late or absent" });
    req.deductionType = type;
    return requirePermission(type, action)(req, res, next);
  } catch (error) {
    return res.status(500).json({ error: "Unable to verify deduction access" });
  }
};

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
            COALESCE(weekday_absent_amount,0) AS weekday_absent_amount,
            COALESCE(saturday_absent_amount,0) AS saturday_absent_amount,
            COALESCE(nopay_calculation_type, 'basic_ratio') AS nopay_calculation_type,
            late_calculation_type,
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
      weekday_absent_amount: 0,
      saturday_absent_amount: 0,
      nopay_calculation_type: 'basic_ratio',
      late_calculation_type: 'tier',
      salary_start_day: 1,
      salary_end_day: null
    };
  const res = rows[0];
  if (!res.late_calculation_type) res.late_calculation_type = 'tier';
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

async function getAbsentRate() {
  const s = await getCompanySettings();
  return { weekday: Number(s.weekday_absent_amount) || 0, saturday: Number(s.saturday_absent_amount) || 0 };
}

async function getLateTiers() {
  const [rows] = await pool.query(`SELECT start_minutes, end_minutes, amount FROM late_deductions ORDER BY start_minutes ASC`);
  return (rows || []).map((r) => ({
    start: Number(r.start_minutes),
    end: r.end_minutes === null ? Infinity : Number(r.end_minutes),
    amount: Number(r.amount) || 0,
  }));
}

function calculateLateAmount(lateMins, tiers) {
  lateMins = Number(lateMins) || 0;
  if (lateMins <= 0) return 0;
  for (const t of tiers) if (lateMins >= t.start && lateMins <= t.end) return t.amount;
  return 0;
}

function calculateNoPayAbsentAmount(emp, dayType, absentRates, nopayType, absentAllowance = 0) {
  // Only apply absent amount deduction for Monthly salary type
  // Other salary types (Daily, Shift) don't get deduction as they are paid per day/shift anyway
  if (emp?.salary_type !== "Monthly") {
    return 0;
  }

  if (nopayType === "absent_rate") {
    return dayType === "saturday" ? absentRates.saturday : absentRates.weekday;
  }

  // For Monthly salary with basic_ratio nopay_calculation_type
  const monthlyBasic = (Number(emp.base_amount) || Number(emp.basic_salary) || 0) + absentAllowance;
  return monthlyBasic / 30;
}

// Returns 0.5 for half-day leave (day_type is "half_morning" / "half_afternoon" / any non-"full"
// truthy value), 1 for full day / no leave.
function getLeaveDayFactor(dayType) {
  return dayType && dayType !== "full" ? 0.5 : 1;
}

function toAttendanceUtc(value, date) {
  if (!value) return null;
  if (value instanceof Date) return value;

  const raw = String(value);
  const dateTime = raw.includes("T") || raw.includes(" ") ? raw : `${date}T${raw}`;
  return convertSriLankaStrToUTC(dateTime);
}

// Recalculate the attendance values that are affected by the current grace
// settings before rebuilding deduction records. This makes Initialize reflect a
// Company Settings change without requiring attendance to be imported again.
async function recalculateGraceMetrics(connection, startDate, endDate, branchIds) {
  const [companyRows] = await connection.query("SELECT * FROM company_settings LIMIT 1");
  const company = companyRows[0];
  if (!company) throw new Error("Company settings not found");

  const [attendanceRows] = await connection.query(
    `SELECT a.id, a.date, a.shift_id, a.clock_in, a.clock_out, a.is_absent
     FROM attendance a JOIN employees e ON e.id = a.employee_id
     WHERE a.date BETWEEN ? AND ? ${branchIds === null ? "" : branchIds.length ? "AND e.branchId IN (?)" : "AND 1 = 0"}`,
    branchIds === null || !branchIds.length ? [startDate, endDate] : [startDate, endDate, branchIds],
  );

  const shiftCache = new Map();
  let recalculated = 0;

  for (const attendance of attendanceRows) {
    const date = toLocalDateString(attendance.date);
    const clockIn = toAttendanceUtc(attendance.clock_in, date);
    const clockOut = toAttendanceUtc(attendance.clock_out, date);
    let shift = null;

    if (attendance.shift_id) {
      if (!shiftCache.has(attendance.shift_id)) {
        const [shiftRows] = await connection.query("SELECT * FROM shifts WHERE id = ?", [attendance.shift_id]);
        shiftCache.set(attendance.shift_id, shiftRows[0] || null);
      }
      shift = shiftCache.get(attendance.shift_id);
    }

    const { lateMinutes, overtimeHours } = await computeMetrics(
      connection,
      company,
      shift,
      date,
      clockIn,
      clockOut,
      Boolean(attendance.is_absent),
    );

    await connection.query(
      `UPDATE attendance
       SET late_minutes = ?, overtime_hours = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [lateMinutes, overtimeHours, attendance.id],
    );
    recalculated += 1;
  }

  return recalculated;
}


async function isMonthInitialized(month, year) {
  const monthStr = `${year}-${String(month).padStart(2, "0")}-01`;
  const [rows] = await pool.query("SELECT COUNT(*) AS cnt FROM late_absent_records WHERE month_year=?", [monthStr]);
  return rows[0].cnt > 0;
}

router.post("/initialize-monthly", requireDeductionPermission("create"), async (req, res) => {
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
    const tiers = await getLateTiers();

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const branchIds = allowedBranchIds(req, req.deductionType);
      const recalculatedAttendance = req.deductionType === "late"
        ? await recalculateGraceMetrics(conn, startDate, endDate, branchIds) : 0;

      const [existingAutoRecords] = await conn.query(
        `SELECT lar.id, lar.employee_id, lar.date, lar.type, lar.shift_id, lar.status, lar.deduction_value, lar.rate, lar.amount
         FROM late_absent_records lar JOIN employees e ON e.id = lar.employee_id
         WHERE lar.is_manual = 0 AND lar.date BETWEEN ? AND ? AND lar.type = ?
         ${branchIds === null ? "" : branchIds.length ? "AND e.branchId IN (?)" : "AND 1 = 0"}`,
        branchIds === null || !branchIds.length ? [startDate, endDate, req.deductionType] : [startDate, endDate, req.deductionType, branchIds]
      );

      const existingMap = {};
      existingAutoRecords.forEach(r => {
        const dStr = toLocalDateString(r.date);
        const key = `${r.employee_id}|${dStr}|${r.type}|${r.shift_id || 'null'}`;
        existingMap[key] = r;
      });

      const calculatedRecords = [];


      // Resolve monthYear for allowances
      const periodInfo = getSalaryPeriodForDate(startDate, settings.salary_start_day, settings.salary_end_day);
      const periodMonthYear = month && year ? `${year}-${String(month).padStart(2, '0')}-01` : `${periodInfo.year}-${String(periodInfo.month).padStart(2, '0')}-01`;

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
         WHERE e.id IN (
              SELECT DISTINCT employee_id FROM attendance WHERE date BETWEEN ? AND ?
              UNION
              SELECT DISTINCT employee_id FROM leaves
              WHERE LOWER(status) = 'approved'
                AND (start_date <= ? AND end_date >= ?)
         )`,
        [endDate, startDate, endDate, endDate, startDate]
      );

      const [attendances] = await conn.query(
        `SELECT id, employee_id, date, shift_id, late_minutes, is_absent
         FROM attendance
         WHERE date BETWEEN ? AND ?`,
        [startDate, endDate]
      );

      // NOTE: added l.day_type so half-day leaves can be detected here.
      const [approvedLeaves] = await conn.query(
        `SELECT l.employee_id, l.start_date, l.end_date, l.day_type, lt.name AS leave_type_name
         FROM leaves l
         JOIN leave_types lt ON lt.id = l.leave_type_id
         WHERE LOWER(l.status) = 'approved'
           AND (l.start_date <= ? AND l.end_date >= ?)`,
        [endDate, startDate]
      );

      const getApprovedLeaveForDate = (empId, dateStr) => {
        const d = new Date(dateStr);
        d.setHours(0, 0, 0, 0);
        return approvedLeaves.find((l) => {
          const s = new Date(l.start_date);
          s.setHours(0, 0, 0, 0);
          const e = new Date(l.end_date);
          e.setHours(0, 0, 0, 0);
          return l.employee_id === empId && s <= d && e >= d;
        });
      };


      const empMap = {};
      employeeSalaries.forEach(s => { empMap[s.internal_id] = s; });
      const absentRates = await getAbsentRate();
      const attendanceAbsentKeySet = new Set(
        attendances
          .filter((a) => Number(a.is_absent) === 1)
          .map((a) => `${a.employee_id}|${toLocalDateString(a.date)}`)
      );

      for (const att of attendances) {
        const emp = empMap[att.employee_id];
        if (!emp || emp.salary_type === 'Hybrid') continue;

        const dateStr = toLocalDateString(att.date);
        const dayType = getDayType(dateStr);
        let lateRate = 0, lateAmount = 0;

        const approvedLeave = getApprovedLeaveForDate(att.employee_id, dateStr);
        const isNoPayLeave = classifyApprovedLeave(approvedLeave) === "no_pay";

        const basics = await getEmployeeBasicsCached(att.employee_id);
        const lateAllowance = Number(basics.late_allowance) || 0;
        const absentAllowance = Number(basics.absent_allowance) || 0;

        switch (emp.salary_type) {
          case 'Monthly': {
            const monthlyBasic = (Number(emp.base_amount) || Number(emp.basic_salary) || 0) + lateAllowance;
            lateRate = monthlyBasic / 240;
            break;
          }
          case 'Daily': {
            lateRate = Number(emp.daily_rate) / 8;
            break;
          }
          case 'Shift': {
            lateRate = Number(emp.shift_rate) / 8;
            break;
          }
        }

        const absentAmount = dayType === 'saturday'
          ? absentRates.saturday
          : absentRates.weekday;

        // Leave dates should not produce late penalties.
        if (!approvedLeave && Number(att.late_minutes) > 0 && Number(att.is_absent) === 0) {
          if (settings.late_calculation_type === 'rate') {
            lateAmount = lateRate * (Number(att.late_minutes) / 60);
          } else {
            lateAmount = calculateLateAmount(att.late_minutes, tiers);
            lateRate = 0;
          }

          calculatedRecords.push({
            employee_id: att.employee_id,
            shift_id: att.shift_id,
            date: dateStr,
            type: "late",
            deduction_value: att.late_minutes,
            rate: lateRate,
            amount: lateAmount
          });
        }

        if (Number(att.is_absent) === 1 && (!approvedLeave || isNoPayLeave)) {
          // Only apply absent amount deduction if employee is on nopay leave
          // For regular absences (not on leave), no deduction is applied.
          // If the leave is a half-day (day_type != 'full'), only half the
          // normal absent amount / deduction_value should be applied.
          const dayFactor = getLeaveDayFactor(approvedLeave?.day_type);

          const absentRateToApply = isNoPayLeave
            ? calculateNoPayAbsentAmount(emp, dayType, absentRates, settings.nopay_calculation_type, absentAllowance) * dayFactor
            : 0;

          calculatedRecords.push({
            employee_id: att.employee_id,
            shift_id: att.shift_id,
            date: dateStr,
            type: "absent",
            approvedLeave: isNoPayLeave,
            deduction_value: isNoPayLeave ? dayFactor : 1,
            rate: absentRateToApply,
            amount: absentRateToApply
          });
        }
      }

      // Some leave requests may not exist as physical rows in attendance.
      // Only approved no-pay leave creates a leave-based absent deduction.
      for (const leave of approvedLeaves) {
        const isNoPayLeave = classifyApprovedLeave(leave) === "no_pay";
        if (!isNoPayLeave) continue;
        const dayFactor = getLeaveDayFactor(leave.day_type);
        const emp = empMap[leave.employee_id];
        if (!emp || emp.salary_type === "Hybrid") continue;

        const start = new Date(leave.start_date);
        const end = new Date(leave.end_date);
        start.setHours(0, 0, 0, 0);
        end.setHours(0, 0, 0, 0);

        for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
          const dateStr = toLocalDateString(d);
          if (dateStr < startDate || dateStr > endDate) continue;

          const attendanceKey = `${leave.employee_id}|${dateStr}`;
          if (attendanceAbsentKeySet.has(attendanceKey)) continue;

          const dayType = getDayType(dateStr);
          const basics = await getEmployeeBasicsCached(leave.employee_id);
          const absentAllowance = Number(basics.absent_allowance) || 0;
          const dayFactor = getLeaveDayFactor(leave.day_type);
          const amountToApply = isNoPayLeave
            ? calculateNoPayAbsentAmount(emp, dayType, absentRates, settings.nopay_calculation_type, absentAllowance) * dayFactor
            : 0;

          calculatedRecords.push({
            employee_id: leave.employee_id,
            shift_id: null,
            date: dateStr,
            type: "absent",
            approvedLeave: true,
            deduction_value: isNoPayLeave ? dayFactor : 1,
            rate: amountToApply,
            amount: amountToApply
          });
        }
      }

      const processedKeys = new Set();

      for (const rec of calculatedRecords) {
        if (rec.type !== req.deductionType || !await canAccessEmployeeBranch(conn, req, req.deductionType, rec.employee_id)) continue;
        const key = `${rec.employee_id}|${rec.date}|${rec.type}|${rec.shift_id || 'null'}`;
        processedKeys.add(key);

        const existing = existingMap[key];
        if (existing) {
          const valDiff = Number(existing.deduction_value) !== Number(rec.deduction_value) ||
                          Number(existing.rate) !== Number(rec.rate) ||
                          Number(existing.amount) !== Number(rec.amount);

          const newStatus = absentRecordStatus(rec.approvedLeave, existing.status, valDiff);

          await conn.query(
            `UPDATE late_absent_records
             SET deduction_value = ?, rate = ?, amount = ?, status = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [rec.deduction_value, rec.rate, rec.amount, newStatus, userId, existing.id]
          );
        } else {
          await conn.query(
            `INSERT INTO late_absent_records
              (employee_id, shift_id, date, month_year, type, deduction_value, rate, amount, status, created_by, updated_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              rec.employee_id,
              rec.shift_id,
              rec.date,
              startDate,
              rec.type,
              rec.deduction_value,
              rec.rate,
              rec.amount,
              absentRecordStatus(rec.approvedLeave),
              userId,
              userId
            ]
          );
        }
      }

      // Delete obsolete automatic records
      for (const key in existingMap) {
        if (!processedKeys.has(key)) {
          const existing = existingMap[key];
          await conn.query(
            "DELETE FROM late_absent_records WHERE id = ?",
            [existing.id]
          );
        }
      }

      await conn.commit();
      res.json({
        message: "Month initialised successfully with current grace settings.",
        recalculatedAttendance,
      });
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

router.get("/overview", requireDeductionPermission("view"), async (req, res) => {
  const { month, year, dateFrom, dateTo, type } = req.query;
  if (type && !["late", "absent"].includes(type)) {
    return res.status(400).json({ error: "type must be late or absent" });
  }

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
    let query = `SELECT e.id, e.employeeId, COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName,' ',e.lastName)) AS name,
              d.name AS department,
              SUM(CASE WHEN lar.type = 'late' THEN lar.deduction_value ELSE 0 END) AS totalLateMins,
              SUM(CASE WHEN lar.type = 'late' THEN lar.amount ELSE 0 END) AS totalLateAmount,
              SUM(CASE WHEN lar.type = 'absent' THEN lar.deduction_value ELSE 0 END) AS totalAbsents,
              SUM(CASE WHEN lar.type = 'absent' THEN lar.amount ELSE 0 END) AS totalAbsentAmount,
              CASE 
                WHEN COUNT(lar.id) = 0 THEN 'pending'
                WHEN MIN(lar.status) = MAX(lar.status) THEN MIN(lar.status)
                ELSE 'mixed'
              END AS status
       FROM employees e
       JOIN late_absent_records lar ON lar.employee_id = e.id
       LEFT JOIN departments d ON d.id = e.departmentId
       WHERE lar.date BETWEEN ? AND ?
         AND (? IS NULL OR lar.type = ?)
         AND (e.status = 'active' OR e.deactivation_date >= ?)`;
    let params = [startDate, endDate, type || null, type || null, startDate];
    ({ query, params } = appendEmployeeBranchScope(req, req.deductionType, query, params));
    query += " GROUP BY e.id, e.employeeId, e.firstName, e.lastName, d.name";
    const [rows] = await pool.query(query, params);

    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load overview" });
  }
});

router.get("/employees", requireDeductionPermission("view"), async (req, res) => {
  try {
    let query = `
      SELECT e.id, e.employeeId, e.status, d.name AS department,
             COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.title, ' ', e.firstName, ' ', e.lastName)) AS name
      FROM employees e
      LEFT JOIN departments d ON d.id = e.departmentId
      WHERE e.status = 'active'
    `;
    let params = [];
    ({ query, params } = appendEmployeeBranchScope(req, req.deductionType, query, params));
    query += " ORDER BY e.employeeId ASC";
    const [employees] = await pool.query(query, params);
    res.json(employees);
  } catch (err) {
    console.error("GET /lateabsent/employees error:", err);
    res.status(500).json({ error: "Failed to fetch late/absent employees" });
  }
});

router.get("/employee/:employeeId", requireDeductionPermission("view"), async (req, res) => {
  const { employeeId } = req.params;
  const { month, year, dateFrom, dateTo, type } = req.query;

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
    if (!await canAccessEmployeeBranch(pool, req, req.deductionType, employeeId)) {
      return res.status(403).json({ error: "This employee is outside your Late & Absent branch access" });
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
      `SELECT id, date, shift_id, type, deduction_value, rate, amount, status, created_by, updated_by
       FROM late_absent_records
       WHERE employee_id = ?
      AND date BETWEEN ? AND ?
      AND (? IS NULL OR type = ?)
        ORDER BY date ASC`,
      [employeeId, startDate, endDate, type || null, type || null]
    );

    const log = saved.map((r) => ({
      id: r.id,
      date: toLocalDateString(r.date),
      shift_id: r.shift_id,
      type: r.type,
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

router.post("/approve/:employeeId", requireDeductionPermission("approve"), async (req, res) => {
  const { employeeId } = req.params;
  const { month, year, dateFrom, dateTo, type } = req.body;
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
    if (!await canAccessEmployeeBranch(pool, req, req.deductionType, employeeId)) return res.status(403).json({ error: "Employee is outside your branch access" });
    await pool.query(
      "UPDATE late_absent_records SET status='approved', updated_by=?, updated_at=CURRENT_TIMESTAMP WHERE employee_id = ? AND date BETWEEN ? AND (? IS NULL OR type = ?)",
      [userId, employeeId, startDate, endDate, type || null, type || null]
    );
    res.json({ message: "Approved successfully" });
  } catch (err) {
    console.error("approve error:", err);
    res.status(500).json({ error: "Failed to approve" });
  }
});

router.post("/reject/:employeeId", requireDeductionPermission("approve"), async (req, res) => {
  const { employeeId } = req.params;
  const { month, year, dateFrom, dateTo, type } = req.body;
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
    if (!await canAccessEmployeeBranch(pool, req, req.deductionType, employeeId)) return res.status(403).json({ error: "Employee is outside your branch access" });
    await pool.query(
      "UPDATE late_absent_records SET status='rejected', updated_by=?, updated_at=CURRENT_TIMESTAMP WHERE employee_id = ? AND date BETWEEN ? AND (? IS NULL OR type = ?)",
      [userId, employeeId, startDate, endDate, type || null, type || null]
    );
    res.json({ message: "Rejected successfully" });
  } catch (err) {
    console.error("reject error:", err);
    res.status(500).json({ error: "Failed to reject" });
  }
});

router.post("/approve-record/:recordId", requireDeductionPermission("approve"), async (req, res) => {
  const { recordId } = req.params;
  const userId = req.user?.id;
  try {
    await pool.query(
      "UPDATE late_absent_records SET status='approved', updated_by=?, updated_at=CURRENT_TIMESTAMP WHERE id = ?",
      [userId, recordId]
    );
    res.json({ message: "Record approved successfully" });
  } catch (err) {
    console.error("approve record error:", err);
    res.status(500).json({ error: "Failed to approve record" });
  }
});

router.post("/reject-record/:recordId", requireDeductionPermission("approve"), async (req, res) => {
  const { recordId } = req.params;
  const userId = req.user?.id;
  try {
    await pool.query(
      "UPDATE late_absent_records SET status='rejected', updated_by=?, updated_at=CURRENT_TIMESTAMP WHERE id = ?",
      [userId, recordId]
    );
    res.json({ message: "Record rejected successfully" });
  } catch (err) {
    console.error("reject record error:", err);
    res.status(500).json({ error: "Failed to reject record" });
  }
});

// Manual entries are intentionally separate from attendance-generated records.
router.get("/manual", requireDeductionPermission("view"), async (req, res) => {
  const { month, year, dateFrom, dateTo, type } = req.query;
  if (!type || !["late", "absent"].includes(type)) {
    return res.status(400).json({ error: "type must be late or absent" });
  }

  try {
    let startDate = dateFrom;
    let endDate = dateTo;
    if (!startDate || !endDate) {
      if (!month || !year) return res.status(400).json({ error: "month & year required" });
      const period = await getSalaryPeriodDates(month, year);
      startDate = period.startDate;
      endDate = period.endDate;
    }

    let query = `SELECT lar.id, lar.date, lar.deduction_value, lar.rate, lar.amount, lar.status,
              e.employeeId, COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employeeName,
              d.name AS department
       FROM late_absent_records lar
       JOIN employees e ON e.id = lar.employee_id
       LEFT JOIN departments d ON d.id = e.departmentId
       WHERE lar.is_manual = 1 AND lar.type = ? AND lar.date BETWEEN ? AND ?`;
    let params = [type, startDate, endDate];
    ({ query, params } = appendEmployeeBranchScope(req, req.deductionType, query, params));
    query += " ORDER BY lar.date DESC, employeeName ASC";
    const [rows] = await pool.query(query, params);
    res.json(rows.map((row) => ({ ...row, date: toLocalDateString(row.date) })));
  } catch (err) {
    console.error("manual entries error:", err);
    res.status(500).json({ error: "Failed to load manual entries" });
  }
});

router.post("/manual", requireDeductionPermission("create"), async (req, res) => {
  const { employeeId, date, type, value } = req.body;
  const userId = req.user?.id;
  if (!employeeId || !date || !["late", "absent"].includes(type) || Number(value) <= 0) {
    return res.status(400).json({ error: "employee, date, type, and a positive value are required" });
  }

  try {
    if (!await canAccessEmployeeBranch(pool, req, req.deductionType, employeeId)) {
      return res.status(403).json({ error: "This employee is outside your Late & Absent branch access" });
    }
    const dateStr = toLocalDateString(new Date(date));
    const [salaryRows] = await pool.query(
      `SELECT bs.salary_type, bs.basic_salary, bs.daily_rate, bs.shift_rate, bs.base_amount
       FROM basic_salaries bs
       JOIN employees e ON bs.employee_id = e.employeeId
       WHERE e.id = ? AND bs.effective_from <= ?
       ORDER BY bs.id DESC LIMIT 1`,
      [employeeId, dateStr]
    );
    const salary = salaryRows[0];
    if (!salary || salary.salary_type === "Hybrid") {
      return res.status(400).json({ error: "No eligible salary configuration found for this employee." });
    }
    if (type === "absent" && salary.salary_type !== "Monthly") {
      return res.status(400).json({ error: "Absent deductions apply only to Monthly salary employees." });
    }

    const settings = await getCompanySettings();
    const period = getSalaryPeriodForDate(dateStr, settings.salary_start_day, settings.salary_end_day);
    const monthYear = `${period.year}-${String(period.month).padStart(2, "0")}-01`;
    const basics = await getAdditionalBasicsForEmployee(employeeId, monthYear, pool);
    let rate = 0;
    let amount = 0;
    if (type === "late") {
      if (settings.late_calculation_type === "rate") {
        if (salary.salary_type === "Monthly") rate = ((Number(salary.base_amount) || Number(salary.basic_salary)) + (Number(basics.late_allowance) || 0)) / 240;
        if (salary.salary_type === "Daily") rate = Number(salary.daily_rate) / 8;
        if (salary.salary_type === "Shift") rate = Number(salary.shift_rate) / 8;
        amount = rate * (Number(value) / 60);
      } else {
        amount = calculateLateAmount(value, await getLateTiers());
      }
    } else {
      const absentRates = await getAbsentRate();
      rate = calculateNoPayAbsentAmount(salary, getDayType(dateStr), absentRates, settings.nopay_calculation_type, Number(basics.absent_allowance) || 0);
      amount = rate * Number(value);
    }

    const [result] = await pool.query(
      `INSERT INTO late_absent_records
        (employee_id, date, shift_id, month_year, type, deduction_value, rate, amount, status, created_by, updated_by, is_manual)
       VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 'approved', ?, ?, 1)`,
      [employeeId, dateStr, monthYear, type, Number(value), rate, amount, userId, userId]
    );
    res.status(201).json({ id: result.insertId, amount, rate, message: "Manual entry created" });
  } catch (err) {
    console.error("create manual entry error:", err);
    res.status(500).json({ error: "Failed to create manual entry" });
  }
});

router.put("/update/:employeeId", requireDeductionPermission("edit"), async (req, res) => {
  const { date, type, value, shift_id } = req.body;
  const { employeeId } = req.params;
  const userId = req.user?.id;
  if (!date || !type) return res.status(400).json({ error: "date & type required" });

  try {
    if (!await canAccessEmployeeBranch(pool, req, req.deductionType, employeeId)) return res.status(403).json({ error: "Employee is outside your branch access" });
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
    const tiers = await getLateTiers();

    let amount = 0, rate = 0;
    const dateStr = toLocalDateString(new Date(date));
    
    // Resolve additional basic allowances for this employee and date
    const period = getSalaryPeriodForDate(dateStr, settings.salary_start_day, settings.salary_end_day);
    const monthYearStr = `${period.year}-${String(period.month).padStart(2, '0')}-01`;
    const basics = await getAdditionalBasicsForEmployee(employeeId, monthYearStr, pool);
    const lateAllowance = Number(basics.late_allowance) || 0;
    const absentAllowance = Number(basics.absent_allowance) || 0;

    if (type === "late") {
      if (settings.late_calculation_type === 'rate') {
        switch (emp.salary_type) {
          case 'Monthly':
            rate = ((Number(emp.base_amount) || Number(emp.basic_salary)) + lateAllowance) / 240;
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
        amount = calculateLateAmount(value, tiers);
      }
    } else if (type === "absent") {
      // Only apply absent amount deduction for Monthly salary type
      if (emp.salary_type !== 'Monthly') {
        return res.status(400).json({ error: "Absent deduction not applicable for this salary type. Only Monthly salary employees can have absent deductions." });
      }

      const dayType = getDayType(toLocalDateString(new Date(date)));
      const absentRates = await getAbsentRate();
      // Respect the nopay_calculation_type setting.
      // `value` here is treated as the day factor sent from the client
      // (1 for full day, 0.5 for half day) when doing a manual edit.
      rate = calculateNoPayAbsentAmount(emp, dayType, absentRates, settings.nopay_calculation_type, absentAllowance);
      amount = rate;
    }

    await pool.query(
      `UPDATE late_absent_records
       SET deduction_value =?, amount =?, rate =?, status = 'pending', is_manual = 1, updated_by =?, updated_at = CURRENT_TIMESTAMP
       WHERE employee_id =? AND date =? AND type =? AND (shift_id =? OR shift_id IS NULL)`,
      [value, amount, rate, userId, employeeId, dateStr, type, shift_id || null]
    );

    res.json({ message: "Updated successfully", amount, rate });
  } catch (err) {
    console.error("update record error:", err);
    res.status(500).json({ error: "Failed to update" });
  }
});

router.delete("/:id", requireDeductionPermission("delete"), async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query(`DELETE FROM late_absent_records WHERE id =? `, [id]);
    res.json({ message: "Deleted successfully" });
  } catch (err) {
    console.error("delete record error:", err);
    res.status(500).json({ error: "Failed to delete" });
  }
});

router.get("/reports", requireDeductionPermission("view"), async (req, res) => {
  const { month, year, dateFrom, dateTo, type } = req.query;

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
    let query = `SELECT lar.type, SUM(lar.deduction_value) AS totalValue, COUNT(DISTINCT lar.employee_id) AS employeesInvolved, SUM(lar.amount) AS totalAmount
       FROM late_absent_records lar JOIN employees e ON e.id = lar.employee_id WHERE lar.date BETWEEN ? AND ? AND lar.type = ?`;
    let params = [startDate, endDate, type];
    ({ query, params } = appendEmployeeBranchScope(req, req.deductionType, query, params));
    const [rows] = await pool.query(query + " GROUP BY lar.type", params);
    res.json(rows);
  } catch (err) {
    console.error("reports error:", err);
    res.status(500).json({ error: "Failed to fetch reports" });
  }
});

router.get("/reports/details", requireDeductionPermission("view"), async (req, res) => {
  const { month, year, type, dateFrom, dateTo } = req.query;

  let startDate, endDate;
  if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
  } else {
    if (!month || !year || !type) return res.status(400).json({ error: "month, year & type required" });
    const salaryPeriod = await getSalaryPeriodDates(month, year);
    startDate = salaryPeriod.startDate;
    endDate = salaryPeriod.endDate;
  }

  try {
    let query = `SELECT lar.*, COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employeeName, e.employeeId, e.branchId AS branch_id, e.departmentId AS department_id, b.name AS branch_name, d.name AS department
       FROM late_absent_records lar
       JOIN employees e ON lar.employee_id = e.id
       LEFT JOIN branches b ON e.branchId = b.id
       LEFT JOIN departments d ON e.departmentId = d.id
       WHERE lar.type = ? AND lar.date BETWEEN ? AND ?`;
    let params = [type, startDate, endDate];
    ({ query, params } = appendEmployeeBranchScope(req, req.deductionType, query, params));
    const [rows] = await pool.query(query + " ORDER BY lar.date ASC", params);

    const normalized = rows.map((r) => ({ ...r, date: toLocalDateString(r.date) }));
    res.json(normalized);
  } catch (err) {
    console.error("reports details error:", err);
    res.status(500).json({ error: "Failed to fetch details" });
  }
});

// Get late/absent records by salary period dates
router.get("/period/list", requireDeductionPermission("view"), async (req, res) => {
  const { dateFrom, dateTo, type, employeeId } = req.query;

  if (!dateFrom || !dateTo) {
    return res.status(400).json({ error: "dateFrom and dateTo are required" });
  }

  try {
    let query = `
    SELECT
    lar.id,
      lar.employee_id,
      e.employeeId,
      COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS empoyeeName,
        d.name AS department,
          lar.type,
          lar.date,
          lar.is_approved,
          lar.reason,
          lar.created_at
      FROM late_absent_records lar
      LEFT JOIN employees e ON lar.employee_id = e.id
      LEFT JOIN departments d ON e.departmentId = d.id
      WHERE DATE(CONVERT_TZ(lar.date, '+00:00', '+05:30')) BETWEEN ? AND ?
      `;
    let params = [dateFrom, dateTo];

    if (type) {
      query += " AND lar.type = ?";
      params.push(type);
    }

    if (employeeId) {
      query += " AND lar.employee_id = ?";
      params.push(employeeId);
    }

    ({ query, params } = appendEmployeeBranchScope(req, req.deductionType, query, params));
    query += " ORDER BY lar.date DESC";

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
