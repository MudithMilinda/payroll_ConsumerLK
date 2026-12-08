// Run once during deployment: node migrations/addHourlyBasicSalarySupport.js
const pool = require("../config/db");

const salaryTypes = "ENUM('Monthly','Daily','Shift','Hourly','Hybrid') DEFAULT 'Monthly'";

async function columnHasHourlyType(connection, tableName) {
  const [columns] = await connection.query(
    `SHOW COLUMNS FROM \`${tableName}\` LIKE 'salary_type'`,
  );
  return columns[0]?.Type?.includes("'Hourly'") || false;
}

async function run() {
  const connection = await pool.getConnection();
  try {
    const [rateColumn] = await connection.query(
      "SHOW COLUMNS FROM basic_salaries LIKE 'hourly_rate'",
    );
    if (!rateColumn.length) {
      await connection.query(
        "ALTER TABLE basic_salaries ADD COLUMN hourly_rate DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER shift_rate",
      );
    }

    for (const tableName of ["basic_salaries", "employees"]) {
      if (!(await columnHasHourlyType(connection, tableName))) {
        await connection.query(
          `ALTER TABLE \`${tableName}\` MODIFY COLUMN salary_type ${salaryTypes}`,
        );
      }
    }

    console.log("Hourly basic-salary support is ready.");
  } finally {
    connection.release();
  }
}

run().catch((error) => {
  console.error("Could not enable hourly basic salary support:", error.message);
  process.exitCode = 1;
});
