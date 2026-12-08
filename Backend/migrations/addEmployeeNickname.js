const pool = require("../config/db");

async function addEmployeeNickname() {
  const [columns] = await pool.query("SHOW COLUMNS FROM employees LIKE 'nickname'");
  if (!columns.length) {
    await pool.query("ALTER TABLE employees ADD COLUMN nickname VARCHAR(100) NULL AFTER lastName");
  }
}

module.exports = { addEmployeeNickname };
