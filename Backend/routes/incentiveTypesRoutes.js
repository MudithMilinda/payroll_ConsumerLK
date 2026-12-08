const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");

router.use(authMiddleware);

// Get all active incentive types
router.get("/", requirePermission("incentive_types", "view"), async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM incentive_types ORDER BY name ASC"
    );
    res.json(rows);
  } catch (error) {
    console.error("Error fetching incentive types:", error);
    res.status(500).json({ error: "Failed to fetch incentive types" });
  }
});

// Create new incentive type
router.post("/", requirePermission("incentive_types", "create"), async (req, res) => {
  try {
    const { name, description, also_deduct } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: "Incentive type name is required" });
    }

    const [existing] = await pool.query(
      "SELECT id FROM incentive_types WHERE LOWER(name) = LOWER(?)",
      [name.trim()]
    );

    if (existing.length > 0) {
      return res.status(400).json({ error: "Incentive type already exists" });
    }

    const [result] = await pool.query(
      "INSERT INTO incentive_types (name, description, also_deduct, is_active) VALUES (?, ?, ?, 1)",
      [name.trim(), description || null, also_deduct ? 1 : 0]
    );

    res.status(201).json({
      id: result.insertId,
      name: name.trim(),
      description: description || null,
      also_deduct: also_deduct ? 1 : 0,
      is_active: 1,
    });
  } catch (error) {
    console.error("Error creating incentive type:", error);
    res.status(500).json({ error: "Failed to create incentive type" });
  }
});

// Update incentive type
router.put("/:id", requirePermission("incentive_types", "edit"), async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, also_deduct, is_active } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: "Incentive type name is required" });
    }

    const [existing] = await pool.query(
      "SELECT id FROM incentive_types WHERE LOWER(name) = LOWER(?) AND id != ?",
      [name.trim(), id]
    );

    if (existing.length > 0) {
      return res.status(400).json({ error: "Incentive type name already in use" });
    }

    await pool.query(
      "UPDATE incentive_types SET name = ?, description = ?,also_deduct = ?, is_active = ? WHERE id = ?",
      [name.trim(), description || null, also_deduct ? 1 : 0, is_active ?? 1, id]
    );

    res.json({ message: "Incentive type updated successfully" });
  } catch (error) {
    console.error("Error updating incentive type:", error);
    res.status(500).json({ error: "Failed to update incentive type" });
  }
});

// Delete (or toggle active) incentive type
router.delete("/:id", requirePermission("incentive_types", "delete"), async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query("DELETE FROM incentive_types WHERE id = ?", [id]);
    res.json({ message: "Incentive type deleted successfully" });
  } catch (error) {
    console.error("Error deleting incentive type:", error);
    res.status(500).json({ error: "Failed to delete incentive type" });
  }
});

module.exports = router;
