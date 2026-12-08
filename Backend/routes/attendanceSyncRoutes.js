const express = require("express");
const router = express.Router();
const syncAttendance = require("../jobs/attendanceSync.job");
const { processAffectedAttendance } = require("../services/attendance/attendanceProcessor.service");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const pool = require("../config/db");

// Strict employee resolver matching ONLY on employees.card_id
async function resolveEmployee(conn, identifier) {
  if (!identifier) return null;
  const str = String(identifier).trim();
  if (!str) return null;

  // 1. Exact match on card_id (must not be NULL or empty)
  let [rows] = await conn.query(
    `SELECT id, employeeId, card_id FROM employees 
     WHERE card_id IS NOT NULL AND TRIM(card_id) != '' AND TRIM(card_id) = ? 
     LIMIT 1`,
    [str]
  );
  if (rows.length > 0) return rows[0];

  // 2. Trimmed leading zeros match ONLY on card_id (e.g. machine sends '001024' or '1024' vs DB '1024')
  const stripped = str.replace(/^0+/, "");
  if (stripped) {
    [rows] = await conn.query(
      `SELECT id, employeeId, card_id FROM employees 
       WHERE card_id IS NOT NULL 
         AND TRIM(card_id) != '' 
         AND (
           TRIM(card_id) = ? 
           OR TRIM(LEADING '0' FROM TRIM(card_id)) = ?
         ) 
       LIMIT 1`,
      [stripped, stripped]
    );
    if (rows.length > 0) return rows[0];
  }

  return null;
}

// Public endpoint for biometric machines / external scripts (like hikvision-sync.js) to push punches
router.post("/punch", async (req, res) => {
  const employeeId = req.body?.employeeId || req.body?.employee_id || req.body?.card_id || req.body?.cardNo || req.body?.employeeNo;
  const timestamp = req.body?.timestamp || req.body?.time || req.body?.punchTime || req.body?.eventTime;
  const deviceIp = req.body?.deviceIp || req.body?.device_ip || req.body?.ip;

  if (!employeeId || !timestamp) {
    return res.status(400).json({ error: "employeeId and timestamp are required" });
  }

  let conn = null;
  try {
    const cardIdStr = String(employeeId).trim();
    conn = await pool.getConnection();

    // 1. Resolve Machine ID dynamically by deviceIp from fingerprint_machines
    let resolvedMachineId = 1; // Fallback if machine not found or deviceIp not provided
    if (deviceIp) {
      try {
        const [machineRows] = await conn.query(
          `SELECT id FROM fingerprint_machines WHERE ip_address = ? LIMIT 1`,
          [deviceIp]
        );
        if (machineRows.length > 0) {
          resolvedMachineId = machineRows[0].id;
        }
      } catch (machErr) {
        console.warn("Machine lookup error, defaulting to 1:", machErr.message);
      }
    }

    // 2. Match employee flexibly across card_id, employeeId, or id
    let dbEmployeeId = null;
    try {
      const emp = await resolveEmployee(conn, cardIdStr);
      if (emp) {
        dbEmployeeId = emp.id;
      }
    } catch (lookupErr) {
      console.warn("Employee lookup warning:", lookupErr.message);
    }

    // 3. Exact Local Time format (YYYY-MM-DD HH:mm:ss)
    let formattedTime = "";
    if (typeof timestamp === "string" && timestamp.includes("T")) {
      const parts = timestamp.split("T");
      const datePart = parts[0];
      const timePart = parts[1].split(/[+-]/)[0].split(".")[0];
      formattedTime = `${datePart} ${timePart}`;
    } else {
      formattedTime = String(timestamp).split(".")[0];
    }

    const dateStr = formattedTime.substring(0, 10); // "YYYY-MM-DD"

    // 4. Prevent duplicate insert for exact same card & time & machine
    const [existing] = await conn.query(
      `SELECT id, employee_id FROM attendance_raw_logs 
       WHERE card_id = ? AND log_time = ? AND machine_id = ? LIMIT 1`,
      [cardIdStr, formattedTime, resolvedMachineId]
    );

    let rawLogId = null;
    if (existing.length === 0) {
      const [insertRes] = await conn.query(
        `INSERT INTO attendance_raw_logs (machine_id, employee_id, card_id, log_time, is_processed, process_status) 
         VALUES (?, ?, ?, ?, 0, 'pending')`,
        [resolvedMachineId, dbEmployeeId, cardIdStr, formattedTime]
      );
      rawLogId = insertRes.insertId;
      console.log(`✓ Punch inserted: Card ${cardIdStr} (Emp DB ID: ${dbEmployeeId}) from Machine ${resolvedMachineId} (${deviceIp}) at ${formattedTime}`);
    } else {
      rawLogId = existing[0].id;
      // If employee wasn't linked previously, link it now
      if (!existing[0].employee_id && dbEmployeeId) {
        await conn.query(
          `UPDATE attendance_raw_logs SET employee_id = ? WHERE id = ?`,
          [dbEmployeeId, rawLogId]
        );
      }
    }

    // Release current connection back to pool before starting processor transaction
    conn.release();
    conn = null;

    // 5. Process Attendance Immediately if employee identified
    if (dbEmployeeId) {
      try {
        console.log(`Processing attendance for Employee ID ${dbEmployeeId} on date ${dateStr}...`);
        await processAffectedAttendance([{ employeeId: dbEmployeeId, date: dateStr }]);
        console.log(`✓ Attendance processed successfully for Employee ID ${dbEmployeeId}`);
      } catch (procErr) {
        console.error("Attendance processor notice:", procErr.message);
      }
    }

    return res.status(200).json({ 
      success: true, 
      message: "Punch logged and processed", 
      rawLogId,
      machine_id: resolvedMachineId,
      employee_id: dbEmployeeId,
      card_id: cardIdStr,
      savedTime: formattedTime
    });

  } catch (error) {
    console.error("❌ Error processing punch:", error.message);
    return res.status(500).json({ error: "Failed to record punch", details: error.message });
  } finally {
    if (conn) conn.release();
  }
});

