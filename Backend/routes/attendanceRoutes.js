const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const dateFnsTz = require("date-fns-tz");
const { parseISO, differenceInMinutes, addDays } = require("date-fns");
const { fromZonedTime, formatInTimeZone } = dateFnsTz;
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const ensureAttendanceBreakColumns = require("../migrations/ensureAttendanceBreakColumns");
const { appendEmployeeBranchScope, canAccessEmployeeBranch, allowedBranchIds } = require("../utils/branchFeatureScope");
const { isMonthLocked } = require("../utils/checkPayrolllock");

async function protectManualAutoCheckoutEdit(connection, attendanceId) {
  await connection.query("UPDATE attendance a JOIN auto_checkout_audit x ON x.attendance_id = a.id AND x.is_active = 1 SET a.source_type = 'manual' WHERE a.id = ?", [attendanceId]);
  await connection.query("UPDATE auto_checkout_audit SET is_active = 0, resolved_at = NOW() WHERE attendance_id = ? AND is_active = 1", [attendanceId]);
}

const timeZone = "Asia/Colombo";
const {
  updateSummaryForEmployee,
  refreshAllSummaries,
  updateDayTypeSummaryForEmployee,
  refreshAllDayTypeSummaries,
} = require("../utils/attendanceSummaryHelper");
const { getSalaryPeriodForDate } = require("../utils/salaryCycleHelper");
const { isDateInEmploymentPeriod } = require("../utils/employmentPeriods");

const {
  getEmployeeShiftForDate,
  getNextShiftSequence,
  minutesToTime,
  convertSriLankaStrToUTC,
  formatSriLankaDate,
  isHoliday,
  getDayOfWeek,
  computeMetrics,
} = require("../services/attendance/attendanceLegacyHelper.service");

// A user-wise account with no Attendance branch selection must not be able to
// access any attendance endpoint (including individual-record routes that do
// not build an employee list query). Superadmins and role-wise mode remain
// unrestricted because allowedBranchIds returns null for them.
router.use(authMiddleware, (req, res, next) => {
  const branchIds = allowedBranchIds(req, "attendance");
  if (branchIds !== null && !branchIds.length) {
    return res.status(403).json({
      code: "ATTENDANCE_BRANCH_ACCESS_REQUIRED",
      message: "No branch access has been assigned for Attendance Management",
    });
  }
  next();
});

router.get("/fingerprint-punches/:employeeId/:date", requirePermission("attendance", "view"), async (req, res) => {
  const { employeeId, date } = req.params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: "Invalid date." });
  try {
    if (!await canAccessEmployeeBranch(pool, req, "attendance", employeeId)) return res.status(403).json({ error: "Employee is outside your permitted branches." });
    const [rows] = await pool.query(
      `SELECT DATE_FORMAT(arl.log_time, '%H:%i') AS time
       FROM attendance_raw_logs arl JOIN employees e ON e.card_id = arl.card_id
       WHERE e.id = ? AND arl.log_time >= ? AND arl.log_time < DATE_ADD(?, INTERVAL 1 DAY)
       ORDER BY arl.log_time, arl.id`, [employeeId, date, date],
    );
    let savedBreaks = null;
    if (req.query.attendanceId && /^\d+$/.test(req.query.attendanceId)) {
      await ensureAttendanceBreakColumns();
      const [attendance] = await pool.query("SELECT TIME_FORMAT(break_in, '%H:%i') AS break_in, TIME_FORMAT(break_out, '%H:%i') AS break_out, source_type FROM attendance WHERE id = ? AND employee_id = ?", [req.query.attendanceId, employeeId]);
      savedBreaks = attendance[0] || null;
    }
    res.json({ data: rows.map(row => row.time), savedBreaks });
  } catch (err) {
    res.status(500).json({ error: "Failed to load fingerprint punches." });
  }
});

async function saveAttendanceBreaks(connection, id, body, company) {
  if (!Object.prototype.hasOwnProperty.call(body, "break_in") || !Number(company.allow_multiple_fingerprint_punches)) return;
  const valid = value => !value || /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (!valid(body.break_in) || !valid(body.break_out)) throw new Error("Invalid break time.");
  await connection.query("UPDATE attendance SET break_in = ?, break_out = ?, source_type = 'manual' WHERE id = ?", [body.break_in || null, body.break_out || null, id]);
}

