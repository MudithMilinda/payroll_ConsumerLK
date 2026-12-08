const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
const pool = require("../config/db");

async function migrate() {
  console.log("Checking database schema...");

  try {
    // 1. Check users table columns
    const [userColumns] = await pool.query("SHOW COLUMNS FROM users");
    const existingCols = new Set(userColumns.map(c => c.Field.toLowerCase()));

    const columnsToAdd = [
      { name: "failed_login_attempts", definition: "INT NOT NULL DEFAULT 0" },
      { name: "lock_until", definition: "DATETIME NULL" },
      { name: "active_token", definition: "VARCHAR(500) NULL" },
      { name: "active_token_expires", definition: "DATETIME NULL" },
      { name: "session_started_at", definition: "DATETIME NULL" },
      { name: "session_last_active", definition: "DATETIME NULL" },
      { name: "session_ip", definition: "VARCHAR(64) NULL" },
      { name: "session_user_agent", definition: "VARCHAR(512) NULL" },
      { name: "allow_multi_device_login", definition: "TINYINT(1) NOT NULL DEFAULT 0 AFTER status" }
    ];

    for (const col of columnsToAdd) {
      if (!existingCols.has(col.name.toLowerCase())) {
        console.log(`Adding column '${col.name}' to 'users' table...`);
        await pool.query(`ALTER TABLE users ADD COLUMN ${col.name} ${col.definition}`);
        console.log(`✅ Added column '${col.name}'`);
      } else {
        console.log(`ℹ️ Column '${col.name}' already exists in 'users'`);
      }
    }

    // 2. Ensure activity_logs table exists
    console.log("Checking activity_logs table...");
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
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log("✅ activity_logs table checked/created.");

    console.log("\n🎉 All database migrations applied successfully!");
    process.exit(0);
  } catch (err) {
    console.error("❌ Migration error:", err);
    process.exit(1);
  }
}

migrate();
