const express = require("express");
const jwt = require("jsonwebtoken");
const pool = require("../config/db");

const router = express.Router();

// Lightweight session check used by the frontend heartbeat.
// 200 = this token is still the user's active session, 401 = ended / terminated.
router.get("/check", async (req, res) => {
  res.set("Cache-Control", "no-store");

  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.split(" ")[1] : null;

  if (!token) {
    return res.status(401).json({ message: "No token provided", code: "NO_TOKEN" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || "secret_key");

    // Superadmins may have several concurrent device sessions. Their JWT is
    // valid until it expires, rather than being compared to the one-token
    // record used for regular users.
    if (String(decoded.role || "").toLowerCase() === "superadmin") {
      return res.json({ active: true });
    }

    const [rows] = await pool.query("SELECT active_token, allow_multi_device_login FROM users WHERE id = ?", [decoded.id]);

    if (!rows.length || (Number(rows[0].allow_multi_device_login) !== 1 && rows[0].active_token !== token)) {
      return res.status(401).json({
        message: "Session ended. Please log in again.",
        code: "SESSION_TERMINATED",
      });
    }

    res.json({ active: true });
  } catch (error) {
    return res.status(401).json({ message: "Invalid or expired token", code: "INVALID_TOKEN" });
  }
});

module.exports = router;
