const pool = require("../config/db");

async function runMigration() {
  console.log("Starting database migration...");
  let connection;
  try {
    connection = await pool.getConnection();
    
    // Check if columns already exist
    const [columns] = await connection.query("SHOW COLUMNS FROM allowance_options");
    const columnNames = columns.map(c => c.Field);
    
    const requiredColumns = [
      { name: "include_in_ot", query: "ALTER TABLE allowance_options ADD COLUMN include_in_ot TINYINT(1) NOT NULL DEFAULT 0" },
      { name: "include_in_late", query: "ALTER TABLE allowance_options ADD COLUMN include_in_late TINYINT(1) NOT NULL DEFAULT 0" },
      { name: "include_in_early_out", query: "ALTER TABLE allowance_options ADD COLUMN include_in_early_out TINYINT(1) NOT NULL DEFAULT 0" },
      { name: "include_in_absent", query: "ALTER TABLE allowance_options ADD COLUMN include_in_absent TINYINT(1) NOT NULL DEFAULT 0" }
    ];

    for (const col of requiredColumns) {
      if (columnNames.includes(col.name)) {
        console.log(`Column '${col.name}' already exists in 'allowance_options'.`);
      } else {
        console.log(`Adding column '${col.name}' to 'allowance_options'...`);
        await connection.query(col.query);
        console.log(`Column '${col.name}' added successfully.`);
      }
    }

    console.log("Database migration completed successfully!");
  } catch (error) {
    console.error("Migration failed:", error);
    process.exit(1);
  } finally {
    if (connection) connection.release();
    // Close the pool so process terminates
    await pool.end();
  }
}

runMigration();