// Authenticated routes
router.use(authMiddleware);

// Route to manually trigger attendance sync from Attendance page
router.post("/sync", requirePermission("attendance", "create"), async (req, res) => {
  try {
    const daysToLookBack = req.body?.days ? Number(req.body.days) : 7;
    console.log(`🚀 Manual attendance sync triggered (looking back ${daysToLookBack} days)...`);
    
    // 1. Try pulling from any locally configured network machines
    try {
      await syncAttendance(daysToLookBack);
    } catch (syncErr) {
      console.warn("Device direct sync warning (likely cloud server mode without direct LAN access):", syncErr.message);
    }

    // 2. Ensure ALL unmapped and pending raw logs in database are converted into sessions and attendance
    let conn = null;
    let processedCount = 0;
    let unmappedCards = [];

    try {
      conn = await pool.getConnection();

      // Step A0: Reset any raw logs wrongly mapped to employees whose card_id does not match (strictly card_id only)
      try {
        await conn.query(
          `UPDATE attendance_raw_logs arl
           JOIN employees e ON arl.employee_id = e.id
           SET arl.employee_id = NULL
           WHERE e.card_id IS NULL 
              OR TRIM(e.card_id) = '' 
              OR (
                TRIM(arl.card_id) != TRIM(e.card_id) 
                AND TRIM(LEADING '0' FROM TRIM(arl.card_id)) != TRIM(LEADING '0' FROM TRIM(e.card_id))
              )`
        );
      } catch (cleanErr) {
        console.warn("Notice resetting unlinked logs:", cleanErr.message);
      }

      // Step A: Backfill unmapped employee_id on attendance_raw_logs strictly by card_id
      await conn.query(
        `UPDATE attendance_raw_logs arl
         JOIN employees e ON (
           e.card_id IS NOT NULL 
           AND TRIM(e.card_id) != ''
           AND (
             TRIM(arl.card_id) = TRIM(e.card_id)
             OR (
               TRIM(LEADING '0' FROM TRIM(arl.card_id)) != '' 
               AND TRIM(LEADING '0' FROM TRIM(arl.card_id)) = TRIM(LEADING '0' FROM TRIM(e.card_id))
             )
           )
         )
         SET arl.employee_id = e.id
         WHERE arl.employee_id IS NULL`
      );

      // Step B: For any stubborn unmapped raw logs, attempt manual resolve
      const [remainingUnmapped] = await conn.query(
        `SELECT DISTINCT card_id FROM attendance_raw_logs WHERE employee_id IS NULL LIMIT 50`
      );
      for (const row of remainingUnmapped) {
        const emp = await resolveEmployee(conn, row.card_id);
        if (emp) {
          await conn.query(
            `UPDATE attendance_raw_logs SET employee_id = ? WHERE card_id = ? AND employee_id IS NULL`,
            [emp.id, row.card_id]
          );
        } else {
          unmappedCards.push(row.card_id);
        }
      }

      // Step C: Find ALL distinct employee and dates that have pending or unprocessed logs
      const [pendingLogs] = await conn.query(
        `SELECT DISTINCT employee_id, DATE_FORMAT(log_time, '%Y-%m-%d') as log_date
         FROM attendance_raw_logs
         WHERE employee_id IS NOT NULL 
           AND (is_processed = 0 OR is_processed IS NULL OR process_status = 'pending' OR process_status IS NULL)`
      );

      let processorResult = { processedCount: 0, failedCount: 0, errors: [] };
      if (pendingLogs.length > 0) {
        console.log(`🚀 Processing ${pendingLogs.length} employee-date combinations from raw logs...`);
        const payload = pendingLogs.map(row => ({
          employeeId: row.employee_id,
          date: row.log_date
        }));
        processorResult = await processAffectedAttendance(payload);
        processedCount = processorResult.processedCount;
      }

      // Step D: Ensure all raw logs that have a corresponding attendance record are marked 'processed'
      await conn.query(
        `UPDATE attendance_raw_logs arl
         JOIN attendance a ON arl.employee_id = a.employee_id AND DATE(arl.log_time) = a.date
         SET arl.is_processed = 1,
             arl.process_status = 'processed',
             arl.processed_at = NOW(),
             arl.attendance_id = a.id
         WHERE arl.is_processed = 0 OR arl.process_status = 'pending' OR arl.process_status IS NULL`
      );

      // Step E: Check if any raw logs with an assigned employee remain pending
      const [remainingPending] = await conn.query(
        `SELECT COUNT(*) as count 
         FROM attendance_raw_logs 
         WHERE employee_id IS NOT NULL 
           AND (is_processed = 0 OR is_processed IS NULL OR process_status = 'pending' OR process_status IS NULL)`
      );
      const stillPendingCount = remainingPending[0]?.count || 0;

      // Check unmapped cards that have no employee record at all
      const [unmappedRows] = await conn.query(
        `SELECT DISTINCT card_id FROM attendance_raw_logs WHERE employee_id IS NULL`
      );
      unmappedCards = unmappedRows.map(r => r.card_id);

      let message = "";
      if (stillPendingCount === 0 && processedCount > 0) {
        message = `Biometric sync completed. Successfully finalized ${processedCount} attendance record(s). Database is up to date.`;
      } else if (stillPendingCount === 0 && processedCount === 0) {
        message = `Biometric sync completed. All attendance records are already up to date.`;
      } else {
        const errDetail = processorResult.errors[0]?.error ? ` Error: ${processorResult.errors[0].error}` : "";
        message = `Biometric sync notice: ${processedCount} processed, but ${stillPendingCount} punch(es) remain pending.${errDetail}`;
      }

      if (unmappedCards.length > 0) {
        message += ` (Warning: Card ID(s) [${unmappedCards.join(", ")}] are not assigned to any employee in the database).`;
      }

      res.status(200).json({ 
        success: true,
        message,
        processedDates: processedCount,
        stillPendingCount,
        unmappedCards,
        errors: processorResult.errors
      });
    } finally {
      if (conn) conn.release();
    }
  } catch (error) {
    console.error("❌ Manual sync error:", error.message);
    res.status(500).json({ error: "Failed to sync attendance", details: error.message });
  }
});

// GET route for testing or status
router.get("/status", requirePermission("attendance", "view"), (req, res) => {
  res.status(200).json({ message: "Attendance sync service is active" });
});

// Route for historical manual batch reprocessing
router.post("/reprocess", requirePermission("attendance", "edit"), async (req, res) => {
  const { employee_id, from_date, to_date } = req.body;
  if (!employee_id || !from_date || !to_date) {
     return res.status(400).json({ error: "employee_id, from_date, and to_date are required" });
  }

  try {
     console.log(`🚀 Manual attendance reprocessing triggered for emp ${employee_id} from ${from_date} to ${to_date}...`);
     
     // Build dates array
     let currentDate = new Date(from_date);
     const end = new Date(to_date);
     const payload = [];

     while (currentDate <= end) {
        payload.push({ employeeId: employee_id, date: currentDate.toISOString().substring(0, 10) });
        currentDate.setDate(currentDate.getDate() + 1);
     }

     await processAffectedAttendance(payload);

     res.status(200).json({ message: "Reprocessing completed successfully" });
  } catch (error) {
     console.error("❌ Manual reprocess error:", error.message);
     res.status(500).json({ error: "Failed to reprocess attendance", details: error.message });
  }
});

module.exports = router;