async function selectAttendanceById(connection, id) {
  const [rows] = await connection.query(
    `
    SELECT 
      a.*, 
      e.employeeId as emp_id,
      CONCAT(e.firstName, ' ', e.lastName) as name, 
      d.name as department,
      CONVERT_TZ(a.clock_in, 'UTC', 'Asia/Colombo') as clock_in,
      CONVERT_TZ(a.clock_out, 'UTC', 'Asia/Colombo') as clock_out
    FROM attendance a
    JOIN employees e ON a.employee_id = e.id
    LEFT JOIN departments d ON e.departmentId = d.id
    WHERE a.id = ?
  `,
    [id],
  );
  const row = rows[0];
  if (row) {
    row.clock_in = formatSriLankaDate(row.clock_in);
    row.clock_out = formatSriLankaDate(row.clock_out);
    row.employee_id = String(row.employee_id);
  }
  return row || null;
}
async function selectAttendanceByEmployeeDate(
  connection,
  employee_id,
  date,
  shift_id = null,
) {
  let query = `
    SELECT 
      a.*, 
      e.employeeId as emp_id,
      CONCAT(e.firstName, ' ', e.lastName) as name, 
      d.name as department,
      CONVERT_TZ(a.clock_in, 'UTC', 'Asia/Colombo') as clock_in,
      CONVERT_TZ(a.clock_out, 'UTC', 'Asia/Colombo') as clock_out
    FROM attendance a
    JOIN employees e ON a.employee_id = e.id
    LEFT JOIN departments d ON e.departmentId = d.id
    WHERE a.employee_id = ? AND a.date = ?
  `;
  const params = [employee_id, date];

  if (shift_id) {
    query += " AND a.shift_id = ?";
    params.push(shift_id);
  }

  const [rows] = await connection.query(query, params);
  const row = rows[0];
  if (row) {
    row.clock_in = formatSriLankaDate(row.clock_in);
    row.clock_out = formatSriLankaDate(row.clock_out);
    row.employee_id = String(row.employee_id);
  }
  return row || null;
}
router.get(
  "/",
  authMiddleware,
  requirePermission("attendance", "view"),
  async (req, res) => {
    let connection;
    try {
      connection = await pool.getConnection();
      const { employee, status, dateFrom, dateTo, filterType } = req.query;

      let query = "";
      let params = [];

      if (filterType === "weekly") {
        query = `
        SELECT 
          DATE_FORMAT(DATE_SUB(a.date, INTERVAL DAYOFWEEK(a.date) - 1 DAY), '%Y-%m-%d') as week_start,
          a.employee_id,
          e.employeeId as emp_id,
          CONCAT(e.firstName, ' ', e.lastName) as name,
          d.name as department,
          SEC_TO_TIME(SUM(TIME_TO_SEC(a.work_hours))) as work_hours,
          SEC_TO_TIME(SUM(TIME_TO_SEC(a.overtime_hours))) as overtime_hours,
          SUM(a.late_minutes) as late_minutes,
          SUM(a.early_leave_minutes) as early_leave_minutes
        FROM attendance a
        JOIN employees e ON a.employee_id = e.id
        LEFT JOIN departments d ON e.departmentId = d.id
        WHERE (e.deactivation_date IS NULL OR a.date <= e.deactivation_date)
      `;
        if (employee && employee !== "all") {
          query += " AND a.employee_id = ?";
          params.push(employee);
        }
        if (dateFrom) {
          query += " AND a.date >= ?";
          params.push(dateFrom);
        }
        if (dateTo) {
          query += " AND a.date <= ?";
          params.push(dateTo);
        }
        query +=
          " GROUP BY week_start, a.employee_id, e.firstName, e.lastName, d.name";
      } else if (filterType === "monthly") {
        query = `
        SELECT 
          a.month_year as month_start,
          a.employee_id,
          e.employeeId as emp_id,
          CONCAT(e.firstName, ' ', e.lastName) as name,
          d.name as department,
          SEC_TO_TIME(SUM(TIME_TO_SEC(a.work_hours))) as work_hours,
          SEC_TO_TIME(SUM(TIME_TO_SEC(a.overtime_hours))) as overtime_hours,
          SUM(a.late_minutes) as late_minutes,
          SUM(a.early_leave_minutes) as early_leave_minutes
        FROM attendance a
        JOIN employees e ON a.employee_id = e.id
        LEFT JOIN departments d ON e.departmentId = d.id
        WHERE (e.deactivation_date IS NULL OR a.date <= e.deactivation_date)
      `;
        if (employee && employee !== "all") {
          query += " AND a.employee_id = ?";
          params.push(employee);
        }
        if (dateFrom) {
          query += " AND a.date >= ?";
          params.push(dateFrom);
        }
        if (dateTo) {
          query += " AND a.date <= ?";
          params.push(dateTo);
        }
        query +=
          " GROUP BY a.month_year, a.employee_id, e.firstName, e.lastName, d.name";
      } else {
        query = `
        SELECT a.*, 

          EXISTS(SELECT 1 FROM auto_checkout_audit aca WHERE aca.attendance_id = a.id AND aca.is_active = 1 AND aca.scheduled_out = a.clock_out) AS is_auto_checkout,
          (SELECT COUNT(*) FROM attendance_raw_logs arl
           WHERE arl.card_id = e.card_id AND arl.log_time >= a.date
             AND arl.log_time < DATE_ADD(a.date, INTERVAL 1 DAY)) AS fingerprint_punch_count,
          CASE WHEN a.source_type = 'manual' THEN a.break_in ELSE
            (SELECT TIME(DATE_ADD(s1.session_out, INTERVAL 330 MINUTE)) FROM attendance_sessions s1
             WHERE s1.attendance_id = a.id AND s1.source_type = 'biometric'
               AND EXISTS (SELECT 1 FROM attendance_sessions s2 WHERE s2.attendance_id = a.id AND s2.source_type = 'biometric' AND s2.session_in > s1.session_in)
             ORDER BY s1.session_in LIMIT 1) END AS break_in,
          CASE WHEN a.source_type = 'manual' THEN a.break_out ELSE
            (SELECT TIME(DATE_ADD(s2.session_in, INTERVAL 330 MINUTE)) FROM attendance_sessions s2
             WHERE s2.attendance_id = a.id AND s2.source_type = 'biometric'
             ORDER BY s2.session_in LIMIT 1 OFFSET 1) END AS break_out,

          e.employeeId as emp_id,
          CONCAT(e.firstName, ' ', e.lastName) as name, 
          d.name as department,
          s.name as shift_name,
          CONVERT_TZ(a.clock_in, 'UTC', 'Asia/Colombo') as check_in,
          CONVERT_TZ(a.clock_out, 'UTC', 'Asia/Colombo') as check_out
        FROM attendance a
        JOIN employees e ON a.employee_id = e.id
        LEFT JOIN departments d ON e.departmentId = d.id
        LEFT JOIN shifts s ON a.shift_id = s.id
        WHERE (e.deactivation_date IS NULL OR a.date <= e.deactivation_date)`;
        if (employee && employee !== "all") {
          query += " AND a.employee_id = ?";
          params.push(employee);
        }
        if (status && status !== "all") {
          if (status === "Absent") {
            query +=
              " AND a.is_absent = 1 AND NOT EXISTS(SELECT 1 FROM leaves l WHERE l.employee_id = a.employee_id AND l.status = 'approved' AND a.date >= l.start_date AND a.date <= l.end_date)";
          } else if (status === "Leave") {
            query +=
              " AND EXISTS(SELECT 1 FROM leaves l WHERE l.employee_id = a.employee_id AND l.status = 'approved' AND a.date >= l.start_date AND a.date <= l.end_date)";
          } else if (status === "Late") {
            query +=
              " AND a.late_minutes > 0 AND a.is_absent = 0 AND NOT EXISTS(SELECT 1 FROM leaves l WHERE l.employee_id = a.employee_id AND l.status = 'approved' AND a.date >= l.start_date AND a.date <= l.end_date)";
          } else if (status === "Present") {
            query +=
              " AND a.late_minutes = 0 AND a.is_absent = 0 AND NOT EXISTS(SELECT 1 FROM leaves l WHERE l.employee_id = a.employee_id AND l.status = 'approved' AND a.date >= l.start_date AND a.date <= l.end_date)";
          } else if (status === "Half Day") {
            query += " AND a.work_hours < ? AND a.is_absent = 0";
            params.push("04:00:00");
          }
        }
        if (dateFrom) {
          query += " AND a.date >= ?";
          params.push(dateFrom);
        }
        if (dateTo) {
          query += " AND a.date <= ?";
          params.push(dateTo);
        }
      }

      ({ query, params } = appendEmployeeBranchScope(req, "attendance", query, params));
      query +=
        " ORDER BY " +
        (filterType === "weekly"
          ? "week_start"
          : filterType === "monthly"
            ? "month_start"
            : "a.date") +
        " DESC, e.firstName";

      const [rows] = await connection.query(query, params);

      const isDailyMode = !filterType || filterType === "daily" || filterType === "";

      const toDateString = (val) => {
        if (val instanceof Date) {
          return `${val.getFullYear()}-${String(val.getMonth() + 1).padStart(2, "0")}-${String(val.getDate()).padStart(2, "0")}`;
        }
        if (typeof val === "string" && val.includes("T")) {
          return val.split("T")[0];
        }
        return val;
      };

      const punchCountMap = new Map();
      const sessionBreaksMap = new Map();
      const leaveByEmpDate = new Map();
      let leaveRows = [];

      if (isDailyMode) {
        // 1. Batch-fetch biometric break_in / break_out from attendance_sessions
        const nonManualIds = [];
        const cardIdSet = new Set();
        let minRowDate = null;
        let maxRowDate = null;

        for (const row of rows) {
          const dStr = toDateString(row.date);
          if (dStr) {
            if (!minRowDate || dStr < minRowDate) minRowDate = dStr;
            if (!maxRowDate || dStr > maxRowDate) maxRowDate = dStr;
          }
          if (row.source_type !== "manual" && row.id != null) {
            nonManualIds.push(row.id);
          }
          if (row._card_id) {
            cardIdSet.add(row._card_id);
          }
        }

        const CHUNK_SIZE = 1000;
        if (nonManualIds.length > 0) {
          const sessionsByAttendance = new Map();
          for (let i = 0; i < nonManualIds.length; i += CHUNK_SIZE) {
            const chunk = nonManualIds.slice(i, i + CHUNK_SIZE);
            const [sessionRows] = await connection.query(
              `SELECT attendance_id,
                      session_in,
                      TIME(DATE_ADD(session_in, INTERVAL 330 MINUTE)) AS session_in_time,
                      TIME(DATE_ADD(session_out, INTERVAL 330 MINUTE)) AS session_out_time
               FROM attendance_sessions
               WHERE attendance_id IN (?) AND source_type = 'biometric'
               ORDER BY attendance_id, session_in ASC`,
              [chunk],
            );
            for (const sRow of sessionRows) {
              if (!sessionsByAttendance.has(sRow.attendance_id)) {
                sessionsByAttendance.set(sRow.attendance_id, []);
              }
              sessionsByAttendance.get(sRow.attendance_id).push(sRow);
            }
          }
          for (const [attId, sessions] of sessionsByAttendance.entries()) {
            const first = sessions[0];
            const second = sessions.length >= 2 ? sessions[1] : null;
            const last = sessions[sessions.length - 1];
            const hasStrictlyLater =
              first && last && new Date(last.session_in) > new Date(first.session_in);
            sessionBreaksMap.set(attId, {
              break_in: hasStrictlyLater ? first.session_out_time : null,
              break_out: second ? second.session_in_time : null,
            });
          }
        }

        // 2. Batch-fetch fingerprint punch counts from attendance_raw_logs
        const cardIds = Array.from(cardIdSet);
        if (cardIds.length > 0 && minRowDate && maxRowDate) {
          for (let i = 0; i < cardIds.length; i += CHUNK_SIZE) {
            const chunk = cardIds.slice(i, i + CHUNK_SIZE);
            const [punchRows] = await connection.query(
              `SELECT card_id,
                      DATE_FORMAT(log_time, '%Y-%m-%d') AS log_date,
                      COUNT(*) AS punch_count
               FROM attendance_raw_logs
               WHERE card_id IN (?)
                 AND log_time >= ?
                 AND log_time < DATE_ADD(?, INTERVAL 1 DAY)
               GROUP BY card_id, DATE(log_time)`,
              [chunk, minRowDate, maxRowDate],
            );
            for (const pRow of punchRows) {
              punchCountMap.set(`${pRow.card_id}_${pRow.log_date}`, Number(pRow.punch_count) || 0);
            }
          }
        }

        // 3. Single batch query for approved leaves (scoped to dateFrom/dateTo when provided)
        let leaveQuery = `
        SELECT l.*, e.employeeId as emp_id, e.firstName, e.lastName, d.name as department
        FROM leaves l
        JOIN employees e ON l.employee_id = e.id
        LEFT JOIN departments d ON e.departmentId = d.id
        WHERE l.status = 'approved'
      `;
        let leaveParams = [];
        if (employee && employee !== "all") {
          leaveQuery += " AND l.employee_id = ?";
          leaveParams.push(employee);
        }
        if (dateFrom) {
          leaveQuery += " AND l.end_date >= ?";
          leaveParams.push(dateFrom);
        }
        if (dateTo) {
          leaveQuery += " AND l.start_date <= ?";
          leaveParams.push(dateTo);
        }
        ({ query: leaveQuery, params: leaveParams } = appendEmployeeBranchScope(req, "attendance", leaveQuery, leaveParams));
        const [fetchedLeaves] = await connection.query(leaveQuery, leaveParams);
        leaveRows = fetchedLeaves;

        for (const l of leaveRows) {
          const currentDate = new Date(l.start_date);
          const endDate = new Date(l.end_date);
          while (currentDate <= endDate) {
            const dateStr = toDateString(currentDate);
            if ((!dateFrom || dateStr >= dateFrom) && (!dateTo || dateStr <= dateTo)) {
              const key = `${l.employee_id}_${dateStr}`;
              if (!leaveByEmpDate.has(key)) {
                leaveByEmpDate.set(key, l.day_type || null);
              }
            }
            currentDate.setDate(currentDate.getDate() + 1);
          }
        }
      }

      const formattedRows = rows.map((row) => {
        const dateString = toDateString(row.date);
        const empDateKey = `${row.employee_id}_${dateString}`;
        const isLeave = isDailyMode && leaveByEmpDate.has(empDateKey) ? 1 : 0;
        const leaveDayType = isLeave ? leaveByEmpDate.get(empDateKey) : null;

        let breakIn = row.break_in;
        let breakOut = row.break_out;
        if (isDailyMode && row.source_type !== "manual") {
          const bioBreaks = sessionBreaksMap.get(row.id);
          breakIn = bioBreaks ? bioBreaks.break_in : null;
          breakOut = bioBreaks ? bioBreaks.break_out : null;
        }

        const fingerprintPunchCount =
          isDailyMode && row._card_id
            ? punchCountMap.get(`${row._card_id}_${dateString}`) || 0
            : 0;

        const { _card_id, ...cleanRow } = row;

        return {
          ...cleanRow,
          fingerprint_punch_count: fingerprintPunchCount,
          break_in: breakIn,
          break_out: breakOut,
          is_leave: isLeave,
          employee_id: String(row.employee_id),
          overtime: row.overtime_hours,
          lateMinutes: row.late_minutes || 0,
          earlyLeaveMinutes: row.early_leave_minutes || 0,
          work_hours: row.work_hours || "00:00:00",
          status:
            filterType === "weekly"
              ? "Weekly Summary"
              : filterType === "monthly"
                ? "Monthly Summary"
                : isLeave &&
                    leaveDayType &&
                    leaveDayType !== "full"
                  ? "Half Day"
                  : isLeave
                    ? "Absent"
                    : row.is_absent
                      ? "Absent"
                      : row.late_minutes > 0 && row.early_leave_minutes > 0
                        ? "Both"
                        : row.late_minutes > 0
                          ? "Late"
                          : row.early_leave_minutes > 0
                            ? "Early Out"
                            : "Present",
          is_absent: isLeave ? 1 : row.is_absent,
          leave_day_type: leaveDayType,
          date:
            filterType === "weekly"
              ? row.week_start
              : filterType === "monthly"
                ? row.month_start
                : dateString,
          clock_in: formatSriLankaDate(row.clock_in),
          clock_out: formatSriLankaDate(row.clock_out),
        };
      });

      if (isDailyMode) {
        const existingSet = new Set(
          formattedRows.map((r) => `${r.employee_id}_${r.date}`),
        );

        leaveRows.forEach((l) => {
          let currentDate = new Date(l.start_date);
          const endDate = new Date(l.end_date);

          while (currentDate <= endDate) {
            const dateStr = toDateString(currentDate);
            const key = `${l.employee_id}_${dateStr}`;

            let skip = false;
            if (dateFrom && dateStr < dateFrom) skip = true;
            if (dateTo && dateStr > dateTo) skip = true;

            if (!skip && !existingSet.has(key)) {
              if (!status || status === "all" || status === "Leave") {
                formattedRows.push({
                  id: "leave_" + l.id + "_" + dateStr,
                  employee_id: String(l.employee_id),
                  emp_id: l.emp_id,
                  name: `${l.firstName} ${l.lastName}`,
                  department: l.department,
                  date: dateStr,
                  work_hours: "00:00:00",
                  overtime: "0",
                  lateMinutes: 0,
                  earlyLeaveMinutes: 0,
                  status:
                    l.day_type && l.day_type !== "full" ? "Half Day" : "Absent",
                  is_absent: 1,
                  is_leave: 1,
                  leave_day_type: l.day_type || null,
                  clock_in: null,
                  clock_out: null,
                  shift_name: null,
                  shift_id: null,
                });
              }
            }
            currentDate.setDate(currentDate.getDate() + 1);
          }
        });

        formattedRows.sort((a, b) => {
          if (a.date !== b.date) return b.date.localeCompare(a.date);
          return a.name.localeCompare(b.name);
        });
      }

      res.json(formattedRows);
    } catch (err) {
      console.error("Failed to fetch attendance records:", err);
      res.status(500).json({ error: "Failed to fetch attendance records" });
    } finally {
      if (connection) connection.release();
    }
  },
);

