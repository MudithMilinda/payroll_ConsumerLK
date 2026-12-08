const pool = require("../config/db");
const { processAffectedAttendance } = require("../services/attendance/attendanceProcessor.service");
const { DigestClient } = require("../services/digestClient");
const { formatMachineLogTime } = require("../utils/machineLogTime");

// ✅ Get date range (past N days up to today) in Sri Lanka timezone (+05:30)
function getSyncDateRange(daysToLookBack = 7) {
  const now = new Date();

  const endYyyy = now.getFullYear();
  const endMm = String(now.getMonth() + 1).padStart(2, "0");
  const endDd = String(now.getDate()).padStart(2, "0");

  const past = new Date(now.getTime() - (Math.max(1, daysToLookBack) - 1) * 24 * 60 * 60 * 1000);
  const startYyyy = past.getFullYear();
  const startMm = String(past.getMonth() + 1).padStart(2, "0");
  const startDd = String(past.getDate()).padStart(2, "0");

  return {
    startTime: `${startYyyy}-${startMm}-${startDd}T00:00:00+05:30`,
    endTime: `${endYyyy}-${endMm}-${endDd}T23:59:59+05:30`
  };
}

// ✅ Handle broken JSON from Hikvision
function parseMaybeJson(rawText) {
  const text = (rawText || "").trim();
  if (!text) return {};

  try {
    return JSON.parse(text);
  } catch (_) {
    const first = text.indexOf("{");
    const last = text.lastIndexOf("}");
    if (first >= 0 && last > first) {
      return JSON.parse(text.slice(first, last + 1));
    }
    throw new Error("Device returned non-JSON response");
  }
}

// ✅ Fetch logs from device
async function fetchAttendanceFromDevice(device, daysToLookBack = 7) {
  const client = new DigestClient(device.user, device.pass);

  try {
    const pageSize = 50;
    let position = 0;
    let page = 0;
    const maxPages = 200;
    const allRecords = [];

    const { startTime, endTime } = getSyncDateRange(daysToLookBack);

    console.log("📅 Fetching logs from:", startTime, "to", endTime);

    while (page < maxPages) {
      const body = {
        AcsEventCond: {
          searchID: `${Date.now()}_${page}`,
          searchResultPosition: position,
          maxResults: pageSize,
          major: 5, // 🔥 attendance events only
          minor: 0,
          startTime,
          endTime
        }
      };

      const res = await client.fetch(
        `http://${device.ip}/ISAPI/AccessControl/AcsEvent?format=json`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body)
        }
      );

      const raw = await res.text();

      const data = parseMaybeJson(raw);

      if (data?.statusCode && Number(data.statusCode) !== 1) {
        console.log("⚠️ Device API response:", JSON.stringify(data));
        break;
      }

      const eventBlock = data?.AcsEvent || {};
      const records = eventBlock.InfoList || eventBlock.Info || [];

      if (!Array.isArray(records) || records.length === 0) break;

      allRecords.push(...records);

      const fetched = Number(eventBlock.numOfMatches || records.length);
      const status = String(eventBlock.responseStatusStrg || "OK").toUpperCase();

      position += fetched;
      page += 1;

      if (status !== "MORE") break;
    }

    if (allRecords.length === 0) return [];

    console.log(`📥 Device returned ${allRecords.length} event(s)`);

    return allRecords
      .map((record) => ({
        card_id:
          record.cardNo ||
          record.CardNo ||
          record.employeeNoString ||
          record.employeeId ||
          (record.serialNo ? `SN-${record.serialNo}` : ""),
        log_time: record.time || record.Time || record.eventTime || null,
        serial_no: record.serialNo || null
      }))
      .filter((r) => r.card_id && r.log_time);

  } catch (err) {
    console.error(`❌ Device fetch error (${device.ip}):`, err.message);
    return [];
  }
}

