const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const { syncSriLankaHolidayTypes } = require("../services/sriLankaHolidays");

router.post("/sync", authMiddleware, requirePermission("holiday_type", "create"), async (req, res) => {
  try {
    const year = Number(new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Colombo" }).format(new Date()));
    const added = await syncSriLankaHolidayTypes(pool, year, { force: true });
    res.json({ added, year });
  } catch (err) {
    console.error("Holiday type sync failed:", err.message);
    res.status(502).json({ error: "Unable to sync holiday types. Please check the holiday service and try again." });
  }
});

router.get("/", authMiddleware, async (req, res) => {
  try {
    const [results] = await pool.query("SELECT * FROM holiday_types");
    res.json(results);
  } catch (err) {
    console.error("GET /holiday_types error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/", authMiddleware, async (req, res) => {
  const { name } = req.body;
  const userId = req.user.id;

  if (!name || name.trim() === "") {
    return res.status(400).json({ error: "holiday Type name is required" });
  }

  try {
    const [result] = await pool.query(
      "INSERT INTO holiday_types (name, created_by, updated_by, created_at, updated_at) VALUES (?,?,?, NOW(), NOW())",
      [name.trim(), userId, userId]
    );
    res.json({ id: result.insertId, name: name.trim(), created_by: userId, updated_by: userId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: "holiday Type with this name already exists" });
    }
    console.error("POST /holiday_types error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.put("/:id", authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { name } = req.body;
  const userId = req.user.id;

  if (!name || name.trim() === "") {
    return res.status(400).json({ error: "holiday Type name is required" });
  }

  try {
    await pool.query(
      "UPDATE holiday_types SET name = ?,updated_by = ?, updated_at = NOW() WHERE id = ?",
      [name.trim(), userId, id]
    );
    res.json({ id, name: name.trim(), updated_by: userId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: "holiday Type with this name already exists" });
    }
    console.error("PUT /holiday_types/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id", authMiddleware, async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query("DELETE FROM holiday_types WHERE id = ?", [id]);
    res.json({ id });
  } catch (err) {
    console.error("DELETE /holiday_types/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
