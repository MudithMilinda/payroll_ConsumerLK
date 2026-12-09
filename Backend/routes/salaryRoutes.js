const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const { isMonthLocked } = require("../utils/checkPayrolllock");
const { calculateBasicSalary, getAttendanceSummary, getCompleteSalaryBreakdown } = require("../utils/salaryCalculator");
const { calculateSalaryPeriodDates } = require("../utils/salaryCycleHelper");
const { getEmploymentSegments, countSegmentDays } = require("../utils/employmentPeriods");
const { allowedBranchIds, appendBranchScope, appendEmployeeBranchScope, canAccessEmployeeBranch } = require("../utils/branchFeatureScope");
const { ensureAbsentCycleSchema, absentCycle } = require('../utils/absentCycle');

// ---------------------------------------------------------------------------
// Helper: month-difference between an "applicable from" month (e.g. an
// employee's EPF start month, stored as "YYYY-MM" or "YYYY-MM-DD") and the
// month/year currently being processed. Negative → the target month is
// BEFORE the applicable-from month, so the rule shouldn't apply yet.
// Mirrors the frontend's getEpfApplicableMonthIndex.
// ---------------------------------------------------------------------------
function getEpfApplicableMonthIndex(applicableFrom, targetMonth, targetYear) {
  if (!applicableFrom) return null;

  let startYear;
  let startMonthIndex;
  if (typeof applicableFrom === "string") {
    const [yearPart, monthPart] = applicableFrom.split("-").map(Number);
    startYear = yearPart;
    startMonthIndex = (monthPart || 1) - 1;
  } else {
    const startDate = new Date(applicableFrom);
    if (Number.isNaN(startDate.getTime())) return null;
    startYear = startDate.getFullYear();
    startMonthIndex = startDate.getMonth();
  }

  if (!Number.isFinite(startYear) || !Number.isFinite(startMonthIndex)) return null;

  const startMonth = new Date(startYear, startMonthIndex, 1);
  const targetDate = new Date(Number(targetYear), Number(targetMonth) - 1, 1);

  return (
    (targetDate.getFullYear() - startMonth.getFullYear()) * 12 +
    (targetDate.getMonth() - startMonth.getMonth())
  );
}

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