// ✅ MAIN SYNC FUNCTION
async function syncAttendance(daysToLookBack = 7) {
  let conn = null;

  try {
    conn = await pool.getConnection();

    let employeeLookupColumn = null;

    // Detect employee column once to avoid doing it per-machine or per-log
    try {
      const [cols] = await conn.query("SHOW COLUMNS FROM employees");
      const available = new Set(cols.map((c) => c.Field.toLowerCase()));
      // Strictly match only on card_id
      employeeLookupColumn = available.has("card_id") ? "card_id" : null;
    } catch {}

    let totalSynced = 0;
    let affectedPairs = new Set(); // unique "employeeId_date"

    // ✅ Fetch configured machines from the database
    const [dbDevices] = await conn.query("SELECT id, ip_address AS ip, username AS user, password AS pass FROM fingerprint_machines WHERE status = 'active'");

    if (dbDevices.length === 0) {
      console.log("ℹ️ No active fingerprint machines configured in the database.");
      return;
    }

    // ✅ Fetch logs from all machines concurrently (at the same time)
    console.log(`\n🚀 Starting concurrent fetch for ${dbDevices.length} machine(s) (window: past ${daysToLookBack} days)...`);
    
    const fetchPromises = dbDevices.map(async (device) => {
      console.log(`⏳ Requesting logs from machine ${device.id} (${device.ip})...`);
      const logs = await fetchAttendanceFromDevice(device, daysToLookBack);
      return { device, logs };
    });

    const results = await Promise.all(fetchPromises);

    // Loop through the results and save to database sequentially to prevent database locking/overload
    for (const { device, logs } of results) {
      const machine_id = device.id;

      if (logs.length === 0) {
        console.log(`ℹ️ No new logs from machine ${device.ip}`);
        continue; // Skip to next machine
      }

      let count = 0;

      for (const log of logs) {
        try {
          const formattedTime = formatMachineLogTime(log.log_time);
          if (!formattedTime) {
            console.error(`❌ Invalid timestamp for ${log.card_id} on machine ${machine_id}:`, log.log_time);
            continue;
          }
          // ✅ Prevent duplicates
          const [existing] = await conn.query(
            "SELECT id FROM attendance_raw_logs WHERE machine_id=? AND card_id=? AND log_time=? LIMIT 1",
            [machine_id, log.card_id, formattedTime]
          );

          if (existing.length > 0) continue;

          let employee_id = null;

          if (employeeLookupColumn) {
            const [emp] = await conn.query(
              `SELECT id FROM employees 
               WHERE card_id IS NOT NULL AND TRIM(card_id) != '' 
                 AND (
                   TRIM(card_id) = ? 
                   OR TRIM(LEADING '0' FROM TRIM(card_id)) = TRIM(LEADING '0' FROM ?)
                 ) 
               LIMIT 1`,
              [log.card_id, log.card_id]
            );
            employee_id = emp[0]?.id || null;
          }

          await conn.query(
            `INSERT INTO attendance_raw_logs (machine_id, employee_id, card_id, log_time, is_processed, process_status)
             VALUES (?, ?, ?, ?, 0, 'pending')`,
            [machine_id, employee_id, log.card_id, formattedTime]
          );

          count++;
          totalSynced++;
          if (employee_id) {
             const dtStr = formattedTime.substring(0, 10);
             affectedPairs.add(JSON.stringify({ employeeId: employee_id, date: dtStr }));
          }

        } catch (err) {
          console.error(`❌ Insert error for ${log.card_id} on machine ${machine_id}:`, err.message);
        }
      }

      console.log(`✅ Synced ${count} new logs out of ${logs.length} for machine ${device.ip}`);
    }

    console.log(`\n🎉 Total logs synced across all machines: ${totalSynced}\n`);

    // ✅ 1. Backfill any unmapped raw logs where employee_id IS NULL (STRICTLY card_id only)
    try {
      // Clean up any improperly mapped logs first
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
    } catch (backfillErr) {
      console.warn("⚠️ Warning backfilling employee_id on raw logs:", backfillErr.message);
    }

    // ✅ 2. Find ALL pending or unprocessed raw logs in the database
    try {
      const [pendingLogs] = await conn.query(
        `SELECT DISTINCT employee_id, SUBSTRING(log_time, 1, 10) AS log_date
         FROM attendance_raw_logs
         WHERE employee_id IS NOT NULL 
           AND (is_processed = 0 OR is_processed IS NULL OR process_status = 'pending')`
      );

      for (const row of pendingLogs) {
        if (row.employee_id && row.log_date) {
          affectedPairs.add(JSON.stringify({ employeeId: row.employee_id, date: row.log_date }));
        }
      }
    } catch (pendingErr) {
      console.warn("⚠️ Warning checking pending raw logs:", pendingErr.message);
    }

    // ✅ 3. Warn about any remaining raw logs that cannot be matched to an employee
    try {
      const [unmatchedLogs] = await conn.query(
        `SELECT DISTINCT card_id FROM attendance_raw_logs WHERE employee_id IS NULL LIMIT 5`
      );
      if (unmatchedLogs.length > 0) {
        const unmatchedCards = unmatchedLogs.map(r => r.card_id).join(", ");
        console.warn(`⚠️ Warning: Raw punches exist with card IDs that do not match any employee: ${unmatchedCards}`);
      }
    } catch {}

    if (affectedPairs.size > 0) {
       console.log(`🚀 Triggering main attendance processor for ${affectedPairs.size} distinct employee dates...`);
       const parsedAffected = Array.from(affectedPairs).map(str => JSON.parse(str));
       try {
         await processAffectedAttendance(parsedAffected);
         console.log(`✅ Processor finalized successfully.`);
       } catch (procErr) {
         console.error("❌ Attendance processing error:", procErr.stack || procErr.message);
       }
    }

  } catch (err) {
    console.error("❌ Sync error:", err.stack || err.message);
  } finally {
    if (conn) await conn.release();
  }
}

module.exports = syncAttendance;
