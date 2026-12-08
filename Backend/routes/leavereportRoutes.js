const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const { appendBranchScope } = require("../utils/branchFeatureScope");

router.use(authMiddleware);

router.get("/monthly", async (req, res) => {
  const { from_date, to_date, branch_id, department_id, search, leave_type_id, payment_method_id, status } = req.query;

  try {

    let where = `WHERE DATE(l.start_date) BETWEEN ? AND ?`;
    const params = [from_date, to_date];

    if (branch_id) {
      where += " AND e.branchId = ?";
      params.push(branch_id);
    }

    if (department_id) {
      where += " AND e.departmentId = ?";
      params.push(department_id);
    }

    if (leave_type_id) {
      where += " AND l.leave_type_id = ?";
      params.push(leave_type_id);
    }

    if (payment_method_id) {
      where += " AND e.paymentMethodId = ?";
      params.push(payment_method_id);
    }

    if (status) {
      where += " AND l.status = ?";
      params.push(status);
    }

    if (search) {
      where += ` AND (
        e.firstName LIKE ? 
        OR e.lastName LIKE ? 
        OR e.employeeId LIKE ?
        OR e.nic LIKE ?
      )`;

      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    // Leave Report is a read-only view of Leave Management, so both screens
    // must use the same user-wise branch selection.
    const scopedBranchAccess = appendBranchScope(req, "leave", where, params);
    where = scopedBranchAccess.where;
    params.splice(0, params.length, ...scopedBranchAccess.params);

    const [rows] = await pool.query(
      `
      SELECT
        l.id,
        e.employeeId,
        CONCAT(
          COALESCE(e.title,''),' ',
          e.firstName,' ',
          COALESCE(e.lastName,'')
        ) AS name,
        des.name AS designation,
        d.name AS department,
        b.name AS branch,
        lt.name AS leave_type,
        l.applied_on,
        l.start_date,
        l.end_date,
        l.total_days,
        l.reason,
        l.status
      FROM leaves l
      INNER JOIN employees e ON l.employee_id = e.id
      LEFT JOIN departments d ON e.departmentId = d.id
      LEFT JOIN branches b ON e.branchId = b.id
      LEFT JOIN designations des ON e.designationId = des.id
      LEFT JOIN leave_types lt ON l.leave_type_id = lt.id
      ${where}
      ORDER BY l.start_date DESC, e.employeeId ASC
      `,
      params
    );

    const leaveData = rows.map(lv => ({
      id: lv.id,
      employeeId: lv.employeeId,
      name: lv.name?.trim() || "Unknown Employee",
      designation: lv.designation || "-",
      department: lv.department || "-",
      branch: lv.branch || "-",
      leave_type: lv.leave_type || "Unknown",
      applied_on: lv.applied_on,
      start_date: lv.start_date,
      end_date: lv.end_date,
      total_days: Number(lv.total_days || 0),
      reason: lv.reason || "-",
      status: lv.status || "pending",
    }));

    res.json(leaveData);

  } catch (err) {
    console.error("Leave report error:", err);
    res.status(500).json({
      error: "Server error while fetching leave report",
      message: err.message
    });
  }
});
router.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "OK", message: "Leave service is healthy" });
  } catch (err) {
    res.status(500).json({ status: "ERROR", message: err.message });
  }
});

module.exports = router;
