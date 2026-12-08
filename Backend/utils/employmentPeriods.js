function toDateOnly(value) {
  if (!value) return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const pad = (part) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function daysInclusive(startDate, endDate) {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  return Math.max(0, Math.round((end - start) / 86400000) + 1);
}

/**
 * Creates the original employment period when an employee first enters the
 * employment-period flow. It lets existing employees continue to work without
 * a one-off data migration before their next deactivate/rejoin action.
 */
async function ensureInitialEmploymentPeriod(employeeId, executor) {
  const [existing] = await executor.query(
    "SELECT id FROM employee_employment_periods WHERE employee_id = ? LIMIT 1",
    [employeeId],
  );
  if (existing.length) return;

  const [employees] = await executor.query(
    `SELECT dateJoined, deactivation_date, deactivation_reason, status
     FROM employees WHERE id = ? LIMIT 1`,
    [employeeId],
  );
  if (!employees.length) throw new Error("Employee not found");

  const employee = employees[0];
  const startDate = toDateOnly(employee.dateJoined);
  if (!startDate) throw new Error("Employee join date is required");

  const endDate = ["inactive", "pending_rejoin"].includes(employee.status)
    ? toDateOnly(employee.deactivation_date)
    : null;

  await executor.query(
    `INSERT INTO employee_employment_periods
       (employee_id, start_date, end_date, period_type, deactivation_reason)
     VALUES (?, ?, ?, 'initial', ?)`,
    [employeeId, startDate, endDate, employee.deactivation_reason || null],
  );
}

async function closeCurrentEmploymentPeriod(employeeId, endDate, reason, executor) {
  await ensureInitialEmploymentPeriod(employeeId, executor);
  const [result] = await executor.query(
    `UPDATE employee_employment_periods
     SET end_date = ?, deactivation_reason = ?
     WHERE employee_id = ? AND end_date IS NULL`,
    [endDate, reason || null, employeeId],
  );
  if (!result.affectedRows) throw new Error("No active employment period found");
}

async function startRejoinedEmploymentPeriod(employeeId, startDate, executor) {
  await ensureInitialEmploymentPeriod(employeeId, executor);
  const [openPeriods] = await executor.query(
    "SELECT id FROM employee_employment_periods WHERE employee_id = ? AND end_date IS NULL LIMIT 1",
    [employeeId],
  );
  if (openPeriods.length) throw new Error("Employee already has an active employment period");

  await executor.query(
    `INSERT INTO employee_employment_periods (employee_id, start_date, period_type)
     VALUES (?, ?, 'rejoin')`,
    [employeeId, startDate],
  );
}

async function isDateInEmploymentPeriod(employeeId, date, executor) {
  const [periods] = await executor.query(
    `SELECT 1
     FROM employee_employment_periods
     WHERE employee_id = ?
       AND start_date <= ?
       AND (end_date IS NULL OR end_date >= ?)
     LIMIT 1`,
    [employeeId, date, date],
  );

  if (periods.length) return true;

  // Legacy employees without an employment-period row retain the old cutoff
  // behaviour until they next enter the deactivate/rejoin flow.
  const [periodRows] = await executor.query(
    "SELECT 1 FROM employee_employment_periods WHERE employee_id = ? LIMIT 1",
    [employeeId],
  );
  if (periodRows.length) return false;

  const [employees] = await executor.query(
    "SELECT dateJoined, deactivation_date FROM employees WHERE id = ? LIMIT 1",
    [employeeId],
  );
  if (!employees.length) return false;
  const employee = employees[0];
  const joined = toDateOnly(employee.dateJoined);
  const deactivated = toDateOnly(employee.deactivation_date);
  return (!joined || date >= joined) && (!deactivated || date <= deactivated);
}

async function getEmploymentSegments(employeeId, rangeStart, rangeEnd, executor) {
  const [periods] = await executor.query(
    `SELECT
       GREATEST(start_date, ?) AS start_date,
       LEAST(COALESCE(end_date, ?), ?) AS end_date
     FROM employee_employment_periods
     WHERE employee_id = ?
       AND start_date <= ?
       AND (end_date IS NULL OR end_date >= ?)
     ORDER BY start_date`,
    [rangeStart, rangeEnd, rangeEnd, employeeId, rangeEnd, rangeStart],
  );

  if (periods.length) {
    return periods.map((period) => ({
      startDate: toDateOnly(period.start_date),
      endDate: toDateOnly(period.end_date),
    }));
  }

  const [hasAnyPeriod] = await executor.query(
    "SELECT 1 FROM employee_employment_periods WHERE employee_id = ? LIMIT 1",
    [employeeId],
  );
  if (hasAnyPeriod.length) return [];

  const [employees] = await executor.query(
    "SELECT dateJoined, deactivation_date FROM employees WHERE id = ? LIMIT 1",
    [employeeId],
  );
  if (!employees.length) return [];
  const employee = employees[0];
  const joined = toDateOnly(employee.dateJoined) || rangeStart;
  const deactivated = toDateOnly(employee.deactivation_date);
  const startDate = joined > rangeStart ? joined : rangeStart;
  const endDate = deactivated && deactivated < rangeEnd ? deactivated : rangeEnd;
  return startDate <= endDate ? [{ startDate, endDate }] : [];
}

function countSegmentDays(segments) {
  return segments.reduce((total, segment) => total + daysInclusive(segment.startDate, segment.endDate), 0);
}

module.exports = {
  toDateOnly,
  daysInclusive,
  ensureInitialEmploymentPeriod,
  closeCurrentEmploymentPeriod,
  startRejoinedEmploymentPeriod,
  isDateInEmploymentPeriod,
  getEmploymentSegments,
  countSegmentDays,
};
