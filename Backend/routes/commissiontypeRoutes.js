const express = require('express');
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require('../middleware/authMiddleware');

// GET all commission types
router.get('/', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT * FROM commission_types ORDER BY id DESC");
    res.json(rows);
  } catch (error) {
    console.error("Error fetching commission types:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});

// POST create commission type
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: "Name is required" });
    }

    const [result] = await pool.query(
      "INSERT INTO commission_types (name) VALUES (?)",
      [name.trim()]
    );
    res.status(201).json({ id: result.insertId, name: name.trim() });
  } catch (error) {
    console.error("Error creating commission type:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});

// PUT update commission type
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { name } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: "Name is required" });
    }

    const [result] = await pool.query(
      "UPDATE commission_types SET name = ? WHERE id = ?",
      [name.trim(), id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Commission type not found" });
    }
    res.json({ id: Number(id), name: name.trim() });
  } catch (error) {
    console.error("Error updating commission type:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});

// DELETE commission type
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await pool.query(
      "DELETE FROM commission_types WHERE id = ?",
      [id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Commission type not found" });
    }
    res.json({ message: "Commission type deleted successfully" });
  } catch (error) {
    console.error("Error deleting commission type:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});

module.exports = router;