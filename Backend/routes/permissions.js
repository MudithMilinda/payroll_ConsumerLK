const express = require('express');
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require('../middleware/authMiddleware');
const { PAGE_MODULES, ACTIONS, APPROVAL_MODULES } = require('../config/permissionsConfig');

const isPermissionManager = (role) => ["admin", "superadmin"].includes(role);
const isSuperAdmin = (req) => String(req.user?.role || "").toLowerCase() === "superadmin";
const canManageIndividualPermissions = (req, userId) => {
  if (isSuperAdmin(req)) return true;
  // Delegated user administrators may manage ordinary users when they have
  // User Management → Edit. The primary Admin account remains SuperAdmin-only.
  return Number(userId) !== 1 && req.user?.permissions?.includes("user.edit");
};
const SUPERADMIN_ONLY_PERMISSION_MODULES = new Set(["manual_backup"]);
const allPermissionKeys = new Set(
  PAGE_MODULES.flatMap((module) =>
    ACTIONS
      .filter((action) => !module.actions || module.actions.includes(action.id))
      .map((action) => `${module.key}.${action.id}`)
  )
);
// The UI presents this as one "Approve / Reject" switch, while older role
// mappings may store either action. Both forms must remain saveable.
const approvalPermissionModules = new Set([...APPROVAL_MODULES, "salary_sheet"]);
approvalPermissionModules.forEach((moduleKey) => allPermissionKeys.add(`${moduleKey}.reject`));
const manualBackupPermissionKeys = new Set(
  [...allPermissionKeys].filter((key) => key.startsWith("manual_backup."))
);

async function ensureUserPermissionsSchema() {
  await pool.query(`CREATE TABLE IF NOT EXISTS user_permissions (
    user_id INT NOT NULL, permission_key VARCHAR(150) NOT NULL,
    PRIMARY KEY (user_id, permission_key)
  )`);
}

async function ensureUserBranchFeaturePermissionsSchema() {
  await pool.query(`CREATE TABLE IF NOT EXISTS user_branch_feature_permissions (
    user_id INT NOT NULL,
    feature_key VARCHAR(100) NOT NULL,
    branch_id INT NOT NULL,
    PRIMARY KEY (user_id, feature_key, branch_id),
    INDEX idx_ubfp_user_feature (user_id, feature_key)
  )`);
}

async function ensureUserBranchesSchema() {
  await pool.query(`CREATE TABLE IF NOT EXISTS user_branches (
    user_id INT NOT NULL,
    branch_id INT NOT NULL,
    PRIMARY KEY (user_id, branch_id),
    INDEX idx_user_branches_branch (branch_id)
  )`);
}

const branchFeatureKeys = new Set(PAGE_MODULES
  .filter((module) => !["User", "Company Setting", "System"].includes(module.category))
  .map((module) => module.key));

router.get('/user-branch-feature-permissions/:userId', authMiddleware, async (req, res) => {
  try {
    if (!canManageIndividualPermissions(req, req.params.userId)) return res.status(403).json({ message: 'User Management edit permission is required' });
    await ensureUserBranchFeaturePermissionsSchema();
    await ensureUserBranchesSchema();
    const [rows] = await pool.query(
      `SELECT permission.feature_key, permission.branch_id
       FROM user_branch_feature_permissions permission
       JOIN user_branches assignment
         ON assignment.user_id = permission.user_id
        AND assignment.branch_id = permission.branch_id
       WHERE permission.user_id = ?`,
      [req.params.userId]
    );
    res.json({ permissions: rows.map((row) => ({ feature_key: row.feature_key, branch_id: Number(row.branch_id) })) });
  } catch (error) { res.status(500).json({ message: error.message }); }
});

router.post('/user-branch-feature-permissions/:userId', authMiddleware, async (req, res) => {
  try {
    if (!canManageIndividualPermissions(req, req.params.userId)) return res.status(403).json({ message: 'User Management edit permission is required' });
    const permissions = Array.isArray(req.body?.permissions) ? req.body.permissions : null;
    if (!permissions) return res.status(400).json({ message: 'Permissions array is required' });
    const validRows = [...new Map(permissions
      .map((item) => ({ feature_key: String(item?.feature_key || ''), branch_id: Number(item?.branch_id) }))
      .filter((item) => branchFeatureKeys.has(item.feature_key) && Number.isInteger(item.branch_id) && item.branch_id > 0)
      .map((item) => [`${item.feature_key}:${item.branch_id}`, item]))
      .values()];
    await ensureUserBranchFeaturePermissionsSchema();
    await ensureUserBranchesSchema();
    const [assignments] = await pool.query(
      'SELECT branch_id FROM user_branches WHERE user_id = ?',
      [req.params.userId]
    );
    const assignedBranchIds = new Set(assignments.map((row) => Number(row.branch_id)));
    if (assignedBranchIds.size === 0) {
      return res.status(400).json({
        message: "Assign at least one branch to this user before saving branch permissions",
      });
    }
    const assignedRows = validRows.filter((item) => assignedBranchIds.has(item.branch_id));
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.query('DELETE FROM user_branch_feature_permissions WHERE user_id = ?', [req.params.userId]);
      if (assignedRows.length) {
        const rows = assignedRows.map((item) => [req.params.userId, item.feature_key, item.branch_id]);
        // mysql2 expects the rows for a `VALUES ?` bulk insert as one bound
        // parameter. Passing the row array directly expands it into individual
        // values, producing `VALUES '12', 'employee', 4` (invalid SQL).
        await connection.query(
          'INSERT INTO user_branch_feature_permissions (user_id, feature_key, branch_id) VALUES ?',
          [rows]
        );
      }
      await connection.commit();
      res.json({ message: 'Branch feature permissions updated successfully' });
    } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
  } catch (error) { res.status(500).json({ message: error.message }); }
});

