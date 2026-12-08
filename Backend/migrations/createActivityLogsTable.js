const pool = require("../config/db");

async function createActivityLogsTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS activity_logs (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      user_id INT NULL,
      user_name VARCHAR(255) NOT NULL,
      user_email VARCHAR(255) NULL,
      user_role VARCHAR(100) NULL,
      action VARCHAR(20) NOT NULL,
      resource VARCHAR(255) NOT NULL,
      record_id VARCHAR(100) NULL,
      details JSON NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      INDEX idx_activity_logs_created_at (created_at),
      INDEX idx_activity_logs_user_id (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // Activity logs permissions for admin/superadmin
  try {
    await pool.query(`
      INSERT IGNORE INTO role_permissions (role, permission_key)
      VALUES 
        ('admin', 'activity_logs.view'),
        ('superadmin', 'activity_logs.view')
    `);
  } catch (err) {
    // Ignore if table has custom constraints
  }
}

module.exports = createActivityLogsTable;