// The calendar's employee rows must follow Attendance branch access rather
// than the broader Employee Management scope.
router.get(
  "/employees",
  authMiddleware,
  requirePermission("attendance", "view"),
  async (req, res) => {
    try {
      let query = `
        SELECT
          e.id,
          COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.title, ' ', e.firstName, ' ', e.lastName)) AS name,
          e.employeeId,
          e.status,
          e.deactivation_date,
          e.branchId,
          d.name AS department
        FROM employees e
        LEFT JOIN departments d ON e.departmentId = d.id
        WHERE e.status = 'active'
      `;
      let params = [];
      ({ query, params } = appendEmployeeBranchScope(req, "attendance", query, params));
      query += " ORDER BY e.firstName, e.lastName";
      const [employees] = await pool.query(query, params);
      res.json(employees);
    } catch (err) {
      res.status(500).json({ error: err.message || "Failed to fetch attendance employees" });
    }
  },
);

// GET attendance by ID
router.get(
  "/:id",
  authMiddleware,
  requirePermission("attendance", "view"),
  async (req, res) => {
    let connection;
    try {
      connection = await pool.getConnection();
      const record = await selectAttendanceById(connection, req.params.id);

      if (!record) {
        return res.status(404).json({ error: "Not found" });
      }
      if (!await canAccessEmployeeBranch(connection, req, "attendance", record.employee_id)) {
        return res.status(403).json({ error: "This attendance record is outside your permitted branches" });
      }

      res.json({
        ...record,
        employeeId: String(record.employee_id),
        overtime: record.overtime_hours,
        lateMinutes: record.late_minutes,
        earlyLeaveMinutes: record.early_leave_minutes,
        status: record.is_absent
          ? "Absent"
          : record.late_minutes > 0 && record.early_leave_minutes > 0
            ? "Both"
            : record.late_minutes > 0
              ? "Late"
              : record.early_leave_minutes > 0
                ? "Early Out"
                : "Present",
      });
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch record" });
    } finally {
      if (connection) connection.release();
    }
  },
);

