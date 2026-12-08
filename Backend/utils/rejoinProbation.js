async function ensureRejoinProbationSchema(db) {
  await db.query("CREATE TABLE IF NOT EXISTS rejoin_probation_settings (id INT PRIMARY KEY, enabled TINYINT(1) NOT NULL DEFAULT 0)");
  await db.query("CREATE TABLE IF NOT EXISTS rejoin_probation_periods (id INT AUTO_INCREMENT PRIMARY KEY, employee_id INT NOT NULL, start_date DATE NOT NULL, months INT NOT NULL, UNIQUE KEY employee_start (employee_id, start_date))");
}

async function getProbationStart(db, employeeId, referenceDate, originalDate) {
  const [rows] = await db.query("SELECT DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date, months FROM rejoin_probation_periods WHERE employee_id = ? AND start_date <= ? ORDER BY start_date DESC LIMIT 1", [employeeId, referenceDate]);
  return rows.length ? { start: rows[0].start_date, months: Number(rows[0].months), rejoin: true } : { start: originalDate, months: null, rejoin: false };
}

module.exports = { ensureRejoinProbationSchema, getProbationStart };
