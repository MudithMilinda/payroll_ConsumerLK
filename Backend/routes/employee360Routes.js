const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const { getSignedUrlForKey } = require("../utils/s3Utils");
const { formatSriLankaDate } = require("../services/attendance/attendanceLegacyHelper.service");
const { allowedBranchIds } = require("../utils/branchFeatureScope");

router.use(authMiddleware);

/**
 * GET /api/employees/360/:id
 * Comprehensive 360-degree data aggregation for a single employee
 */
router.get("/360/:id", async (req, res) => {
  const { id } = req.params;

  try {
    const allowedBranches = allowedBranchIds(req, "employee_360");
    const branchPredicate = allowedBranches === null
      ? { sql: "", params: [] }
      : allowedBranches.length
        ? { sql: " AND e.branchId IN (?)", params: [allowedBranches] }
        : { sql: " AND 1 = 0", params: [] };
    // 1. Employee Core Details
    const [empRows] = await pool.query(
      `SELECT 
          e.*,
          d.name AS department,
          des.name AS position,
          b.name AS branch,
          pm.method_name AS paymentMethod,
          GROUP_CONCAT(DISTINCT eo.overtimeId) AS overtimesettings,
          GROUP_CONCAT(DISTINCT eet.employee_type_id) AS employeeTypeIds,
          GROUP_CONCAT(DISTINCT et2.name) AS employeeTypeNames
       FROM employees e
       LEFT JOIN departments d ON e.departmentId = d.id
       LEFT JOIN designations des ON e.designationId = des.id
       LEFT JOIN branches b ON e.branchId = b.id
       LEFT JOIN payment_methods pm ON e.paymentMethodId = pm.id
       LEFT JOIN employee_overtimes eo ON e.id = eo.employeeId
       LEFT JOIN employee_employee_types eet ON e.id = eet.employee_id
       LEFT JOIN employee_types et2 ON eet.employee_type_id = et2.id
       WHERE e.id = ?${branchPredicate.sql}
       GROUP BY e.id, d.name, des.name, b.name, pm.method_name`,
      [id, ...branchPredicate.params]
    );

    if (!empRows.length) {
      return res.status(404).json({ error: "Employee not found" });
    }

    const employee = empRows[0];

    // Parse JSON documents & types
    employee.documents = employee.documents ? (typeof employee.documents === "string" ? JSON.parse(employee.documents) : employee.documents) : [];
    employee.employeeTypeNames = employee.employeeTypeNames
      ? employee.employeeTypeNames.split(",")
      : [];

    if (employee.image) {
      try {
        const key = employee.image.replace(`https://${process.env.AWS_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/`, "");
        employee.imageUrl = await getSignedUrlForKey(key);
      } catch (err) {
        employee.imageUrl = employee.image;
      }
    }

    // Process document URLs
    for (let doc of employee.documents) {
      if (doc && doc.path) {
        try {
          const key = doc.path.replace(`https://${process.env.AWS_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/`, "");
          doc.url = await getSignedUrlForKey(key);
        } catch (err) {
          doc.url = doc.path;
        }
      }
    }

    // 2. Custom Fields
    const [customFieldValues] = await pool.query(
      `SELECT cf.id, cf.field_name, cf.field_type, cf.tab_assignment, ecv.field_value
       FROM custom_fields cf
       LEFT JOIN employee_custom_values ecv ON cf.id = ecv.custom_field_id AND ecv.employee_id = ?
       ORDER BY cf.tab_assignment, cf.id`,
      [id]
    );

    // 3. Current Salary Breakdown & Salary History
    const [basicSalaries] = await pool.query(
      `SELECT bs.*, 
              GROUP_CONCAT(DISTINCT CONCAT(it.name, ':::', bsi.amount) SEPARATOR ';;;') AS incentive_details
       FROM basic_salaries bs
       LEFT JOIN basic_salary_incentives bsi ON bs.id = bsi.basic_salary_id
       LEFT JOIN incentive_types it ON bsi.incentive_type_id = it.id
       WHERE bs.employee_id = ?
       GROUP BY bs.id
       ORDER BY bs.effective_from DESC, bs.id DESC`,
      [employee.employeeId]
    );

    const [salaryHistory] = await pool.query(
      `SELECT ms.*, 
              ms.basic_salary AS basicSalary,
              ms.net_pay AS resolved_net_pay,
              (ms.basic_salary + IFNULL(ms.total_allowances, 0)) AS resolved_gross_pay,
              CONCAT(ms.year, '-', LPAD(ms.month, 2, '0')) AS period_month,
              ec.epf_employee,
              ec.epf_employer,
              ec.etf_employer
       FROM monthly_salaries ms
       LEFT JOIN epf_etf_contributions ec 
         ON ec.employee_id = ms.employee_id 
         AND ec.month = ms.month 
         AND ec.year = ms.year
       WHERE ms.employee_id = ?
       ORDER BY ms.year DESC, ms.month DESC`,
      [id]
    );

    // 4. Leave Records & Allowances
    const [leaveEntitlements] = await pool.query(
      `SELECT lt.id, lt.name, lt.days AS default_days,
              COALESCE(SUM(l.total_days), 0) AS taken_days
       FROM leave_types lt
       LEFT JOIN leaves l ON lt.id = l.leave_type_id 
          AND l.employee_id = ? 
          AND l.status = 'Approved'
          AND YEAR(l.start_date) = YEAR(CURRENT_DATE())
       GROUP BY lt.id, lt.name, lt.days`,
      [id]
    );

    const [recentLeaves] = await pool.query(
      `SELECT l.*, lt.name AS leave_type_name
       FROM leaves l
       JOIN leave_types lt ON l.leave_type_id = lt.id
       WHERE l.employee_id = ?
       ORDER BY l.start_date DESC
       LIMIT 20`,
      [id]
    );

    // 5. Active and Past Loans
    const [loans] = await pool.query(
      `SELECT l.*,
              (l.finalAmount - IFNULL(SUM(CASE WHEN lp.status = 'paid' THEN lp.payment_amount ELSE 0 END), 0)) AS remaining_balance,
              COUNT(CASE WHEN lp.status = 'paid' THEN 1 END) AS paid_installments,
              COUNT(lp.id) AS total_installments
       FROM loans l
       LEFT JOIN loan_payments lp ON l.id = lp.loan_id
       WHERE l.employee_id = ?
       GROUP BY l.id
       ORDER BY l.created_at DESC`,
      [id]
    );

    // 6. Assigned Company Assets
    const [assignedAssets] = await pool.query(
      `SELECT aa.id AS assignment_id, aa.qty, aa.issue_date, aa.actual_return_date, 
              aa.condition_on_return, aa.note,
              a.asset_code, a.item_name, a.description, ac.category_name
       FROM asset_assignments aa
       JOIN assets a ON aa.asset_id = a.id
       LEFT JOIN asset_categories ac ON a.category_id = ac.id
       WHERE aa.employee_id = ?
       ORDER BY aa.issue_date DESC`,
      [id]
    );

    // 7. Assigned Shifts & Schedules
    const [schedules] = await pool.query(
      `SELECT es.*, s.name AS shift_name, s.start_time, s.end_time,
              s.saturday_start_time, s.saturday_end_time, s.sunday_start_time, s.sunday_end_time
       FROM employee_schedules es
       JOIN shifts s ON es.shift_id = s.id
       WHERE es.employee_id = ?
       ORDER BY es.start_date DESC`,
      [id]
    );

    // 8. Career & Promotion History
    const [promotions] = await pool.query(
      `SELECT ep.*, 
              b.name AS branch_name, 
              d.name AS department_name, 
              des.name AS designation_name
       FROM employee_promotion ep
       LEFT JOIN branches b ON ep.branchId = b.id
       LEFT JOIN departments d ON ep.departmentId = d.id
       LEFT JOIN designations des ON ep.designationId = des.id
       WHERE ep.employee_id = ?
       ORDER BY ep.effective_date DESC, ep.id DESC`,
      [id]
    );

    // 9. Recent Attendance (Current Month & Last Month)
    const [recentAttendance] = await pool.query(
      `SELECT a.date, 
              a.late_minutes, 
              a.early_leave_minutes,
              a.is_absent,
              a.overtime_hours,
              COALESCE(a.attendance_status, 
                CASE 
                  WHEN a.is_absent = 1 THEN 'Absent'
                  WHEN a.late_minutes > 0 AND a.early_leave_minutes > 0 THEN 'Late & Early Out'
                  WHEN a.late_minutes > 0 THEN 'Late'
                  WHEN a.early_leave_minutes > 0 THEN 'Early Out'
                  ELSE 'Present'
                END
              ) AS status,
              a.clock_in,
              a.clock_out
       FROM attendance a
       WHERE a.employee_id = ?
         AND a.date >= DATE_SUB(CURRENT_DATE(), INTERVAL 60 DAY)
       ORDER BY a.date DESC`,
      [id]
    );

    const parseTimeToHours = (val) => {
      if (!val) return 0;
      if (typeof val === 'number') return val;
      const str = String(val);
      if (str.includes(':')) {
        const parts = str.split(':').map(Number);
        return parseFloat(((parts[0] || 0) + (parts[1] || 0) / 60 + (parts[2] || 0) / 3600).toFixed(2));
      }
      return parseFloat(str) || 0;
    };

    // Normalize date strings and format timestamps for attendance records
    recentAttendance.forEach(a => {
      if (a.date instanceof Date) {
        a.date = `${a.date.getFullYear()}-${String(a.date.getMonth() + 1).padStart(2, '0')}-${String(a.date.getDate()).padStart(2, '0')}`;
      } else if (typeof a.date === 'string' && a.date.includes('T')) {
        a.date = a.date.split('T')[0];
      } else if (a.date) {
        a.date = String(a.date);
      }

      a.clock_in = a.clock_in ? formatSriLankaDate(new Date(a.clock_in)) : null;
      a.clock_out = a.clock_out ? formatSriLankaDate(new Date(a.clock_out)) : null;
      a.overtime_hours = parseTimeToHours(a.overtime_hours);
    });

    // Monthly attendance quick stats (Current Month)
    const currentMonthPrefix = new Date().toISOString().slice(0, 7);
    const thisMonthAttendance = recentAttendance.filter(a => a.date && String(a.date).startsWith(currentMonthPrefix));
    const attendanceStats = {
      presentDays: thisMonthAttendance.filter(a => {
        const s = (a.status || '').toLowerCase();
        return s === "present" || s === "half day" || (!a.is_absent && a.clock_in);
      }).length,
      absentDays: thisMonthAttendance.filter(a => a.is_absent || (a.status || '').toLowerCase() === "absent").length,
      totalLateMinutes: thisMonthAttendance.reduce((acc, a) => acc + (Number(a.late_minutes) || 0), 0),
      totalOtHours: thisMonthAttendance.reduce((acc, a) => acc + (Number(a.overtime_hours) || 0), 0),
    };

    // 10. Company Settings for branding & payslip
    const [companyRows] = await pool.query(`SELECT * FROM company_settings LIMIT 1`);
    const company = companyRows[0] || {};

    // Aggregate everything into one clean response
    res.json({
      employee,
      company,
      customFieldValues,
      salary: {
        current: basicSalaries[0] || null,
        history: basicSalaries,
        payslips: salaryHistory
      },
      leaves: {
        entitlements: leaveEntitlements,
        recent: recentLeaves
      },
      loans,
      assets: assignedAssets,
      schedules,
      promotions,
      attendance: {
        stats: attendanceStats,
        records: recentAttendance
      }
    });

  } catch (err) {
    console.error("Error fetching employee 360 data:", err);
    res.status(500).json({ error: "Failed to fetch employee 360 data: " + err.message });
  }
});

module.exports = router;
