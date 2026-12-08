const pool = require("../../config/db");
const { formatInTimeZone } = require("date-fns-tz");
const { getAutoCheckoutTime } = require("../../utils/autoCheckout");
const {
  getEmployeeShiftsForDate,
  buildShiftDateTimes,
  getShiftWindow,
} = require("./attendanceShiftResolver.service");
const {
  fetchRelevantRawLogs,
  assignPunchesToShifts,
} = require("./attendancePunchMapper.service");
const {
  pairPunchesToSessions,
  saveSessions,
  calculateTotalWorkedMinutes,
} = require("./attendanceSession.service");
const {
  computeMetrics,
  convertSriLankaStrToUTC,
  getEmployeeShiftForDate,
} = require("./attendanceLegacyHelper.service");

const timeZone = "Asia/Colombo";

let attendanceTableColumns = null;
async function getAttendanceColumns(connection) {
  if (!attendanceTableColumns) {
    try {
      const [cols] = await connection.query("SHOW COLUMNS FROM attendance");
      attendanceTableColumns = new Set(cols.map((c) => c.Field.toLowerCase()));
    } catch {
      attendanceTableColumns = new Set();
    }
  }
  return attendanceTableColumns;
}


async function linkRawLogsToAttendance(
  connection,
  rawLogIds,
  attendanceId,
  shiftId,
  shiftSequence,
  processStatus,
) {
  if (!rawLogIds || rawLogIds.length === 0) return;

  await connection.query(
    `UPDATE attendance_raw_logs 
     SET is_processed = 1,
         processed_at = NOW(),
         process_status = ?,
         attendance_id = ?,
         shift_id = ?,
         shift_sequence = ?
     WHERE id IN (?)`,
    [processStatus, attendanceId, shiftId, shiftSequence, rawLogIds],
  );
}

