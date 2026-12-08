const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");

router.get("/", authMiddleware, async (req, res) => {
  try {
    const [results] = await pool.query(`
      SELECT 
        id,
        method_name AS name,
        description
      FROM payment_methods
    `);
    res.json(results);
  } catch (err) {
    console.error("GET /payment_methods error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/", authMiddleware, async (req, res) => {
  const { name, description } = req.body;
  const userId = req.user.id;

  if (!name || name.trim() === "") {
    return res.status(400).json({ error: "Payment method name is required" });
  }

  try {
    const [result] = await pool.query(
      "INSERT INTO payment_methods (method_name, description, created_by, updated_by, created_at, updated_at) VALUES (?,?,?,?,NOW(), NOW())",
      [name.trim(), description, userId, userId]
    );
    res.json({ id: result.insertId, name: name.trim(), created_by: userId, updated_by: userId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: "Payment method with this name already exists" });
    }
    console.error("POST /payment_methods error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.put("/:id", authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { name, description } = req.body;
  const userId = req.user.id;

  if (!name || name.trim() === "") {
    return res.status(400).json({ error: "Payment method name is required" });
  }

  try {
    await pool.query(
      "UPDATE payment_methods SET method_name = ?, description= ?, updated_by = ?, updated_at = NOW() WHERE id = ?",
      [name.trim(), description, userId, id]
    );
    res.json({ id, name: name.trim(), updated_by: userId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: "Payment method with this name already exists" });
    }
    console.error("PUT /payment_methods/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id", authMiddleware, async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query("DELETE FROM payment_methods WHERE id = ?", [id]);
    res.json({ id });
  } catch (err) {
    console.error("DELETE /payment_methods/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;