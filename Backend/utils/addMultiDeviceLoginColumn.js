const pool = require("../config/db");

async function run() {
  let connection;
  try {
    connection = await pool.getConnection();
    const [columns] = await connection.query("SHOW COLUMNS FROM users LIKE 'allow_multi_device_login'");

    if (columns.length === 0) {
      await connection.query(
        "ALTER TABLE users ADD COLUMN allow_multi_device_login TINYINT(1) NOT NULL DEFAULT 0 AFTER status",
      );
      console.log("Added users.allow_multi_device_login.");
    } else {
      console.log("users.allow_multi_device_login already exists.");
    }
  } catch (error) {
    console.error("Multi-device login migration failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (connection) connection.release();
    await pool.end();
  }
}

run();
