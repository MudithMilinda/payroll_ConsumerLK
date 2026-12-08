const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");

router.use(authMiddleware);

router.get("/", async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const [rows] = await pool.query(
      "SELECT report_id FROM user_favorite_reports WHERE user_id = ? ORDER BY created_at ASC",
      [userId]
    );
    res.json({ favoriteIds: rows.map((r) => Number(r.report_id)) });
  } catch (err) {
    console.error("GET /report-favorites error:", err);
    res.status(500).json({ error: "Failed to load favorite reports" });
  }
});

router.post("/toggle", async (req, res) => {
  try {
    const userId = req.user?.id;
    const reportId = Number(req.body?.reportId);
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!Number.isInteger(reportId) || reportId <= 0) {
      return res.status(400).json({ error: "Valid reportId is required" });
    }

    const [existing] = await pool.query(
      "SELECT id FROM user_favorite_reports WHERE user_id = ? AND report_id = ? LIMIT 1",
      [userId, reportId]
    );

    let isFavorite = false;
    if (existing.length > 0) {
      await pool.query("DELETE FROM user_favorite_reports WHERE id = ?", [existing[0].id]);
    } else {
      await pool.query(
        "INSERT INTO user_favorite_reports (user_id, report_id) VALUES (?, ?)",
        [userId, reportId]
      );
      isFavorite = true;
    }

    const [rows] = await pool.query(
      "SELECT report_id FROM user_favorite_reports WHERE user_id = ? ORDER BY created_at ASC",
      [userId]
    );

    res.json({
      isFavorite,
      favoriteIds: rows.map((r) => Number(r.report_id)),
    });
  } catch (err) {
    console.error("POST /report-favorites/toggle error:", err);
    res.status(500).json({ error: "Failed to update favorite report" });
  }
});

module.exports = router;
