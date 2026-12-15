async function ensureAbsentCycleSchema() {
  const pool = require('../config/db');
  const [columns] = await pool.query("SHOW COLUMNS FROM company_settings LIKE 'absent_cycle_end_day'");
  if (!columns.length) await pool.query('ALTER TABLE company_settings ADD COLUMN absent_cycle_end_day TINYINT UNSIGNED NULL DEFAULT NULL');
}

function absentCycle(month, year, endDay) {
  const cutoff = Number(endDay);
  if (!Number.isInteger(cutoff) || cutoff < 1 || cutoff > 31) return null;
  const y = Number(year), m = Number(month);
  const end = new Date(y, m - 1, Math.min(cutoff, new Date(y, m, 0).getDate()));
  const previousEnd = new Date(y, m - 2, Math.min(cutoff, new Date(y, m - 1, 0).getDate()));
  previousEnd.setDate(previousEnd.getDate() + 1);
  const date = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { startDate: date(previousEnd), endDate: date(end) };
}

module.exports = { ensureAbsentCycleSchema, absentCycle };
