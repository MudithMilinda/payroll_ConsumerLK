const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { getSignedUrlForKey } = require("../utils/s3Utils");
const authMiddleware = require("../middleware/authMiddleware");
const { appendBranchScope, appendEmployeeBranchScope } = require("../utils/branchFeatureScope");
const { salaryIncludesOvertime } = require('../utils/overtimePaymentSchema');

router.use(authMiddleware);
router.get("/company-settings", async (req, res) => {
  try {
    const [settings] = await pool.query(
      `SELECT name, address, city, state, post_code, country, telephone, email, logo, salary_start_day, salary_end_day
       FROM company_settings 
       WHERE id = 1`
    );
    if (settings.length === 0) {
      return res.status(404).json({ error: "Company settings not found" });
    }

    const company = settings[0];

    if (company.logo) {
      company.logo = await getSignedUrlForKey(
        company.logo.replace(`https://${process.env.AWS_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/`, "")
      );
    }

    res.json(company);
  } catch (err) {
    console.error("GET /company-settings error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// router.get("/paysheet", async (req, res) => {
//   const { from_date, branch_id, department_id, search, payment_method_id, epf_status } = req.query;

//   if (!effectiveDate) {
//     return res.status(400).json({ error: "Month/Year is required" });
//   }

//   try {
//     // '2026-03-01' -> '2026-03'
//     const targetMonth = from_date.substring(0, 7); 

//     // Date format (LIKE '2026-03%') 
//     let where = `WHERE ms.month_year LIKE ? AND ms.status = 'Paid'`;
//     const params = [`${targetMonth}%` || '']; 

//     // EPF Status Filter - "0" 
//     if (epf_status !== undefined && epf_status !== null && epf_status !== '') {
//       where += " AND e.epf_active = ?"; 
//       params.push(epf_status);
//     }

//     if (branch_id && branch_id !== 'undefined' && branch_id !== '') {
//       where += " AND e.branchId = ?";
//       params.push(branch_id);
//     }

//     if (department_id && department_id !== 'undefined' && department_id !== '') {
//       where += " AND e.departmentId = ?";
//       params.push(department_id);
//     }

//     if (payment_method_id && payment_method_id !== 'undefined' && payment_method_id !== '') {
//       where += " AND e.paymentMethodId = ?";
//       params.push(payment_method_id);
//     }

//     if (search && search.trim() !== '') {
//       where += " AND (e.firstName LIKE ? OR e.lastName LIKE ? OR e.nic LIKE ? OR e.epfNo LIKE ? OR e.employeeId LIKE ?)";
//       const likeSearch = `%${search}%`;
//       params.push(likeSearch, likeSearch, likeSearch, likeSearch, likeSearch);
//     }


//   const [paysheets] = await pool.query(`
//     SELECT 
//       ms.id,
//       ms.employee_id,
//       e.employeeId AS employeeIdCode,
//       e.nic,
//       e.epfNo,
//       e.firstName,
//       e.lastName,
//       des.name AS designation,
//       d.name AS department,
//       ms.basic_salary AS basicSalary,
//       ms.total_allowances AS totalAllowances,
//       ms.total_deductions AS totalDeductions,
//       ms.net_pay AS netPay,
//       pm.method_name AS paymentMethodName,
//       ms.allowances_details AS allowances,
//       ms.deductions_details AS deductions
//     FROM monthly_salaries ms
//     JOIN employees e ON ms.employee_id = e.id
//     LEFT JOIN departments d ON e.departmentId = d.id
//     LEFT JOIN designations des ON e.designationId = des.id
//     LEFT JOIN payment_methods pm ON e.paymentMethodId = pm.id
//     ${where}
//     ORDER BY e.employeeId ASC
// `, params);

//     const [companySettings] = await pool.query(
//       `SELECT name, address, city, state, post_code, country, telephone, email, logo FROM company_settings WHERE id = 1`
//     );

//     const result = paysheets.map((p) => {

//       let parsedAllowances = [];
//       let parsedDeductions = [];
//       try {
//         parsedAllowances = typeof p.allowances === 'string' ? JSON.parse(p.allowances) : p.allowances || [];
//         parsedDeductions = typeof p.deductions === 'string' ? JSON.parse(p.deductions) : p.deductions || [];
//       } catch (e) { console.error("JSON parse error:", p.employee_id); }

//       return {
//         id: p.employee_id,
//         employeeCode: p.employeeIdCode || `EMP${String(p.employee_id).padStart(3, "0")}`,
//         name: `${p.firstName || ""} ${p.lastName || ""}`.trim(),
//         nic: p.nic, epfNo: p.epfNo, designation: p.designation, department: p.department,
//         paymentMethods: p.paymentMethodName,
//         basicSalary: Number(p.basicSalary) || 0,
//         allowances: parsedAllowances, deductions: parsedDeductions,
//         totalAllowances: Number(p.totalAllowances) || 0,
//         totalDeductions: Number(p.totalDeductions) || 0,
//         netPay: Number(p.netPay) || 0
//       };
//     });

//     let settings = companySettings.length > 0 ? companySettings[0] : null;

//     if (settings && settings.logo) {
//       settings.logo = await getSignedUrlForKey(
//         settings.logo.replace(`https://${process.env.AWS_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/`, "")
//       );
//     }


router.get("/paysheet", async (req, res) => {
  try {
    const { from_date, dateFrom, branch_id, department_id, search, epf_status, payment_method_id, salary_type, status } = req.query;
    const effectiveDate = from_date || dateFrom;

    if (!from_date) {
      return res.status(400).json({ error: "Date is required" });
    }

    const targetMonth = effectiveDate.toString().substring(0, 7);

    // 1. 
    let where = `WHERE ms.month_year LIKE ?`;
    let params = [`${targetMonth}%` || ''];

    // 2. Branch Filter
    if (branch_id && branch_id !== 'undefined' && branch_id !== 'null' && branch_id !== '') {

      where += " AND e.branchId = ?";
      params.push(branch_id);
    }

    // 3. Department Filter
    if (department_id && department_id !== 'undefined' && department_id !== 'null' && department_id !== '') {
      where += " AND e.departmentId = ?";
      params.push(department_id);
    }

    // 4. Search Filter
    if (search && search.trim() !== '') {
      where += " AND (e.firstName LIKE ? OR e.lastName LIKE ? OR e.employeeId LIKE ?)";
      const s = `%${search.trim()}%`;
      params.push(s, s, s);
    }


    if (epf_status !== undefined && epf_status !== null && epf_status !== '') {
      where += " AND e.epf_active = ?";
      params.push(epf_status);
    }

    // 6. Payment Method Filter
    if (payment_method_id && payment_method_id !== 'undefined' && payment_method_id !== 'null' && payment_method_id !== '') {
      where += " AND e.paymentMethodId = ?";
      params.push(payment_method_id);
    }
    
    if (salary_type && salary_type !== 'undefined' && salary_type !== 'null' && salary_type !== '') {
      where += " AND e.salary_type = ?";
      params.push(salary_type);
    }

    if (String(status || '').toLowerCase() === 'paid') {
      where += " AND LOWER(TRIM(COALESCE(ms.status, ''))) = 'paid'";
    } else if (['pending', 'unpaid'].includes(String(status || '').toLowerCase())) {
      where += " AND LOWER(TRIM(COALESCE(ms.status, ''))) <> 'paid'";
    }

    // Monthly Salary Report has its own branch-permission feature, separate
    // from both Basic Salary Report and Paysheet generation.
    ({ where, params } = appendBranchScope(req, "reports_monthly_salary", where, params, "e.branchId"));

    const [rows] = await pool.query(`
      SELECT 
        ms.id, ms.employee_id, e.employeeId AS employeeIdCode, e.nic, e.epfNo, e.firstName, e.lastName,
        des.name AS designation, d.name AS department,
        ms.basic_salary AS basicSalary, ms.total_allowances AS totalAllowances,
        ms.total_deductions AS totalDeductions, ms.tax_amount AS taxAmount, ms.net_pay AS netPay, ms.status AS status,
        pm.method_name AS paymentMethodName,
        ms.allowances_details AS allowances, ms.deductions_details AS deductions,
        ec.worked_days AS epf_worked_days, ec.contribution_base AS epf_base,
        ec.epf_employee AS epf_employee_contribution, ec.epf_employer AS epf_employer_contribution, ec.etf_employer AS etf_employer_contribution
      FROM monthly_salaries ms
      JOIN employees e ON ms.employee_id = e.id
      LEFT JOIN departments d ON e.departmentId = d.id
      LEFT JOIN designations des ON e.designationId = des.id
      LEFT JOIN payment_methods pm ON e.paymentMethodId = pm.id
      LEFT JOIN epf_etf_contributions ec ON ec.employee_id = ms.employee_id AND ec.month = ms.month AND ec.year = ms.year
      ${where}
      AND ms.id IN (
        SELECT latest.id
        FROM (
          SELECT MAX(id) AS id
          FROM monthly_salaries
          GROUP BY employee_id, month, year
        ) latest
      )
      ORDER BY e.employeeId ASC
    `, params);

    // Data Mapping
    const formattedEmployees = rows.map((p) => {
      let allowancesArray = [];
      let deductionsArray = [];
      try {
        allowancesArray = typeof p.allowances === 'string' ? JSON.parse(p.allowances) : (p.allowances || []);
        deductionsArray = typeof p.deductions === 'string' ? JSON.parse(p.deductions) : (p.deductions || []);
      } catch (err) { console.error("Parse error"); }

      return {
        id: p.employee_id,
        employeeCode: p.employeeIdCode,
        name: `${p.firstName || ""} ${p.lastName || ""}`.trim(),
        nic: p.nic, epfNo: p.epfNo,
        designation: p.designation || "-",
        department: p.department || "-",
        paymentMethods: p.paymentMethodName || "-",
        basicSalary: Number(p.basicSalary) || 0,
        allowances: allowancesArray,
        deductions: deductionsArray,
        totalAllowances: Number(p.totalAllowances) || 0,
        totalDeductions: Number(p.totalDeductions) || 0,
        taxAmount: Number(p.taxAmount) || 0,
        netPay: Number(p.netPay) || 0,
        status: p.status || 'Pending',
        epfWorkedDays: p.epf_worked_days != null ? Number(p.epf_worked_days) : null,
        epfBase: p.epf_base != null ? Number(p.epf_base) : null,
        epfEmployee: p.epf_employee_contribution != null ? Number(p.epf_employee_contribution) : null,
        epfEmployer: p.epf_employer_contribution != null ? Number(p.epf_employer_contribution) : null,
        etfEmployer: p.etf_employer_contribution != null ? Number(p.etf_employer_contribution) : null
      };
    });

    const [company] = await pool.query("SELECT * FROM company_settings LIMIT 1");

    return res.status(200).json({
      employees: formattedEmployees,
      companySettings: company[0] || null
    });

  } catch (err) {
    console.error("Query Error:", err);
    return res.status(500).json({ error: "Internal Server Error" });
  }
});

// router.get("/pay", async (req, res) => {
//   const { from_date, to_date, dateFrom, dateTo, branch_id, department_id, search, payment_method_id } = req.query;

//   const startDateStr = from_date || dateFrom;
//   const endDateStr = to_date || dateTo;

//   if (!startDateStr || !endDateStr) {
//     return res.status(400).json({ error: "From date and to date are required" });
//   }

//   try {
//     const start = new Date(startDateStr);
//     const end = new Date(endDateStr);

//     const startYear = start.getFullYear();
//     const startMonth = start.getMonth() + 1; 
//     const endYear = end.getFullYear();
//     const endMonth = end.getMonth() + 1;
//   let query = `
// SELECT 
//     e.employeeId AS employee_id,
//     e.firstName AS first_name,
//     e.lastName AS last_name,
//     e.nic,
//     e.epfNo AS epf_no,
//     d.name AS position,
//     SUM(c.worked_days) AS worked_days,
//     SUM(c.etf_employer) AS etf_employer_sum
// FROM employees e
// INNER JOIN epf_etf_contributions c ON e.id = c.employee_id
// LEFT JOIN designations d ON e.designationId = d.id
// `;

//     let whereConditions = `
//       WHERE (
//         (c.year > ? OR (c.year = ? AND c.month >= ?))
//         AND
//         (c.year < ? OR (c.year = ? AND c.month <= ?))
//       )
//     `;
//     let params = [startYear, startYear, startMonth, endYear, endYear, endMonth];

//     if (branch_id) {
//       whereConditions += " AND e.branchId = ?";
//       params.push(branch_id);
//     }
//     if (department_id) {
//       whereConditions += " AND e.departmentId = ?";
//       params.push(department_id);
//     }
//     if (payment_method_id) {
//       whereConditions += " AND e.paymentMethodId = ?";
//       params.push(payment_method_id);
//     }
//     if (search) {
//       whereConditions += ` AND (
//         e.firstName LIKE ? 
//         OR e.lastName LIKE ? 
//         OR e.nic LIKE ?
//         OR e.epfNo LIKE ?
//         OR e.employeeId LIKE ?
//       )`;
//       const like = `%${search}%`;
//       params.push(like, like, like, like, like);
//     }


//     query += " GROUP BY e.id ORDER BY e.employeeId";

//     const [rows] = await pool.query(query, params);

//     const result = rows.map(row => {

//       const type = row.salary_type || "Monthly";
//       const workedDays = Number(row.worked_days);
//       const workedShifts = Number(row.worked_shifts);

//       let contributionBase = 0;

//       switch (type) {

//         case "Monthly":
//           contributionBase = Number(row.base_amount) || Number(row.basic_salary) || 0;
//           break;

//         case "Daily":
//           contributionBase = (Number(row.daily_rate) || 0) * workedDays;
//           break;

//         case "Shift":
//           contributionBase = (Number(row.shift_rate) || 0) * workedShifts;
//           break;

//         case "Hybrid":
//           const base = Number(row.base_amount) || 0;
//           const baseDays = Number(row.base_days) || 0;
//           const extraRate = Number(row.extra_day_rate) || 0;
//           contributionBase = base + extraRate * Math.max(0, workedDays - baseDays);
//           break;

//         default:
//           contributionBase = Number(row.basic_salary) || 0;
//       }

//       const etf = row.has_epf ? Math.round(contributionBase * 0.03) : 0;

//       return {
//         id: row.internal_id,
//         employeeId: row.employeeId,
//         first_name: row.firstName,
//         last_name: row.lastName,
//         nic: row.nic,
//         epfNo: row.epfNo,
//         designation: row.designation,
//         worked_days: workedDays,
//         basicSalary: contributionBase,
//         employerETF: etf
//       };

//     });

//     res.json(result);

//   } catch (err) {
//     console.error("GET /pay (epf_etf_contributions) error:", err);
//     res.status(500).json({ error: "Server error" });
//   }
// });



router.get("/pay", async (req, res) => {
  const { dateFrom, dateTo, branch_id, department_id, payment_method_id, salary_type, search } = req.query;

  try {
    // --- Validate date strings ---
    if (!dateFrom || !dateTo) {
      return res.status(400).json({ error: "fromDate and toDate are required" });
    }

    const start = new Date(dateFrom);
    const end = new Date(dateTo);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return res.status(400).json({ error: "Invalid fromDate or toDate" });
    }

    const startYear = start.getFullYear();
    const startMonth = start.getMonth() + 1;
    const endYear = end.getFullYear();
    const endMonth = end.getMonth() + 1;

    // --- Base Query ---
    let query = `
      SELECT 
        e.id AS internal_id,
        e.employeeId,
        e.firstName,
        e.lastName,
        e.nic,
        e.epfNo,
        d.name AS designation,
        SUM(c.worked_days) AS worked_days,
        SUM(c.etf_employer) AS employeeETF
      FROM employees e
      LEFT JOIN epf_etf_contributions c ON e.id = c.employee_id
      LEFT JOIN designations d ON e.designationId = d.id
      WHERE (c.year > ? OR (c.year = ? AND c.month >= ?))
        AND (c.year < ? OR (c.year = ? AND c.month <= ?))
    `;

    let params = [startYear, startYear, startMonth, endYear, endYear, endMonth];

    // --- Filters ---
    if (branch_id) { query += " AND e.branchId = ?"; params.push(branch_id); }
    if (department_id) { query += " AND e.departmentId = ?"; params.push(department_id); }
    if (payment_method_id) { query += " AND e.paymentMethodId = ?"; params.push(payment_method_id); }
    if (salary_type) { query += " AND e.salary_type = ?"; params.push(salary_type); }
    if (search) {
      query += ` AND (e.firstName LIKE ? OR e.lastName LIKE ? OR e.nic LIKE ? OR e.epfNo LIKE ? OR e.employeeId LIKE ?)`;
      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }

    ({ query, params } = appendEmployeeBranchScope(req, "reports_etf", query, params));

    query += " GROUP BY e.id ORDER BY e.employeeId";

    // --- Execute Query ---
    const [rows] = await pool.query(query, params);

    const result = rows.map(row => ({
      id: row.internal_id,
      employee_id: row.employeeId,
      first_name: row.firstName,
      last_name: row.lastName,
      nic: row.nic,
      epf_no: row.epfNo,
      position: row.designation,
      worked_days: Number(row.worked_days || 0),
      employeeETF: Number(row.employeeETF || 0),
      basicSalary: 0
    }));

    res.json(result);

  } catch (err) {
    console.error("GET /pay error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

const { calculateBasicSalary, getAttendanceSummary } = require("../utils/salaryCalculator");
const { calculateSalaryPeriodDates } = require("../utils/salaryCycleHelper");
const { getEmploymentSegments, countSegmentDays } = require("../utils/employmentPeriods");

function toDateOnly(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function getEmployeePeriodEnd(periodEnd, deactivationDate) {
  const deactivationDay = toDateOnly(deactivationDate);
  return deactivationDay && deactivationDay < periodEnd ? deactivationDay : periodEnd;
}

function daysInclusive(startDate, endDate) {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  return Math.max(0, Math.round((end - start) / 86400000) + 1);
}

function segmentDatePredicate(column, segments) {
  return {
    sql: `(${segments.map(() => `${column} BETWEEN ? AND ?`).join(" OR ")})`,
    params: segments.flatMap((segment) => [segment.startDate, segment.endDate]),
  };
}

async function getAttendanceSummaryForSegments(employeeId, segments) {
  const summaries = await Promise.all(
    segments.map((segment) => getAttendanceSummary(employeeId, segment.startDate, segment.endDate)),
  );
  return summaries.reduce((total, summary) => Object.fromEntries(
    Object.keys(total).map((key) => [key, (total[key] || 0) + (summary[key] || 0)]),
  ), {});
}

router.post("/paysheet/generate", async (req, res) => {
  const { month, year, dateFrom, dateTo } = req.query;

  let startDate, endDate, monthValue, yearValue;

  if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
    const dateFromObj = new Date(dateFrom);
    monthValue = dateFromObj.getMonth() + 1;
    yearValue = dateFromObj.getFullYear();
  } else if (month && year) {
    monthValue = Number(month);
    yearValue = Number(year);

    const [companySettings] = await pool.query("SELECT salary_start_day, salary_end_day FROM company_settings LIMIT 1");

    if (companySettings.length > 0 && companySettings[0].salary_start_day && companySettings[0].salary_end_day) {
      const salaryStartDay = Number(companySettings[0].salary_start_day);
      const salaryEndDay = Number(companySettings[0].salary_end_day);
      const cycleDates = calculateSalaryPeriodDates(monthValue, yearValue, salaryStartDay, salaryEndDay);
      startDate = cycleDates.startDateStr;
      endDate = cycleDates.endDateStr;
    } else {
      const firstDay = new Date(yearValue, monthValue - 1, 1);
      const lastDay = new Date(yearValue, monthValue, 0);
      startDate = firstDay.toISOString().split("T")[0];
      endDate = lastDay.toISOString().split("T")[0];
    }
  } else {
    return res.status(400).json({ error: "Either (month & year) or (dateFrom & dateTo) is required" });
  }

  const periodDate = `${yearValue}-${String(monthValue).padStart(2, '0')}-01`;

  try {
    const [rules] = await pool.query(
      `SELECT * FROM allowance_rules 
       WHERE active = TRUE
       AND (effective_from IS NULL OR effective_from <= ?)
       AND (effective_to IS NULL OR effective_to >= ?)`,
      [endDate, startDate]
    );

    const [companySettings] = await pool.query(
      "SELECT is_saturday_workday, saturday_work_type, is_tax, is_sunday_workday FROM company_settings LIMIT 1"
    );
    const isSaturdayWorkday = companySettings.length > 0 && Number(companySettings[0].is_saturday_workday) === 1;
    const saturdayWorkType = companySettings.length > 0 ? companySettings[0].saturday_work_type : 'half_day';
    const isTexEnabled = companySettings.length > 0 && Number(companySettings[0].is_tax) === 1;
    const taxSlabs = isTexEnabled ? await require('../utils/taxSettings').loadTaxSlabs() : [];
    const isSundayWorkday = companySettings.length > 0 && companySettings[0].is_sunday_workday === 1;

    const [employeesForAllowances] = await pool.query(`
      SELECT 
        e.id,
        e.staffTypeId as employee_type_id,
        e.deactivation_date,
        COUNT(DISTINCT CASE WHEN a.is_absent = 0 AND (DAYOFWEEK(a.date) NOT IN (1, 7) OR (? = 1 AND DAYOFWEEK(a.date) = 1)) THEN a.date END) as weekday_working_days,
        COUNT(DISTINCT CASE WHEN a.is_absent = 0 AND DAYOFWEEK(a.date) = 7 THEN a.date END) as saturday_working_days,
        COUNT(DISTINCT CASE WHEN a.is_absent = 0 THEN a.date END) as total_working_days,
        (CASE WHEN COUNT(DISTINCT l.id) > 0 THEN 1 ELSE 0 END) as leave_days
      FROM employees e
      LEFT JOIN attendance a ON e.id = a.employee_id
        AND a.date BETWEEN ? AND ?
        AND (e.deactivation_date IS NULL OR a.date <= e.deactivation_date)
      LEFT JOIN leaves l ON e.id = l.employee_id
        AND l.status = 'Approved'
        AND (l.start_date <= ? AND l.end_date >= ?)
        AND (e.deactivation_date IS NULL OR l.start_date <= e.deactivation_date)
      WHERE (e.status = 'active' OR e.deactivation_date >= ?)
      GROUP BY e.id
    `, [isSundayWorkday ? 1 : 0, startDate, endDate, endDate, startDate, startDate]);

    const allowanceCalculations = [];

    for (const rule of rules) {
      const [tiers] = await pool.query(
        "SELECT * FROM allowance_rule_tiers WHERE rule_id = ? ORDER BY min_days DESC",
        [rule.id]
      );

      let applicableEmployees = employeesForAllowances;

      if (rule.applies_to === 'Employee Type') {
        const [selectedTypes] = await pool.query(
          "SELECT employee_type_id FROM allowance_rule_employee_types WHERE rule_id = ?",
          [rule.id]
        );
        const typeIds = selectedTypes.map(t => t.employee_type_id);
        if (typeIds.length > 0) {
          applicableEmployees = employeesForAllowances.filter(e => typeIds.includes(e.employee_type_id));
        } else {
          applicableEmployees = employeesForAllowances.filter(e => e.employee_type_id === rule.employee_type_id);
        }
      }

      // Respect the employee-level Effective From set while editing a
      // Selected Employees rule. This report route also generates allowance
      // rows, so it must match the main payroll-generation behaviour.
      const [customAmountsRows] = await pool.query(
        `SELECT employee_id, amount,
                DATE_FORMAT(effective_from, '%Y-%m-%d') AS effective_from
         FROM allowance_rule_employees WHERE rule_id = ?`,
        [rule.id]
      );
      const customAmountsMap = {};
      const employeeStartMap = {};
      customAmountsRows.forEach(r => {
        customAmountsMap[r.employee_id] = r.amount;
        employeeStartMap[r.employee_id] = r.effective_from;
      });

      if (rule.applies_to === 'Selected Employees') {
        applicableEmployees = employeesForAllowances.filter(e => {
          if (!(e.id in customAmountsMap)) return false;
          const employeeEffectiveFrom = employeeStartMap[e.id];
          return !employeeEffectiveFrom || employeeEffectiveFrom <= endDate;
        });

        applicableEmployees = await Promise.all(applicableEmployees.map(async (emp) => {
          const employeeEffectiveFrom = employeeStartMap[emp.id];
          if (!employeeEffectiveFrom || employeeEffectiveFrom <= startDate) return emp;
          const employeeAllowanceEnd = getEmployeePeriodEnd(endDate, emp.deactivation_date);

          const [[counts]] = await pool.query(
            `SELECT
               COUNT(DISTINCT CASE WHEN a.is_absent = 0 AND
                 (DAYOFWEEK(a.date) NOT IN (1, 7) OR (? = 1 AND DAYOFWEEK(a.date) = 1))
                 THEN a.date END) AS weekday_working_days,
               COUNT(DISTINCT CASE WHEN a.is_absent = 0 AND DAYOFWEEK(a.date) = 7
                 THEN a.date END) AS saturday_working_days,
               COUNT(DISTINCT CASE WHEN a.is_absent = 0 THEN a.date END) AS total_working_days,
               CASE WHEN COUNT(DISTINCT l.id) > 0 THEN 1 ELSE 0 END AS leave_days
             FROM attendance a
             LEFT JOIN leaves l ON l.employee_id = a.employee_id
               AND l.status = 'Approved'
               AND l.start_date <= ? AND l.end_date >= ?
             WHERE a.employee_id = ? AND a.date BETWEEN ? AND ?`,
            [isSundayWorkday ? 1 : 0, employeeAllowanceEnd, employeeEffectiveFrom, emp.id, employeeEffectiveFrom, employeeAllowanceEnd]
          );
          return { ...emp, ...counts };
        }));
      }

      for (const emp of applicableEmployees) {
        let amount = 0;
        let qualifies = true;

        if (emp.total_working_days < rule.min_days) {
          qualifies = false;
        }

        if (rule.require_full_attendance && emp.leave_days > 0) {
          qualifies = false;
        }

        if (qualifies) {
          const empCustomAmt = customAmountsMap[emp.id];
          const hasCustomAmt = empCustomAmt !== undefined && empCustomAmt !== null;

          if (rule.type === 'Fixed' || rule.type === 'Conditional') {
            amount = hasCustomAmt ? Number(empCustomAmt) : rule.fixed_amount;
          } else if (rule.type === 'Attendance Based') {
            const ratePerDay = rule.fixed_amount || 0;
            const weekdayAmount = emp.weekday_working_days * ratePerDay;
            let saturdayAmount = 0;
            if (isSaturdayWorkday && emp.saturday_working_days > 0) {
              const saturdayRate = saturdayWorkType === 'half_day' ? ratePerDay * 0.5 : ratePerDay;
              saturdayAmount = emp.saturday_working_days * saturdayRate;
            }
            amount = weekdayAmount + saturdayAmount;
          } else if (rule.type === 'Tier Based') {
            const tier = tiers.find(t => emp.total_working_days >= t.min_days);
            if (tier) {
              amount = tier.amount;
            }
          }
        }

        if (amount > 0) {
          allowanceCalculations.push([emp.id, rule.id, periodDate, emp.total_working_days, emp.leave_days > 0, amount]);
        }
      }
    }

    if (allowanceCalculations.length > 0) {
      await pool.query(
        `INSERT INTO employee_allowances 
        (employee_id, rule_id, month, working_days, has_leave, calculated_amount)
        VALUES ?
        ON DUPLICATE KEY UPDATE calculated_amount = VALUES(calculated_amount)`,
        [allowanceCalculations]
      );
    }

    const [allEmployees] = await pool.query(
      "SELECT id, employeeId, departmentId, status, deactivation_date, epf_active, salary_type FROM employees WHERE status = 'active' OR deactivation_date >= ?",
      [startDate]
    );

    for (let emp of allEmployees) {
      const [legacySalary] = await pool.query('SELECT allowances_details FROM monthly_salaries WHERE employee_id = ? AND month = ? AND year = ? ORDER BY id DESC LIMIT 1', [emp.id, monthValue, yearValue]);
      if (legacySalary.length && salaryIncludesOvertime(legacySalary[0].allowances_details)) continue;
      const employmentSegments = await getEmploymentSegments(emp.id, startDate, endDate, pool);
      if (!employmentSegments.length) continue;
      const employeeEndDate = employmentSegments[employmentSegments.length - 1].endDate;
      const payableDays = countSegmentDays(employmentSegments);
      const isPartialDeactivationPeriod = payableDays < daysInclusive(startDate, endDate);
      const payablePeriodRatio = payableDays / daysInclusive(startDate, endDate);

      const [bsRows] = await pool.query(
        `SELECT * 
         FROM basic_salaries 
         WHERE employee_id = ? 
           AND effective_from <= ? 
           AND (effective_to IS NULL OR effective_to >= ?)
         ORDER BY effective_from DESC
         LIMIT 1`,
        [emp.employeeId, employeeEndDate, employeeEndDate]
      );

      if (bsRows.length === 0) continue;

      const salaryConfig = bsRows[0];
      const fullPeriodSalaryCalc = await calculateBasicSalary(emp.id, salaryConfig, startDate, endDate, emp.salary_type);
      const salaryType = fullPeriodSalaryCalc.salary_type;
      const salaryCalc = salaryType === "Monthly"
        ? fullPeriodSalaryCalc
        : await Promise.all(employmentSegments.map((segment) => calculateBasicSalary(
          emp.id, salaryConfig, segment.startDate, segment.endDate, emp.salary_type,
        )));
      let basicSalary = salaryType === "Monthly"
        ? fullPeriodSalaryCalc.basic_salary
        : salaryCalc.reduce((total, calc) => total + (Number(calc.basic_salary) || 0), 0);
      let calculationDetails = salaryType === "Monthly"
        ? fullPeriodSalaryCalc.calculation_details
        : `Calculated across ${employmentSegments.length} active employment period(s)`;
      if (salaryType === "Monthly" && isPartialDeactivationPeriod) {
        basicSalary = Number((basicSalary * payablePeriodRatio).toFixed(2));
        calculationDetails = `${calculationDetails}; prorated for ${payableDays}/${daysInclusive(startDate, endDate)} active employment days`;
      }
      const attendanceSummary = await getAttendanceSummaryForSegments(emp.id, employmentSegments);
      const attendanceData = salaryType === "Monthly" ? fullPeriodSalaryCalc.attendance_data : null;
      if (attendanceData) {
        if (attendanceData.workedDays !== undefined) {
          attendanceSummary.workedDays = attendanceData.workedDays;
        }
        if (attendanceData.shiftsWorked !== undefined) {
          attendanceSummary.workedShifts = attendanceData.shiftsWorked;
        }
      }

      let totalAllowances = 0;
      let totalDeductions = 0;
      let allowancesList = [];
      let deductionsList = [];

      const [ruleAlls] = await pool.query(
        `SELECT ea.calculated_amount as amount, ar.name as type, ar.type AS rule_type, ar.also_deduct
         FROM employee_allowances ea 
         JOIN allowance_rules ar ON ea.rule_id = ar.id 
         WHERE ea.employee_id = ? AND ea.month = ?`,
        [emp.id, periodDate]
      );
      ruleAlls.forEach(a => {
        const shouldProrate = isPartialDeactivationPeriod && ["Fixed", "Conditional"].includes(a.rule_type);
        const amt = Number(((Number(a.amount) || 0) * (shouldProrate ? payablePeriodRatio : 1)).toFixed(2));
        totalAllowances += amt;
        allowancesList.push({ type: a.type, amount: amt, description: `Rule-based: ${a.type}` });
        if (Number(a.also_deduct) === 1 && amt > 0) {
          totalDeductions += amt;
          deductionsList.push({ type: a.type, amount: amt, description: `Rule-based deduction: ${a.type}` });
        }
      });

      const [incentiveRows] = await pool.query(
        `SELECT bsi.amount, it.name AS type, it.also_deduct
         FROM basic_salary_incentives bsi
         JOIN incentive_types it ON bsi.incentive_type_id = it.id
         WHERE bsi.basic_salary_id = ?`,
        [salaryConfig.id]
      );
      incentiveRows.forEach((inc) => {
        const amt = Number(((Number(inc.amount) || 0) * (isPartialDeactivationPeriod ? payablePeriodRatio : 1)).toFixed(2));
        if (amt <= 0) return;
        totalAllowances += amt;
        allowancesList.push({ type: inc.type, amount: amt, description: `Fixed Incentive: ${inc.type}` });
        if (Number(inc.also_deduct) === 1) {
          totalDeductions += amt;
          deductionsList.push({ type: inc.type, amount: amt, description: `Fixed Incentive deduction: ${inc.type}` });
        }
      });




      const deductionDates = segmentDatePredicate("d.start_date", employmentSegments);
      const [deds] = await pool.query(
        `SELECT d.amount, d.description, do.name as type 
         FROM deductions d 
         JOIN deduction_options do ON d.deduction_option_id = do.id 
         WHERE d.employee_id = ? AND ${deductionDates.sql}`,
        [emp.id, ...deductionDates.params]
      );
      deds.forEach(d => {
        const amt = Number(d.amount) || 0;
        totalDeductions += amt;
        deductionsList.push({ type: d.type, amount: amt, description: d.description });
      });

      const [epfRecord] = await pool.query(
        `SELECT * FROM epf_etf_contributions WHERE employee_id = ? AND year = ? AND month = ?`,
        [emp.id, yearValue, monthValue]
      );

      if (Number(emp.epf_active) !== 0) {
        if (epfRecord.length > 0 && !isPartialDeactivationPeriod) {
          const epfDeduction = Number(epfRecord[0].epf_employee) || 0;
          if (epfDeduction > 0) {
            totalDeductions += epfDeduction;
            deductionsList.push({ type: "EPF Employee Contribution", amount: epfDeduction, description: "EPF (Saved Record)" });
          }
        } else if (salaryConfig.has_epf) {
          const epfDeduction = basicSalary * (Number(salaryConfig.epf_rate_employee || 0) / 100);
          if (epfDeduction > 0) {
            totalDeductions += epfDeduction;
            deductionsList.push({ type: "EPF Employee Contribution", amount: epfDeduction, description: `Employee EPF at ${salaryConfig.epf_rate_employee}%` });
          }
        }
      }

      const lateAbsentDates = segmentDatePredicate("date", employmentSegments);
      const [lateAbsents] = await pool.query(
        `SELECT type, SUM(amount) as total_amount, SUM(deduction_value) as total_value, AVG(rate) as avg_rate 
         FROM late_absent_records 
         WHERE employee_id = ? AND ${lateAbsentDates.sql} AND status = 'approved'
         GROUP BY type`,
        [emp.id, ...lateAbsentDates.params]
      );
      lateAbsents.forEach(agg => {
        const amt = Number(agg.total_amount) || 0;
        totalDeductions += amt;
        deductionsList.push({
          type: `Total ${agg.type.charAt(0).toUpperCase() + agg.type.slice(1)} Deduction`,
          amount: amt,
          description: `${agg.total_value} units @ ${agg.avg_rate}/unit`
        });
      });

      const [earlyOuts] = await pool.query(
        `SELECT SUM(amount) as total_amount, SUM(deduction_value) as total_value, AVG(rate) as avg_rate 
         FROM early_out_records 
         WHERE employee_id = ? AND ${lateAbsentDates.sql} AND status = 'approved'`,
        [emp.id, ...lateAbsentDates.params]
      );
      if (earlyOuts.length > 0 && earlyOuts[0].total_amount) {
        const amt = Number(earlyOuts[0].total_amount) || 0;
        totalDeductions += amt;
        deductionsList.push({
          type: 'Total Early Out Deduction',
          amount: amt,
          description: `${earlyOuts[0].total_value} mins @ ${earlyOuts[0].avg_rate}/unit`
        });
      }

      const commissionDates = segmentDatePredicate("start_date", employmentSegments);
      const [comms] = await pool.query(
        `SELECT SUM(amount) as total_amount FROM commissions WHERE employee_id = ? AND ${commissionDates.sql}`,
        [emp.id, ...commissionDates.params]
      );
      if (comms.length > 0 && comms[0].total_amount) {
        const amt = Number(comms[0].total_amount) || 0;
        totalAllowances += amt;
        allowancesList.push({ type: 'Commissions', amount: amt, description: 'Total commissions for period' });
      }

      const [loans] = await pool.query(
        `SELECT l.*, lo.name as loan_type
         FROM loans l
         LEFT JOIN loan_options lo ON l.loanOptionId = lo.id
         WHERE l.employee_id = ? AND l.status = 'approved' AND l.applicableFrom <= ?`,
        [emp.id, endDate]
      );
      for (const loan of loans) {
        const salaryDate = new Date(yearValue, monthValue - 1, 1);
        const monthName = salaryDate.toLocaleString('default', { month: 'short' });
        const monthStr = `${monthName} ${yearValue}`;

         const [paymentRows] = await pool.query(
          `SELECT payment_amount, payment_source, status 
           FROM loan_payments 
           WHERE loan_id = ? AND month = ?`,
          [loan.id, monthStr]
        );

        let amountPaidBySalary = 0;

        for (const p of paymentRows) {
          const amt = Number(p.payment_amount) || 0;
          const source = (p.payment_source || "").toLowerCase();
          if (source === 'salary') {
            amountPaidBySalary += amt;
          }
        }

        let deductionAmount = amountPaidBySalary;

        if (deductionAmount > 0) {
          totalDeductions += deductionAmount;
          deductionsList.push({
            type: `${loan.loan_type || "Loan"} Deduction`,
            amount: deductionAmount,
            description: `${loan.purpose} - ${monthStr}`,
            loanId: loan.id
          });
        }
      }

      const advanceDates = segmentDatePredicate("payment_date", employmentSegments);
      const [advances] = await pool.query(
        `SELECT SUM(amount) as total_amount FROM advance_payments WHERE employee_id = ? AND ${advanceDates.sql}`,
        [emp.id, ...advanceDates.params]
      );
      if (advances.length > 0 && advances[0].total_amount) {
        const amt = Number(advances[0].total_amount) || 0;
        totalDeductions += amt;
        deductionsList.push({ type: 'Advance Payment', amount: amt, description: 'Advances taken this month' });
      }

      // Calculate tax based on company settings (APIT - Sri Lanka)
      const grossSalary = basicSalary + totalAllowances;
      const taxAmount = require('../utils/taxSettings').calculateTax(grossSalary, taxSlabs);
      const netPay = grossSalary - taxAmount - totalDeductions;

      await pool.query(
        `INSERT INTO monthly_salaries 
         (employee_id, month, year, month_year, basic_salary, salary_type, calculation_details, 
          worked_days, total_days, shifts_worked, net_pay, total_deductions, total_allowances, 
          tax_amount, allowances_details, deductions_details, status) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
         ON DUPLICATE KEY UPDATE
          month_year = VALUES(month_year),
          basic_salary = VALUES(basic_salary),
          salary_type = VALUES(salary_type),
          calculation_details = VALUES(calculation_details),
          worked_days = VALUES(worked_days),
          total_days = VALUES(total_days),
          shifts_worked = VALUES(shifts_worked),
          net_pay = VALUES(net_pay),
          total_deductions = VALUES(total_deductions),
          total_allowances = VALUES(total_allowances),
          tax_amount = VALUES(tax_amount),
          allowances_details = VALUES(allowances_details),
          deductions_details = VALUES(deductions_details),
          status = 'Pending'`,
        [
          emp.id, monthValue, yearValue, periodDate,
          basicSalary, salaryType, calculationDetails,
          attendanceSummary.workedDays, attendanceSummary.totalDays, attendanceSummary.workedShifts,
          netPay, totalDeductions, totalAllowances, taxAmount,
          JSON.stringify(allowancesList), JSON.stringify(deductionsList)
        ]
      );
    }

    res.json({ message: "Paysheet generated/updated successfully with full integration" });
  } catch (err) {
    console.error("POST /paysheet/generate error:", err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