async function processEmployeeWorkDate(connection, employeeId, workDateStr, autoCheckout = null) {
  if (autoCheckout) {
    const [locked] = await connection.query("SELECT is_locked FROM payroll_lock WHERE month_year = ? FOR UPDATE", [`${workDateStr.slice(0, 7)}-01`]);
    if (Number(locked[0]?.is_locked) === 1) return;
  }
  // 1. Get explicit schedules or fallbacks
  const shifts = await getEmployeeShiftsForDate(employeeId, workDateStr);
  if (!shifts || shifts.length === 0) return;

  // Global config buffers (can be extracted to DB later)
  const config = {
    earlyBufferMin: 120,
    maxOtBufferMin: 360,
    separationBufferMin: 30,
  };

  const [companyRows] = await connection.query(
    "SELECT * FROM company_settings LIMIT 1",
  );
  const company = companyRows[0];

  // 2. Build explicit sequential windows
  const shiftsWithWindows = [];
  for (let i = 0; i < shifts.length; i++) {
    const shift = shifts[i];
    const bounds = buildShiftDateTimes(shift, workDateStr);
    if (!bounds) continue;

    let nextBounds = null;
    if (i + 1 < shifts.length) {
      nextBounds = buildShiftDateTimes(shifts[i + 1], workDateStr);
    }

    const { windowStart, windowEnd } = getShiftWindow(
      bounds,
      nextBounds,
      config,
    );
    shiftsWithWindows.push({ shift, ...bounds, windowStart, windowEnd });
  }

  if (shiftsWithWindows.length === 0) return;

  // Overall boundary
  const minTime = shiftsWithWindows[0].windowStart;
  const maxTime = shiftsWithWindows[shiftsWithWindows.length - 1].windowEnd;

  // 3. Fetch logs and map to shifts without overlap
  const rawLogs = await fetchRelevantRawLogs(employeeId, minTime, maxTime, workDateStr);
  if (rawLogs.length === 0) return;

  const { assignedMap } = assignPunchesToShifts(rawLogs, shiftsWithWindows);

  // 4. For each shift, execute Session mapping and DB UPSERTS
  for (const sw of shiftsWithWindows) {
    const logsForShift = assignedMap.get(sw.shift.shift_sequence || 1) || [];
    if (logsForShift.length === 0) continue;

    // When multiple punches are disabled, a shift has one attendance span:
    // its first accepted scan is IN and its final scan is OUT. Otherwise each
    // IN/OUT pair is retained as a separate session (for lunch/short-leave).
    const punchesForSessions = Number(company?.allow_multiple_fingerprint_punches ?? 0) === 0
      ? (logsForShift.length > 1 ? [logsForShift[0], logsForShift[logsForShift.length - 1]] : logsForShift)
      : logsForShift.length > 4
        ? [logsForShift[0], logsForShift[1], logsForShift[2], logsForShift[logsForShift.length - 1]]
        : logsForShift;

    // Map chronological pairs
    const sessions = pairPunchesToSessions(
      employeeId,
      workDateStr,
      sw.shift.id,
      sw.shift.shift_sequence || 1,
      punchesForSessions,
      2,
    );

    if (sessions.length === 0) continue;

    let automaticOut = null;
    const openSession = sessions[sessions.length - 1];
    if (autoCheckout && openSession.status === "incomplete" && sw.isWorkday) {
      automaticOut = getAutoCheckoutTime({ enabled: autoCheckout.enabled, days: autoCheckout.days, shiftEnd: sw.expectedEnd, lastCheckIn: openSession.session_in });
      if (automaticOut) {
        openSession.session_out = automaticOut;
        openSession.duration_minutes = Math.floor((automaticOut - openSession.session_in) / 60000);
        openSession.status = "complete";
      }
    }
    if (autoCheckout && !automaticOut) continue;

    const firstSession = sessions[0];
    const completedSessions = sessions.filter((session) => session.session_out);
    const lastCompletedSession = completedSessions[completedSessions.length - 1];
    const hasOpenSession = sessions[sessions.length - 1]?.status === "incomplete";

    const clockInDate = firstSession.session_in;
    // Do not create a premature early-out/short-leave deduction while the
    // employee is currently back in the office and their final OUT is pending.
    const clockOutDate = hasOpenSession ? null : lastCompletedSession?.session_out || null;
    const workedMinutes = calculateTotalWorkedMinutes(completedSessions);
    const shortLeaveMinutes = clockOutDate
      ? Math.max(0, Math.round((clockOutDate - clockInDate) / 60000) - workedMinutes)
      : 0;

    // Protect manual rows and match any existing attendance row for this employee & date
    const [existingRow] = await connection.query(
      `SELECT id, source_type, shift_id, shift_sequence, attendance_status, clock_out FROM attendance
       WHERE employee_id = ? AND date = ? 
       ORDER BY (shift_id = ?) DESC, id DESC LIMIT 1`,
      [employeeId, workDateStr, sw.shift.id],
    );

    if (autoCheckout && (!existingRow.length || existingRow[0].source_type !== "biometric" || existingRow[0].attendance_status !== "incomplete" || existingRow[0].clock_out || Number(existingRow[0].shift_id) !== Number(sw.shift.id))) continue;

    if (existingRow.length > 0 && existingRow[0].source_type === "manual") {
      // Mark as conflict since we won't override manual records automatically
      const logIds = logsForShift.map((l) => l.id);
      await linkRawLogsToAttendance(
        connection,
        logIds,
        existingRow[0].id,
        sw.shift.id,
        sw.shift.shift_sequence || 1,
        "conflict",
      );
      continue;
    }

    // Compute standard metrics using Legacy Helper
    const {
      workHours,
      overtimeHours,
      lateMinutes,
      earlyLeaveMinutes,
      earlyInMinutes = 0,
    } = await computeMetrics(
      connection,
      company,
      sw.shift,
      workDateStr,
      clockInDate,
      clockOutDate,
      false,
      workedMinutes,
    );

    // Determine final status
    // Note: DB enum for attendance_status only accepts: 'present','absent','half_day','incomplete','conflict','unscheduled'
    let attendanceStatus = "present";
    if (!clockOutDate) attendanceStatus = "incomplete";

    const sLankaMonthYear = workDateStr.substring(0, 7) + "-01"; // Roughly valid, usually handled by cycle logic but safe fallback

    let finalAttendanceId;

    const attCols = await getAttendanceColumns(connection);
    const hasShortLeave = attCols.has("short_leave_minutes");
    const hasEarlyIn = attCols.has("early_in_minutes");

    const fields = {
      employee_id: employeeId,
      shift_id: sw.shift.id,
      shift_sequence: sw.shift.shift_sequence || 1,
      date: workDateStr,
      month_year: sLankaMonthYear,
      clock_in: clockInDate,
      clock_out: clockOutDate,
      work_hours: workHours,
      overtime_hours: overtimeHours,
      late_minutes: lateMinutes,
      early_leave_minutes: earlyLeaveMinutes,
      attendance_status: attendanceStatus,
      is_absent: 0,
      source_type: "biometric",
    };

    if (hasShortLeave) fields.short_leave_minutes = shortLeaveMinutes;
    if (hasEarlyIn) fields.early_in_minutes = earlyInMinutes;

    if (existingRow.length > 0) {
      finalAttendanceId = existingRow[0].id;
      const updateFields = { ...fields, is_absent: 0, processed_at: new Date() };
      delete updateFields.employee_id;
      delete updateFields.date;
      delete updateFields.month_year;

      const setClauses = Object.keys(updateFields).map(k => `${k} = ?`).join(", ");
      await connection.query(
        `UPDATE attendance SET ${setClauses} WHERE id = ?`,
        [...Object.values(updateFields), finalAttendanceId]
      );
    } else {
      const insertFields = { ...fields, is_absent: 0, created_at: new Date(), updated_at: new Date() };
      const colNames = Object.keys(insertFields).join(", ");
      const placeholders = Object.keys(insertFields).map(() => "?").join(", ");
      
      const updateClauses = Object.keys(insertFields)
        .filter(k => !['employee_id', 'date', 'month_year', 'created_at'].includes(k))
        .map(k => `${k} = VALUES(${k})`)
        .join(", ");

      const [ins] = await connection.query(
        `INSERT INTO attendance (${colNames}) VALUES (${placeholders})
         ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), ${updateClauses}`,
        Object.values(insertFields)
      );
      finalAttendanceId = ins.insertId || existingRow[0]?.id;
    }

    await saveSessions(
      connection,
      employeeId,
      workDateStr,
      sw.shift.id,
      sw.shift.shift_sequence || 1,
      sessions,
      finalAttendanceId,
    );

    if (automaticOut) {
      await connection.query("INSERT INTO auto_checkout_audit (attendance_id, scheduled_out, is_active, applied_at, resolved_at) VALUES (?, ?, 1, NOW(), NULL) ON DUPLICATE KEY UPDATE scheduled_out = VALUES(scheduled_out), is_active = 1, applied_at = NOW(), resolved_at = NULL", [finalAttendanceId, automaticOut]);
    } else if (clockOutDate) {
      await connection.query("UPDATE auto_checkout_audit SET is_active = 0, resolved_at = NOW() WHERE attendance_id = ? AND is_active = 1", [finalAttendanceId]);
    }

    // Mark raw logs securely linked against the final shift outcome
    const logIds = logsForShift.map((l) => l.id);
    await linkRawLogsToAttendance(
      connection,
      logIds,
      finalAttendanceId,
      sw.shift.id,
      sw.shift.shift_sequence || 1,
      "processed",
    );
  }

  // Ensure any other raw logs for this employee and date are also cleared from pending state
  const allLogIds = rawLogs.map((l) => l.id);
  if (allLogIds.length > 0) {
    await connection.query(
      `UPDATE attendance_raw_logs 
       SET is_processed = 1, 
           processed_at = NOW(), 
           process_status = 'processed'
       WHERE id IN (?)`,
      [allLogIds]
    );
  }
}

