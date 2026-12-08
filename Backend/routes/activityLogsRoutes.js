const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");

function requireSuperAdmin(req, res, next) {
  const role = String(req.user.role || "").toLowerCase();
  if (role !== "superadmin") {
    return res.status(403).json({ message: "Only super administrators can access activity logs" });
  }
  next();
}

const cleanIp = (ip) => (ip ? String(ip).replace(/^::ffff:/, "") : null);

// Tells the frontend whether to show the "Logged-in Users" tab.
router.get("/permissions", authMiddleware, requireSuperAdmin, (req, res) => {
  const role = String(req.user.role || "").toLowerCase();
  res.json({ isSuperAdmin: role === "superadmin" });
});

// Currently logged-in users = users with a live (non-expired) active token.
// Super administrators are excluded from this list.
router.get("/sessions", authMiddleware, requireSuperAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id,
              id AS user_id,
              name AS user_name,
              email AS user_email,
              role AS user_role,
              session_ip AS ip_address,
              session_user_agent AS user_agent,
              COALESCE(session_started_at, DATE_SUB(active_token_expires, INTERVAL 3 HOUR)) AS login_at,
              COALESCE(session_last_active, session_started_at, DATE_SUB(active_token_expires, INTERVAL 3 HOUR)) AS last_active_at,
              active_token_expires AS expires_at
       FROM users
       WHERE active_token IS NOT NULL
         AND active_token_expires > NOW()
         AND LOWER(role) <> 'superadmin'
       ORDER BY login_at DESC`,
    );
    const sessions = rows.map((row) => ({ ...row, ip_address: cleanIp(row.ip_address) }));
    res.json({ sessions });
  } catch (error) {
    console.error("Could not load sessions:", error);
    res.status(500).json({ message: "Unable to load logged-in users" });
  }
});

// Force log out a user (:id = users.id). Super administrators cannot be terminated.
router.post("/sessions/:id/terminate", authMiddleware, requireSuperAdmin, async (req, res) => {
  const targetId = Number.parseInt(req.params.id, 10);

  if (!targetId) {
    return res.status(400).json({ message: "Invalid user id" });
  }

  if (targetId === Number(req.user.id)) {
    return res.status(400).json({ message: "You cannot terminate your own session" });
  }

  try {
    // The general activity middleware intentionally does not record actions
    // performed by a superadmin. Capture the target's details here so a forced
    // logout is still visible in the activity log as an event for that user.
    const [targetRows] = await pool.query(
      `SELECT id, name, email, role
       FROM users
       WHERE id = ?
         AND active_token IS NOT NULL
         AND LOWER(role) <> 'superadmin'`,
      [targetId],
    );
    const targetUser = targetRows[0];

    if (!targetUser) {
      return res.status(404).json({ message: "Session not found or already ended" });
    }

    const [result] = await pool.query(
      `UPDATE users
       SET active_token = NULL,
           active_token_expires = NULL,
           session_started_at = NULL,
           session_last_active = NULL,
           session_ip = NULL,
           session_user_agent = NULL
       WHERE id = ?
         AND active_token IS NOT NULL
         AND LOWER(role) <> 'superadmin'`,
      [targetId],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Session not found or already ended" });
    }

    // Associate the audit event with the user whose session ended (not with
    // the superadmin who initiated it, because superadmin activity is hidden).
    await pool.query(
      `INSERT INTO activity_logs
       (user_id, user_name, user_email, user_role, action, resource, record_id, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        targetUser.id,
        targetUser.name || targetUser.email || "Unknown user",
        targetUser.email || null,
        targetUser.role || null,
        "LOGOUT",
        "/api/logout",
        String(targetUser.id),
        JSON.stringify({
          event: "logout",
          message: "Session ended by a super administrator.",
        }),
      ],
    );

    res.json({ message: "Session terminated" });
  } catch (error) {
    console.error("Could not terminate session:", error);
    res.status(500).json({ message: "Unable to terminate session" });
  }
});

// Distinct list of users who appear in the activity logs, used to
// populate the "User" filter dropdown on the frontend.
router.get("/users", authMiddleware, requireSuperAdmin, async (req, res) => {
  try {
    const [users] = await pool.query(
      `SELECT DISTINCT user_id, user_name
       FROM activity_logs
       WHERE user_name IS NOT NULL
       ORDER BY user_name ASC`,
    );
    res.json({ users });
  } catch (error) {
    console.error("Could not load activity log users:", error);
    res.status(500).json({ message: "Unable to load users" });
  }
});

router.get("/", authMiddleware, requireSuperAdmin, async (req, res) => {
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
  const offset = (page - 1) * limit;
  const search = String(req.query.search || "").trim();
  const startDate = String(req.query.startDate || "").trim();
  const endDate = String(req.query.endDate || "").trim();
  const userId = String(req.query.userId || "").trim();

  const conditions = [];
  const params = [];

  if (search) {
    conditions.push("(user_name LIKE ? OR user_email LIKE ? OR resource LIKE ? OR action LIKE ?)");
    params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
  }

  if (userId) {
    conditions.push("user_id = ?");
    params.push(userId);
  }

  if (startDate) {
    conditions.push("created_at >= ?");
    params.push(`${startDate} 00:00:00`);
  }

  if (endDate) {
    conditions.push("created_at <= ?");
    params.push(`${endDate} 23:59:59`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  try {
    const [[countResult]] = await pool.query(
      `SELECT COUNT(*) AS total FROM activity_logs ${where}`,
      params,
    );
    const [logs] = await pool.query(
      `SELECT id, user_id, user_name, user_email, user_role, action, resource, record_id, details, created_at
       FROM activity_logs ${where}
       ORDER BY created_at DESC, id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    res.json({ logs, total: countResult.total, page, limit });
  } catch (error) {
    console.error("Could not load activity logs:", error);
    res.status(500).json({ message: "Unable to load activity logs" });
  }
});

module.exports = router;
