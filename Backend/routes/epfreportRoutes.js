const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { calculateSalaryPeriodDates } = require("../utils/salaryCycleHelper");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const { appendEmployeeBranchScope } = require("../utils/branchFeatureScope");

router.use(authMiddleware);

router.get('/c-report', requirePermission('reports_epf', 'view'), async (req, res) => {
  const { from_month: from, to_month: to, branch_id: branchId, department_id: departmentId, search } = req.query;
  const valid = value => typeof value === 'string' && /^(19\d{2}|20\d{2}|21\d{2})-(0[1-9]|1[0-2])$/.test(value);
  if (!valid(from) || !valid(to) || from > to) return res.status(400).json({ error: 'Select a valid month range with the start no later than the end.' });
  const [startYear, startMonth] = from.split('-').map(Number);
  const [endYear, endMonth] = to.split('-').map(Number);
  try {
    let query = `SELECT e.id AS employee_internal_id, e.employeeId AS employee_id,
      e.firstName AS first_name, e.lastName AS last_name, e.nic, e.epfNo AS epf_no,
      c.year, c.month, c.contribution_base, c.epf_employee, c.epf_employer
      FROM epf_etf_contributions c JOIN employees e ON e.id = c.employee_id
      WHERE (c.year > ? OR (c.year = ? AND c.month >= ?))
        AND (c.year < ? OR (c.year = ? AND c.month <= ?))`;
    let params = [startYear, startYear, startMonth, endYear, endYear, endMonth];
    if (branchId) { query += ' AND e.branchId = ?'; params.push(branchId); }
    if (departmentId) { query += ' AND e.departmentId = ?'; params.push(departmentId); }
    if (search && String(search).trim()) {
      query += ' AND (e.firstName LIKE ? OR e.lastName LIKE ? OR e.employeeId LIKE ? OR e.nic LIKE ? OR e.epfNo LIKE ?)';
      const term = `%${String(search).trim()}%`;
      params.push(term, term, term, term, term);
    }
    ({ query, params } = appendEmployeeBranchScope(req, 'reports_epf', query, params));
    query += ' ORDER BY e.employeeId, c.year, c.month';
    const [records] = await pool.query(query, params);
    res.json({ from_month: from, to_month: to, records });
  } catch (error) {
    console.error('C report error:', error);
    res.status(500).json({ error: 'Could not load C report.' });
  }
});

// Six explicit contribution months, including non-consecutive months and years.
router.get('/six-month', requirePermission('reports_epf', 'view'), async (req, res) => {
  const months = typeof req.query.months === 'string' ? req.query.months.split(',') : [];
  if (months.length !== 6 || new Set(months).size !== 6 || months.some(value => !/^(19\d{2}|20\d{2}|21\d{2})-(0[1-9]|1[0-2])$/.test(value))) {
    return res.status(400).json({ error: 'Select exactly six distinct months.' });
  }
  try {
    const periods = months.map(value => value.split('-').map(Number));
    let query = `SELECT e.id AS employee_internal_id, e.employeeId AS employee_id,
      e.firstName AS first_name, e.lastName AS last_name, e.nic, e.epfNo AS epf_no,
      c.year, c.month, c.contribution_base, c.epf_employee, c.epf_employer, c.etf_employer
      FROM epf_etf_contributions c JOIN employees e ON e.id = c.employee_id
      WHERE (${periods.map(() => '(c.year = ? AND c.month = ?)').join(' OR ')})`;
    let params = periods.flat();
    if (req.query.branch_id) { query += ' AND e.branchId = ?'; params.push(req.query.branch_id); }
    if (req.query.department_id) { query += ' AND e.departmentId = ?'; params.push(req.query.department_id); }
    if (req.query.search && String(req.query.search).trim()) {
      query += ' AND (e.firstName LIKE ? OR e.lastName LIKE ? OR e.employeeId LIKE ? OR e.nic LIKE ? OR e.epfNo LIKE ?)';
      const term = `%${String(req.query.search).trim()}%`;
      params.push(term, term, term, term, term);
    }
    ({ query, params } = appendEmployeeBranchScope(req, 'reports_epf', query, params));
    query += ' ORDER BY e.employeeId, c.year, c.month';
    const [rows] = await pool.query(query, params);
    res.json({ months: [...months].sort(), records: rows });
  } catch (error) {
    console.error('Six-month EPF report error:', error);
    res.status(500).json({ error: 'Could not load the six-month report.' });
  }
});

