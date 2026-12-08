const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");

router.get("/", authMiddleware, async (req, res) => {
  try {
    const [results] = await pool.query(
      "SELECT * FROM early_out_deductions ORDER BY start_minutes ASC"
    );
    res.json(results);
  } catch (err) {
    console.error("GET /early-out-deductions error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/", authMiddleware, async (req, res) => {
  const { start_minutes, end_minutes, amount } = req.body;

  try {
    const [result] = await pool.query(
      `INSERT INTO early_out_deductions 
        (start_minutes, end_minutes, amount, created_at, updated_at)
       VALUES (?, ?, ?, NOW(), NOW())`,
      [start_minutes, end_minutes, amount]
    );

    res.json({
      id: result.insertId,
      start_minutes,
      end_minutes,
      amount,
    });
  } catch (err) {
    console.error("POST /early-out-deductions error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.put("/:id", authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { start_minutes, end_minutes, amount } = req.body;

  try {
    await pool.query(
      `UPDATE early_out_deductions
       SET start_minutes = ?, end_minutes = ?, amount = ?, updated_at = NOW()
       WHERE id = ?`,
      [start_minutes, end_minutes, amount, id]
    );

    res.json({
      id,
      start_minutes,
      end_minutes,
      amount,
    });
  } catch (err) {
    console.error("PUT /early-out-deductions/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id", authMiddleware, async (req, res) => {
  const { id } = req.params;

  try {
    await pool.query("DELETE FROM early_out_deductions WHERE id = ?", [id]);
    res.json({ id });
  } catch (err) {
    console.error("DELETE /early-out-deductions/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