router.get('/user-permissions/:userId', authMiddleware, async (req, res) => {
  try {
    if (!canManageIndividualPermissions(req, req.params.userId)) return res.status(403).json({ message: 'User Management edit permission is required' });
    await ensureUserPermissionsSchema();
    const [userRows] = await pool.query('SELECT id, name, email FROM users WHERE id = ?', [req.params.userId]);
    if (!userRows.length) return res.status(404).json({ message: 'User not found' });
    const [rows] = await pool.query('SELECT permission_key FROM user_permissions WHERE user_id = ?', [req.params.userId]);
    res.json({ user: userRows[0], permissions: rows.map((row) => row.permission_key), modules: PAGE_MODULES, actions: ACTIONS });
  } catch (error) { res.status(500).json({ message: error.message }); }
});

router.post('/user-permissions/:userId', authMiddleware, async (req, res) => {
  try {
    if (!canManageIndividualPermissions(req, req.params.userId)) return res.status(403).json({ message: 'User Management edit permission is required' });
    const keys = Array.isArray(req.body?.permissions) ? req.body.permissions.filter((key) => allPermissionKeys.has(key)) : null;
    if (!keys) return res.status(400).json({ message: 'Permissions array is required' });
    await ensureUserPermissionsSchema();
    const connection = await pool.getConnection();
    try { await connection.beginTransaction(); await connection.query('DELETE FROM user_permissions WHERE user_id = ?', [req.params.userId]); if (keys.length) await connection.query('INSERT INTO user_permissions (user_id, permission_key) VALUES ?', [keys.map((key) => [req.params.userId, key])]); await connection.commit(); }
    catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
    res.json({ message: 'User permissions updated successfully' });
  } catch (error) { res.status(500).json({ message: error.message }); }
});

