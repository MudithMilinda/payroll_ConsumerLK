const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const { appendEmployeeBranchScope } = require("../utils/branchFeatureScope");

// GET / returns calculated employee allowances for report compatibility
router.get("/", authMiddleware, async (req, res) => {
  try {
    const { month, year, dateFrom, dateTo } = req.query;

    // We base the query on employee_allowances instead of the legacy allowances table
    let query = `
      SELECT 
        ea.id,
        e.id AS employee_id,
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstname, ' ', e.lastname)) AS employee_name,
        e.employeeId,
        e.branchId AS branch_id, b.name AS branch_name,
        e.departmentId AS department_id, d.name AS department_name,
        ar.id AS allowance_option_id,
        ar.name AS allowance_option,
        ea.month AS start_date,
        ea.calculated_amount AS amount,
        ar.also_deduct AS also_deduct,
        'Rule-based calculation' AS description
      FROM employee_allowances ea
      JOIN employees e ON ea.employee_id = e.id
      JOIN allowance_rules ar ON ea.rule_id = ar.id
      LEFT JOIN branches b ON b.id = e.branchId
      LEFT JOIN departments d ON d.id = e.departmentId
      WHERE (e.status = 'active' OR e.deactivation_date >= ?)
    `;
    let queryParams = [];

    // Default startDate query param to allow filtering of deactivated employees since start of filter range
    let startDate = dateFrom || (month && year ? `${year}-${String(month).padStart(2, "0")}-01` : '2000-01-01');
    queryParams.push(startDate);

    if (dateFrom && dateTo) {
      query += ` AND ea.month BETWEEN ? AND ?`;
      queryParams.push(dateFrom, dateTo);
    } else if (month && year) {
      query += ` AND MONTH(ea.month) = ? AND YEAR(ea.month) = ?`;
      queryParams.push(Number(month), Number(year));
    } else if (year) {
      query += ` AND YEAR(ea.month) = ?`;
      queryParams.push(Number(year));
    } else if (month) {
      query += ` AND MONTH(ea.month) = ?`;
      queryParams.push(Number(month));
    }

    ({ query, params: queryParams } = appendEmployeeBranchScope(req, "allowance_rule", query, queryParams));
    query += " ORDER BY ea.month DESC";

    const [results] = await pool.query(query, queryParams);
    res.json(results);
  } catch (err) {
    console.error("GET /allowance error:", err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
