const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");

router.get("/", authMiddleware, async (req, res) => {
  try {
    const [results] = await pool.query("SELECT * FROM advance_option ");
    res.json(results);
  } catch (err) {
    console.error("GET /advance_option error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/", authMiddleware, async (req, res) => {
  const { name } = req.body;
  const userId = req.user.id;

  if (!name || name.trim() === "") {
    return res.status(400).json({ error: "Advance Option name is required" });
  }

  try {
    const [result] = await pool.query(
      "INSERT INTO advance_option (name, created_by, updated_by, created_at, updated_at) VALUES (?,?,?, NOW(), NOW())",
      [name.trim(), userId, userId]
    );
    res.json({ id: result.insertId, name: name.trim(), created_by: userId, updated_by: userId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: "Advance Option with this name already exists" });
    }
    console.error("POST /advance_option error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.put("/:id", authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { name } = req.body;
  const userId = req.user.id;

  if (!name || name.trim() === "") {
    return res.status(400).json({ error: "Advance Option name is required" });
  }

  try {
    await pool.query(
      "UPDATE advance_option SET name = ?,  updated_by = ?, updated_at = NOW() WHERE id = ?",
      [name.trim(), userId, id]
    );
    res.json({ id, name: name.trim(), updated_by: userId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: "Advance Option with this name already exists" });
    }
    console.error("PUT /advance_option/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id", authMiddleware, async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query("DELETE FROM advance_option WHERE id = ?", [id]);
    res.json({ id });
  } catch (err) {
    console.error("DELETE /advance_option/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;