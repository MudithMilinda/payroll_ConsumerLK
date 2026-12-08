const pool = require("../config/db");

const COLOR_CASE = `
  CASE MOD(id, 12)
    WHEN 0 THEN '#2563EB' WHEN 1 THEN '#7C3AED' WHEN 2 THEN '#DB2777'
    WHEN 3 THEN '#DC2626' WHEN 4 THEN '#EA580C' WHEN 5 THEN '#CA8A04'
    WHEN 6 THEN '#16A34A' WHEN 7 THEN '#0891B2' WHEN 8 THEN '#4F46E5'
    WHEN 9 THEN '#9333EA' WHEN 10 THEN '#C2410C' ELSE '#0F766E'
  END`;

/** Gives every shift a saved display color for schedule calendars and reports. */
async function ensureShiftColorColumn() {
  const [columns] = await pool.query("SHOW COLUMNS FROM shifts LIKE 'shift_color'");
  if (!columns.length) {
    await pool.query("ALTER TABLE shifts ADD COLUMN shift_color VARCHAR(7) NULL AFTER shift_code");
  }

  await pool.query(`UPDATE shifts SET shift_color = ${COLOR_CASE} WHERE shift_color IS NULL OR shift_color = ''`);
  console.log("Shift display colors are ready");
}

module.exports = ensureShiftColorColumn;
