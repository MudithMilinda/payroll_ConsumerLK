const dateFnsTz = require("date-fns-tz");
const { parseISO, differenceInMinutes, addDays } = require("date-fns");
const { fromZonedTime, formatInTimeZone } = dateFnsTz;

const timeZone = "Asia/Colombo";

async function getEmployeeShiftForDate(connection, employeeId, date) {
  const [schedules] = await connection.query(
    `SELECT shift_id FROM employee_schedules
     WHERE employee_id = ?
       AND start_date <= ?
       AND (end_date IS NULL OR end_date >= ?)
       AND is_active = 1
     ORDER BY start_date DESC LIMIT 1`,
    [employeeId, date, date],
  );
 
  if (schedules.length > 0) {
    return schedules[0].shift_id;
  }

  const [emp] = await connection.query(
    `SELECT default_shift_id FROM employees WHERE id = ?`,
    [employeeId],
  );

  return emp[0]?.default_shift_id || null;
}

async function getNextShiftSequence(connection, employeeId, date) {
  const [rows] = await connection.query(
    `SELECT MAX(shift_sequence) as max_seq FROM attendance
     WHERE employee_id = ? AND date = ?`,
    [employeeId, date],
  );

  return (Number(rows[0]?.max_seq) || 0) + 1;
}

async function minutesToTime(connection, minutes) {
  if (!Number.isFinite(minutes) || minutes <= 0) return "00:00:00";
  const [rows] = await connection.query("SELECT SEC_TO_TIME(? * 60) as time", [
    minutes,
  ]);
  return rows[0].time || "00:00:00";
}

function convertSriLankaStrToUTC(dateStr) {
  if (!dateStr) return null;
  try {
    const isoStr = dateStr.includes("T") ? dateStr : dateStr.replace(" ", "T");
    const localDate = parseISO(isoStr);

    if (dateStr.match(/[+-]\d{2}:?\d{2}$/)) {
      return localDate;
    }
    return fromZonedTime(localDate, timeZone);
  } catch (error) {
    return null;
  }
}

function formatSriLankaDate(date) {
  if (!date) return null;
  let parsed = date;
  if (!(parsed instanceof Date)) {
    const str = String(date).trim();
    if (!str) return null;
    parsed = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(str)
      ? new Date(str.replace(" ", "T") + "Z")
      : new Date(str);
  }
  if (isNaN(parsed.getTime())) return null;
  return formatInTimeZone(parsed, timeZone, "yyyy-MM-dd HH:mm:ss");
}

async function isHoliday(connection, date) {
  const [hr] = await connection.query(
    "SELECT holiday_type_id FROM public_holidays WHERE `date` = ? LIMIT 1",
    [date],
  );
  return hr[0] || null;
}

async function getDayOfWeek(connection, date) {
  const [rows] = await connection.query("SELECT DAYOFWEEK(?) as day_of_week", [
    date,
  ]);
  return rows[0].day_of_week;
}

