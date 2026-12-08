const pool = require('../../config/db');
const { differenceInMinutes } = require('date-fns');
const { convertSriLankaStrToUTC } = require('./attendanceLegacyHelper.service');

function getLogDate(log) {
   if (!log) return null;
   if (log.log_time_str) {
      return convertSriLankaStrToUTC(log.log_time_str);
   }
   if (typeof log.log_time === 'string') {
      return convertSriLankaStrToUTC(log.log_time);
   }
   if (log.log_time instanceof Date) {
      return log.log_time;
   }
   return new Date(log.log_time);
}

/**
 * Consumes chronological punches per shift and pairs them up.
 * 1st=In, 2nd=Out, 3rd=In, 4th=Out etc.
 * If sequence length is odd, the last node initiates an 'incomplete' session
 * missing an 'OUT' anchor.
 */
function pairPunchesToSessions(employeeId, workDate, shiftId, shiftSequence, shiftLogs, minimumGapMinutes = 2) {
   const chronological = shiftLogs.slice().sort((a,b) => (getLogDate(a)?.getTime() || 0) - (getLogDate(b)?.getTime() || 0));
   const minimumGap = Math.max(1, Number(minimumGapMinutes) || 2);

   // Biometric devices can submit the same scan more than once. A scan made
   // within the small buffer (default 2 minutes) is treated as a duplicate scan.
   // Every accepted scan then alternates IN, OUT, IN, OUT...
   const sorted = chronological.reduce((accepted, log) => {
      const previous = accepted[accepted.length - 1];
      const prevDate = getLogDate(previous);
      const currDate = getLogDate(log);
      if (!previous || (prevDate && currDate && differenceInMinutes(currDate, prevDate) >= minimumGap)) {
         accepted.push(log);
      }
      return accepted;
   }, []);
   const sessions = [];

   for (let i = 0; i < sorted.length; i += 2) {
      const inLog = sorted[i];
      const outLog = sorted[i + 1] || null; // Could be undefined if odd iteration
      
      const inDate = getLogDate(inLog);
      const outDate = outLog ? getLogDate(outLog) : null;
      
      let duration = 0;
      let status = 'incomplete';

      if (outDate && inDate) {
         status = 'complete';
         duration = Math.max(0, differenceInMinutes(outDate, inDate));
      }

      sessions.push({
         employee_id: employeeId,
         shift_id: shiftId,
         shift_sequence: shiftSequence,
         work_date: workDate,
         session_in: inDate,
         session_out: outDate,
         duration_minutes: duration,
         source_type: 'biometric',
         status: status,
         raw_log_in_id: inLog.id,
         raw_log_out_id: outLog ? outLog.id : null
      });
   }

   return sessions;
}

/**
 * Mass deletes previous biometric sessions for this shift then sequentially inserts new ones 
 * maintaining pristine state sync guarantees vs stale duplicates.
 */
async function saveSessions(connection, employeeId, workDate, shiftId, shiftSequence, sessions, attendanceId) {
   // Erase old auto-generated records for this exact pivot
   await connection.query(
      `DELETE FROM attendance_sessions 
       WHERE employee_id = ? 
         AND work_date = ? 
         AND shift_sequence = ? 
         AND source_type = 'biometric'`,
      [employeeId, workDate, shiftSequence]
   );

   if (sessions.length === 0) return;

   // Bulk insert fresh session mappings 
   const values = sessions.map(s => [
      s.employee_id,
      attendanceId || null,
      s.shift_id,
      s.shift_sequence,
      s.work_date,
      s.session_in,
      s.session_out,
      s.duration_minutes,
      s.source_type,
      s.status
   ]);

   await connection.query(
      `INSERT INTO attendance_sessions 
       (employee_id, attendance_id, shift_id, shift_sequence, work_date, session_in, session_out, duration_minutes, source_type, status)
       VALUES ?`,
      [values]
   );
}

function calculateTotalWorkedMinutes(sessions) {
   return sessions.reduce((acc, s) => acc + (s.duration_minutes || 0), 0);
}

module.exports = {
   pairPunchesToSessions,
   saveSessions,
   calculateTotalWorkedMinutes
};
