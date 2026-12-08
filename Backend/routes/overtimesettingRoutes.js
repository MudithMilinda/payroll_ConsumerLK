const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");

router.use(authMiddleware);
router.get("/", async (req, res) => {
  try {
    const [results] = await pool.query("SELECT * FROM overtimesetting ORDER BY id ASC");
    res.json(results);
  } catch (err) {
    console.error("GET /overtimesetting error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

router.put("/:id", async (req, res) => {
  const { rate } = req.body;
  const id = req.params.id;

  if (rate === undefined) {
    return res.status(400).json({ message: "Rate is required" });
  }

  try {
    const [results] = await pool.query("SELECT * FROM overtimesetting WHERE id = ?", [id]);
    if (results.length === 0) {
      return res.status(404).json({ message: "Not found" });
    }

    await pool.query("UPDATE overtimesetting SET rate = ?, updated_at = NOW() WHERE id = ?", [rate, id]);
    res.json({ message: "Rate updated" });
  } catch (err) {
    console.error("PUT /overtimesetting/:id error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;