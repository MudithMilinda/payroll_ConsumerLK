const { getSalaryPeriodForDate } = require("./salaryCycleHelper");

/**
 * Get the additional basic sums for an employee in a given period
 * @param {number} employeeId - Internal employee ID (integer)
 * @param {string} dateOrMonthYear - A date inside the period or the month_year string (YYYY-MM-01)
 * @param {Object} connection - MySQL pool or transaction connection
 * @returns {Promise<Object>} Object containing totals for ot, late, early_out, and absent
 */
async function getAdditionalBasicsForEmployee(employeeId, dateOrMonthYear, connection) {
  // Determine correct monthYear string (first of month)
  let monthYear = dateOrMonthYear;
  
  if (!dateOrMonthYear || typeof dateOrMonthYear !== "string") {
    // Fallback if date is invalid or an object
    const dateStr = dateOrMonthYear instanceof Date 
      ? dateOrMonthYear.toISOString().split("T")[0] 
      : new Date().toISOString().split("T")[0];
    monthYear = dateStr;
  }

  if (!monthYear.endsWith("-01")) {
    const [settings] = await connection.query("SELECT salary_start_day, salary_end_day FROM company_settings WHERE id = 1");
    const salaryStartDay = settings.length > 0 ? Number(settings[0].salary_start_day) : 1;
    const salaryEndDay = settings.length > 0 ? Number(settings[0].salary_end_day) : null;
    const period = getSalaryPeriodForDate(monthYear, salaryStartDay, salaryEndDay);
    monthYear = `${period.year}-${String(period.month).padStart(2, '0')}-01`;
  }

  // Get employee's employee type to match 'Employee Type' rules
  const [empRows] = await connection.query("SELECT staffTypeId FROM employees WHERE id = ?", [employeeId]);
  if (empRows.length === 0) {
    return {
      ot_allowance: 0,
      late_allowance: 0,
      early_out_allowance: 0,
      absent_allowance: 0,
      total_individual_allowance: 0
    };
  }
  const employeeTypeId = empRows[0].staffTypeId;

  // Select active rules for this employee in this month
  const [rules] = await connection.query(
    `SELECT 
       ar.id, 
       ar.type, 
       ar.fixed_amount, 
       ar.applies_to,
       ar.include_in_ot, 
       ar.include_in_late, 
       ar.include_in_early_out, 
       ar.include_in_absent,
       are.amount AS custom_amount
     FROM allowance_rules ar
     LEFT JOIN allowance_rule_employees are ON ar.id = are.rule_id AND are.employee_id = ?
     LEFT JOIN allowance_rule_employee_types aret ON ar.id = aret.rule_id AND aret.employee_type_id = ?
     WHERE ar.active = TRUE
       AND (ar.effective_from IS NULL OR ar.effective_from <= ?)
       AND (ar.effective_to IS NULL OR ar.effective_to >= ?)
       AND (
         ar.applies_to = 'All Employees'
         OR (ar.applies_to = 'Employee Type' AND aret.employee_type_id IS NOT NULL)
         OR (ar.applies_to = 'Selected Employees' AND are.employee_id IS NOT NULL)
       )`,
    [employeeId, employeeTypeId, monthYear, monthYear]
  );

  let ot_allowance = 0;
  let late_allowance = 0;
  let early_out_allowance = 0;
  let absent_allowance = 0;
  let total_individual_allowance = 0;

  for (const rule of rules) {
    let amount = 0;
    if (rule.applies_to === "Selected Employees" && rule.custom_amount !== null) {
      amount = Number(rule.custom_amount) || 0;
    } else {
      amount = Number(rule.fixed_amount) || 0;
    }

    if (rule.include_in_ot === 1) ot_allowance += amount;
    if (rule.include_in_late === 1) late_allowance += amount;
    if (rule.include_in_early_out === 1) early_out_allowance += amount;
    if (rule.include_in_absent === 1) absent_allowance += amount;
    total_individual_allowance += amount;
  }

  return {
    ot_allowance,
    late_allowance,
    early_out_allowance,
    absent_allowance,
    total_individual_allowance
  };
}

module.exports = { getAdditionalBasicsForEmployee };
