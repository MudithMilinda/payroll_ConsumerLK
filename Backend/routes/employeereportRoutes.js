const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const { appendBranchScope } = require("../utils/branchFeatureScope");

router.use(authMiddleware);

router.get("/", async (req, res) => {
  try {
    const { where, params } = appendBranchScope(req, "employee", "WHERE 1 = 1", []);
    const [rows] = await pool.query(
      `SELECT 
          e.*, 
          DATE_FORMAT(e.dateJoined, '%Y-%m-%d') AS dateJoined,
          DATE_FORMAT(e.dateOfBirth, '%Y-%m-%d') AS dateOfBirth,
          DATE_FORMAT(e.deactivation_date, '%Y-%m-%d') AS deactivation_date,
          b.name AS branchName,
          d.name AS departmentName,
          ds.name AS designationName,
          (
            SELECT GROUP_CONCAT(et.name SEPARATOR ', ')
            FROM employee_employee_types eet
            JOIN employee_types et ON eet.employee_type_id = et.id
            WHERE eet.employee_id = e.id
          ) AS staffTypeName,
          pm.method_name AS paymentMethodName
       FROM employees e
       LEFT JOIN branches b ON e.branchId = b.id
       LEFT JOIN departments d ON e.departmentId = d.id
       LEFT JOIN designations ds ON e.designationId = ds.id
       LEFT JOIN payment_methods pm ON e.paymentMethodId = pm.id
       ${where}
       ORDER BY e.employeeId`,
      params
    );

    const employeeData = rows.map(emp => ({
      id: emp.id,
      firstName: emp.firstName || "",
      lastName: emp.lastName || "",
      nic: emp.nic || "N/A",
      title: emp.title || "",
      gender: emp.gender || "",
      dateOfBirth: emp.dateOfBirth || null,
      address: emp.address || "N/A",
      phone: emp.phone || "N/A",
      email: emp.email || "N/A",

      employeeId: emp.employeeId || null,
      card_id: emp.card_id || "",
      epf_active: emp.epf_active, // 0 or 1
      epfNo: emp.epfNo || null,
      branchId: emp.branchId || null,
      branchName: emp.branchName || "N/A",
      departmentId: emp.departmentId || null,
      departmentName: emp.departmentName || "N/A", 
      designationId: emp.designationId || null,
      designationName: emp.designationName || "N/A", 
      paymentMethodId: emp.paymentMethodId || null, 
      staffTypeId: emp.staffTypeId || null,
      staffTypeName: emp.staffTypeName || "N/A", 
      paymentMethodName: emp.paymentMethodName || "N/A", 
      salary_type: emp.salary_type || "N/A",
      dateJoined: emp.dateJoined || null,
      bankName: emp.bankName || "N/A",
      bankCode: emp.bankCode || "N/A",
      bankLocation: emp.bankLocation || "N/A",
      accountHolderName: emp.accountHolderName || "N/A",
      accountNumber: emp.accountNumber || "N/A",
      status: emp.status || "N/A",
    }));

    res.json(employeeData);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// Health check endpoint (optional, similar to previous)
router.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "OK", message: "Employee service is healthy" });
  } catch (err) {
    res.status(500).json({ status: "ERROR", message: err.message });
  }
});

module.exports = router;
