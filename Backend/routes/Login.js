const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const pool = require("../config/db");

const tokenBlacklist = new Set();

const MAX_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes

router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  try {
    const [rows] = await pool.query("SELECT * FROM users WHERE email = ?", [email]);

    if (rows.length === 0) {
      return res.status(401).json({ message: "Invalid email" });
    }

    const user = rows[0];

    if (user.status !== 1) {
      return res.status(403).json({ message: "User account is not active" });
    }

    // Account currently locked?
    if (user.lock_until && new Date(user.lock_until).getTime() > Date.now()) {
      return res.status(423).json({
        message: "Account locked due to too many failed attempts.",
        lockUntil: user.lock_until,
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      const newAttempts = (user.failed_login_attempts || 0) + 1;

      if (newAttempts >= MAX_ATTEMPTS) {
        const lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
        await pool.query(
          "UPDATE users SET failed_login_attempts = 0, lock_until = ? WHERE id = ?",
          [lockUntil, user.id]
        );
        return res.status(423).json({
          message: "Too many failed attempts. Account locked for 15 minutes.",
          lockUntil: lockUntil.toISOString(),
        });
      }

      await pool.query(
        "UPDATE users SET failed_login_attempts = ? WHERE id = ?",
        [newAttempts, user.id]
      );
      return res.status(401).json({
        message: "Invalid email or password",
        remainingAttempts: MAX_ATTEMPTS - newAttempts,
      });
    }

    // Successful login → reset failed-attempt counters
    await pool.query(
      "UPDATE users SET failed_login_attempts = 0, lock_until = NULL WHERE id = ?",
      [user.id]
    );

    const normalizedRole = String(user.role || "").toLowerCase();

    // A user can be explicitly allowed to have simultaneous device sessions.
    // Superadmins retain their existing multi-device access by default.
    const allowsMultipleDevices = Number(user.allow_multi_device_login) === 1;
    if (
      normalizedRole !== "superadmin"
      && !allowsMultipleDevices
      && user.active_token
      && user.active_token_expires
      && new Date(user.active_token_expires).getTime() > Date.now()
    ) {
      return res.status(409).json({
        message: "This account is already logged in on another device. Please log out there first.",
      });
    }

    // License expiry check — blocks everyone EXCEPT superadmin from
    // logging in once license_end_date has passed. Superadmin can still log in
    // (e.g. to renew the license / update the date), so the system is never
    // fully locked out.
    if (normalizedRole !== "superadmin") {
      const [[settings]] = await pool.query(
        "SELECT license_end_date FROM company_settings WHERE id = 1"
      );

      if (settings?.license_end_date) {
        const licenseEndDate = new Date(settings.license_end_date);
        licenseEndDate.setHours(23, 59, 59, 999); // license is valid through the whole end day

        if (Date.now() > licenseEndDate.getTime()) {
          return res.status(403).json({
            message: "Your license has expired. Please contact support to renew your subscription.",
          });
        }
      }
    }

    const [permissions] = await pool.query(
      `SELECT permission_key FROM role_permissions WHERE role = ?`,
      [user.role]
    );

    const TOKEN_LIFETIME_MS = 3 * 60 * 60 * 1000; // 3h — keep in sync with expiresIn below

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, name: user.name },
      process.env.JWT_SECRET || "secret_key",
      { expiresIn: "3h" }
    );

    const clientIp =
      String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.ip || null;
    const userAgent = String(req.headers["user-agent"] || "").slice(0, 500);

    // Record this token as the user's one active session
    // (+ when/where the session started, for the "Logged-in Users" tab)
    await pool.query(
      `UPDATE users
       SET active_token = ?,
           active_token_expires = ?,
           session_started_at = NOW(),
           session_last_active = NOW(),
           session_ip = ?,
           session_user_agent = ?
       WHERE id = ?`,
      [token, new Date(Date.now() + TOKEN_LIFETIME_MS), clientIp, userAgent, user.id]
    );

    // Login has no bearer token yet, so it is recorded here. Superadmin
    // activity is intentionally excluded from the audit trail.
    if (normalizedRole !== "superadmin") {
      pool.query(
        `INSERT INTO activity_logs
         (user_id, user_name, user_email, user_role, action, resource, details)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          user.id,
          user.name || user.email || "Unknown user",
          user.email || null,
          user.role || null,
          "LOGIN",
          "/api/login",
          JSON.stringify({ event: "login", message: "User logged in successfully." }),
        ],
      ).catch((auditError) => console.error("Could not save login activity:", auditError.message));
    }

    res.json({
      token,
      role: normalizedRole,
      permissions: permissions.map(p => p.permission_key),
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

router.post("/logout", async (req, res) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(400).json({ message: "No token provided" });
  }

  try {
    tokenBlacklist.add(token);

    // Free up the active session slot so the user can log in elsewhere again.
    // Only clear it if this token is still the one on record (avoids a stale
    // logout call wiping out a newer session).
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || "secret_key");
      await pool.query(
        `UPDATE users
         SET active_token = NULL,
             active_token_expires = NULL,
             session_started_at = NULL,
             session_last_active = NULL,
             session_ip = NULL,
             session_user_agent = NULL
         WHERE id = ? AND active_token = ?`,
        [decoded.id, token]
      );
    } catch (decodeError) {
      // Token already invalid/expired — nothing to clear, blacklist add above is enough.
    }

    res.json({ message: "Logged out successfully" });
  } catch (error) {
    console.error("Logout error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

const checkBlacklist = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (token && tokenBlacklist.has(token)) {
    return res.status(401).json({ message: "Token is invalid" });
  }
  next();
};

router.get("/protected", checkBlacklist, (req, res) => {
  res.json({ message: "This is a protected route" });
});

module.exports = router;
