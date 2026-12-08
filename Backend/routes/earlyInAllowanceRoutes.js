
// CRUD for the early_in_deductions tier table (start_minutes, end_minutes, amount)
// used by routes/earlyIn.js's getEarlyInTiers(). Mirrors routes/earlyOutDeductions.js.

const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");

router.use(authMiddleware);

router.get("/", requirePermission("early_in_allowance", "view"), async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, start_minutes, end_minutes, amount FROM early_in_deductions ORDER BY start_minutes ASC"
    );
    res.json(rows);
  } catch (error) {
    console.error("Error fetching early in deduction rules:", error);
    res.status(500).json({ error: "Failed to fetch early in deduction rules" });
  }
});

router.post("/", requirePermission("early_in_allowance", "create"), async (req, res) => {
  try {
    const { start_minutes, end_minutes, amount } = req.body;

    if (start_minutes == null || amount == null) {
      return res
        .status(400)
        .json({ error: "start_minutes and amount are required" });
    }

    const [result] = await pool.query(
      "INSERT INTO early_in_deductions (start_minutes, end_minutes, amount) VALUES (?, ?, ?)",
      [start_minutes, end_minutes || null, amount]
    );

    res.status(201).json({
      id: result.insertId,
      start_minutes,
      end_minutes: end_minutes || null,
      amount,
    });
  } catch (error) {
    console.error("Error creating early in deduction rule:", error);
    res.status(500).json({ error: "Failed to create early in deduction rule" });
  }
});

router.put("/:id", requirePermission("early_in_allowance", "edit"), async (req, res) => {
  try {
    const { id } = req.params;
    const { start_minutes, end_minutes, amount } = req.body;

    if (start_minutes == null || amount == null) {
      return res
        .status(400)
        .json({ error: "start_minutes and amount are required" });
    }

    const [result] = await pool.query(
      "UPDATE early_in_deductions SET start_minutes = ?, end_minutes = ?, amount = ? WHERE id = ?",
      [start_minutes, end_minutes || null, amount, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Rule not found" });
    }

    res.json({ id, start_minutes, end_minutes: end_minutes || null, amount });
  } catch (error) {
    console.error("Error updating early in deduction rule:", error);
    res.status(500).json({ error: "Failed to update early in deduction rule" });
  }
});

router.delete("/:id", requirePermission("early_in_allowance", "delete"), async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await pool.query(
      "DELETE FROM early_in_deductions WHERE id = ?",
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Rule not found" });
    }

    res.status(204).send();
  } catch (error) {
    console.error("Error deleting early in deduction rule:", error);
    res.status(500).json({ error: "Failed to delete early in deduction rule" });
  }
});

module.exports = router;