async function processAffectedAttendance(employeeDatesArray, autoCheckout = null) {
  let connection;
  const results = {
    total: employeeDatesArray.length,
    processedCount: 0,
    failedCount: 0,
    errors: []
  };

  try {
    connection = await pool.getConnection();

    // Loop distinct unique requested computations
    for (const { employeeId, date } of employeeDatesArray) {
      let workDateStr = date;
      // Sanitize date to YYYY-MM-DD
      if (date instanceof Date) {
        workDateStr = formatInTimeZone(date, timeZone, "yyyy-MM-dd");
      } else if (date.includes("T") || date.includes(" ")) {
        workDateStr = date.substring(0, 10);
      }

      try {
        await connection.beginTransaction();
        await processEmployeeWorkDate(connection, employeeId, workDateStr, autoCheckout);
        await connection.commit();
        results.processedCount++;
      } catch (singleErr) {
        await connection.rollback();
        console.error(`❌ Error processing employee ${employeeId} on ${workDateStr}:`, singleErr.message);
        results.failedCount++;
        results.errors.push({ employeeId, date: workDateStr, error: singleErr.message });
      }
    }
  } catch (error) {
    console.error("Batch sync processor error:", error.message);
  } finally {
    if (connection) connection.release();
  }

  return results;
}

module.exports = {
  processAffectedAttendance,
  processEmployeeWorkDate,
};
