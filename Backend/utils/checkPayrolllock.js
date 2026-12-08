const pool = require("../config/db");

async function isMonthLocked(month, year) {
  if (month instanceof Date) {
    year = month.getFullYear();
    month = month.getMonth() + 1;
  }
  else if (!year && typeof month === 'string') {
    const d = new Date(month);
    if (!isNaN(d.getTime())) {
      year = d.getFullYear();
      month = d.getMonth() + 1;
    }
  }

  if (!month || !year || isNaN(Number(month)) || isNaN(Number(year))) {
    throw new Error(`Invalid month/year provided to isMonthLocked: month='${month}', year='${year}'`);
  }

  const monthYear = `${year}-${String(month).padStart(2, "0")}-01`;

  const [rows] = await pool.query(
    "SELECT is_locked FROM payroll_lock WHERE month_year = ?",
    [monthYear]
  );

  return rows.length > 0 && rows[0].is_locked === 1;
}

module.exports = { isMonthLocked };