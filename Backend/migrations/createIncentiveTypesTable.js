const pool = require("../config/db");

async function createIncentiveTypesTable() {
  try {
    const createTableSQL = `
      CREATE TABLE IF NOT EXISTS incentive_types (
        id INT(11) NOT NULL AUTO_INCREMENT,
        name VARCHAR(100) NOT NULL UNIQUE,
        description TEXT DEFAULT NULL,
        also_deduct TINYINT(1) DEFAULT 0,
        is_active TINYINT(1) DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        created_by INT(11) DEFAULT NULL,
        updated_by INT(11) DEFAULT NULL,
        PRIMARY KEY (id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
    `;

    await pool.query(createTableSQL);
    console.log("✅ incentive_types table created successfully");
  } catch (error) {
    console.error("❌ Error creating incentive_types table:", error);
    process.exit(1);
  }
}

createIncentiveTypesTable();
