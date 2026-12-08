const pool = require("../config/db");

async function ensureIndex(tableName, indexName, columnsSql) {
  try {
    const [existing] = await pool.query(
      `SHOW INDEX FROM \`${tableName}\` WHERE Key_name = ?`,
      [indexName],
    );
    if (existing.length > 0) return;

    await pool.query(
      `ALTER TABLE \`${tableName}\` ADD INDEX \`${indexName}\` (${columnsSql})`,
    );
    console.log(`Added index ${indexName} on ${tableName} (${columnsSql})`);
  } catch (error) {
    // ER_NO_SUCH_TABLE (1146) or ER_DUP_KEYNAME (1061) can be safely ignored
    if (error.errno === 1146 || error.errno === 1061) return;
    throw error;
  }
}

async function ensureAttendancePerformanceIndexes() {
  await ensureIndex("attendance", "idx_attendance_date", "`date`");
  await ensureIndex(
    "attendance_raw_logs",
    "idx_arl_card_log_time",
    "`card_id`, `log_time`",
  );
  await ensureIndex(
    "attendance_sessions",
    "idx_as_attendance_source_in",
    "`attendance_id`, `source_type`, `session_in`",
  );
  await ensureIndex(
    "leaves",
    "idx_leaves_emp_status_dates",
    "`employee_id`, `status`, `start_date`, `end_date`",
  );
}

module.exports = ensureAttendancePerformanceIndexes;
