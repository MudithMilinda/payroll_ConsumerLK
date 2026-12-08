const pool = require("../config/db");

// Copy the old combined grants once. Subsequent edits to either new permission
// must remain independent, including after an application restart.
module.exports = async function splitLateAbsentPermissions() {
  await pool.query("CREATE TABLE IF NOT EXISTS app_migrations (name VARCHAR(150) PRIMARY KEY, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
  await pool.query("CREATE TABLE IF NOT EXISTS user_permissions (user_id INT NOT NULL, permission_key VARCHAR(150) NOT NULL, PRIMARY KEY (user_id, permission_key))");
  await pool.query("CREATE TABLE IF NOT EXISTS user_branch_feature_permissions (user_id INT NOT NULL, feature_key VARCHAR(100) NOT NULL, branch_id INT NOT NULL, PRIMARY KEY (user_id, feature_key, branch_id))");
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [marker] = await conn.query("INSERT IGNORE INTO app_migrations (name) VALUES (?)", ["split_late_absent_permissions_v1"]);
    if (marker.affectedRows) {
      const [oldRoles] = await conn.query("SELECT role, permission_key FROM role_permissions WHERE permission_key LIKE 'late_absent.%'");
      for (const feature of ["late", "absent"]) {
        for (const old of oldRoles) {
          const key = feature + old.permission_key.slice("late_absent".length);
          await conn.query(`INSERT INTO role_permissions (role, permission_key)
            SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM role_permissions WHERE role = ? AND permission_key = ?)`,
          [old.role, key, old.role, key]);
        }
        await conn.query(`INSERT IGNORE INTO user_permissions (user_id, permission_key)
          SELECT user_id, CONCAT(?, SUBSTRING(permission_key, 12)) FROM user_permissions WHERE permission_key LIKE 'late_absent.%'`, [feature]);
        await conn.query(`INSERT IGNORE INTO user_branch_feature_permissions (user_id, feature_key, branch_id)
          SELECT user_id, ?, branch_id FROM user_branch_feature_permissions WHERE feature_key = 'late_absent'`, [feature]);
      }
    }
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
};
