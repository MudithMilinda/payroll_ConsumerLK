const pool = require('../../config/db');
const { formatInTimeZone } = require('date-fns-tz');

const timeZone = 'Asia/Colombo';

async function fetchRelevantRawLogs(employeeId, minTime, maxTime, workDateStr = null) {
  let connection;
  try {
    connection = await pool.getConnection();

    const minStr = formatInTimeZone(minTime, timeZone, 'yyyy-MM-dd HH:mm:ss');
    const maxStr = formatInTimeZone(maxTime, timeZone, 'yyyy-MM-dd HH:mm:ss');
    const dateStr = workDateStr || minStr.substring(0, 10);

    const [logs] = await connection.query(
      `SELECT id, 
              DATE_FORMAT(log_time, '%Y-%m-%d %H:%i:%s') AS log_time_str,
              log_time, 
              is_processed, 
              process_status
       FROM attendance_raw_logs
       WHERE employee_id = ?
         AND (
           (log_time >= ? AND log_time <= ?)
           OR DATE(log_time) = ?
         )
       ORDER BY log_time ASC`,
      [employeeId, minStr, maxStr, dateStr]
    );

    return logs;
  } finally {
    if (connection) connection.release();
  }
}

function parseLogTimestamp(log) {
  if (log.log_time_str) {
    return new Date(log.log_time_str.replace(' ', 'T') + '+05:30').getTime();
  }
  return new Date(log.log_time).getTime();
}

/**
 * Sweeps through raw logs and allocates them safely to shift arrays
 * based on the calculated chronological windows. Doesn't allow overlaps.
 * Also assigns any remaining day punches if only 1 shift exists.
 */
function assignPunchesToShifts(rawLogs, shiftsWithWindows) {
  const assignments = new Map(); // shift_sequence -> array of logs
  let consumedLogIds = new Set();

  // Iterate sequential shifts to claim punches mapping correctly
  for (const sw of shiftsWithWindows) {
     const { shift, windowStart, windowEnd } = sw;
     const assigned = [];
     
     const minTs = windowStart.getTime();
     const maxTs = windowEnd.getTime();

     for (const log of rawLogs) {
        if (consumedLogIds.has(log.id)) continue;
        
        const logTs = parseLogTimestamp(log);
        
        // Is it inside the window?
        if (logTs >= minTs && logTs <= maxTs) {
           assigned.push(log);
           consumedLogIds.add(log.id);
        }
     }
     
     assignments.set(shift.shift_sequence || 1, assigned);
  }

  // Second pass: if any unconsumed punches remain and there's 1 shift, assign all to it
  const unassigned = rawLogs.filter(l => !consumedLogIds.has(l.id));
  if (unassigned.length > 0 && shiftsWithWindows.length === 1) {
    const defaultSeq = shiftsWithWindows[0].shift.shift_sequence || 1;
    const existing = assignments.get(defaultSeq) || [];
    existing.push(...unassigned);
    existing.sort((a, b) => parseLogTimestamp(a) - parseLogTimestamp(b));
    assignments.set(defaultSeq, existing);
    unassigned.forEach(l => consumedLogIds.add(l.id));
  } else if (unassigned.length > 0 && shiftsWithWindows.length > 1) {
    // For multiple shifts, assign unconsumed punch to closest shift window
    for (const log of unassigned) {
      const logTs = parseLogTimestamp(log);
      let closestShiftSeq = shiftsWithWindows[0].shift.shift_sequence || 1;
      let minDiff = Infinity;

      for (const sw of shiftsWithWindows) {
        const startDiff = Math.abs(logTs - sw.windowStart.getTime());
        const endDiff = Math.abs(logTs - sw.windowEnd.getTime());
        const diff = Math.min(startDiff, endDiff);
        if (diff < minDiff) {
          minDiff = diff;
          closestShiftSeq = sw.shift.shift_sequence || 1;
        }
      }

      const existing = assignments.get(closestShiftSeq) || [];
      existing.push(log);
      existing.sort((a, b) => parseLogTimestamp(a) - parseLogTimestamp(b));
      assignments.set(closestShiftSeq, existing);
      consumedLogIds.add(log.id);
    }
  }

  return { assignedMap: assignments, consumedLogIds: Array.from(consumedLogIds) };
}

function removeConsumedLogs(logs, consumedIdsArray) {
  const consumedSet = new Set(consumedIdsArray);
  return logs.filter(l => !consumedSet.has(l.id));
}

module.exports = {
  fetchRelevantRawLogs,
  assignPunchesToShifts,
  removeConsumedLogs
};
