const express = require("express");
const db = require("../config/db"); 
const bcrypt = require("bcryptjs");
const authMiddleware = require("../middleware/authMiddleware"); 
const router = express.Router();

async function ensureUserBranchesSchema() {
  await db.query(`CREATE TABLE IF NOT EXISTS user_branches (
    user_id INT NOT NULL,
    branch_id INT NOT NULL,
    PRIMARY KEY (user_id, branch_id),
    INDEX idx_user_branches_branch (branch_id)
  )`);
}

const normalizeBranchIds = (branchIds) => [...new Set((Array.isArray(branchIds) ? branchIds : []).map(Number).filter(Number.isInteger))];

router.get("/", authMiddleware, async (req, res) => {
  try {
    await ensureUserBranchesSchema();
    const [[settings]] = await db.query(
      "SELECT permission_management_mode FROM company_settings WHERE id = 1 LIMIT 1"
    );
    const isUserWiseMode = String(settings?.permission_management_mode || "role").toLowerCase() === "user";
    const canSeePrimaryAdmin = isUserWiseMode && String(req.user?.role || "").toLowerCase() === "superadmin";
    const [results] = await db.query(
      `SELECT id, name, email, role, status, allow_multi_device_login, image, created_by, updated_by
       FROM users
       WHERE LOWER(role) != 'superadmin'
         AND (id != 1 OR ? = 1)`,
      [canSeePrimaryAdmin ? 1 : 0]
    );
    const [assignments] = await db.query("SELECT user_id, branch_id FROM user_branches");
    const branchIdsByUser = assignments.reduce((map, row) => {
      if (!map[row.user_id]) map[row.user_id] = [];
      map[row.user_id].push(Number(row.branch_id));
      return map;
    }, {});
    res.json(results.map((user) => ({ ...user, branch_ids: branchIdsByUser[user.id] || [] })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/user/roles or /api/create-users/roles - fetch db roles for dropdown (excluding superadmin)
router.get("/roles", authMiddleware, async (req, res) => {
  try {
    const query = `
      SELECT r.id, r.name, r.parent_role_name,
        (SELECT COUNT(*) FROM users u WHERE LOWER(u.role) = LOWER(r.name)) AS user_count
      FROM roles r 
      WHERE LOWER(r.name) != 'superadmin' 
      ORDER BY r.id ASC
    `;

    const [rows] = await db.query(query);
    res.json(rows);
  } catch (err) {
    console.error("Error fetching roles for user creation:", err);
    res.status(500).json({ error: err.message });
  }
});

const isSuperAdmin = (req) => String(req.user?.role || "").toLowerCase() === "superadmin";

// Sensitive login-device settings are available only to the superadmin.
// This includes the primary Admin account, unlike the normal user list.
router.get("/manage-users", authMiddleware, async (req, res) => {
  if (!isSuperAdmin(req)) return res.status(403).json({ error: "Only Superadmin can manage user devices" });
  try {
    const [rows] = await db.query(
      `SELECT id, name, email, role, status, allow_multi_device_login
       FROM users
       WHERE LOWER(role) != 'superadmin'
       ORDER BY name ASC, id ASC`,
    );
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put("/manage-users/:id/multi-device", authMiddleware, async (req, res) => {
  if (!isSuperAdmin(req)) return res.status(403).json({ error: "Only Superadmin can manage user devices" });
  const enabled = req.body?.allow_multi_device_login === true || Number(req.body?.allow_multi_device_login) === 1;
  try {
    const [result] = await db.query(
      `UPDATE users
       SET allow_multi_device_login = ?, updated_by = ?, updated_at = NOW()
       WHERE id = ? AND LOWER(role) != 'superadmin'`,
      [enabled ? 1 : 0, req.user.id, req.params.id],
    );
    if (!result.affectedRows) return res.status(404).json({ error: "User not found" });
    res.json({ message: "Multi-device access updated", allow_multi_device_login: enabled ? 1 : 0 });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/user/roles - create a new role (Superadmin only)
router.post("/roles", authMiddleware, async (req, res) => {
  try {
    const userRole = (req.user?.role || "").toLowerCase();
    if (userRole !== "superadmin") {
      return res.status(403).json({ error: "Forbidden: Only Superadmin can create roles." });
    }

    const { name, parent_role_name } = req.body;
    const cleanName = (name || "").trim();

    if (!cleanName) {
      return res.status(400).json({ error: "Role name is required." });
    }

    if (cleanName.toLowerCase() === "superadmin") {
      return res.status(400).json({ error: "Cannot create another superadmin role." });
    }

    // Check if role name already exists
    const [existing] = await db.query("SELECT id FROM roles WHERE LOWER(name) = LOWER(?)", [cleanName]);
    if (existing.length > 0) {
      return res.status(400).json({ error: `Role '${cleanName}' already exists.` });
    }

    const parent = (parent_role_name || "admin").trim();

    const [result] = await db.query(
      "INSERT INTO roles (name, parent_role_name) VALUES (?, ?)",
      [cleanName, parent]
    );

    res.status(201).json({
      message: "Role created successfully",
      role: {
        id: result.insertId,
        name: cleanName,
        parent_role_name: parent,
        user_count: 0,
      },
    });
  } catch (err) {
    console.error("Error creating role:", err);
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/user/roles/:id - delete a custom role (Superadmin only)
router.delete("/roles/:id", authMiddleware, async (req, res) => {
  try {
    const userRole = (req.user?.role || "").toLowerCase();
    if (userRole !== "superadmin") {
      return res.status(403).json({ error: "Forbidden: Only Superadmin can delete roles." });
    }

    const { id } = req.params;

    const [rows] = await db.query("SELECT id, name FROM roles WHERE id = ?", [id]);
    if (rows.length === 0) {
      return res.status(404).json({ error: "Role not found." });
    }

    const roleName = rows[0].name;
    if (["superadmin", "admin"].includes(roleName.toLowerCase())) {
      return res.status(400).json({ error: `Cannot delete core system role '${roleName}'.` });
    }

    // Check if any users are assigned to this role
    const [assignedUsers] = await db.query(
      "SELECT id, name, email FROM users WHERE LOWER(role) = LOWER(?)",
      [roleName]
    );
    if (assignedUsers.length > 0) {
      return res.status(400).json({
        error: `Cannot delete role '${roleName}' because ${assignedUsers.length} user(s) are assigned to it. Please reassign those users first.`,
      });
    }

    // Clean up any permissions associated with this role
    await db.query("DELETE FROM role_permissions WHERE LOWER(role) = LOWER(?)", [roleName]);

    // Delete role from roles table
    await db.query("DELETE FROM roles WHERE id = ?", [id]);

    res.json({ message: `Role '${roleName}' deleted successfully.` });
  } catch (err) {
    console.error("Error deleting role:", err);
    res.status(500).json({ error: err.message });
  }
});



router.get("/:id", authMiddleware, async (req, res) => {
  const { id } = req.params;

  try {
    await ensureUserBranchesSchema();
    const [rows] = await db.query(
      "SELECT id, name, email, role, status, allow_multi_device_login, image, created_by, updated_by FROM users WHERE id = ?",
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    const [assignments] = await db.query("SELECT branch_id FROM user_branches WHERE user_id = ?", [id]);
    res.json({ ...rows[0], branch_ids: assignments.map((row) => Number(row.branch_id)) });
  } catch (err) {
    console.error("Error fetching user by ID:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/", authMiddleware, async (req, res) => {
  const { name, email, password, role, status, allow_multi_device_login, branch_ids } = req.body;

  if (!name || !email || !password || !role || !status) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  try {
    await ensureUserBranchesSchema();
    const hashedPassword = await bcrypt.hash(password, 10);
    const userId = req.user.id; 
    const branchIds = normalizeBranchIds(branch_ids);
    if (branchIds.length) {
      const [branches] = await db.query(`SELECT id FROM branches WHERE id IN (${branchIds.map(() => "?").join(",")})`, branchIds);
      if (branches.length !== branchIds.length) return res.status(400).json({ error: "One or more selected branches are invalid" });
    }
    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
    const sql = `
      INSERT INTO users (name, email, password, role, status, allow_multi_device_login, created_at, updated_at, created_by, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW(), ?, ?)
    `;

    const [result] = await connection.query(sql, [
      name,
      email,
      hashedPassword,
      role,
      status,
      allow_multi_device_login ? 1 : 0,
      userId,
      userId,
    ]);
    if (branchIds.length) await connection.query("INSERT INTO user_branches (user_id, branch_id) VALUES ?", [branchIds.map((branchId) => [result.insertId, branchId])]);
    await connection.commit();

    res.status(201).json({
      message: "User created successfully",
      user: { id: result.insertId, name, email, role, status, branch_ids: branchIds, allow_multi_device_login: allow_multi_device_login ? 1 : 0, created_by: userId },
    });
    } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
  } catch (error) {
    console.error("Password hashing error:", error);
    return res.status(500).json({ error: "Server error" });
  }
});

router.put("/:id", authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { email, password, role, status, allow_multi_device_login, branch_ids } = req.body;

  if (!email || !role) {
    return res
      .status(400)
      .json({ message: "Email and role are required" });
  }

  try {
    await ensureUserBranchesSchema();
    const userId = req.user.id; 
    const fields = ["email = ?", "role = ?", "updated_at = NOW()", "updated_by = ?"];
    const values = [email, role, userId];

    if (allow_multi_device_login !== undefined) {
      fields.splice(2, 0, "allow_multi_device_login = ?");
      values.splice(2, 0, allow_multi_device_login ? 1 : 0);
    }

    if (status !== undefined) {
      fields.splice(2, 0, "status = ?");
      values.splice(2, 0, Number(status) ? 1 : 0);
    }
    if (password && password.trim()) {
      fields.splice(2, 0, "password = ?");
      values.splice(2, 0, await bcrypt.hash(password, 10));
    }

    const branchIds = normalizeBranchIds(branch_ids);
    if (branchIds.length) {
      const [branches] = await db.query(`SELECT id FROM branches WHERE id IN (${branchIds.map(() => "?").join(",")})`, branchIds);
      if (branches.length !== branchIds.length) return res.status(400).json({ error: "One or more selected branches are invalid" });
    }
    const connection = await db.getConnection();
    await connection.beginTransaction();
    try {
      await connection.query(`UPDATE users SET ${fields.join(", ")} WHERE id = ?`, [...values, id]);
      if (Array.isArray(branch_ids)) {
        await connection.query("DELETE FROM user_branches WHERE user_id = ?", [id]);
        if (branchIds.length) await connection.query("INSERT INTO user_branches (user_id, branch_id) VALUES ?", [branchIds.map((branchId) => [id, branchId])]);
      }
      await connection.commit();
    } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }

    res.json({
      message: "User updated successfully",
      user: { id, email, role, branch_ids: branchIds, allow_multi_device_login: allow_multi_device_login ? 1 : 0, updated_by: userId },
    });
  } catch (error) {
    console.error("Error hashing password:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

router.delete("/:id", authMiddleware, async (req, res) => {
  const { id } = req.params;
  try {
    await db.query("DELETE FROM users WHERE id = ?", [id]);
    res.json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put("/:id/status", authMiddleware, async (req, res) => {
  const { id } = req.params;
  const status = Number(req.body.status);

  if (![0, 1].includes(status)) {
    return res
      .status(400)
      .json({ message: "Invalid or missing status (must be 0 or 1)" });
  }

  try {
    const userId = req.user.id; 
    await db.query(
      "UPDATE users SET status = ?, updated_by = ? WHERE id = ?",
      [status, userId, id]
    );
    res
      .status(200)
      .json({ message: "User status updated successfully", updated_by: userId });
  } catch (error) {
    console.error("Error updating status:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

module.exports = router;
