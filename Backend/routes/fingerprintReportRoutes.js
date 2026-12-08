const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const { appendBranchScope, allowedBranchIds } = require("../utils/branchFeatureScope");

router.use(authMiddleware);

/**
 * GET /api/fingerprint-report
 * Returns one row per employee per work-day:
 *   - time_in  = earliest punch of that day (MIN log_time)
 *   - time_out = latest punch of that day (MAX log_time)
 *
 * work_date is emitted as a plain "YYYY-MM-DD" string via DATE_FORMAT
 * (NOT a raw DATE/DATETIME value) so the JS driver never turns it into
 * a UTC-anchored Date object on serialization. That UTC round-trip was
 * causing the "Yesterday" filter to shift by a day depending on the
 * server's process timezone. Never parse this field with `new Date()`
 * on the frontend — treat it as a plain string everywhere.
 *
 * NOTE: attendance_raw_logs.employee_id is unreliable (mostly NULL) —
 * the fingerprint device only reliably sends card_id. So we join
 * employees on card_id instead of employee_id/id.
 */
router.get("/", async (req, res) => {
  try {
    let where = "WHERE 1 = 1";
    let params = [];
    ({ where, params } = appendBranchScope(req, "attendance", where, params, "e.branchId"));

    const [rows] = await pool.query(`
      SELECT
        arl.card_id,
        DATE_FORMAT(DATE(arl.log_time), '%Y-%m-%d') AS work_date,
        MIN(arl.log_time)    AS time_in,
        MAX(arl.log_time)    AS time_out,
        COUNT(*)             AS punch_count,
        e.firstName          AS firstname,
        e.lastName           AS lastname,
        e.employeeId         AS emp_code,
        b.name                AS branch_name,
        d.name                AS department_name
      FROM attendance_raw_logs arl
      LEFT JOIN employees   e ON e.card_id = arl.card_id
      LEFT JOIN branches    b ON b.id = e.branchId
      LEFT JOIN departments d ON d.id = e.departmentId
      ${where}
      GROUP BY arl.card_id, DATE(arl.log_time), e.firstName, e.lastName, e.employeeId, b.name, d.name
      ORDER BY work_date DESC, time_in DESC
      LIMIT 5000
    `, params);

    res.json({ data: rows });
  } catch (err) {
    console.error("fingerprint-report GET error:", err.message);
    res.status(500).json({ error: "Failed to fetch fingerprint report data", details: err.message });
  }
});

/**
 * POST /api/fingerprint-report/save-punch
 * Updates the verified_type for a specific raw punch record.
 */
router.post("/save-punch", async (req, res) => {
  const { source_session_id, punch_type } = req.body;

  if (!source_session_id || !punch_type) {
    return res.status(400).json({ error: "source_session_id and punch_type are required" });
  }

  try {
    // A raw log is only editable when its matched employee belongs to an
    // Attendance branch assigned to the current user.
    const branchIds = allowedBranchIds(req, "attendance");
    if (branchIds !== null) {
      if (!branchIds.length) {
        return res.status(403).json({ error: "No Attendance branch access assigned" });
      }
      const [allowed] = await pool.query(
        `SELECT 1
         FROM attendance_raw_logs arl
         INNER JOIN employees e ON e.card_id = arl.card_id
         WHERE arl.id = ? AND e.branchId IN (?)
         LIMIT 1`,
        [source_session_id, branchIds]
      );
      if (!allowed.length) {
        return res.status(403).json({ error: "This fingerprint log is outside your permitted branches" });
      }
    }
    await pool.query(
      `UPDATE attendance_raw_logs SET verified_type = ? WHERE id = ?`,
      [punch_type, source_session_id]
    );
    res.json({ message: "Punch saved successfully" });
  } catch (err) {
    console.error("fingerprint-report save-punch error:", err.message);
    res.status(500).json({ error: "Failed to save punch", details: err.message });
  }
});

module.exports = router;
