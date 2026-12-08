const pool = require("../config/db");

/** Adds the short code used by the employee-schedule calendar (for example M2 or N). */
async function ensureShiftCodeColumn() {
  const [columns] = await pool.query("SHOW COLUMNS FROM shifts LIKE 'shift_code'");
  if (!columns.length) {
    await pool.query("ALTER TABLE shifts ADD COLUMN shift_code VARCHAR(20) NULL AFTER name");
    console.log("Shift code column is ready");
  }
}

module.exports = ensureShiftCodeColumn;
