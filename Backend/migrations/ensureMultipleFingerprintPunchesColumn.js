const pool = require("../config/db");

// Multiple punch sessions are opt-in for new configurations.
async function ensureMultipleFingerprintPunchesColumn() {
  const [columns] = await pool.query(
    "SHOW COLUMNS FROM company_settings LIKE 'allow_multiple_fingerprint_punches'",
  );

  if (!columns.length) {
    await pool.query(
      "ALTER TABLE company_settings ADD COLUMN allow_multiple_fingerprint_punches TINYINT(1) NOT NULL DEFAULT 0 AFTER overtime_grace_counts_from_scheduled_time",
    );
  } else if (String(columns[0].Default) !== "0") {
    // Change the schema default without overwriting a saved choice.
    await pool.query(
      "ALTER TABLE company_settings ALTER COLUMN allow_multiple_fingerprint_punches SET DEFAULT 0",
    );
  }
}

module.exports = ensureMultipleFingerprintPunchesColumn;
