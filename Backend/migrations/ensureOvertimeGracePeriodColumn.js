const pool = require("../config/db");

async function ensureOvertimeGracePeriodColumn() {
  const [overtimeGraceColumns] = await pool.query("SHOW COLUMNS FROM company_settings LIKE 'overtime_grace_period'");
  if (!overtimeGraceColumns.length) {
    await pool.query(
      "ALTER TABLE company_settings ADD COLUMN overtime_grace_period INT NOT NULL DEFAULT 0 AFTER grace_period"
    );
  }

  const [shiftModeColumns] = await pool.query("SHOW COLUMNS FROM company_settings LIKE 'shift_grace_counts_from_scheduled_time'");
  if (!shiftModeColumns.length) {
    await pool.query(
      "ALTER TABLE company_settings ADD COLUMN shift_grace_counts_from_scheduled_time TINYINT(1) NOT NULL DEFAULT 0 AFTER grace_period"
    );
  }

  const [overtimeModeColumns] = await pool.query("SHOW COLUMNS FROM company_settings LIKE 'overtime_grace_counts_from_scheduled_time'");
  if (!overtimeModeColumns.length) {
    await pool.query(
      "ALTER TABLE company_settings ADD COLUMN overtime_grace_counts_from_scheduled_time TINYINT(1) NOT NULL DEFAULT 0 AFTER overtime_grace_period"
    );
  }
}

module.exports = ensureOvertimeGracePeriodColumn;
