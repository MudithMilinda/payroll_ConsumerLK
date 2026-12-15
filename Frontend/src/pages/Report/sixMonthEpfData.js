const amount = value => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
const sumMoney = values => values.reduce((sum, value) => sum + Math.round(value * 100), 0) / 100;

export function epfTotalContribution(record) {
  const employee = amount(record.epf_employee);
  const employer = amount(record.epf_employer);
  return employee == null || employer == null ? null : sumMoney([employee, employer]);
}

// Missing records remain missing; they are never inferred to be zero.
export function buildSixMonthEpfData(records, months, contributionFor) {
  const employees = new Map();
  for (const record of records) {
    const key = String(record.employee_internal_id);
    const period = `${record.year}-${String(record.month).padStart(2, '0')}`;
    if (!months.includes(period)) continue;
    if (!employees.has(key)) employees.set(key, { ...record, periods: {} });
    const employee = employees.get(key);
    if (employee.periods[period]) throw new Error('Duplicate contribution records were found for an employee and month.');
    employee.periods[period] = { earnings: amount(record.contribution_base), contribution: amount(contributionFor(record)) };
  }
  const rows = [...employees.values()].map(employee => {
    const contributions = months.map(month => employee.periods[month]?.contribution ?? null);
    return { ...employee, total: contributions.every(value => value !== null) ? sumMoney(contributions) : null };
  });
  const totals = {};
  for (const month of months) {
    const values = rows.map(row => row.periods[month]);
    totals[month] = {
      earnings: values.length && values.every(value => value?.earnings != null) ? sumMoney(values.map(value => value.earnings)) : null,
      contribution: values.length && values.every(value => value?.contribution != null) ? sumMoney(values.map(value => value.contribution)) : null,
    };
  }
  const total = rows.length && rows.every(row => row.total != null) ? sumMoney(rows.map(row => row.total)) : null;
  return { rows, totals, total };
}
