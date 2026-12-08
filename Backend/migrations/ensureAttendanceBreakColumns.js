const pool = require("../config/db");

async function ensureAttendanceBreakColumns() {
  const [columns] = await pool.query("SHOW COLUMNS FROM attendance");
  const names = new Set(columns.map(column => column.Field));
  if (!names.has("break_in")) await pool.query("ALTER TABLE attendance ADD COLUMN break_in TIME NULL");
  if (!names.has("break_out")) await pool.query("ALTER TABLE attendance ADD COLUMN break_out TIME NULL");
}

module.exports = ensureAttendanceBreakColumns;
