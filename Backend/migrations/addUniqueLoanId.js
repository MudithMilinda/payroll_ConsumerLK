// Run once during deployment: node migrations/addUniqueLoanId.js
// Existing duplicate Loan IDs must be resolved before this migration can add the index.
const pool = require("../config/db");

async function run() {
  const connection = await pool.getConnection();
  try {
    const [indexes] = await connection.query("SHOW INDEX FROM loans WHERE Key_name = 'uq_loans_loanID'");
    if (indexes.length) {
      console.log("The unique Loan ID index already exists.");
      return;
    }

    const [duplicates] = await connection.query(
      `SELECT loanID, COUNT(*) AS count
       FROM loans
       GROUP BY LOWER(TRIM(loanID))
       HAVING COUNT(*) > 1`,
    );
    if (duplicates.length) {
      throw new Error(`Cannot add unique Loan ID index: duplicate IDs found (${duplicates.map((row) => row.loanID).join(", ")}).`);
    }

    await connection.query("ALTER TABLE loans ADD CONSTRAINT uq_loans_loanID UNIQUE (loanID)");
    console.log("Unique Loan ID index added successfully.");
  } finally {
    connection.release();
    await pool.end();
  }
}

run().catch((error) => {
  console.error("Could not add unique Loan ID index:", error.message);
  process.exitCode = 1;
});