async function computeMetrics(
  connection,
  company,
  shift,
  date,
  clockInUTC,
  clockOutUTC,
  isAbsent = false,
  totalWorkedMinutes = null,
) {
  let workHours = "00:00:00";
  let overtimeHours = "00:00:00";
  let lateMinutes = 0;
  let earlyLeaveMinutes = 0;
  let earlyInMinutes = 0; // ✅ default declared up-front so it's ALWAYS in the return

  // Handle case where caller might pass totalWorkedMinutes as 7th argument
  let resolvedIsAbsent = false;
  let resolvedTotalWorkedMinutes = totalWorkedMinutes;
  if (typeof isAbsent === "number") {
    resolvedTotalWorkedMinutes = isAbsent;
    resolvedIsAbsent = false;
  } else {
    resolvedIsAbsent = Boolean(isAbsent);
  }

  // Helper to work out earlyInMinutes from clockInUTC alone (doesn't need clockOutUTC)
  const computeEarlyIn = async () => {
    if (!clockInUTC) return 0;

    const holidayData = await isHoliday(connection, date);
    const dayOfWeek = await getDayOfWeek(connection, date);
    const isSunday = dayOfWeek === 1;
    const isSaturday = dayOfWeek === 7;

    let startTime = shift ? shift.start_time : company.weekday_start;

    if (holidayData) {
      return 0; // no "expected start" on a holiday
    } else if (isSunday) {
      const sundayStart = shift ? shift.sunday_start_time : company.sunday_start;
      if (!sundayStart || sundayStart === "00:00:00") {
        return 0; // not a workday, nothing to be "early" against
      }
      startTime = sundayStart;
    } else if (isSaturday) {
      const satStart = shift ? shift.saturday_start_time : company.saturday_start;
      if (!satStart || satStart === "00:00:00") {
        return 0;
      }
      startTime = satStart;
    }

    if (!startTime) return 0;

    const startDateTimeStr = `${date}T${startTime}`;
    const expectedStart = fromZonedTime(startDateTimeStr, timeZone);

    return Math.max(0, differenceInMinutes(expectedStart, clockInUTC));
  };

  // ✅ Compute early-in regardless of whether clock-out exists yet or employee is marked absent-for-now
  earlyInMinutes = await computeEarlyIn();

  if (resolvedIsAbsent || !clockInUTC || !clockOutUTC) {
    return { workHours, overtimeHours, lateMinutes, earlyLeaveMinutes, earlyInMinutes };
  }

  let totalMins = differenceInMinutes(clockOutUTC, clockInUTC);

  if (totalMins < 0) {
    throw new Error("Check-out must be after check-in");
  }

  const holidayData = await isHoliday(connection, date);
  const dayOfWeek = await getDayOfWeek(connection, date);
  const isSunday = dayOfWeek === 1;
  const isSaturday = dayOfWeek === 7;

  let isWorkday = true;
  let startTime = shift ? shift.start_time : company.weekday_start;
  let endTime = shift ? shift.end_time : company.weekday_end;

  if (holidayData) {
    isWorkday = false;
  } else if (isSunday) {
    const sundayStart = shift ? shift.sunday_start_time : company.sunday_start;
    const sundayEnd = shift ? shift.sunday_end_time : company.sunday_end;
    if (!sundayStart || sundayStart === "00:00:00") {
      isWorkday = false;
    } else {
      startTime = sundayStart;
      endTime = sundayEnd;
    }
  } else if (isSaturday) {
    const satStart = shift ? shift.saturday_start_time : company.saturday_start;
    const satEnd = shift ? shift.saturday_end_time : company.saturday_end;

    if (!satStart || satStart === "00:00:00") {
      isWorkday = false;
    } else {
      startTime = satStart;
      endTime = satEnd;
    }
  }

  if (!isWorkday) {
    workHours = await minutesToTime(connection, totalMins);
    overtimeHours = await minutesToTime(connection, totalMins);
    // ✅ earlyInMinutes already computed above, included here too
    return { workHours, overtimeHours, lateMinutes, earlyLeaveMinutes, earlyInMinutes };
  }

  const startDateTimeStr = `${date}T${startTime}`;
  const endDateTimeStr = `${date}T${endTime}`;

  let expectedStart = fromZonedTime(startDateTimeStr, timeZone);
  let expectedEnd = fromZonedTime(endDateTimeStr, timeZone);

  if (expectedEnd < expectedStart) {
    expectedEnd = addDays(expectedEnd, 1);
  }

  const totalLateMins = Math.max(
    0,
    differenceInMinutes(clockInUTC, expectedStart),
  );
  const grace = Number(company.grace_period) || 0;
  const shiftGraceExceeded = totalLateMins > grace;
  lateMinutes = !shiftGraceExceeded
    ? 0
    : Number(company.shift_grace_counts_from_scheduled_time)
      ? totalLateMins
      : totalLateMins - grace;

  earlyLeaveMinutes = Math.max(
    0,
    differenceInMinutes(expectedEnd, clockOutUTC),
  );

  const overtimeMins = Math.max(
    0,
    differenceInMinutes(clockOutUTC, expectedEnd),
  );
  const overtimeGrace = Number(company.overtime_grace_period) || 0;
  const overtimeGraceExceeded = overtimeMins > overtimeGrace;
  const eligibleOvertimeMins = !overtimeGraceExceeded
    ? 0
    : Number(company.overtime_grace_counts_from_scheduled_time)
      ? overtimeMins
      : overtimeMins - overtimeGrace;

  // When biometric sessions are available, pay only for the completed IN→OUT
  // sessions. The elapsed span would otherwise include an approved/unapproved
  // short-leave gap between an OUT and the following IN.
  const payableMinutes = resolvedTotalWorkedMinutes === null
    ? totalMins
    : Math.max(0, Number(resolvedTotalWorkedMinutes) || 0);

  // Overtime cannot exceed the time actually worked. This also prevents a
  // midday OUT/IN gap from being counted as overtime merely because the last
  // scan is after the scheduled finish.
  const payableOvertimeMins = Math.max(0, Math.min(eligibleOvertimeMins, payableMinutes));

  workHours = await minutesToTime(connection, payableMinutes);
  overtimeHours = await minutesToTime(connection, payableOvertimeMins);
  return {
    workHours,
    overtimeHours,
    lateMinutes,
    earlyLeaveMinutes,
    earlyInMinutes,
  };
}

module.exports = {
  getEmployeeShiftForDate,
  getNextShiftSequence,
  minutesToTime,
  convertSriLankaStrToUTC,
  formatSriLankaDate,
  isHoliday,
  getDayOfWeek,
  computeMetrics,
};
