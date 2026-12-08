const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const { appendBranchScope } = require("../utils/branchFeatureScope");

router.get("/", authMiddleware, async (req, res) => {
  const { from_date, to_date, branch_id, department_id, shift_id, search } = req.query;

  try {
    let where = " WHERE 1=1";
    const params = [];

    // Date range overlapping check:
    // A schedule overlaps with the filter range [from_date, to_date] if:
    // es.start_date <= to_date AND (es.end_date IS NULL OR es.end_date >= from_date)
    if (from_date && to_date) {
      where += " AND es.start_date <= ? AND (es.end_date IS NULL OR es.end_date >= ?)";
      params.push(to_date, from_date);
    } else if (from_date) {
      where += " AND (es.end_date IS NULL OR es.end_date >= ?)";
      params.push(from_date);
    } else if (to_date) {
      where += " AND es.start_date <= ?";
      params.push(to_date);
    }

    if (branch_id) {
      where += " AND e.branchId = ?";
      params.push(branch_id);
    }

    if (department_id) {
      where += " AND e.departmentId = ?";
      params.push(department_id);
    }

    if (shift_id) {
      where += " AND es.shift_id = ?";
      params.push(shift_id);
    }

    if (search) {
      where += ` AND (
        e.firstName LIKE ? 
        OR e.lastName LIKE ? 
        OR e.employeeId LIKE ?
      )`;
      const searchText = `%${search}%`;
      params.push(searchText, searchText, searchText);
    }

    // This report is a read-only view of Employee Schedule management.
    const scopedBranchAccess = appendBranchScope(req, "employee_schedule", where, params);
    where = scopedBranchAccess.where;
    params.splice(0, params.length, ...scopedBranchAccess.params);

    const query = `
      SELECT
        es.id,
        es.employee_id,
        es.shift_id,
        es.start_date,
        es.end_date,
        es.is_active,
        s.name AS shift_name,
        s.shift_code,
        s.shift_color,
        s.start_time,
        s.end_time,
        s.saturday_start_time,
        s.saturday_end_time,
        e.employeeId AS employee_code,
        CONCAT(
          COALESCE(e.title, ''), ' ',
          e.firstName, ' ',
          COALESCE(e.lastName, '')
        ) AS employee_name,
        d.name AS departmentName,
        b.name AS branchName,
        des.name AS designationName
      FROM employee_schedules es
      INNER JOIN shifts s ON es.shift_id = s.id
      INNER JOIN employees e ON es.employee_id = e.id
      LEFT JOIN departments d ON e.departmentId = d.id
      LEFT JOIN branches b ON e.branchId = b.id
      LEFT JOIN designations des ON e.designationId = des.id
      ${where}
      ORDER BY es.start_date DESC, e.employeeId ASC
    `;

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "OK", message: "Employee schedule report service is healthy" });
  } catch (err) {
    res.status(500).json({ status: "ERROR", message: err.message });
  }
});

module.exports = router;