router.post(
  "/",
  authMiddleware,
  requirePermission("attendance", "create"),
  async (req, res) => {
    const {
      employee_id,
      employeeId,
      date,
      clock_in,
      clock_out,
      is_absent = false,
      note = null,
    } = req.body;
    const userId = req.user.id;

    if (!employee_id || !date) {
      return res
        .status(400)
        .json({ error: "employee_id and date are required" });
    }

    try {
      const locked = await isMonthLocked(date);
      if (locked) {
        return res
          .status(403)
          .json({
            error:
              "This month is locked. No new attendance records can be added.",
          });
      }
    } catch (lockErr) {
      console.error("Error checking payroll lock:", lockErr);
    }

    let connection;
    try {
      connection = await pool.getConnection();

      if (!await canAccessEmployeeBranch(connection, req, "attendance", employee_id)) {
        return res.status(403).json({ error: "This employee is outside your permitted branches" });
      }

      if (!(await isDateInEmploymentPeriod(employee_id, String(date).slice(0, 10), connection))) {
        return res.status(403).json({
          error: "Cannot add attendance outside the employee's active employment period.",
        });
      }

      await connection.beginTransaction();

      const [companyRows] = await connection.query(
        "SELECT * FROM company_settings LIMIT 1",
      );
      if (!companyRows.length) throw new Error("Company settings not found");
      const company = companyRows[0];

      let finalClockIn = clock_in;
      let finalClockOut = clock_out;

      if (
        clock_in &&
        !clock_in.includes("T") &&
        !clock_in.match(/[+-]\d{2}:/)
      ) {
        finalClockIn = `${date}T${clock_in}`;
      }
      if (
        clock_out &&
        !clock_out.includes("T") &&
        !clock_out.match(/[+-]\d{2}:/)
      ) {
        finalClockOut = `${date}T${clock_out}`;
      }

      let clockInUTC = finalClockIn
        ? convertSriLankaStrToUTC(finalClockIn)
        : null;
      let clockOutUTC = finalClockOut
        ? convertSriLankaStrToUTC(finalClockOut)
        : null;

      if (clockInUTC && clockOutUTC && clockOutUTC < clockInUTC) {
        clockOutUTC = addDays(clockOutUTC, 1);
      }

      const shiftId =
        req.body.shift_id ||
        (await getEmployeeShiftForDate(connection, employee_id, date));
      const shiftSequence =
        req.body.shift_sequence ||
        (await getNextShiftSequence(connection, employee_id, date));

      let shift = null;
      if (shiftId) {
        const [shiftRows] = await connection.query(
          "SELECT * FROM shifts WHERE id = ?",
          [shiftId],
        );
        if (shiftRows.length) shift = shiftRows[0];
      }

      const {
        workHours,
        overtimeHours,
        lateMinutes,
        earlyLeaveMinutes,
        earlyInMinutes = 0,
      } = await computeMetrics(
        connection,
        company,
        shift,
        date,
        clockInUTC,
        clockOutUTC,
        !!is_absent,
      );

      const existing = await selectAttendanceByEmployeeDate(
        connection,
        employee_id,
        date,
        shiftId,
      );
      if (existing && existing.id) {
        await connection.query(
          `UPDATE attendance SET
           shift_id = ?,
           shift_sequence = ?,
           clock_in = ?,
           clock_out = ?,
           work_hours = ?,
           overtime_hours = ?,
           late_minutes = ?,
           early_leave_minutes = ?,
           early_in_minutes = ?,
           is_absent = ?,
           note = ?,
           updated_by = ?,
           updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
          [
            shiftId,
            shiftSequence,
            clockInUTC,
            clockOutUTC,
            workHours,
            overtimeHours,
            lateMinutes,
            earlyLeaveMinutes,
            earlyInMinutes,
            is_absent ? 1 : 0,
            note,
            userId,
            existing.id,
          ],
        );

        await protectManualAutoCheckoutEdit(connection, existing.id);
        await saveAttendanceBreaks(connection, existing.id, req.body, company);
        const updated = await selectAttendanceById(connection, existing.id);
        await connection.commit();
        updateSummaryForEmployee(employee_id, date).catch((err) =>
          console.error("Summary sync error:", err),
        );

        return res.status(200).json({
          ...updated,
          employeeId: String(updated.employee_id),
          overtime: updated.overtime_hours,
          lateMinutes: updated.late_minutes,
          earlyLeaveMinutes: updated.early_leave_minutes,
          earlyInMinutes: updated.early_in_minutes,
          status: updated.is_absent
            ? "Absent"
            : updated.late_minutes > 0 && updated.early_leave_minutes > 0
              ? "Both"
              : updated.late_minutes > 0
                ? "Late"
                : updated.early_leave_minutes > 0
                  ? "Early Out"
                  : "Present",
        });
      } else {
        const period = getSalaryPeriodForDate(
          date,
          company.salary_start_day,
          company.salary_end_day,
        );
        const monthYearStr = `${period.year}-${String(period.month).padStart(2, "0")}-01`;

        const [ins] = await connection.query(
          `INSERT INTO attendance (
           employee_id, shift_id, shift_sequence, date, month_year, clock_in, clock_out, work_hours, overtime_hours,
           late_minutes, early_leave_minutes, early_in_minutes, is_absent, note, created_by, updated_by, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
          [
            employee_id,
            shiftId,
            shiftSequence,
            date,
            monthYearStr,
            clockInUTC,
            clockOutUTC,
            workHours,
            overtimeHours,
            lateMinutes,
            earlyLeaveMinutes,
            earlyInMinutes,
            is_absent ? 1 : 0,
            note,
            userId,
            userId,
          ],
        );

        const newId = ins.insertId;
        await saveAttendanceBreaks(connection, newId, req.body, company);
        const newRow = await selectAttendanceById(connection, newId);
        await connection.commit();
        updateSummaryForEmployee(employee_id, date).catch((err) =>
          console.error("Summary sync error:", err),
        );

        return res.status(201).json({
          ...newRow,
          employeeId: String(newRow.employee_id),
          overtime: newRow.overtime_hours,
          lateMinutes: newRow.late_minutes,
          earlyLeaveMinutes: newRow.early_leave_minutes,
          status: newRow.is_absent
            ? "Absent"
            : newRow.late_minutes > 0 && newRow.early_leave_minutes > 0
              ? "Both"
              : newRow.late_minutes > 0
                ? "Late"
                : newRow.early_leave_minutes > 0
                  ? "Early Out"
                  : "Present",
        });
      }
    } catch (err) {
      if (connection) await connection.rollback();
      res
        .status(500)
        .json({ error: err.message || "Failed to save attendance" });
    } finally {
      if (connection) connection.release();
    }
  },
);

router.post(
  "/bulk",
  authMiddleware,
  requirePermission("attendance", "create"),
  async (req, res) => {
    const records = req.body;
    const userId = req.user.id;

    if (!Array.isArray(records) || records.length === 0) {
      return res
        .status(400)
        .json({ error: "Array of attendance records is required" });
    }

    let connection;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();

      const [companyRows] = await connection.query(
        "SELECT * FROM company_settings LIMIT 1",
      );
      if (!companyRows.length) throw new Error("Company settings not found");
      const company = companyRows[0];

      const importedRecords = [];
      const errors = [];

      for (const [index, record] of records.entries()) {
        const {
          employee_id,
          date,
          clock_in,
          clock_out,
          is_absent = false,
          note = null,
        } = record;

        if (!employee_id || !date) {
          errors.push(`Row ${index + 1}: employee_id and date are required`);
          continue;
        }

        if (!await canAccessEmployeeBranch(connection, req, "attendance", employee_id)) {
          errors.push(`Row ${index + 1}: employee is outside your permitted branches`);
          continue;
        }

        try {
          let clockInUTC = clock_in ? convertSriLankaStrToUTC(clock_in) : null;
          let clockOutUTC = clock_out
            ? convertSriLankaStrToUTC(clock_out)
            : null;

          if (clockInUTC && clockOutUTC && clockOutUTC < clockInUTC) {
            clockOutUTC = addDays(clockOutUTC, 1);
          }

          const shiftId =
            record.shift_id ||
            (await getEmployeeShiftForDate(connection, employee_id, date));
          const shiftSequence =
            record.shift_sequence ||
            (await getNextShiftSequence(connection, employee_id, date));
          let shift = null;
          if (shiftId) {
            const [shiftRows] = await connection.query(
              "SELECT * FROM shifts WHERE id = ?",
              [shiftId],
            );
            if (shiftRows.length) shift = shiftRows[0];
          }

          const {
            workHours,
            overtimeHours,
            lateMinutes,
            earlyLeaveMinutes,
            earlyInMinutes = 0,
          } = await computeMetrics(
            connection,
            company,
            shift,
            date,
            clockInUTC,
            clockOutUTC,
            !!is_absent,
          );

          const existing = await selectAttendanceByEmployeeDate(
            connection,
            employee_id,
            date,
            shiftId,
          );
          if (existing && existing.id) {
            await connection.query(
              `UPDATE attendance SET
               shift_id = ?,
               shift_sequence = ?,
               clock_in = ?,
               clock_out = ?,
               work_hours = ?,
               overtime_hours = ?,
               late_minutes = ?,
               early_leave_minutes = ?,
               early_in_minutes = ?,
               is_absent = ?,
               note = ?,
               updated_by = ?,
               updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`,
              [
                shiftId,
                shiftSequence,
                clockInUTC,
                clockOutUTC,
                workHours,
                overtimeHours,
                lateMinutes,
                earlyLeaveMinutes,
                earlyInMinutes,
                is_absent ? 1 : 0,
                note,
                userId,
                existing.id,
              ],
            );
            const updated = await selectAttendanceById(connection, existing.id);
            importedRecords.push(updated);
          } else {
            const period = getSalaryPeriodForDate(
              date,
              company.salary_start_day,
              company.salary_end_day,
            );
            const monthYearStr = `${period.year}-${String(period.month).padStart(2, "0")}-01`;

            const [ins] = await connection.query(
              `INSERT INTO attendance (
               employee_id, shift_id, shift_sequence, date, month_year, clock_in, clock_out, work_hours, overtime_hours,
               late_minutes, early_leave_minutes, early_in_minutes, is_absent, note, created_by, updated_by, created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
              [
                employee_id,
                shiftId,
                shiftSequence,
                date,
                monthYearStr,
                clockInUTC,
                clockOutUTC,
                workHours,
                overtimeHours,
                lateMinutes,
                earlyLeaveMinutes,
                earlyInMinutes,
                is_absent ? 1 : 0,
                note,
                userId,
                userId,
              ],
            );
            const newRow = await selectAttendanceById(connection, ins.insertId);
            importedRecords.push(newRow);
          }
        } catch (err) {
          errors.push(
            `Row ${index + 1}: ${err.message || "Failed to process record"}`,
          );
        }
      }

      if (errors.length > 0) {
        await connection.rollback();
        return res
          .status(400)
          .json({ error: "Some records failed to import", details: errors });
      }

      await connection.commit();

      importedRecords.forEach((r) => {
        updateSummaryForEmployee(r.employee_id, r.date).catch((err) =>
          console.error("Bulk summary sync error:", err),
        );
      });

      res.status(201).json(importedRecords);
    } catch (err) {
      if (connection) await connection.rollback();
      res
        .status(500)
        .json({ error: err.message || "Failed to import attendance records" });
    } finally {
      if (connection) connection.release();
    }
  },
);

router.put(
  "/:id",
  authMiddleware,
  requirePermission("attendance", "edit"),
  async (req, res) => {
    const {
      employee_id,
      date,
      clock_in,
      clock_out,
      is_absent = false,
      note = null,
    } = req.body;
    const id = req.params.id;
    const userId = req.user.id;

    if (!employee_id || !date) {
      return res
        .status(400)
        .json({ error: "employee_id and date are required" });
    }

    let connection;
    try {
      const locked = await isMonthLocked(date);
      if (locked) {
        return res
          .status(403)
          .json({ error: "This month is locked. No updates are allowed." });
      }

      connection = await pool.getConnection();
      await connection.beginTransaction();

      if (!await canAccessEmployeeBranch(connection, req, "attendance", employee_id)) {
        await connection.rollback();
        return res.status(403).json({ error: "This employee is outside your permitted branches" });
      }
      const [existingRecord] = await connection.query("SELECT employee_id FROM attendance WHERE id = ?", [id]);
      if (!existingRecord.length || !await canAccessEmployeeBranch(connection, req, "attendance", existingRecord[0].employee_id)) {
        await connection.rollback();
        return res.status(403).json({ error: "This attendance record is outside your permitted branches" });
      }

      const [companyRows] = await connection.query(
        "SELECT * FROM company_settings LIMIT 1",
      );
      if (!companyRows.length) throw new Error("Company settings not found");
      const company = companyRows[0];

      let finalClockIn = clock_in;
      let finalClockOut = clock_out;

      if (
        clock_in &&
        !clock_in.includes("T") &&
        !clock_in.match(/[+-]\d{2}:/)
      ) {
        finalClockIn = `${date}T${clock_in}`;
      }
      if (
        clock_out &&
        !clock_out.includes("T") &&
        !clock_out.match(/[+-]\d{2}:/)
      ) {
        finalClockOut = `${date}T${clock_out}`;
      }

      let clockInUTC = finalClockIn
        ? convertSriLankaStrToUTC(finalClockIn)
        : null;
      let clockOutUTC = finalClockOut
        ? convertSriLankaStrToUTC(finalClockOut)
        : null;

      if (clockInUTC && clockOutUTC && clockOutUTC < clockInUTC) {
        clockOutUTC = addDays(clockOutUTC, 1);
      }

      const shiftId =
        req.body.shift_id ||
        (await getEmployeeShiftForDate(connection, employee_id, date));
      let shift = null;
      if (shiftId) {
        const [shiftRows] = await connection.query(
          "SELECT * FROM shifts WHERE id = ?",
          [shiftId],
        );
        if (shiftRows.length) shift = shiftRows[0];
      }

      const {
        workHours,
        overtimeHours,
        lateMinutes,
        earlyLeaveMinutes,
        earlyInMinutes = 0,
      } = await computeMetrics(
        connection,
        company,
        shift,
        date,
        clockInUTC,
        clockOutUTC,
        !!is_absent,
      );

      const period = getSalaryPeriodForDate(
        date,
        company.salary_start_day,
        company.salary_end_day,
      );
      const monthYearStr = `${period.year}-${String(period.month).padStart(2, "0")}-01`;

      const [result] = await connection.query(
        `UPDATE attendance SET
         employee_id = ?,
         shift_id = ?,
         date = ?,
         month_year = ?,
         clock_in = ?,
         clock_out = ?,
         work_hours = ?,
         overtime_hours = ?,
         late_minutes = ?,
         early_leave_minutes = ?,
         early_in_minutes = ?,
         is_absent = ?,
         note = ?,
         updated_by = ?,
         updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
        [
          employee_id,
          shiftId,
          date,
          monthYearStr,
          clockInUTC,
          clockOutUTC,
          workHours,
          overtimeHours,
          lateMinutes,
          earlyLeaveMinutes,
          earlyInMinutes,
          is_absent ? 1 : 0,
          note,
          userId,
          id,
        ],
      );

      if (result.affectedRows === 0) {
        await connection.rollback();
        return res.status(404).json({ error: "Not found" });
      }

      await protectManualAutoCheckoutEdit(connection, id);
      await saveAttendanceBreaks(connection, id, req.body, company);
      const updated = await selectAttendanceById(connection, id);
      await connection.commit();
      updateSummaryForEmployee(employee_id, date).catch((err) =>
        console.error("Summary sync error:", err),
      );

      res.json({
        ...updated,
        employeeId: String(updated.employee_id),
        overtime: updated.overtime_hours,
        lateMinutes: updated.late_minutes,
        earlyLeaveMinutes: updated.early_leave_minutes,
        status: updated.is_absent
          ? "Absent"
          : updated.late_minutes > 0 && updated.early_leave_minutes > 0
            ? "Both"
            : updated.late_minutes > 0
              ? "Late"
              : updated.early_leave_minutes > 0
                ? "Early Out"
                : "Present",
      });
    } catch (err) {
      if (connection) await connection.rollback();
      res
        .status(500)
        .json({ error: err.message || "Failed to update attendance" });
    } finally {
      if (connection) connection.release();
    }
  },
);

router.delete(
  "/:id",
  authMiddleware,
  requirePermission("attendance", "delete"),
  async (req, res) => {
    let connection;
    try {
      connection = await pool.getConnection();

      const [records] = await connection.query(
        "SELECT employee_id, date FROM attendance WHERE id = ?",
        [req.params.id],
      );
      if (records.length === 0) {
        return res.status(404).json({ error: "Attendance record not found" });
      }

      const { employee_id, date: recordDate } = records[0];

      if (!await canAccessEmployeeBranch(connection, req, "attendance", employee_id)) {
        return res.status(403).json({ error: "This attendance record is outside your permitted branches" });
      }

      const locked = await isMonthLocked(recordDate);
      if (locked) {
        return res
          .status(403)
          .json({ error: "This month is locked. No deletions are allowed." });
      }

      await connection.beginTransaction();

      const [r] = await connection.query(
        "DELETE FROM attendance WHERE id = ?",
        [req.params.id],
      );
      if (r.affectedRows === 0) {
        await connection.rollback();
        return res.status(404).json({ error: "Not found" });
      }

      await connection.commit();
      updateSummaryForEmployee(employee_id || 0, recordDate).catch((err) =>
        console.error("Summary sync error:", err),
      );

      res.json({ message: "Deleted successfully" });
    } catch (err) {
      if (connection) await connection.rollback();
      res
        .status(500)
        .json({ error: err.message || "Failed to delete attendance" });
    } finally {
      if (connection) connection.release();
    }
  },
);

// ---------------------------------------------------------------------------
// Day-Type Summary Routes
// ---------------------------------------------------------------------------

router.get(
  "/day-type-summary",
  authMiddleware,
  requirePermission("attendance", "view"),
  async (req, res) => {
    const { employee_id, month, year } = req.query;

    if (!employee_id || !month || !year) {
      return res
        .status(400)
        .json({ error: "employee_id, month and year are required" });
    }

    try {
      if (!await canAccessEmployeeBranch(pool, req, "attendance", employee_id)) {
        return res.status(403).json({ error: "This employee is outside your permitted branches" });
      }
      // Try the cached table first
      const [rows] = await pool.query(
        `SELECT
         adts.*,
         CONCAT(e.firstName, ' ', e.lastName) AS employee_name,
         e.employeeId AS emp_id
       FROM attendance_day_type_summary adts
       JOIN employees e ON adts.employee_id = e.id
       WHERE adts.employee_id = ? AND adts.month = ? AND adts.year = ?`,
        [employee_id, month, year],
      );

      if (rows.length > 0) {
        return res.json(rows[0]);
      }

      // Not cached yet — compute and persist on the fly
      // Pick any date inside the requested month to derive the salary period
      const probeDate = `${year}-${String(month).padStart(2, "0")}-01`;
      await updateDayTypeSummaryForEmployee(employee_id, probeDate);

      const [fresh] = await pool.query(
        `SELECT
         adts.*,
         CONCAT(e.firstName, ' ', e.lastName) AS employee_name,
         e.employeeId AS emp_id
       FROM attendance_day_type_summary adts
       JOIN employees e ON adts.employee_id = e.id
       WHERE adts.employee_id = ? AND adts.month = ? AND adts.year = ?`,
        [employee_id, month, year],
      );

      if (fresh.length > 0) {
        return res.json(fresh[0]);
      }

      // Employee has no attendance for this period
      return res.json({
        employee_id: Number(employee_id),
        month: Number(month),
        year: Number(year),
        normal_days: 0,
        normal_shifts: 0,
        sunday_days: 0,
        sunday_shifts: 0,
        holiday_days: 0,
        holiday_shifts: 0,
      });
    } catch (err) {
      console.error("GET /day-type-summary error:", err);
      res
        .status(500)
        .json({ error: err.message || "Failed to fetch day-type summary" });
    }
  },
);

/**
 * GET /attendance/day-type-summary/all
 * Query params: month (required), year (required)
 *
 * Returns the day-type summary rows for ALL employees in the given period.
 */
router.get(
  "/day-type-summary/all",
  authMiddleware,
  requirePermission("attendance", "view"),
  async (req, res) => {
    const { month, year } = req.query;

    if (!month || !year) {
      return res.status(400).json({ error: "month and year are required" });
    }

    try {
      const allowedBranches = allowedBranchIds(req, "attendance");
      const branchPredicate = allowedBranches === null
        ? { sql: "", params: [] }
        : allowedBranches.length
          ? { sql: " AND e.branchId IN (?)", params: [allowedBranches] }
          : { sql: " AND 1 = 0", params: [] };
      const [rows] = await pool.query(
        `SELECT
         adts.*,
         CONCAT(e.firstName, ' ', e.lastName) AS employee_name,
         e.employeeId AS emp_id,
         d.name AS department
       FROM attendance_day_type_summary adts
       JOIN employees e ON adts.employee_id = e.id
       LEFT JOIN departments d ON e.departmentId = d.id
       WHERE adts.month = ? AND adts.year = ?${branchPredicate.sql}
       ORDER BY e.firstName, e.lastName`,
        [month, year, ...branchPredicate.params],
      );

      res.json(rows);
    } catch (err) {
      console.error("GET /day-type-summary/all error:", err);
      res
        .status(500)
        .json({ error: err.message || "Failed to fetch day-type summaries" });
    }
  },
);

/**
 * POST /attendance/day-type-summary/refresh
 * Body: { month, year }
 *
 * Recalculates and upserts day-type summary rows for every employee who has
 * attendance records in the specified salary period. Use this after bulk
 * imports or corrections to bring the summary table back in sync.
 */
router.post(
  "/day-type-summary/refresh",
  authMiddleware,
  requirePermission("attendance", "edit"),
  async (req, res) => {
    const { month, year } = req.body;

    const monthNum = parseInt(month);
    const yearNum = parseInt(year);

    if (
      !monthNum ||
      !yearNum ||
      isNaN(monthNum) ||
      isNaN(yearNum) ||
      monthNum < 1 ||
      monthNum > 12
    ) {
      return res
        .status(400)
        .json({ error: "Valid month and year are required" });
    }

    try {
      if (allowedBranchIds(req, "attendance") !== null) {
        return res.status(403).json({ error: "Refreshing every employee is not allowed for a branch-scoped user" });
      }
      const count = await refreshAllDayTypeSummaries(monthNum, yearNum);
      res.json({
        message: `Day-type summaries refreshed for ${count} employee(s) in ${monthNum}/${yearNum}`,
      });
    } catch (err) {
      console.error("POST /day-type-summary/refresh error:", err);
      res
        .status(500)
        .json({ error: err.message || "Failed to refresh day-type summaries" });
    }
  },
);

module.exports = router;
