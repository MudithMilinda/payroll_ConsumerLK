const { fromZonedTime, formatInTimeZone } = require('date-fns-tz');
const { parseISO, addDays, subMinutes, addMinutes, isAfter, isBefore, format } = require('date-fns');
const pool = require('../../config/db');

const timeZone = 'Asia/Colombo';

async function getEmployeeShiftsForDate(employeeId, workDate) {
  let connection;
  try {
    connection = await pool.getConnection();

    // 1. Check Explicit Employee Schedules (could be multiple if they have 2 sequences)
    const [schedules] = await connection.query(
      `SELECT s.*, es.shift_sequence 
       FROM employee_schedules es
       JOIN shifts s ON es.shift_id = s.id
       WHERE es.employee_id = ?
         AND es.start_date <= ?
         AND (es.end_date IS NULL OR es.end_date >= ?)
         AND es.is_active = 1
       ORDER BY es.shift_sequence ASC, s.start_time ASC`,
      [employeeId, workDate, workDate]
    );

    if (schedules.length > 0) {
      return schedules; // Can return array of 1 or more shifts
    }

    // 2. Fallback to default continuous shift
    const [emp] = await connection.query(
      `SELECT e.default_shift_id, s.*
       FROM employees e
       JOIN shifts s ON e.default_shift_id = s.id
       WHERE e.id = ?`,
      [employeeId]
    );

    if (emp.length > 0 && emp[0].default_shift_id) {
       return [{
         ...emp[0],
         shift_sequence: 1 
       }];
    }

    // 3. Fallback to default/first available shift in system
    const [allShifts] = await connection.query(
      `SELECT *, 1 as shift_sequence FROM shifts ORDER BY id ASC LIMIT 1`
    );
    if (allShifts.length > 0) {
      return allShifts;
    }

    // 4. Fallback to company_settings hours
    const [company] = await connection.query(
      `SELECT weekday_start, weekday_end, saturday_start, saturday_end FROM company_settings LIMIT 1`
    );
    if (company.length > 0) {
      return [{
        id: null,
        name: 'General Shift',
        start_time: company[0].weekday_start || '08:30:00',
        end_time: company[0].weekday_end || '17:00:00',
        saturday_start_time: company[0].saturday_start || '08:30:00',
        saturday_end_time: company[0].saturday_end || '13:00:00',
        shift_sequence: 1
      }];
    }

    return [];
  } finally {
    if (connection) connection.release();
  }
}

/**
 * Builds physical timezone-aware Date objects for the start and end of a given shift
 * on a given chronological operational work date.
 * Automatically handles overnight shifts where `end_time` is physically "tomorrow".
 */
function buildShiftDateTimes(shift, workDateStr) {
  const dateObj = new Date(workDateStr);
  const dayOfWeek = dateObj.getDay() + 1; // 1=Sunday, 7=Saturday
  
  let startTime = shift.start_time;
  let endTime = shift.end_time;
  let isWorkday = true;

  // Handle Saturday timings
  if (dayOfWeek === 7) {
    if (!shift.saturday_start_time || shift.saturday_start_time === '00:00:00') {
      isWorkday = false;
    } else {
      startTime = shift.saturday_start_time;
      endTime = shift.saturday_end_time;
    }
  } else if (dayOfWeek === 1) { // Sunday
    // Sunday is a workday only when this specific shift has Sunday hours.
    // With no Sunday schedule, the day remains non-working and any work is OT.
    if (!shift.sunday_start_time || shift.sunday_start_time === '00:00:00') {
      isWorkday = false;
    } else {
      startTime = shift.sunday_start_time;
      endTime = shift.sunday_end_time;
    }
  }

  // If there's no shift setup properly, return null bounds
  if (!startTime || !endTime) {
     return null;
  }

  const startDateTimeStr = `${workDateStr}T${startTime}`;
  const endDateTimeStr = `${workDateStr}T${endTime}`;

  let expectedStart = fromZonedTime(startDateTimeStr, timeZone);
  let expectedEnd = fromZonedTime(endDateTimeStr, timeZone);

  // Crosses midnight? Add 1 day to the physical end boundary
  if (isBefore(expectedEnd, expectedStart)) {
    expectedEnd = addDays(expectedEnd, 1);
  }

  return { expectedStart, expectedEnd, isWorkday };
}

/**
 * Derives the active wide "window" during which punches are captured and assigned to THIS shift.
 * Config handles early capture buffer, separation buffer, and max OT buffer.
 */
function getShiftWindow(shiftBounds, nextShiftBounds, config) {
   // default buffers if config absent: early=2h, maxOT=6h, separation=30m
   const earlyBufferMin = config?.earlyBufferMin || 120; 
   const maxOtBufferMin = config?.maxOtBufferMin || 360;
   const separationBufferMin = config?.separationBufferMin || 30;

   const windowStart = subMinutes(shiftBounds.expectedStart, earlyBufferMin);
   let windowEnd = addMinutes(shiftBounds.expectedEnd, maxOtBufferMin);

   // Truncate windowEnd if there's an immediately following scheduled shift (to prevent swallowing its punches)
   if (nextShiftBounds && nextShiftBounds.expectedStart) {
      const boundaryNext = subMinutes(nextShiftBounds.expectedStart, separationBufferMin);
      if (isBefore(boundaryNext, windowEnd)) {
         windowEnd = boundaryNext;
      }
   }

   return { windowStart, windowEnd };
}

module.exports = {
  getEmployeeShiftsForDate,
  buildShiftDateTimes,
  getShiftWindow
};
