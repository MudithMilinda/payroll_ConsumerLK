const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");

router.get("/", authMiddleware, async (req, res) => {
  try {
    const [results] = await pool.query(
      "SELECT * FROM late_deductions ORDER BY start_minutes ASC"
    );
    res.json(results);
  } catch (err) {
    console.error("GET /late-deductions error:", err);
    res.status(500).json({ error: err.message });
  }
});
router.post("/", authMiddleware, async (req, res) => {
  const { start_minutes, end_minutes, amount } = req.body;
  const userId = req.user.id;

  try {
    const [result] = await pool.query(
      `INSERT INTO late_deductions 
        (start_minutes, end_minutes, amount, created_by, updated_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
      [start_minutes, end_minutes, amount, userId, userId]
    );

    res.json({
      id: result.insertId,
      start_minutes,
      end_minutes,
      amount,
      created_by: userId,
      updated_by: userId,
    });
  } catch (err) {
    console.error("POST /late-deductions error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.put("/:id", authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { start_minutes, end_minutes, amount } = req.body;
  const userId = req.user.id;

  try {
    await pool.query(
      `UPDATE late_deductions
       SET start_minutes = ?, end_minutes = ?, amount = ?, updated_by = ?, updated_at = NOW()
       WHERE id = ?`,
      [start_minutes, end_minutes, amount, userId, id]
    );

    res.json({
      id,
      start_minutes,
      end_minutes,
      amount,
      updated_by: userId,
    });
  } catch (err) {
    console.error("PUT /late-deductions/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id", authMiddleware, async (req, res) => {
  const { id } = req.params;

  try {
    await pool.query("DELETE FROM late_deductions WHERE id = ?", [id]);
    res.json({ id });
  } catch (err) {
    console.error("DELETE /late-deductions/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
