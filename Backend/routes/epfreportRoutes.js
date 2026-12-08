const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { calculateSalaryPeriodDates } = require("../utils/salaryCycleHelper");
const authMiddleware = require("../middleware/authMiddleware");
const { appendEmployeeBranchScope } = require("../utils/branchFeatureScope");

router.use(authMiddleware);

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
        SUM(c.epf_employee + c.epf_employer) AS totalContribution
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