async function calculateAndUpsertRuleAllowances(startDate, endDate, periodMonthDate, branchIds = null) {
  const deleteCalculatedAllowances = async () => {
    let query = `DELETE ea FROM employee_allowances ea
      JOIN employees e ON e.id = ea.employee_id
      WHERE ea.month = ?`;
    const params = [periodMonthDate];
    if (Array.isArray(branchIds)) {
      if (!branchIds.length) query += " AND 1 = 0";
      else {
        query += " AND e.branchId IN (?)";
        params.push(branchIds);
      }
    }
    await pool.query(query, params);
  };

  const [rules] = await pool.query(
    `SELECT * FROM allowance_rules
     WHERE active = TRUE
       AND (effective_from IS NULL OR effective_from <= ?)
       AND (effective_to IS NULL OR effective_to >= ?)`,
    [endDate, startDate]
  );

  if (rules.length === 0) {
    await deleteCalculatedAllowances();
    return 0;
  }

  const [companySettings] = await pool.query(
    "SELECT is_saturday_workday, saturday_work_type, is_sunday_workday FROM company_settings LIMIT 1"
  );
  const isSaturdayWorkday = companySettings.length > 0 && companySettings[0].is_saturday_workday === 1;
  const saturdayWorkType = companySettings.length > 0 ? companySettings[0].saturday_work_type : 'half_day';
  const isSundayWorkday = companySettings.length > 0 && companySettings[0].is_sunday_workday === 1;

  let employeeQuery = `SELECT
      e.id,
      e.staffTypeId as employee_type_id,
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
     WHERE (e.status = 'active' OR e.deactivation_date >= ?)`;
  const employeeParams = [isSundayWorkday ? 1 : 0, startDate, endDate, endDate, startDate, startDate];
  if (Array.isArray(branchIds)) {
    if (!branchIds.length) employeeQuery += " AND 1 = 0";
    else {
      employeeQuery += " AND e.branchId IN (?)";
      employeeParams.push(branchIds);
    }
  }
  employeeQuery += " GROUP BY e.id";
  const [employees] = await pool.query(employeeQuery, employeeParams);

  const calculations = [];

  for (const rule of rules) {
    const [tiers] = await pool.query(
      "SELECT * FROM allowance_rule_tiers WHERE rule_id = ? ORDER BY min_days DESC",
      [rule.id]
    );

    let applicableEmployees = employees;

    if (rule.applies_to === "Employee Type") {
      const [selectedTypes] = await pool.query(
        "SELECT employee_type_id FROM allowance_rule_employee_types WHERE rule_id = ?",
        [rule.id]
      );
      const typeIds = selectedTypes.map((row) => row.employee_type_id);

      if (typeIds.length > 0) {
        applicableEmployees = employees.filter((emp) => typeIds.includes(emp.employee_type_id));
      } else {
        applicableEmployees = employees.filter((emp) => emp.employee_type_id === rule.employee_type_id);
      }
    }

    // A selected employee can have a later start date than the rule itself.
    // This must be considered here (the payroll generation path), not only in
    // the allowance preview endpoint.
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

    if (rule.applies_to === "Selected Employees") {
      applicableEmployees = employees.filter((emp) => {
        if (!(emp.id in customAmountsMap)) return false;
        const employeeEffectiveFrom = employeeStartMap[emp.id];
        return !employeeEffectiveFrom || employeeEffectiveFrom <= endDate;
      });

      // When an employee starts in the middle of this pay period, only their
      // attendance (and approved leave) from that date may affect allowance.
      applicableEmployees = await Promise.all(applicableEmployees.map(async (emp) => {
        const employeeEffectiveFrom = employeeStartMap[emp.id];
        if (!employeeEffectiveFrom || employeeEffectiveFrom <= startDate) return emp;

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
          [isSundayWorkday ? 1 : 0, endDate, employeeEffectiveFrom, emp.id, employeeEffectiveFrom, endDate]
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

        if (rule.type === "Fixed" || rule.type === "Conditional") {
          amount = hasCustomAmt ? Number(empCustomAmt) : rule.fixed_amount;
        } else if (rule.type === "Attendance Based") {
          const ratePerDay = rule.fixed_amount || 0;
          const weekdayAmount = emp.weekday_working_days * ratePerDay;

          let saturdayAmount = 0;
          if (isSaturdayWorkday && emp.saturday_working_days > 0) {
            const saturdayRate = saturdayWorkType === 'half_day' ? ratePerDay * 0.5 : ratePerDay;
            saturdayAmount = emp.saturday_working_days * saturdayRate;
          }

          amount = weekdayAmount + saturdayAmount;
        } else if (rule.type === "Tier Based") {
          const tier = tiers.find((row) => emp.total_working_days >= row.min_days);
          if (tier) {
            amount = emp.total_working_days * tier.amount;
          }
        }
      }

      if (amount > 0) {
        calculations.push([
          emp.id,
          rule.id,
          periodMonthDate,
          emp.total_working_days,
          emp.leave_days > 0,
          amount,
        ]);
      }
    }
  }

  await deleteCalculatedAllowances();

  if (calculations.length > 0) {
    await pool.query(
      `INSERT INTO employee_allowances
       (employee_id, rule_id, month, working_days, has_leave, calculated_amount)
       VALUES ?
       ON DUPLICATE KEY UPDATE
         working_days = VALUES(working_days),
         has_leave = VALUES(has_leave),
         calculated_amount = VALUES(calculated_amount)`,
      [calculations]
    );
  }

  return calculations.length;
}

async function getCompanySettings(req, res) {
  try {
    const [settings] = await pool.query(
      `SELECT name, address, city, state, post_code, country, telephone, email, logo
       FROM company_settings
       WHERE id = 1`
    );
    if (settings.length === 0) {
      return res.status(404).json({ error: "Company settings not found" });
    }
    const company = settings[0];

    if (company.logo) {
      const { getSignedUrlForKey } = require("../utils/s3Utils");
      company.logo = await getSignedUrlForKey(
        company.logo.replace(
          `https://${process.env.AWS_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/`,
          ""
        )
      );
    }
    res.json(company);
  } catch (err) {
    console.error("GET /company-settings error:", err);
    res.status(500).json({ error: "Server error" });
  }
}
router.get("/company-settings", authMiddleware, getCompanySettings);

async function getSalaryRecords(req, res) {
  const { month, year, dateFrom, dateTo } = req.query;

  if (!dateFrom || !dateTo) {
    if (!month || !year) {
      return res.status(400).json({ error: "Month and year or date range required" });
    }
  }

  try {
    let where = "";
    let params = [];

    if (dateFrom && dateTo) {
      where = "ms.month_year BETWEEN ? AND ?";
      params.push(dateFrom, dateTo);
    } else {
      where = "ms.month = ? AND ms.year = ?";
      params.push(Number(month), Number(year));
    }
    ({ where, params } = appendBranchScope(req, "salary_sheet", where, params, "e.branchId"));

    const [salaries] = await pool.query(
      `SELECT
        ms.id,
        ms.employee_id,
        e.employeeId AS employeeId,
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employeeName,
        ms.month,
        ms.year,
        ms.basic_salary AS basicSalary,
        ms.net_pay AS netPay,
        ms.tax_amount AS taxAmount,
        ms.total_deductions AS totalDeductions,
        ms.total_allowances AS totalAllowances,
        ms.status,
        ms.salary_type AS salaryType,
        ms.allowances_details AS allowances,
        ms.deductions_details AS deductions,
        ms.worked_days AS workedDays,
        (SELECT COUNT(DISTINCT DATE(a.date))
         FROM attendance a
         WHERE a.employee_id = ms.employee_id
           AND a.is_absent = 0
           AND a.date BETWEEN (
             CASE
               WHEN cs.salary_start_day IS NULL OR cs.salary_end_day IS NULL THEN ms.month_year
               WHEN cs.salary_start_day <= cs.salary_end_day THEN
                 DATE_ADD(ms.month_year, INTERVAL LEAST(cs.salary_start_day, DAY(LAST_DAY(ms.month_year))) - 1 DAY)
               ELSE
                 DATE_ADD(
                   DATE_SUB(ms.month_year, INTERVAL 1 MONTH),
                   INTERVAL LEAST(
                     cs.salary_start_day,
                     DAY(LAST_DAY(DATE_SUB(ms.month_year, INTERVAL 1 MONTH)))
                   ) - 1 DAY
                 )
             END
           ) AND (
             CASE
               WHEN cs.salary_start_day IS NULL OR cs.salary_end_day IS NULL THEN LAST_DAY(ms.month_year)
               ELSE
                 DATE_ADD(ms.month_year, INTERVAL LEAST(cs.salary_end_day, DAY(LAST_DAY(ms.month_year))) - 1 DAY)
             END
           )
        ) AS totalWorkedDays,
        ms.total_days AS totalDaysPeriod,
        ms.shifts_worked AS shiftsWorked,
        e.image,
        d.name AS department,
        e.departmentId,
        des.name AS designation,
        e.epfNo,
        pm.method_name AS paymentMethod,
        (SELECT COUNT(DISTINCT DATE(a.date))
         FROM attendance a
         WHERE a.employee_id = ms.employee_id AND a.is_absent = 1
           AND a.date BETWEEN (
             CASE
               WHEN cs.salary_start_day IS NULL OR cs.salary_end_day IS NULL THEN ms.month_year
               WHEN cs.salary_start_day <= cs.salary_end_day THEN DATE_ADD(ms.month_year, INTERVAL LEAST(cs.salary_start_day, DAY(LAST_DAY(ms.month_year))) - 1 DAY)
               ELSE DATE_ADD(DATE_SUB(ms.month_year, INTERVAL 1 MONTH), INTERVAL LEAST(cs.salary_start_day, DAY(LAST_DAY(DATE_SUB(ms.month_year, INTERVAL 1 MONTH)))) - 1 DAY)
             END
           ) AND (
             CASE
               WHEN cs.salary_start_day IS NULL OR cs.salary_end_day IS NULL THEN LAST_DAY(ms.month_year)
               ELSE DATE_ADD(ms.month_year, INTERVAL LEAST(cs.salary_end_day, DAY(LAST_DAY(ms.month_year))) - 1 DAY)
             END
           )) AS absentDays,
        e.accountNumber,
        e.bankName,
        e.bankLocation AS branch,
        ec.epf_employer AS epfEmployer,
        ec.etf_employer AS etfEmployer,
        ec.worked_days AS epf_worked_days,
        ec.contribution_base AS epf_base,
        ec.epf_employee AS epf_employee_contribution,
        COALESCE((
          SELECT COALESCE(adts.sunday_shifts, 0) + COALESCE(adts.holiday_shifts, 0)
          FROM attendance_day_type_summary adts
          WHERE adts.employee_id = ms.employee_id
            AND adts.period_start = (
              CASE
                WHEN cs.salary_start_day IS NULL OR cs.salary_end_day IS NULL THEN ms.month_year
                WHEN cs.salary_start_day <= cs.salary_end_day THEN
                  DATE_ADD(ms.month_year, INTERVAL LEAST(cs.salary_start_day, DAY(LAST_DAY(ms.month_year))) - 1 DAY)
                ELSE
                  DATE_ADD(
                    DATE_SUB(ms.month_year, INTERVAL 1 MONTH),
                    INTERVAL LEAST(
                      cs.salary_start_day,
                      DAY(LAST_DAY(DATE_SUB(ms.month_year, INTERVAL 1 MONTH)))
                    ) - 1 DAY
                  )
              END
            )
            AND adts.period_end = (
              CASE
                WHEN cs.salary_start_day IS NULL OR cs.salary_end_day IS NULL THEN LAST_DAY(ms.month_year)
                ELSE
                  DATE_ADD(ms.month_year, INTERVAL LEAST(cs.salary_end_day, DAY(LAST_DAY(ms.month_year))) - 1 DAY)
              END
            )
          LIMIT 1
        ), 0) AS otDays
       FROM monthly_salaries ms
       JOIN employees e ON ms.employee_id = e.id
       LEFT JOIN departments d ON e.departmentId = d.id
       LEFT JOIN designations des ON e.designationId = des.id
       LEFT JOIN payment_methods pm ON e.paymentMethodId = pm.id
       LEFT JOIN epf_etf_contributions ec
         ON ec.employee_id = ms.employee_id
         AND ec.month = ms.month
         AND ec.year = ms.year
       LEFT JOIN (
         SELECT salary_start_day, salary_end_day
         FROM company_settings
         ORDER BY id DESC
         LIMIT 1
       ) cs ON 1 = 1
       WHERE ${where}
         AND ms.id IN (
           SELECT latest.id
           FROM (
             SELECT MAX(id) AS id
             FROM monthly_salaries
             GROUP BY employee_id, month, year
           ) latest
         )`,
      params
    );
    const result = salaries.map((sal) => {
      const totalWorkedDays = sal.totalWorkedDays != null ? Number(sal.totalWorkedDays) : null;
      const otDays = Number(sal.otDays) || 0;
      const normalWorkedDays = totalWorkedDays != null ? Math.max(0, totalWorkedDays - otDays) : null;

      return {
      id: sal.id,
      employeeId: sal.employeeId || null,
      employeeName: sal.employeeName,
      netPay: sal.netPay,
      taxAmount: Number(sal.taxAmount) || 0,
      totalDeductions: sal.totalDeductions,
      totalAllowances: sal.totalAllowances,
      status: sal.status,
      salaryType: sal.salaryType || "Monthly",
      month: new Date(2000, sal.month - 1, 1).toLocaleString("en", { month: "long" }),
      year: sal.year,
      basicSalary: sal.basicSalary,
      workedDays: sal.epf_worked_days != null ? Number(sal.epf_worked_days) : normalWorkedDays,
      totalDays: totalWorkedDays,
      shiftsWorked: sal.shiftsWorked ?? null,
      otDays,
      absentDays: Number(sal.absentDays) || 0,
      epfNumber: sal.epfNo,
      paymentMethod: sal.paymentMethod,
      epfEmployer: sal.epfEmployer != null ? Number(sal.epfEmployer) : null,
      etfEmployer: sal.etfEmployer != null ? Number(sal.etfEmployer) : null,
      epfBase: sal.epf_base != null ? Number(sal.epf_base) : null,
      epfEmployee: sal.epf_employee_contribution != null ? Number(sal.epf_employee_contribution) : null,
      employee: {
        image: sal.image || "/placeholder.svg",
        department: sal.department,
        departmentId: String(sal.departmentId),
        designation: sal.designation,
        bankDetails: {
          accountNumber: sal.accountNumber,
          bankName: sal.bankName,
          branch: sal.branch,
        },
      },
      deductions: sal.deductions ? JSON.parse(sal.deductions) : [],
      allowances: sal.allowances ? JSON.parse(sal.allowances) : [],
    }});
    res.json(result);
  } catch (err) {
    console.error("GET /salaries error:", err);
    res.status(500).json({ error: "Server error" });
  }
}
router.get("/", authMiddleware, requirePermission("salary_sheet", "view"), getSalaryRecords);

router.get("/departments", authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, name
       FROM departments
       ORDER BY name`
    );
    res.json(rows);
  } catch (error) {
    console.error("Error fetching departments:", error);
    res.status(500).json({ error: "Failed to fetch departments" });
  }
});

router.post("/basicsalary", authMiddleware, async (req, res) => {
  const { employee_id, basic_salary, has_epf, epf_rate_employee, effective_from } = req.body;
  const userRole = req.user.role;
  if (!employee_id || !basic_salary || !effective_from) {
    return res.status(400).json({ error: "employee_id, basic_salary, and effective_from are required" });
  }
  try {
    const locked = await isMonthLocked(effective_from);
    if (locked && userRole !== "admin") {
      return res.status(403).json({ error: "This month is locked. Only admin can create." });
    }

    const [employee] = await pool.query(
      `SELECT id, employeeId FROM employees WHERE employeeId = ?`,
      [employee_id]
    );
    if (employee.length === 0) {
      return res.status(404).json({ error: `Employee with employeeId ${employee_id} not found` });
    }
    await pool.query(
      `INSERT INTO basic_salaries (employee_id, basic_salary, has_epf, epf_rate_employee, effective_from, epf_rate_employer, has_etf, etf_rate)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        employee_id,
        Number(basic_salary),
        has_epf || false,
        Number(epf_rate_employee) || 8,
        effective_from,
        12,
        true,
        3,
      ]
    );
    res.json({ message: `Basic salary added successfully for employee ${employee_id}` });
  } catch (err) {
    console.error("POST /basicsalary error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.post("/generate", authMiddleware, requirePermission("salary_sheet", "create"), async (req, res) => {
  const { month, year, dateFrom, dateTo } = req.query;
  const userRole = req.user.role;
  if (!month || !year) {
    return res.status(400).json({ error: "Month and year are required" });
  }

  try {
    await ensureAbsentCycleSchema();
    const [companySettings] = await pool.query("SELECT salary_start_day, salary_end_day, absent_cycle_end_day, probation_months, nopay_calculation_type, weekday_absent_amount, saturday_absent_amount, is_tax, loan_deduction_mode FROM company_settings WHERE id = 1 LIMIT 1");
    const absentPeriod = absentCycle(month, year, companySettings[0]?.absent_cycle_end_day);
    const taxSlabs = Number(companySettings[0]?.is_tax) === 1 ? await require('../utils/taxSettings').loadTaxSlabs() : [];


    let startDate, endDate;

    if (dateFrom && dateTo) {
      startDate = dateFrom;
      endDate = dateTo;
    } else if (companySettings.length > 0 && companySettings[0].salary_start_day && companySettings[0].salary_end_day) {
      const salaryStartDay = Number(companySettings[0].salary_start_day);
      const salaryEndDay = Number(companySettings[0].salary_end_day);

      const cycleDates = calculateSalaryPeriodDates(month, year, salaryStartDay, salaryEndDay);
      startDate = cycleDates.startDateStr;
      endDate = cycleDates.endDateStr;

      console.log(`✓ Using salary cycle: ${startDate} to ${endDate}`);
    } else {
      const firstDay = new Date(year, month - 1, 1);
      const lastDay = new Date(year, month, 0);
      startDate = firstDay.toISOString().split("T")[0];
      endDate = lastDay.toISOString().split("T")[0];

      console.log(`⚠ Using calendar month: ${startDate} to ${endDate}`);
    }

    const monthYear = `${year}-${String(month).padStart(2, '0')}-01`;
    const locked = await isMonthLocked(monthYear);
    if (locked && userRole !== "admin") {
      return res.status(403).json({ error: "This month is locked. Only admin can generate." });
    }

    const firstDate = startDate;
    const lastDate = endDate;

    const branchIds = allowedBranchIds(req, "salary_sheet");
    await calculateAndUpsertRuleAllowances(firstDate, lastDate, monthYear, branchIds);

    let employeeQuery = "SELECT e.id, e.employeeId, e.departmentId, e.designationId, e.dateJoined, e.deactivation_date, e.salary_type, e.epf_active, e.epf_applicable_month FROM employees e WHERE (e.status = 'active' OR e.deactivation_date >= ?)";
    let employeeParams = [startDate];
    ({ query: employeeQuery, params: employeeParams } = appendEmployeeBranchScope(req, "salary_sheet", employeeQuery, employeeParams));
    const [employees] = await pool.query(employeeQuery, employeeParams);
    let processed = 0;
    let skipped = 0;
    let created = 0;
    let updated = 0;
    let unchanged = 0;

    for (let emp of employees) {
      const employmentSegments = await getEmploymentSegments(emp.id, firstDate, lastDate, pool);
      if (!employmentSegments.length) {
        skipped++;
        continue;
      }
      const employeeEndDate = employmentSegments[employmentSegments.length - 1].endDate;
      const payableDays = countSegmentDays(employmentSegments);
      const isPartialDeactivationPeriod = payableDays < daysInclusive(firstDate, lastDate);
      const payablePeriodRatio = payableDays / daysInclusive(firstDate, lastDate);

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
      if (bsRows.length === 0) {
        skipped++;
        continue;
      }

      const salaryConfig = bsRows[0];

      const fullPeriodSalaryCalc = await calculateBasicSalary(
        emp.id, salaryConfig, firstDate, lastDate, emp.salary_type,
      );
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
        calculationDetails = `${calculationDetails}; prorated for ${payableDays}/${daysInclusive(firstDate, lastDate)} active employment days`;
      }

      const attendanceSummary = await getAttendanceSummaryForSegments(emp.id, employmentSegments);
      const attendanceData = salaryType === "Monthly"
        ? fullPeriodSalaryCalc.attendance_data
        : null;
      if (attendanceData) {
        if (attendanceData.workedDays !== undefined) {
          attendanceSummary.workedDays = attendanceData.workedDays;
        }
        if (attendanceData.shiftsWorked !== undefined) {
          attendanceSummary.workedShifts = attendanceData.shiftsWorked;
        }
      }

      // totalDeductions/deductionsList are declared here (ahead of the
      // rule-based allowances block right below) so that BOTH the rule-based
      // allowances (also_deduct on allowance_rules) and the fixed incentives
      // (also_deduct on incentive_types) can mirror straight into deductions —
      // same net-zero pattern already used for Overtime further down. The
      // regular deductions/EPF/loans/etc. blocks below just keep pushing onto
      // these same variables.
      let totalDeductions = 0;
      let deductionsList = [];

      // ar.also_deduct: when the rule itself was created with "Also deduct this
      // amount (net-zero on net pay)" ticked, mirror the calculated amount into
      // deductions too — net pay unchanged, but shown on both sides.
      const [alls] = await pool.query(
        `SELECT ea.rule_id, ea.calculated_amount AS amount, ar.name as type, ar.type AS rule_type, ar.also_deduct
         FROM employee_allowances ea
         JOIN allowance_rules ar ON ea.rule_id = ar.id
         WHERE ea.employee_id = ? AND ea.month = ?`,
        [emp.id, monthYear]
      );
      let totalAllowances = 0;
      let allowancesList = alls.map((a) => {
        const shouldProrate = isPartialDeactivationPeriod && ["Fixed", "Conditional"].includes(a.rule_type);
        const amt = Number(((Number(a.amount) || 0) * (shouldProrate ? payablePeriodRatio : 1)).toFixed(2));
        totalAllowances += amt;
        if (Number(a.also_deduct) === 1 && amt > 0) {
          totalDeductions += amt;
          deductionsList.push({
            type: a.type,
            amount: amt,
            description: `Rule-based (Mirrored Deduction): ${a.type}`,
            ruleId: a.rule_id,
          });
        }
        return { type: a.type, amount: amt, description: `Rule-based: ${a.type}`, ruleId: a.rule_id };
      });

      // Include active fixed Incentive components (Performance Incentive, Travel Incentive, etc.)
      const [incentiveRows] = await pool.query(
        `SELECT bsi.amount, it.name AS type, it.also_deduct
         FROM basic_salary_incentives bsi
         JOIN incentive_types it ON bsi.incentive_type_id = it.id
         WHERE bsi.basic_salary_id = ?`,
        [salaryConfig.id]
      );
      incentiveRows.forEach((inc) => {
        const amt = Number(((Number(inc.amount) || 0) * (isPartialDeactivationPeriod ? payablePeriodRatio : 1)).toFixed(2));
        if (amt > 0) {
          totalAllowances += amt;
          allowancesList.push({
            type: inc.type,
            amount: amt,
            description: `Fixed Incentive: ${inc.type}`
          });
          // Incentive type is flagged "also_deduct" (tick was checked in
          // Incentive Types Setup) -> mirror the same amount into deductions.
          // Net pay stays the same, but it now shows on both sides of the
          // breakdown, same as Overtime does further below.
          if (Number(inc.also_deduct) === 1) {
            totalDeductions += amt;
            deductionsList.push({
              type: inc.type,
              amount: amt,
              description: `Fixed Incentive (Mirrored Deduction): ${inc.type}`
            });
          }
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

      const deductionGroups = {};
      deds.forEach((d) => {
        const type = d.type || "Deduction";
        const amt = Number(d.amount) || 0;
        if (!deductionGroups[type]) {
          deductionGroups[type] = { amount: 0, descriptions: [] };
        }
        deductionGroups[type].amount += amt;
        if (d.description) deductionGroups[type].descriptions.push(d.description);
      });

      Object.entries(deductionGroups).forEach(([type, data]) => {
        totalDeductions += data.amount;
        deductionsList.push({
          type,
          amount: data.amount,
          description: data.descriptions.join("; "),
        });
      });

      // ---------------------------------------------------
      // --- Leave Deductions Removed (Now handled by lateabsent records) ---
      // ---------------------------------------------------

      // -------------------------------------------------------------------
      // --- EPF & ETF Calculation Logic (Source from Contribution Table) ---
      // -------------------------------------------------------------------

      const lateAbsentDates = segmentDatePredicate("date", employmentSegments);
      const absentSegments = absentPeriod ? await getEmploymentSegments(emp.id, absentPeriod.startDate, absentPeriod.endDate, pool) : employmentSegments;
      const absentDates = absentSegments.length ? segmentDatePredicate("date", absentSegments) : { sql: '1 = 0', params: [] };
      const [lateAbsents] = await pool.query(
        `SELECT 
          type,
          SUM(amount) AS total_amount
         FROM late_absent_records
         WHERE employee_id = ? AND ((type = 'absent' AND ${absentDates.sql}) OR (type = 'late' AND ${lateAbsentDates.sql})) AND status = 'approved'
         GROUP BY type`,
        [emp.id, ...absentDates.params, ...lateAbsentDates.params]
      );

      let totalAbsentAmount = 0;
      let totalLateAmount = 0;
      lateAbsents.forEach(agg => {
        if (agg.type === 'absent') {
          totalAbsentAmount = Number(agg.total_amount) || 0;
        } else if (agg.type === 'late') {
          totalLateAmount = Number(agg.total_amount) || 0;
        }
      });
         const [earlyOuts] = await pool.query(
        `SELECT 
          SUM(amount) AS total_amount,
          SUM(deduction_value) AS total_value,
          AVG(rate) AS avg_rate
         FROM early_out_records
         WHERE employee_id = ? AND ${lateAbsentDates.sql} AND status = 'approved'`,
        [emp.id, ...lateAbsentDates.params]
      );

      const totalEarlyOutAmount = Number(earlyOuts[0].total_amount) || 0;


      // Check if a contribution record already exists for this employee/month/year
      const [epfRecords] = await pool.query(
        "SELECT * FROM epf_etf_contributions WHERE employee_id = ? AND month = ? AND year = ?",
        [emp.id, Number(month), Number(year)]
      );
      const epfRecord = epfRecords[0];

      let epfEtfBase = basicSalary;
      let epfEmployeeContribution = 0;
      let epfEmployerContribution = 0;
      let etfEmployerContribution = 0;

      const epfRateEmployee = Number(salaryConfig.epf_rate_employee) || 8;
      const epfRateEmployer = Number(salaryConfig.epf_rate_employer) || 12;
      const etfRate = Number(salaryConfig.etf_rate) || 3;

      // If the employee has an "EPF Applicable From" month set, EPF/ETF should
      // only start being calculated from that month onward. Before it, treat
      // this employee the same as epf_active = 0 for this payroll run.
      const epfNotYetApplicable = emp.epf_applicable_month
        ? getEpfApplicableMonthIndex(emp.epf_applicable_month, month, year) < 0
        : false;

      if (Number(emp.epf_active) === 0 || epfNotYetApplicable) {
        epfEtfBase = 0;
        epfEmployeeContribution = 0;
        epfEmployerContribution = 0;
        etfEmployerContribution = 0;
      } else if (epfRecord && !isPartialDeactivationPeriod) {
        // Use values from the official statutory contribution table
        epfEtfBase = Number(epfRecord.contribution_base) || 0;
        epfEmployeeContribution = Number(epfRecord.epf_employee) || 0;
        epfEmployerContribution = Number(epfRecord.epf_employer) || 0;
        etfEmployerContribution = Number(epfRecord.etf_employer) || 0;
        
        // Update worked days to match the statutory table
        if (epfRecord.worked_days != null) {
          attendanceSummary.workedDays = Number(epfRecord.worked_days);
        }
      } else {
        // Fallback calculation if no statutory record exists
        if (salaryType === 'Monthly') {
          epfEtfBase = Math.max(0, basicSalary - totalAbsentAmount);
        }
        
        epfEmployeeContribution = epfEtfBase * (epfRateEmployee / 100);
        epfEmployerContribution = epfEtfBase * (epfRateEmployer / 100);
        etfEmployerContribution = epfEtfBase * (etfRate / 100);
      }


      // Add EPF Employee contribution to deductions list
      if (epfEmployeeContribution > 0) {
        deductionsList.push({
          type: "EPF Employee Contribution",
          amount: epfEmployeeContribution,
          description: `EPF (${epfRateEmployee}%) on Base Rs.${epfEtfBase.toFixed(2)}`,
        });
        totalDeductions += epfEmployeeContribution;
      }

      // Add Late/Absent/EarlyOut deductions after EPF (they don't affect EPF base except for Monthly)
      lateAbsents.forEach((agg) => {
        const totalDed = Number(agg.total_amount) || 0;
        totalDeductions += totalDed;
        const unit = agg.type === 'late' ? 'mins' : 'days';
        // Note: For Monthly, 'absent' was already used to reduce epfEtfBase, 
        // but it still needs to be a deduction from the gross salary.
        deductionsList.push({
          type: `Total ${agg.type.charAt(0).toUpperCase() + agg.type.slice(1)} Deduction`,
          amount: totalDed,
          description: `Total approved ${agg.type} deductions`,
        });
      });
      
      // Add EarlyOut deductions
      if (totalEarlyOutAmount > 0) {
        totalDeductions += totalEarlyOutAmount;
        deductionsList.push({
          type: "Total Early Out Deduction",
          amount: totalEarlyOutAmount,
          description: `${earlyOuts[0].total_value || 0} mins @ ${Number(earlyOuts[0].avg_rate || 0).toFixed(2)}/unit`,
        });
      }


      const overtimeDates = segmentDatePredicate("ot.date", employmentSegments);
      const [ots] = await pool.query(
        `SELECT ot.*
         FROM overtime_records ot
         WHERE ot.employee_id = ? AND ${overtimeDates.sql} AND ot.status = 'approved'`,
        [emp.id, ...overtimeDates.params]
      );
      let otSummary = {};
      let totalOvertime = 0;
      ots.forEach((ot) => {
        const amt = Number(ot.amount) || 0;
        totalOvertime += amt;
        const type = ot.overtime_type || "Overtime";
        if (!otSummary[type]) otSummary[type] = { hours: 0, amount: 0 };
        otSummary[type].hours += Number(ot.ot_hours) || 0;
        otSummary[type].amount += amt;
      });
      let otDescription = Object.entries(otSummary)
        .map(([type, data]) => `${type}: ${data.hours.toFixed(2)} hrs, Rs ${data.amount.toFixed(2)}`)
        .join("; ");
      if (totalOvertime > 0) {
        allowancesList.push({ type: "Overtime", amount: totalOvertime, description: otDescription });
        totalAllowances += totalOvertime;
      }

      const commissionDates = segmentDatePredicate("start_date", employmentSegments);
      const [comms] = await pool.query(
        `SELECT commission_name AS type, amount, description
         FROM commissions
         WHERE employee_id = ? AND ${commissionDates.sql}`,
        [emp.id, ...commissionDates.params]
      );

      const commissionGroups = {};
      comms.forEach((comm) => {
        const type = comm.type || "Commission";
        const amt = Number(comm.amount) || 0;
        if (!commissionGroups[type]) {
          commissionGroups[type] = { amount: 0, descriptions: [] };
        }
        commissionGroups[type].amount += amt;
        if (comm.description) {
          commissionGroups[type].descriptions.push(comm.description);
        }
      });

      Object.entries(commissionGroups).forEach(([type, data]) => {
        totalAllowances += data.amount;
        allowancesList.push({
          type,
          amount: data.amount,
          description: data.descriptions.join("; "),
        });
      });


      const advanceDates = segmentDatePredicate("payment_date", employmentSegments);
      const [advances] = await pool.query(
        `SELECT amount, payment_date
         FROM advance_payments
         WHERE employee_id = ? AND ${advanceDates.sql}`,
        [emp.id, ...advanceDates.params]
      );
      
      let totalAdvance = 0;
      advances.forEach((adv) => {
        totalAdvance += Number(adv.amount) || 0;
      });
      if (totalAdvance > 0) {
        deductionsList.push({
          type: "Advance Payment",
          amount: totalAdvance,
          description: "Advance payments taken this month",
        });
        totalDeductions += totalAdvance;
      }

      const [loans] = await pool.query(
        `SELECT l.*, lo.name as loan_type
         FROM loans l
         LEFT JOIN loan_options lo ON l.loanOptionId = lo.id
         WHERE l.employee_id = ? AND l.status = 'approved' AND l.applicableFrom <= ?`,
        [emp.id, lastDate]
      );

      const loanDeductionGroups = {}; // type -> { amount, entries: [{loanId, amount, description}] }

      for (const loan of loans) {
      
        const salaryDate = new Date(year, month - 1, 1);
        const monthName = salaryDate.toLocaleString('default', { month: 'short' });
        const monthStr = `${monthName} ${year}`;

        // Manual mode preserves the existing workflow: only a loan payment entered
        // with Salary as its source is deducted. Auto mode records this month's
        // installment as paid when salary is generated, so the loan ledger and
        // remaining balance immediately match the paysheet deduction.
        if (companySettings[0]?.loan_deduction_mode === 'auto') {
          const [[existingSalaryPayment]] = await pool.query(
            `SELECT id, status, payment_amount FROM loan_payments
             WHERE loan_id = ? AND month = ? AND LOWER(COALESCE(payment_source, '')) = 'salary'
             LIMIT 1`,
            [loan.id, monthStr]
          );

          if (existingSalaryPayment?.status === 'pending') {
            // Also settle pending entries created by earlier salary generations.
            const installmentAmount = Number(existingSalaryPayment.payment_amount) || 0;
            if (installmentAmount > 0) {
              await pool.query(
                `UPDATE loan_payments
                 SET status = 'paid', payment_date = NOW(),
                     remarks = 'Auto-deducted during salary generation'
                 WHERE id = ?`,
                [existingSalaryPayment.id]
              );
              await pool.query(
                `UPDATE loans
                 SET totalPaid = totalPaid + ?,
                     remainingBalance = GREATEST(0, remainingBalance - ?),
                     paid_installments = paid_installments + 1
                 WHERE id = ?`,
                [installmentAmount, installmentAmount, loan.id]
              );
              await pool.query(
                `UPDATE loans SET status = 'finished'
                 WHERE id = ? AND remainingBalance <= 0`,
                [loan.id]
              );
            }
          } else if (!existingSalaryPayment) {
            const installmentAmount = Math.min(
              Number(loan.monthlyPayment) || 0,
              Math.max(0, Number(loan.remainingBalance) || 0)
            );

            if (installmentAmount > 0) {
              await pool.query(
                `INSERT INTO loan_payments
                 (loan_id, employee_id, payment_date, payment_amount, reference_no, remarks, payment_source, status, month)
                 VALUES (?, ?, NOW(), ?, 'SALARY-AUTO', 'Auto-deducted during salary generation', 'Salary', 'paid', ?)`,
                [loan.id, emp.id, installmentAmount, monthStr]
              );

              await pool.query(
                `UPDATE loans
                 SET totalPaid = totalPaid + ?,
                     remainingBalance = GREATEST(0, remainingBalance - ?),
                     paid_installments = paid_installments + 1
                 WHERE id = ?`,
                [installmentAmount, installmentAmount, loan.id]
              );

              await pool.query(
                `UPDATE loans
                 SET status = 'finished'
                 WHERE id = ? AND remainingBalance <= 0`,
                [loan.id]
              );
            }
          }
        }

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
          if (source === 'salary' && String(p.status).toLowerCase() !== 'skipped') {
            amountPaidBySalary += amt;
          }
        }

        let deductionAmount = amountPaidBySalary;
        const type = `${loan.loan_type || "Loan"} Deduction`;

        if (deductionAmount > 0) {
          totalDeductions += deductionAmount;
          if (!loanDeductionGroups[type]) {
            loanDeductionGroups[type] = { amount: 0, entries: [] };
          }
          loanDeductionGroups[type].amount += deductionAmount;
          loanDeductionGroups[type].entries.push({
            loanId: loan.id,
            amount: deductionAmount,
            description: `${loan.purpose} - ${monthStr}`,
          });

          // Upsert a 'pending' loan payment so the repayment schedule shows it immediately
          const [existingPending] = await pool.query(
            `SELECT id, status FROM loan_payments WHERE loan_id = ? AND month = ? AND payment_source = 'Salary'`,
            [loan.id, monthStr]
          );
          if (existingPending.length === 0) {
            await pool.query(
              `INSERT INTO loan_payments (loan_id, employee_id, payment_date, payment_amount, reference_no, remarks, payment_source, status, month)
               VALUES (?, ?, NULL, ?, 'SALARY-AUTO', 'Scheduled - Auto-deducted from Salary', 'Salary', 'pending', ?)`,
              [loan.id, emp.id, deductionAmount, monthStr]
            );
          } else if (existingPending[0].status === 'pending') {
            // Update amount in case salary was re-generated with a different installment
            await pool.query(
              `UPDATE loan_payments SET payment_amount = ? WHERE loan_id = ? AND month = ? AND payment_source = 'Salary' AND status = 'pending'`,
              [deductionAmount, loan.id, monthStr]
            );
          }
        } else {
          // Clean up any orphaned pending salary payment if deduction is now zero
          await pool.query(
            `DELETE FROM loan_payments 
             WHERE loan_id = ? AND month = ? AND payment_source = 'Salary' AND status = 'pending'`,
            [loan.id, monthStr]
          );
        }
      }

      // Push ONE grouped deduction line per loan type, carrying the
      // per-loan breakdown for accurate repayment tracking at approval time.
      Object.entries(loanDeductionGroups).forEach(([type, data]) => {
        deductionsList.push({
          type,
          amount: data.amount,
          description: data.entries.map((e) => e.description).join("; "),
          loanBreakdown: data.entries,
        });
      });


      // Calculate tax based on company settings (APIT - Sri Lanka)
      const grossSalary = basicSalary + totalAllowances;
      const taxAmount = require('../utils/taxSettings').calculateTax(grossSalary, taxSlabs);
      const netPay = grossSalary - taxAmount - totalDeductions;

      const [existing] = await pool.query(
        `SELECT * FROM monthly_salaries WHERE employee_id = ? AND month = ? AND year = ? ORDER BY id DESC`,
        [emp.id, Number(month), Number(year)]
      );

      const areArraysEqual = (arr1, arr2) => {
        if (arr1.length !== arr2.length) return false;
        const sortedArr1 = [...arr1].sort((a, b) => a.type.localeCompare(b.type));
        const sortedArr2 = [...arr2].sort((a, b) => a.type.localeCompare(b.type));
        return sortedArr1.every((item, index) =>
          item.type === sortedArr2[index].type &&
          Math.abs(item.amount - sortedArr2[index].amount) < 0.01 &&
          item.description === sortedArr2[index].description
        );
      };

      if (existing.length > 0) {
        const existingRecord = existing[0];
        const existingAllowances = existingRecord.allowances_details ? JSON.parse(existingRecord.allowances_details) : [];
        const existingDeductions = existingRecord.deductions_details ? JSON.parse(existingRecord.deductions_details) : [];
        const hasChanges =
          Math.abs(Number(existingRecord.basic_salary) - basicSalary) > 0.01 ||
          Math.abs(Number(existingRecord.net_pay) - netPay) > 0.01 ||
          Math.abs(Number(existingRecord.total_deductions) - totalDeductions) > 0.01 ||
          Math.abs(Number(existingRecord.total_allowances) - totalAllowances) > 0.01 ||
          Math.abs(Number(existingRecord.tax_amount || 0) - taxAmount) > 0.01 ||
          !areArraysEqual(existingAllowances, allowancesList) ||
          !areArraysEqual(existingDeductions, deductionsList);

        if (hasChanges) {
          await pool.query(
            `UPDATE monthly_salaries
             SET basic_salary = ?, salary_type = ?, calculation_details = ?,
                 worked_days = ?, total_days = ?, shifts_worked = ?, net_pay = ?,
                 total_deductions = ?, total_allowances = ?, tax_amount = ?,
                 allowances_details = ?, deductions_details = ?, status = 'Pending', month_year = ?
             WHERE id = ?`,
            [
              basicSalary,
              salaryType,
              calculationDetails,
              attendanceSummary.workedDays,
              attendanceSummary.totalDays,
              attendanceSummary.workedShifts,
              netPay,
              totalDeductions,
              totalAllowances,
              taxAmount,
              JSON.stringify(allowancesList),
              JSON.stringify(deductionsList),
              monthYear,
              existingRecord.id
            ]
          );
          updated++;
        } else {
          unchanged++;
        }
      } else {
        await pool.query(
          `INSERT INTO monthly_salaries
           (employee_id, month, year, basic_salary, salary_type, calculation_details,
            worked_days, total_days, shifts_worked, net_pay, total_deductions, total_allowances,
            tax_amount, allowances_details, deductions_details, status, month_year)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)
           ON DUPLICATE KEY UPDATE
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
            status = 'Pending',
            month_year = VALUES(month_year)`,
          [
            emp.id,
            Number(month),
            Number(year),
            basicSalary,
            salaryType,
            calculationDetails,
            attendanceSummary.workedDays,
            attendanceSummary.totalDays,
            attendanceSummary.workedShifts,
            netPay,
            totalDeductions,
            totalAllowances,
            taxAmount,
            JSON.stringify(allowancesList),
            JSON.stringify(deductionsList),
            monthYear,
          ]
        );
        created++;
      }
      processed++;
    }

    // A salary generation request uses query parameters rather than a request
    // body. Store an explicit audit payload so it remains meaningful in the
    // activity log instead of appearing as "No additional details recorded."
    const periodLabel = new Date(Number(year), Number(month) - 1, 1)
      .toLocaleString("en-US", { month: "long", year: "numeric" });
    res.locals.activityLogDetails = {
      event: "salary_generation",
      message: `Salary generation completed for ${periodLabel}.`,
      salary_month: monthYear,
      payroll_period: { from: startDate, to: endDate },
      employees_processed: processed,
      records_created: created,
      records_updated: updated,
      unchanged_records: unchanged,
      employees_skipped: skipped,
    };

    res.json({
      message: `Salaries generated/updated successfully. Processed: ${processed}, Skipped: ${skipped}`,
    });
  } catch (err) {
    console.error("POST /salaries/generate error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.patch("/:id/approve", authMiddleware, requirePermission("salary_sheet", "approve"), async (req, res) => {
  const { id } = req.params;
  const userRole = req.user.role;
  try {
    const [rows] = await pool.query("SELECT * FROM monthly_salaries WHERE id = ?", [id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: "Salary not found" });
    }
    const salary = rows[0];
    if (!await canAccessEmployeeBranch(pool, req, "salary_sheet", salary.employee_id)) {
      return res.status(403).json({ error: "This employee is outside your Paysheet branch access" });
    }
    const monthYear = salary.month_year || `${salary.year}-${String(salary.month).padStart(2, '0')}-01`;
    const salaryMonth = salary.month;
    const salaryYear = salary.year;

    const locked = await isMonthLocked(monthYear);
    if (locked && userRole !== "admin") {
      return res.status(403).json({ error: "This month is locked. Only admin can approve." });
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      if (salary.deductions_details) {
        const deductions = JSON.parse(salary.deductions_details);

        const d = new Date(salaryYear, salaryMonth - 1, 1);
        const monthStr = `${d.toLocaleString('default', { month: 'short' })} ${salaryYear}`;

        const loanEntries = [];
        for (const ded of deductions) {
          if (Array.isArray(ded.loanBreakdown)) {
            ded.loanBreakdown.forEach((entry) => {
              if (entry.loanId && entry.amount > 0) loanEntries.push(entry);
            });
          } else if (ded.loanId && ded.amount > 0) {
            loanEntries.push({ loanId: ded.loanId, amount: ded.amount });
          }
        }

        for (const entry of loanEntries) {
          const loanId = entry.loanId;
          const amount = Number(entry.amount);

          // Check if a salary-source payment already exists for this loan/month
          const [existing] = await conn.query(
            `SELECT id, status FROM loan_payments
             WHERE loan_id = ? AND month = ? AND payment_source = 'Salary'`,
            [loanId, monthStr]
          );

          if (existing.length > 0 && existing[0].status === 'pending') {
            // Update the pending record to paid (created during salary generation)
            await conn.query(
              `UPDATE loan_payments
               SET status = 'paid', payment_date = NOW(), payment_amount = ?,
                   remarks = 'Auto-deducted from Salary'
               WHERE id = ?`,
              [amount, existing[0].id]
            );

            await conn.query(
              `UPDATE loans
               SET totalPaid = totalPaid + ?,
                   remainingBalance = remainingBalance - ?,
                   paid_installments = paid_installments + 1
               WHERE id = ?`,
              [amount, amount, loanId]
            );

            } else if (existing.length === 0) {
            // No prior record — insert directly as paid
            await conn.query(
              `INSERT INTO loan_payments
               (loan_id, employee_id, payment_date, payment_amount, reference_no, remarks, payment_source, status, month)
               VALUES (?, ?, NOW(), ?, 'SALARY-AUTO', 'Auto-deducted from Salary', 'Salary', 'paid', ?)`,
              [loanId, salary.employee_id, amount, monthStr]
            );

            await conn.query(
              `UPDATE loans
               SET totalPaid = totalPaid + ?,
                   remainingBalance = remainingBalance - ?,
                   paid_installments = paid_installments + 1
               WHERE id = ?`,
              [amount, amount, loanId]
            );
          }
          // If already 'paid', skip to avoid double-counting
          const [[loanState]] = await conn.query("SELECT remainingBalance FROM loans WHERE id = ?", [loanId]);
          if (loanState && loanState.remainingBalance <= 0) {
            await conn.query("UPDATE loans SET status = 'finished' WHERE id = ?", [loanId]);
          }
        }
      }

      await conn.query(
        `UPDATE monthly_salaries SET status = 'Paid' WHERE id = ?`,
        [id]
      );

      await conn.commit();
      res.json({ message: "Salary approved and loan balances updated successfully" });

    } catch (err) {
      await conn.rollback();
      console.error("Approval transaction error:", err);
      throw err;
    } finally {
      conn.release();
    }
  } catch (err) {
    console.error("PATCH /salaries/:id/approve error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;
module.exports.getSalaryRecords = getSalaryRecords;
module.exports.getCompanySettings = getCompanySettings;
