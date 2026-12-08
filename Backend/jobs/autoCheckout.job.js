const pool = require("../config/db");
const { loadAutoCheckoutSettings } = require("../services/autoCheckoutSettings");
const { processAffectedAttendance } = require("../services/attendance/attendanceProcessor.service");

let running = false;
let offset = 0;
async function runAutoCheckout() {
  if (running) return;
  running = true;
  try {
    const settings = await loadAutoCheckoutSettings(pool);
    if (!settings.enabled) return;
    const [rows] = await pool.query(`
      SELECT DISTINCT a.employee_id AS employeeId, DATE_FORMAT(a.date, '%Y-%m-%d') AS date
      FROM attendance a
      LEFT JOIN payroll_lock l ON l.month_year = DATE_FORMAT(a.date, '%Y-%m-01') AND l.is_locked = 1
      WHERE a.source_type = 'biometric' AND a.attendance_status = 'incomplete'
        AND a.clock_in IS NOT NULL AND a.clock_out IS NULL AND l.month_year IS NULL
        AND a.date <= DATE_SUB(CURDATE(), INTERVAL ? DAY)
      ORDER BY a.date, a.employee_id LIMIT 500 OFFSET ?`, [settings.days, offset]);
    offset = rows.length === 500 ? offset + 500 : 0;
    if (rows.length) await processAffectedAttendance(rows, settings);
  } catch (error) {
    console.error("Automatic checkout failed:", error.message);
  } finally { running = false; }
}

module.exports = { runAutoCheckout };
