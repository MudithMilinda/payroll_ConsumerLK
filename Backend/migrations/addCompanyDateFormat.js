const pool = require("../config/db");

async function addCompanyDateFormat() {
  const [columns] = await pool.query("SHOW COLUMNS FROM company_settings LIKE 'date_format'");
  if (!columns.length) {
    await pool.query("ALTER TABLE company_settings ADD COLUMN date_format VARCHAR(20) NOT NULL DEFAULT 'YYYY-MM-DD'");
  }
}

module.exports = { addCompanyDateFormat };
