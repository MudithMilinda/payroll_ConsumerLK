const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const authMiddleware = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'No token provided' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || "secret_key");
    const isSuperAdmin = String(decoded.role || "").toLowerCase() === "superadmin";

    // Session check: this token must still be the user's active session.
    // Logout or a super admin "terminate" clears users.active_token, so the
    // old JWT stops working immediately instead of living until it expires.
    // Superadmins are exempt because their account supports simultaneous
    // sessions on more than one device.
    if (!isSuperAdmin) {
      const [sessionRows] = await pool.query(
        'SELECT active_token, allow_multi_device_login FROM users WHERE id = ?',
        [decoded.id]
      );

      if (!sessionRows.length || (Number(sessionRows[0].allow_multi_device_login) !== 1 && sessionRows[0].active_token !== token)) {
        return res.status(401).json({
          message: 'Session ended. Please log in again.',
          code: 'SESSION_TERMINATED',
        });
      }
    }

    const clientIp =
      String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || null;
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 500);

    // Update "last active" at most once a minute (ONLINE / IDLE status), and
    // back-fill IP / device for sessions that started before those columns existed.
    // Fire-and-forget so requests aren't slowed.
    if (!isSuperAdmin) {
      pool
        .query(
          `UPDATE users
           SET session_last_active = NOW(),
               session_ip = COALESCE(session_ip, ?),
               session_user_agent = COALESCE(session_user_agent, ?)
           WHERE id = ? AND active_token = ?
             AND (session_last_active IS NULL
                  OR session_last_active < DATE_SUB(NOW(), INTERVAL 1 MINUTE)
                  OR session_ip IS NULL
                  OR session_user_agent IS NULL)`,
          [clientIp, userAgent, decoded.id, token]
        )
        .catch(() => {});
    }

    // Fetch permissions from DB dynamically
    const userRole = decoded.role;
    let permissions = [];
    let branchIds = [];
    let permissionManagementMode = "role";
    let branchFeaturePermissions = {};

    if (userRole) {
      const [rows] = await pool.query(`
        SELECT permission_key FROM role_permissions WHERE role = ?;
      `, [userRole]);
      permissions = rows.map(row => row.permission_key);
    }

    // Branch assignments are optional. An empty list means unrestricted access
    // until a module applies a branch-specific filter.
    try {
      await pool.query(`CREATE TABLE IF NOT EXISTS user_branches (
        user_id INT NOT NULL, branch_id INT NOT NULL,
        PRIMARY KEY (user_id, branch_id), INDEX idx_user_branches_branch (branch_id)
      )`);
      const [branches] = await pool.query("SELECT branch_id FROM user_branches WHERE user_id = ?", [decoded.id]);
      branchIds = branches.map((row) => Number(row.branch_id));
    } catch (branchError) {
      console.error("Could not load user branch scope:", branchError.message);
    }

    // User-wise branch permissions scope data by both feature and branch.
    // Keep Superadmin unrestricted, and preserve the existing role-wise flow.
    try {
      await pool.query(`CREATE TABLE IF NOT EXISTS user_branch_feature_permissions (
        user_id INT NOT NULL,
        feature_key VARCHAR(100) NOT NULL,
        branch_id INT NOT NULL,
        PRIMARY KEY (user_id, feature_key, branch_id),
        INDEX idx_ubfp_user_feature (user_id, feature_key)
      )`);
      const [modeRows] = await pool.query(
        "SELECT permission_management_mode FROM company_settings WHERE id = 1 LIMIT 1"
      );
      permissionManagementMode = String(modeRows[0]?.permission_management_mode || "role").toLowerCase() === "user" ? "user" : "role";
      if (permissionManagementMode === "user" && !isSuperAdmin) {
        await pool.query(`CREATE TABLE IF NOT EXISTS user_permissions (
          user_id INT NOT NULL, permission_key VARCHAR(150) NOT NULL,
          PRIMARY KEY (user_id, permission_key)
        )`);
        const [userPermissionRows] = await pool.query(
          "SELECT permission_key FROM user_permissions WHERE user_id = ?",
          [decoded.id]
        );
        permissions = userPermissionRows.map((row) => row.permission_key);
        const [featureRows] = await pool.query(
          "SELECT feature_key, branch_id FROM user_branch_feature_permissions WHERE user_id = ?",
          [decoded.id]
        );
        branchFeaturePermissions = featureRows.reduce((result, row) => {
          if (!result[row.feature_key]) result[row.feature_key] = [];
          result[row.feature_key].push(Number(row.branch_id));
          return result;
        }, {});
      }
    } catch (scopeError) {
      console.error("Could not load feature branch scope:", scopeError.message);
    }

    req.user = {
      ...decoded,
      permissions,
      branchIds,
      permissionManagementMode,
      branchFeaturePermissions,
    };

    next();
  } catch (err) {
    console.error("Auth Error:", err);
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};

module.exports = authMiddleware;
