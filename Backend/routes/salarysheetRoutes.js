const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");

router.use(authMiddleware);

router.get("/", async (req, res) => {
  const { month, year } = req.query;
  if (!month || !year) {
    return res.status(400).json({ error: "Month and year are required" });
  }

  try {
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
        ms.total_deductions AS totalDeductions,
        ms.total_allowances AS totalAllowances,
        ms.status,
        ms.allowances_details AS allowances,
        ms.deductions_details AS deductions,
        e.image,
        d.name AS department,
        e.departmentId,
        des.name AS designation,
        e.accountNumber,
        e.bankName,
        e.bankLocation AS branch
       FROM monthly_salaries ms
       JOIN employees e ON ms.employee_id = e.id
       LEFT JOIN departments d ON e.departmentId = d.id
       LEFT JOIN designations des ON e.designationId = des.id
       WHERE ms.month = ? AND ms.year = ?
         AND ms.id IN (
           SELECT latest.id
           FROM (
             SELECT MAX(id) AS id
             FROM monthly_salaries
             GROUP BY employee_id, month, year
           ) latest
         )`,
      [month, year]
    );

    const employees = salaries.map((sal) => {
      const allowancesArr = sal.allowances ? JSON.parse(sal.allowances) : [];
      const deductionsArr = sal.deductions ? JSON.parse(sal.deductions) : [];

      // Sum amounts by type instead of overwriting, so that if the same
      // type appears more than once for this employee/month (e.g. legacy
      // records saved before allowance/deduction generation was grouped
      // by type), the amounts are combined into a single total rather
      // than only the last entry winning.
      const allowancesObj = {};
      allowancesArr.forEach((a) => {
        const amt = Number(a.amount) || 0;
        allowancesObj[a.type] = (allowancesObj[a.type] || 0) + amt;
      });

      const deductionsObj = {};
      deductionsArr.forEach((d) => {
        const amt = Number(d.amount) || 0;
        deductionsObj[d.type] = (deductionsObj[d.type] || 0) + amt;
      });

      return {
        id: sal.id,
        employeeId: sal.employeeId || null,
        employeeName: sal.employeeName,
        netPay: sal.netPay,
        totalDeductions: sal.totalDeductions,
        totalAllowances: sal.totalAllowances,
        status: sal.status,
        month: new Date(2000, sal.month - 1, 1).toLocaleString("en", { month: "long" }),
        year: sal.year,
        basicSalary: sal.basicSalary,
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
        allowances: allowancesObj,
        deductions: deductionsObj,
      };
    });

    const allowanceSet = new Set();
    const deductionSet = new Set();

    employees.forEach((emp) => {
      Object.keys(emp.allowances).forEach((type) => allowanceSet.add(type));
      Object.keys(emp.deductions).forEach((type) => deductionSet.add(type));
    });

    const allowances = Array.from(allowanceSet).map((name, i) => ({ id: i + 1, name }));
    const deductions = Array.from(deductionSet).map((name, i) => ({ id: i + 1, name }));

    res.json({ employees, allowances, deductions });
  } catch (err) {
    console.error("GET /salaries error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;
