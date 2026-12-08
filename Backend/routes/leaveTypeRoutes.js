const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware"); 
const requirePermission = require("../middleware/requirePermission");
const { isProbationLeave } = require("../utils/probationLeavePolicy");

async function getProrationMonthColumn(db) {
  const [cols] = await db.query(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'leave_type_proration'
       AND COLUMN_NAME IN ('eligible_from_month', 'joining_month')`
  );

  const names = cols.map((c) => c.COLUMN_NAME);
  if (names.includes("eligible_from_month")) return "eligible_from_month";
  return "joining_month";
}

router.get("/", authMiddleware, requirePermission("leave_type", "view"), async (req, res) => {
  try {
    const [types] = await pool.query(`
      SELECT lt.*, cu.name AS created_by_name, uu.name AS updated_by_name
      FROM leave_types lt
      LEFT JOIN users cu ON lt.created_by = cu.id
      LEFT JOIN users uu ON lt.updated_by = uu.id
      ORDER BY lt.created_at DESC
    `);

    // Fetch proration rules for each type
    const [prorationRules] = await pool.query("SELECT * FROM leave_type_proration");

    const results = types.map(t => ({
      ...t,
      proration: prorationRules.filter(r => r.leave_type_id === t.id)
    }));

    res.json(results);
  } catch (err) {
    console.error("GET /leave-types error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/", authMiddleware, requirePermission("leave_type", "create"), async (req, res) => {
  const { name, days, is_prorated, monthlyRules } = req.body;
  if (isProbationLeave(name)) return res.status(403).json({ error: "Probation Paid Leave is managed in System Settings." });
  const userId = req.user.id; 

  const connection = await pool.getConnection();
  try {
    const prorationMonthColumn = await getProrationMonthColumn(connection);

    if (!name || holidays_count_required(is_prorated, days)) {
       return res.status(400).json({ error: "Name and base days are required" });
    }

    await connection.beginTransaction();

    const cleanRules = Array.isArray(monthlyRules)
      ? monthlyRules
          .map((rule) => ({
            month: Number(rule.month),
            eligible_days: Number(rule.eligible_days),
          }))
          .filter((rule) => Number.isInteger(rule.month) && rule.month >= 1 && rule.month <= 12 && rule.eligible_days >= 0)
      : [];

    const annualDaysForProrated = cleanRules.length > 0
      ? Math.max(...cleanRules.map((rule) => rule.eligible_days))
      : 0;
    const resolvedDays = is_prorated ? annualDaysForProrated : parseInt(days, 10);

    const [result] = await connection.query(
      `INSERT INTO leave_types (name, days, is_prorated, created_by, updated_by, created_at, updated_at) 
       VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
      [name, resolvedDays, is_prorated ? 1 : 0, userId, userId]
    );

    const leaveTypeId = result.insertId;

    if (is_prorated && cleanRules.length > 0) {
      const prorationParams = cleanRules.map((rule) => [leaveTypeId, rule.month, rule.eligible_days]);
      await connection.query(
        `INSERT INTO leave_type_proration (leave_type_id, ${prorationMonthColumn}, eligible_days) VALUES ?`,
        [prorationParams]
      );
    }

    await connection.commit();

    res.status(201).json({
      message: "Leave type created successfully",
      id: leaveTypeId
    });
  } catch (err) {
    await connection.rollback();
    console.error("POST /leave-types error:", err);
    res.status(500).json({ error: "Internal server error" });
  } finally {
    connection.release();
  }
});

function holidays_count_required(is_prorated, days) {
    if (is_prorated) return false;
    return !days;
}

router.put("/:id", authMiddleware, requirePermission("leave_type", "edit"), async (req, res) => {
  const { id } = req.params;
  const { name, days, is_prorated, monthlyRules } = req.body;
  const userId = req.user.id; 

  const connection = await pool.getConnection();
  try {
    const [[existingType]] = await connection.query("SELECT name FROM leave_types WHERE id = ?", [id]);
    if (isProbationLeave(existingType?.name) || isProbationLeave(name)) return res.status(403).json({ error: "Probation Paid Leave is managed in System Settings." });
    const prorationMonthColumn = await getProrationMonthColumn(connection);

    if (!name ) {
      return res.status(400).json({ error: "Name is required" });
    }

    await connection.beginTransaction();

    const cleanRules = Array.isArray(monthlyRules)
      ? monthlyRules
          .map((rule) => ({
            month: Number(rule.month),
            eligible_days: Number(rule.eligible_days),
          }))
          .filter((rule) => Number.isInteger(rule.month) && rule.month >= 1 && rule.month <= 12 && rule.eligible_days >= 0)
      : [];

    const annualDaysForProrated = cleanRules.length > 0
      ? Math.max(...cleanRules.map((rule) => rule.eligible_days))
      : 0;
    const resolvedDays = is_prorated ? annualDaysForProrated : (parseInt(days, 10) || 0);

    await connection.query(
      "UPDATE leave_types SET name = ?, days = ?, is_prorated = ?, updated_by = ?, updated_at = NOW() WHERE id = ?",
      [name, resolvedDays, is_prorated ? 1 : 0, userId, id]
    );

    // Refresh proration rules
    await connection.query("DELETE FROM leave_type_proration WHERE leave_type_id = ?", [id]);

    if (is_prorated && cleanRules.length > 0) {
      const prorationParams = cleanRules.map((rule) => [id, rule.month, rule.eligible_days]);
      await connection.query(
        `INSERT INTO leave_type_proration (leave_type_id, ${prorationMonthColumn}, eligible_days) VALUES ?`,
        [prorationParams]
      );
    }

    await connection.commit();

    res.json({ message: "Leave type updated successfully" });
  } catch (err) {
    await connection.rollback();
    console.error("PUT /leave-types/:id error:", err);
    res.status(500).json({ error: "Internal server error" });
  } finally {
    connection.release();
  }
});

router.delete("/:id", authMiddleware, requirePermission("leave_type", "delete"), async (req, res) => {
  const { id } = req.params;
  try {
    const [[existingType]] = await pool.query("SELECT name FROM leave_types WHERE id = ?", [id]);
    if (isProbationLeave(existingType?.name)) return res.status(403).json({ error: "Probation Paid Leave is managed in System Settings." });
    const [result] = await pool.query("DELETE FROM leave_types WHERE id = ?", [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Leave type not found" });
    }
    res.json({ message: "Leave type deleted successfully", id });
  } catch (err) {
    console.error("DELETE /leave-types/:id error:", err);
    if (err.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(400).json({
        error: "Cannot delete leave type: It is linked to existing leave records",
      });
    }
    res.status(500).json({ error: "Internal server error" });
  }
});

module.exports = router;
