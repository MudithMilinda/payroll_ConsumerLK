const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const { allowedBranchIds } = require("../utils/branchFeatureScope");

router.get("/", authMiddleware, async (req, res) => {
  try {
    const feature = String(req.query.feature || "").trim();
    const allowedBranches = feature ? allowedBranchIds(req, feature) : null;
    const [results] = allowedBranches === null
      ? await pool.query("SELECT * FROM branches")
      : allowedBranches.length
        ? await pool.query("SELECT * FROM branches WHERE id IN (?)", [allowedBranches])
        : [[]];
    res.json(results);
  } catch (err) {
    console.error("GET /branches error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/", authMiddleware, async (req, res) => {
  const { name } = req.body;
  const userId = req.user.id;

  if (!name || name.trim() === "") {
    return res.status(400).json({ error: "Branch name is required" });
  }

  try {
    const [result] = await pool.query(
      "INSERT INTO branches (name, created_by, updated_by, created_at, updated_at) VALUES (?,?,?, NOW(), NOW())",
      [name.trim(), userId, userId]
    );
    res.json({ id: result.insertId, name: name.trim(), created_by: userId, updated_by: userId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: "Branch with this name already exists" });
    }
    console.error("POST /branches error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.put("/:id", authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { name } = req.body;
  const userId = req.user.id;

  if (!name || name.trim() === "") {
    return res.status(400).json({ error: "Branch name is required" });
  }

  try {
    await pool.query(
      "UPDATE branches SET name = ?, updated_by = ?, updated_at = NOW() WHERE id = ?",
      [name.trim(), userId, id]
    );
    res.json({ id, name: name.trim(), updated_by: userId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: "Branch with this name already exists" });
    }
    console.error("PUT /branches/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id", authMiddleware, async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query("DELETE FROM branches WHERE id = ?", [id]);
    res.json({ id });
  } catch (err) {
    console.error("DELETE /branches/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
