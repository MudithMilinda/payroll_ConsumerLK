const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const { appendEmployeeBranchScope, canAccessEmployeeBranch } = require("../utils/branchFeatureScope");

const buildScheduleQuery = (req, employeeId) => {
  let query = `
    SELECT
      es.id,
      es.employee_id,
      es.shift_id,
      es.start_date,
      es.end_date,
      es.is_active,
      es.created_at,
      es.updated_at,
      s.name AS shift_name,
      s.shift_code,
      s.shift_color,
      s.start_time,
      s.end_time,
      s.saturday_start_time,
      s.saturday_end_time,
      e.employeeId AS employee_code,
      CONCAT(e.title, ' ', e.firstName, ' ', e.lastName) AS employee_name
    FROM employee_schedules es
    INNER JOIN shifts s ON es.shift_id = s.id
    INNER JOIN employees e ON es.employee_id = e.id
  `;

  let params = [];
  query += " WHERE 1 = 1";
  if (employeeId) {
    query += " AND es.employee_id = ?";
    params.push(employeeId);
  }

  ({ query, params } = appendEmployeeBranchScope(req, "employee_schedule", query, params));

  query += " ORDER BY es.start_date DESC, es.created_at DESC";
  return { query, params };
};

router.get("/", authMiddleware, requirePermission("employee_schedule", "view"), async (req, res) => {
  try {
    const { employee_id: employeeId } = req.query;
    const { query, params } = buildScheduleQuery(req, employeeId);
    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Keep the employee selector on the schedule screen within the same branch
// scope as schedule records.  Using the general Employee endpoint here would
// incorrectly apply Employee Management branch permission instead.
router.get("/employees", authMiddleware, requirePermission("employee_schedule", "view"), async (req, res) => {
  try {
    let query = `
      SELECT e.id, e.employeeId, e.firstName, e.lastName, e.nickname,
             CONCAT_WS(' ', NULLIF(TRIM(e.title), ''), e.firstName, e.lastName) AS name,
             e.branchId, e.departmentId, e.designationId, e.status
      FROM employees e
      WHERE e.status = 'active'
    `;
    let params = [];
    ({ query, params } = appendEmployeeBranchScope(req, "employee_schedule", query, params));
    query += " ORDER BY e.firstName, e.lastName";
    const [employees] = await pool.query(query, params);
    res.json(employees);
  } catch (error) {
    res.status(500).json({ error: error.message || "Failed to fetch schedule employees" });
  }
});

router.post("/", authMiddleware, requirePermission("employee_schedule", "create"), async (req, res) => {
  const { employee_id, shift_id, start_date, end_date, is_active } = req.body;

  if (!employee_id || !shift_id || !start_date) {
    return res.status(400).json({ message: "employee_id, shift_id, and start_date are required" });
  }

  try {
    if (!await canAccessEmployeeBranch(pool, req, "employee_schedule", employee_id)) {
      return res.status(403).json({ message: "This employee is outside your permitted branches" });
    }
    const [result] = await pool.query(
      "INSERT INTO employee_schedules (employee_id, shift_id, start_date, end_date, is_active) VALUES (?, ?, ?, ?, ?)",
      [employee_id, shift_id, start_date, end_date || null, is_active ? 1 : 0]
    );

    res.status(201).json({ id: result.insertId, message: "Schedule created successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Change an active shift without rewriting its history. The prior schedule is
// closed on the day before the effective date and a new schedule takes over.
router.put("/:id/change-shift", authMiddleware, requirePermission("employee_schedule", "edit"), async (req, res) => {
  const { id } = req.params;
  const { shift_id, effective_date } = req.body;

  if (!shift_id || !effective_date) {
    return res.status(400).json({ message: "shift_id and effective_date are required" });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [existing] = await connection.query(
      `SELECT es.*, DATE_FORMAT(es.start_date, '%Y-%m-%d') AS start_date_value,
              DATE_FORMAT(es.end_date, '%Y-%m-%d') AS end_date_value
       FROM employee_schedules es WHERE id = ? FOR UPDATE`,
      [id],
    );
    const schedule = existing[0];
    if (!schedule) {
      await connection.rollback();
      return res.status(404).json({ message: "Schedule not found" });
    }
    if (!await canAccessEmployeeBranch(connection, req, "employee_schedule", schedule.employee_id)) {
      await connection.rollback();
      return res.status(403).json({ message: "This employee is outside your permitted branches" });
    }
    if (!schedule.is_active) {
      await connection.rollback();
      return res.status(400).json({ message: "Only an active schedule can be changed" });
    }
    if (effective_date < schedule.start_date_value) {
      await connection.rollback();
      return res.status(400).json({ message: "Effective date cannot be before the current schedule start date" });
    }
    if (schedule.end_date_value && effective_date > schedule.end_date_value) {
      await connection.rollback();
      return res.status(400).json({ message: "Effective date must fall within the current schedule period" });
    }

    const [shiftRows] = await connection.query("SELECT id FROM shifts WHERE id = ?", [shift_id]);
    if (shiftRows.length === 0) {
      await connection.rollback();
      return res.status(400).json({ message: "Selected shift does not exist" });
    }

    if (String(schedule.shift_id) === String(shift_id) && effective_date === schedule.start_date_value) {
      await connection.commit();
      return res.json({ id: schedule.id, message: "Schedule is already using this shift" });
    }

    const effectiveEnd = schedule.end_date_value || null;
    const [overlaps] = await connection.query(
      `SELECT id FROM employee_schedules
       WHERE employee_id = ? AND shift_sequence = ? AND is_active = 1 AND id != ?
         AND start_date <= COALESCE(?, '9999-12-31')
         AND (end_date IS NULL OR end_date >= ?)
       LIMIT 1`,
      [schedule.employee_id, schedule.shift_sequence || 1, id, effectiveEnd, effective_date],
    );
    if (overlaps.length > 0) {
      await connection.rollback();
      return res.status(400).json({ message: "This change overlaps another active schedule" });
    }

    if (effective_date === schedule.start_date_value) {
      await connection.query("UPDATE employee_schedules SET shift_id = ? WHERE id = ?", [shift_id, id]);
      await connection.commit();
      return res.json({ id, message: "Current shift updated successfully" });
    }

    await connection.query(
      "UPDATE employee_schedules SET end_date = DATE_SUB(?, INTERVAL 1 DAY) WHERE id = ?",
      [effective_date, id],
    );
    const [result] = await connection.query(
      `INSERT INTO employee_schedules (employee_id, shift_id, start_date, end_date, is_active, shift_sequence)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [schedule.employee_id, shift_id, effective_date, effectiveEnd, schedule.is_active ? 1 : 0, schedule.shift_sequence || 1],
    );

    await connection.commit();
    res.json({ id: result.insertId, message: "Current shift changed successfully" });
  } catch (error) {
    if (connection) await connection.rollback();
    res.status(500).json({ message: error.message });
  } finally {
    if (connection) connection.release();
  }
});

router.put("/:id", authMiddleware, requirePermission("employee_schedule", "edit"), async (req, res) => {
  const { id } = req.params;
  const { employee_id, shift_id, start_date, end_date, is_active } = req.body;

  if (!employee_id || !shift_id || !start_date) {
    return res.status(400).json({ message: "employee_id, shift_id, and start_date are required" });
  }

  try {
    if (!await canAccessEmployeeBranch(pool, req, "employee_schedule", employee_id)) {
      return res.status(403).json({ message: "This employee is outside your permitted branches" });
    }
    const [current] = await pool.query("SELECT employee_id FROM employee_schedules WHERE id = ?", [id]);
    if (!current.length || !await canAccessEmployeeBranch(pool, req, "employee_schedule", current[0].employee_id)) {
      return res.status(403).json({ message: "This schedule is outside your permitted branches" });
    }
    await pool.query(
      "UPDATE employee_schedules SET employee_id = ?, shift_id = ?, start_date = ?, end_date = ?, is_active = ? WHERE id = ?",
      [employee_id, shift_id, start_date, end_date || null, is_active ? 1 : 0, id]
    );

    res.json({ message: "Schedule updated successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete("/:id", authMiddleware, requirePermission("employee_schedule", "delete"), async (req, res) => {
  const { id } = req.params;
  try {
    const [current] = await pool.query("SELECT employee_id FROM employee_schedules WHERE id = ?", [id]);
    if (!current.length || !await canAccessEmployeeBranch(pool, req, "employee_schedule", current[0].employee_id)) {
      return res.status(403).json({ message: "This schedule is outside your permitted branches" });
    }
    await pool.query("DELETE FROM employee_schedules WHERE id = ?", [id]);
    res.json({ message: "Schedule deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
