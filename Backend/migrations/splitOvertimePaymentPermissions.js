const pool = require('../config/db');

// Preserve existing Paysheet view access once. Paid access must be explicitly approved.
module.exports = async function splitOvertimePaymentPermissions() {
  await pool.query('CREATE TABLE IF NOT EXISTS app_migrations (name VARCHAR(150) PRIMARY KEY, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
  await pool.query('CREATE TABLE IF NOT EXISTS user_permissions (user_id INT NOT NULL, permission_key VARCHAR(150) NOT NULL, PRIMARY KEY (user_id, permission_key))');
  await pool.query('CREATE TABLE IF NOT EXISTS user_branch_feature_permissions (user_id INT NOT NULL, feature_key VARCHAR(100) NOT NULL, branch_id INT NOT NULL, PRIMARY KEY (user_id, feature_key, branch_id))');
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [marker] = await conn.query('INSERT IGNORE INTO app_migrations (name) VALUES (?)', ['split_overtime_payment_permissions_v1']);
    if (marker.affectedRows) {
      for (const action of ['view']) {
        const source = `salary_sheet.${action}`, target = `overtime_payments.${action}`;
        await conn.query('INSERT INTO role_permissions (role, permission_key) SELECT DISTINCT old.role, ? FROM role_permissions old WHERE old.permission_key = ? AND NOT EXISTS (SELECT 1 FROM role_permissions existing WHERE existing.role = old.role AND existing.permission_key = ?)', [target, source, target]);
        await conn.query('INSERT IGNORE INTO user_permissions (user_id, permission_key) SELECT user_id, ? FROM user_permissions WHERE permission_key = ?', [target, source]);
      }
      await conn.query("INSERT IGNORE INTO user_branch_feature_permissions (user_id, feature_key, branch_id) SELECT user_id, 'overtime_payments', branch_id FROM user_branch_feature_permissions WHERE feature_key = 'salary_sheet'");
    }
    await conn.commit();
  } catch (error) { await conn.rollback(); throw error; }
  finally { conn.release(); }
};
