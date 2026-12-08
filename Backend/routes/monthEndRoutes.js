const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");

router.use(authMiddleware);
router.post("/lock", async (req, res) => {
  const { month, year } = req.body;
  const userId = req.user?.id || 1; 

  if (!month || !year) {
    return res.status(400).json({ message: "Month and year required" });
  }

  const monthYear = `${year}-${String(month).padStart(2, "0")}-01`;

  try {
    
    await pool.query(
      `INSERT INTO payroll_lock (month_year, is_locked, locked_by, locked_at)
       VALUES (?, 1, ?, NOW())
       ON DUPLICATE KEY UPDATE is_locked = 1, locked_by = VALUES(locked_by), locked_at = NOW()`,
      [monthYear, userId]
    );

    await pool.query(
      `INSERT INTO payroll_lock_audit (month_year, action, performed_by)
       VALUES (?, 'LOCK', ?)`,
      [monthYear, userId]
    );

    res.json({ message: `Payroll month ${year}-${month} locked successfully` });
  } catch (err) {
    console.error("Error locking payroll month:", err);
    res.status(500).json({ message: "Internal server error" });
  }
});

router.post("/unlock", async (req, res) => {
  const { month, year } = req.body;
  const userId = req.user?.id || 1;

  if (!month || !year) {
    return res.status(400).json({ message: "Month and year required" });
  }

  const monthYear = `${year}-${String(month).padStart(2, "0")}-01`;

  try {
    await pool.query(
      `UPDATE payroll_lock SET is_locked = 0, locked_by = ?, locked_at = NOW()
       WHERE month_year = ?`,
      [userId, monthYear]
    );

    await pool.query(
      `INSERT INTO payroll_lock_audit (month_year, action, performed_by)
       VALUES (?, 'UNLOCK', ?)`,
      [monthYear, userId]
    );

    res.json({ message: `Payroll month ${year}-${month} unlocked successfully` });
  } catch (err) {
    console.error("Error unlocking payroll month:", err);
    res.status(500).json({ message: "Internal server error" });
  }
});

router.get("/status/:year/:month", async (req, res) => {
  const { year, month } = req.params;
  const monthYear = `${year}-${String(month).padStart(2, "0")}-01`;

  try {
    const [rows] = await pool.query(
      "SELECT is_locked, locked_by, locked_at FROM payroll_lock WHERE month_year = ?",
      [monthYear]
    );

    res.json(rows[0] || { is_locked: 0 });
  } catch (err) {
    console.error("Error fetching lock status:", err);
    res.status(500).json({ message: "Internal server error" });
  }
});

module.exports = router;