router.get("/monthly", async (req, res) => {
  try {
    const { dateFrom, dateTo, branch_id, department_id, payment_method_id, salary_type, type = "epf" ,search} = req.query;

    // The report component briefly requests data before its salary period has
    // been loaded.  Do not build a contribution query with NaN year/month
    // values during that initial render.
    if (!dateFrom || !dateTo || Number.isNaN(new Date(dateFrom).getTime()) || Number.isNaN(new Date(dateTo).getTime())) {
      return res.json([]);
    }

    const [settings] = await pool.execute(
      "SELECT salary_start_day, salary_end_day FROM company_settings LIMIT 1"
    );
    const salaryStartDay = settings[0]?.salary_start_day || 1;
    const salaryEndDay = settings[0]?.salary_end_day || 30;

    const { getSalaryPeriodForDate } = require("../utils/salaryCycleHelper");

    const startPeriod = getSalaryPeriodForDate(dateFrom, salaryStartDay, salaryEndDay);
    const endPeriod = getSalaryPeriodForDate(dateTo, salaryStartDay, salaryEndDay);

    let query = `
      SELECT 
        e.id AS employee_internal_id,
        e.employeeId AS employee_id,
        e.firstName AS first_name,
        e.lastName AS last_name,
        e.nic,
        e.epfNo AS epf_no,
        e.designationId AS designation_id,
        e.branchId AS branch_id,
        e.departmentId AS department_id,
        e.paymentMethodId AS payment_method_id,
        d.name AS position,
        SUM(c.worked_days) AS worked_days,
        SUM(c.epf_employee) AS employeeEPF,
        SUM(c.epf_employer) AS employerEPF,
        SUM(c.epf_employee + c.epf_employer) AS totalContribution,
        CASE WHEN COUNT(c.employee_id) > 0 AND COUNT(c.contribution_base) = COUNT(c.employee_id)
          THEN SUM(c.contribution_base) ELSE NULL END AS contributionBase
      FROM employees e
      LEFT JOIN epf_etf_contributions c 
        ON e.id = c.employee_id
        AND (
          (c.year > ? OR (c.year = ? AND c.month >= ?))
          AND
          (c.year < ? OR (c.year = ? AND c.month <= ?))
        )
      LEFT JOIN designations d ON e.designationId = d.id
      WHERE 1=1
    `;

    let params = [
      startPeriod.year, startPeriod.year, startPeriod.month,
      endPeriod.year, endPeriod.year, endPeriod.month
    ];

    if (branch_id) {
      query += " AND e.branchId = ?";
      params.push(branch_id);
    }
    if (department_id) {
      query += " AND e.departmentId = ?";
      params.push(department_id);
    }
    if (payment_method_id) {
      query += " AND e.paymentMethodId = ?";
      params.push(payment_method_id);
    }
    if (salary_type) {
      query += " AND e.salary_type = ?";
      params.push(salary_type);
    }
    if (type === "epf") {
      query += " AND e.epf_active = 1";
    } else if (type === "non_epf") {
      query += " AND e.epf_active = 0";
    }
 if (search) {
      query += ` AND (
        e.firstName LIKE ? 
        OR e.lastName LIKE ? 
        OR e.nic LIKE ?
        OR e.epfNo LIKE ?
        OR e.employeeId LIKE ?
      )`;

      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }
    // EPF and ETF reports are read-only views of Payroll EPF & ETF.
    ({ query, params } = appendEmployeeBranchScope(req, "epf_etf", query, params));
    query += " GROUP BY e.id ORDER BY e.employeeId ASC";

    // query() expands the scoped branch ID list used by IN (?).
    const [rows] = await pool.query(query, params);
    res.json(rows);

  } catch (err) {
    console.error("EPF Report Error:", err);
    res.status(500).json({ message: "Server Error" });
  }
});


router.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "OK", message: "EPF service is healthy" });
  } catch (err) {
    res.status(500).json({ status: "ERROR", message: err.message });
  }
});

module.exports = router;