// GET user's own permissions
router.get('/my-permissions', authMiddleware, async (req, res) => {
  try {
    const userRole = req.user.role;
    const [[companySettings]] = await pool.query(
      "SELECT permission_management_mode FROM company_settings WHERE id = 1 LIMIT 1"
    );
    const userWiseMode = String(companySettings?.permission_management_mode || "role").toLowerCase() === "user";

    if (userWiseMode) {
      if (String(userRole || "").toLowerCase() === "superadmin") {
        return res.json({ permissions: [...allPermissionKeys] });
      }
      await ensureUserPermissionsSchema();
      const [userRows] = await pool.query(
        "SELECT permission_key FROM user_permissions WHERE user_id = ?",
        [req.user.id]
      );
      return res.json({ permissions: userRows.map((row) => row.permission_key) });
    }

    const [rows] = await pool.query(`
      SELECT permission_key FROM role_permissions WHERE role = ?;
    `, [userRole]);

    res.json({ permissions: rows.map(r => r.permission_key) });
  } catch (error) {
    console.error("Error fetching permissions:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});

// Lets feature pages avoid making a data request that is known to be denied
// because the current user has no branch assigned for that feature.
router.get('/my-branch-feature-access', authMiddleware, async (req, res) => {
  const feature = String(req.query.feature || '').trim();
  if (!feature) return res.status(400).json({ message: 'Feature is required' });
  const userWiseMode = String(req.user?.permissionManagementMode || 'role').toLowerCase() === 'user';
  const isSuperAdmin = String(req.user?.role || '').toLowerCase() === 'superadmin';
  return res.json({
    scoped: userWiseMode && !isSuperAdmin,
    branchIds: userWiseMode && !isSuperAdmin
      ? req.user?.branchFeaturePermissions?.[feature] || []
      : [],
  });
});

// GET all available permissions config
router.get('/permissions', authMiddleware, async (req, res) => {
  const userRole = String(req.user.role || '').toLowerCase();
  if (!isPermissionManager(userRole)) {
    return res.status(403).json({ message: "Forbidden: permission management access required" });
  }

  // Only Superadmins may view or grant the backup module. Admins who have
  // been granted backup access can still use the backup page itself.
  const modules = userRole === "superadmin"
    ? PAGE_MODULES
    : PAGE_MODULES.filter((module) => !SUPERADMIN_ONLY_PERMISSION_MODULES.has(module.key));

  res.json({ modules, actions: ACTIONS });
});

// GET all role-permission mappings
router.get('/role-permissions', authMiddleware, async (req, res) => {
  try {
    const userRole = req.user.role ? req.user.role.toLowerCase() : '';

    let rows;
    if (userRole === 'superadmin') {
      [rows] = await pool.query("SELECT * FROM role_permissions");
    } else if (userRole === 'admin') {
      [rows] = await pool.query(`
        SELECT rp.* FROM role_permissions rp
        JOIN roles r ON rp.role = r.name
        WHERE (r.parent_role_name = 'admin' OR rp.role = 'admin')
          AND (rp.permission_key IS NULL OR rp.permission_key NOT LIKE 'manual_backup.%')
      `);
    } else {
      return res.status(403).json({ message: "Forbidden: You cannot view role permissions" });
    }
    res.json(rows);
  } catch (error) {
    console.error("Error fetching role permissions:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});

// POST to update permissions for a specific role
router.post('/role-permissions', authMiddleware, async (req, res) => {
  try {
    const userRole = req.user.role ? req.user.role.toLowerCase() : '';
    const { role, permissions: assignedKeys } = req.body;
    
    if (!role || !Array.isArray(assignedKeys)) {
      return res.status(400).json({ message: "Invalid payload: 'role' and 'permissions' (array) required" });
    }

    if (!isPermissionManager(userRole)) {
      return res.status(403).json({ message: "Forbidden: permission management access required" });
    }

    if (role.toLowerCase() === 'superadmin') {
      return res.status(403).json({ message: "Forbidden: Cannot modify Superadmin permissions" });
    }
    
    if (userRole === 'admin' && (role.toLowerCase() === 'admin' || role.toLowerCase() === 'superadmin')) {
      return res.status(403).json({ message: "Forbidden: Standard admins cannot modify Admin or Superadmin role permissions" });
    }

    if (
      userRole !== 'superadmin' &&
      assignedKeys.some((key) => String(key).startsWith('manual_backup.'))
    ) {
      return res.status(403).json({ message: "Forbidden: Only Superadmin can assign Manual Backup access" });
    }

    // Some installations have long-lived, custom permission keys in their
    // database. Do not make an unrelated permission edit fail (or erase
    // those grants); validate the newly protected backup module strictly.
    const invalidBackupKeys = assignedKeys.filter(
      (key) => String(key).startsWith('manual_backup.') && !manualBackupPermissionKeys.has(key)
    );
    if (invalidBackupKeys.length) {
      return res.status(400).json({ message: "Invalid Manual Backup permission key(s)", invalidKeys: invalidBackupKeys });
    }

    // Check if the modifying user has the permissions they are trying to grant
    if (userRole !== 'superadmin') {
      const myPermissions = req.user.permissions || [];
      
      for (const key of assignedKeys) {
         const hasPerm = myPermissions.includes(key);
         if (!hasPerm) {
             return res.status(403).json({ message: `Forbidden: You cannot grant permission '${key}' because you do not have it.` });
         }
      }
    }

    const finalKeys = new Set(assignedKeys);

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // A standard admin cannot see or change backup permissions. Preserve
      // any existing protected grants while they update a role's other grants.
      let protectedKeys = [];
      if (userRole !== 'superadmin') {
        const [protectedRows] = await connection.query(
          "SELECT permission_key FROM role_permissions WHERE role = ? AND permission_key LIKE 'manual_backup.%'",
          [role]
        );
        protectedKeys = protectedRows.map((row) => row.permission_key);
      }

      // Delete existing permissions for this role.
      await connection.query("DELETE FROM role_permissions WHERE role = ?", [role]);

      // Insert new permissions
      const keysToInsert = new Set([...finalKeys, ...protectedKeys]);
      if (keysToInsert.size > 0) {
        const values = Array.from(keysToInsert).map(key => [role, key]);
        await connection.query("INSERT INTO role_permissions (role, permission_key) VALUES ?", [values]);
      }

      await connection.commit();
      res.json({ message: "Permissions updated successfully" });
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error("Error saving role permissions:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});

// Fetch roles that the user can manage
router.get('/roles', authMiddleware, async (req, res) => {
  try {
     const userRole = req.user.role ? req.user.role.toLowerCase() : '';
     if (!isPermissionManager(userRole)) {
       return res.status(403).json({ message: "Forbidden: permission management access required" });
     }
     let query = "SELECT name, parent_role_name FROM roles WHERE name != 'superadmin'";
     let params = [];
     
     if (userRole !== 'superadmin') {
         query += " AND parent_role_name = ?";
         params.push(userRole);
     }
     
     const [rows] = await pool.query(query, params);
     res.json(rows);
  } catch (error) {
     console.error("Error fetching roles:", error);
     res.status(500).json({ message: "Internal Server Error" });
  }
});

module.exports = router;
