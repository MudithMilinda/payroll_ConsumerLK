const pool = require("../config/db");
const { getAdditionalBasicsForEmployee } = require("./additionalBasicsHelper");

async function verifyAdditionalBasics() {
  console.log("=== Verification Test: Additional Basics ===");
  let connection;
  try {
    connection = await pool.getConnection();

    // 1. Check Table Columns
    console.log("Checking columns in 'allowance_options'...");
    const [cols] = await connection.query("SHOW COLUMNS FROM allowance_options");
    const names = cols.map(c => c.Field);
    const expected = ["include_in_ot", "include_in_late", "include_in_early_out", "include_in_absent"];
    for (const name of expected) {
      if (!names.includes(name)) {
        throw new Error(`Verification failed: Column '${name}' is missing in allowance_options.`);
      }
    }
    console.log("✓ All expected columns exist.");

    // 2. Insert Test Allowance Option
    console.log("Inserting mock allowance option...");
    const [optResult] = await connection.query(
      `INSERT INTO allowance_options (name, include_in_ot, include_in_late, include_in_early_out, include_in_absent) 
       VALUES ('Verification Test Option', 1, 0, 1, 0)`
    );
    const mockOptionId = optResult.insertId;

    // 3. Insert Test Allowance for Employee id 22, month_year '2026-05-01'
    console.log("Inserting mock employee allowance...");
    const testEmployeeId = 22; // From SQL dump: employee 22 has attendance records
    const testMonthYear = "2026-05-01";
    await connection.query(
      `INSERT INTO allowances (employee_id, allowance_option_id, amount, start_date, month_year) 
       VALUES (?, ?, 15000.00, '2026-04-10', ?)`,
      [testEmployeeId, mockOptionId, testMonthYear]
    );

    // 4. Test utility calculation
    console.log("Running getAdditionalBasicsForEmployee helper...");
    const basics = await getAdditionalBasicsForEmployee(testEmployeeId, testMonthYear, connection);
    console.log("Result returned:", basics);

    // Assertions
    if (Number(basics.ot_allowance) !== 15000) {
      throw new Error(`Assertion failed: Expected ot_allowance to be 15000, got ${basics.ot_allowance}`);
    }
    if (Number(basics.late_allowance) !== 0) {
      throw new Error(`Assertion failed: Expected late_allowance to be 0, got ${basics.late_allowance}`);
    }
    if (Number(basics.early_out_allowance) !== 15000) {
      throw new Error(`Assertion failed: Expected early_out_allowance to be 15000, got ${basics.early_out_allowance}`);
    }
    if (Number(basics.absent_allowance) !== 0) {
      throw new Error(`Assertion failed: Expected absent_allowance to be 0, got ${basics.absent_allowance}`);
    }
    console.log("✓ Helper calculations are 100% correct!");

    // 5. Clean up
    console.log("Cleaning up mock database records...");
    await connection.query("DELETE FROM allowances WHERE employee_id = ? AND allowance_option_id = ?", [testEmployeeId, mockOptionId]);
    await connection.query("DELETE FROM allowance_options WHERE id = ?", [mockOptionId]);
    console.log("✓ Cleanup completed.");
    
    console.log("=== Verification Successful! ===");
  } catch (error) {
    console.error("Verification failed:", error);
    process.exit(1);
  } finally {
    if (connection) connection.release();
    await pool.end();
  }
}

verifyAdditionalBasics();
