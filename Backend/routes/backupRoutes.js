const express = require("express");
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const fs = require("fs/promises");
const { ensureAutoBackupSchema, resolveStoredBackupPath } = require("../jobs/autoBackup.job");

const router = express.Router();

let backupLogsReady;

function ensureBackupLogsTable() {
  if (!backupLogsReady) {
    backupLogsReady = pool.query(`
      CREATE TABLE IF NOT EXISTS backup_logs (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        file_name VARCHAR(255) NOT NULL,
        file_size BIGINT UNSIGNED NOT NULL DEFAULT 0,
        created_by INT NULL,
        created_by_name VARCHAR(255) NULL,
        created_by_role VARCHAR(100) NULL,
        backup_type VARCHAR(20) NOT NULL DEFAULT 'manual',
        backup_file_path VARCHAR(500) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        INDEX idx_backup_logs_created_at (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `).catch((error) => {
      backupLogsReady = null;
      throw error;
    });
  }
  return backupLogsReady;
}

function backupFileName() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const date = Object.fromEntries(
    parts
      .filter(({ type }) => type !== "literal")
      .map(({ type, value }) => [type, value]),
  );
  return `payroll_backup_${date.year}-${date.month}-${date.day}.sql`;
}

const quoteIdentifier = (identifier) => `\`${String(identifier).replace(/`/g, "``")}\``;

function sqlValue(value) {
  if (value === null || value === undefined) return "NULL";
  if (Buffer.isBuffer(value)) return `X'${value.toString("hex")}'`;
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NULL";
  if (typeof value === "bigint") return value.toString();

  const text = typeof value === "object" ? JSON.stringify(value) : String(value);
  return `'${text
    .replace(/\\/g, "\\\\")
    .replace(/\u0000/g, "\\0")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\x1a/g, "\\Z")
    .replace(/'/g, "\\'")}'`;
}

function writeChunk(res, chunk) {
  if (res.write(chunk)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onDrain = () => {
      cleanup();
      resolve();
    };
    const onClose = () => {
      cleanup();
      reject(new Error("Backup download was cancelled"));
    };
    const cleanup = () => {
      res.off("drain", onDrain);
      res.off("close", onClose);
    };
    res.once("drain", onDrain);
    res.once("close", onClose);
  });
}

async function writeTableDump(res, tableName) {
  const [createRows] = await pool.query("SHOW CREATE TABLE ??", [tableName]);
  const createStatement = createRows[0]?.["Create Table"];
  if (!createStatement) throw new Error(`Could not read schema for table '${tableName}'`);

  const [columnRows] = await pool.query("SHOW COLUMNS FROM ??", [tableName]);
  const columns = columnRows.map((column) => column.Field);
  const table = quoteIdentifier(tableName);

  await writeChunk(res, `\n-- --------------------------------------------------------\n-- Table: ${tableName}\n-- --------------------------------------------------------\n`);
  await writeChunk(res, `DROP TABLE IF EXISTS ${table};\n${createStatement};\n`);

  if (columns.length === 0) return;
  const [rows] = await pool.query("SELECT * FROM ??", [tableName]);
  if (rows.length === 0) return;

  const columnList = columns.map(quoteIdentifier).join(", ");
  const batchSize = 200;
  for (let start = 0; start < rows.length; start += batchSize) {
    const values = rows
      .slice(start, start + batchSize)
      .map((row) => `(${columns.map((column) => sqlValue(row[column])).join(", ")})`)
      .join(",\n");
    await writeChunk(res, `INSERT INTO ${table} (${columnList}) VALUES\n${values};\n`);
  }
}

async function getBaseTableNames() {
  const [tableRows] = await pool.query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'");
  return tableRows.map((row) => Object.values(row)[0]);
}

async function writeDatabaseDump(res, database, tableNames) {

  await writeChunk(res, [
    "-- Zeenath Payroll database backup",
    `-- Database: ${database}`,
    `-- Generated: ${new Date().toISOString()}`,
    "SET NAMES utf8mb4;",
    "SET FOREIGN_KEY_CHECKS=0;",
    "",
  ].join("\n"));

  for (const tableName of tableNames) {
    await writeTableDump(res, tableName);
  }

  await writeChunk(res, "\nSET FOREIGN_KEY_CHECKS=1;\n");
}

const isSuperadmin = (user) => String(user?.role || "").toLowerCase() === "superadmin";

router.get("/history", authMiddleware, requirePermission("manual_backup", "view"), async (req, res) => {
  try {
    await ensureBackupLogsTable();
    await ensureAutoBackupSchema();
    const onlyAutomaticBackups = !isSuperadmin(req.user);
    const fromDate = String(req.query.from || "");
    const toDate = String(req.query.to || "");
    const isDate = (value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value);
    if (!isDate(fromDate) || !isDate(toDate) || (fromDate && toDate && fromDate > toDate)) {
      return res.status(400).json({ message: "Please provide a valid date range" });
    }
    const historyFilter = [
      "created_at >= DATE_SUB(NOW(), INTERVAL 3 MONTH)",
      onlyAutomaticBackups ? "backup_type = 'automatic'" : null,
      fromDate ? "created_at >= ?" : null,
      toDate ? "created_at < DATE_ADD(?, INTERVAL 1 DAY)" : null,
    ].filter(Boolean).join(" AND ");
    const queryParams = [
      ...(fromDate ? [`${fromDate} 00:00:00`] : []),
      ...(toDate ? [toDate] : []),
    ];
    const [logs] = await pool.query(`
      SELECT id, file_name, file_size, created_by_name, created_by_role, backup_type, backup_file_path, created_at
      FROM backup_logs
      WHERE ${historyFilter}
      ORDER BY created_at DESC
      LIMIT 20
    `, queryParams);
    const logsWithAvailability = await Promise.all(logs.map(async (log) => {
      const filePath = resolveStoredBackupPath(log.backup_file_path);
      let has_downloadable_file = false;
      if (filePath) {
        try { await fs.access(filePath); has_downloadable_file = true; } catch (_) {}
      }
      return { ...log, has_downloadable_file };
    }));
    res.json({ logs: logsWithAvailability });
  } catch (error) {
    console.error("Could not read backup history:", error.message);
    res.status(500).json({ message: "Could not load backup history" });
  }
});

router.get("/history/:id/download", authMiddleware, requirePermission("manual_backup", "create"), async (req, res) => {
  const backupId = Number(req.params.id);
  if (!Number.isSafeInteger(backupId) || backupId <= 0) {
    return res.status(400).json({ message: "Invalid backup record" });
  }

  try {
    await ensureBackupLogsTable();
    await ensureAutoBackupSchema();
    const onlyAutomaticBackups = !isSuperadmin(req.user);
    const downloadFilter = [
      "created_at >= DATE_SUB(NOW(), INTERVAL 3 MONTH)",
      onlyAutomaticBackups ? "backup_type = 'automatic'" : null,
    ].filter(Boolean).join(" AND ");
    const [rows] = await pool.query(
      `SELECT file_name, backup_file_path FROM backup_logs
       WHERE id = ? AND ${downloadFilter}`,
      [backupId],
    );
    const backup = rows[0];
    const filePath = resolveStoredBackupPath(backup?.backup_file_path);
    if (!backup || !filePath) return res.status(404).json({ message: "This backup is not stored on the server" });

    try {
      await fs.access(filePath);
    } catch (_) {
      return res.status(404).json({ message: "The saved backup file was not found on the server" });
    }
    res.download(filePath, backup.file_name);
  } catch (error) {
    console.error("Could not download saved backup:", error.message);
    res.status(500).json({ message: "Could not download saved backup" });
  }
});

router.delete("/history/:id", authMiddleware, requirePermission("manual_backup", "delete"), async (req, res) => {
  const backupId = Number(req.params.id);
  if (!Number.isSafeInteger(backupId) || backupId <= 0) {
    return res.status(400).json({ message: "Invalid backup record" });
  }

  try {
    await ensureBackupLogsTable();
    await ensureAutoBackupSchema();
    const onlyAutomaticBackups = !isSuperadmin(req.user);
    const [rows] = await pool.query(
      `SELECT backup_file_path FROM backup_logs WHERE id = ? ${onlyAutomaticBackups ? "AND backup_type = 'automatic'" : ""}`,
      [backupId],
    );
    const [result] = await pool.query(
      `DELETE FROM backup_logs
       WHERE id = ? ${onlyAutomaticBackups ? "AND backup_type = 'automatic'" : ""}`,
      [backupId],
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Backup record was not found" });
    }
    const filePath = resolveStoredBackupPath(rows[0]?.backup_file_path);
    if (filePath) await fs.unlink(filePath).catch(() => {});
    res.json({ message: "Backup record deleted successfully" });
  } catch (error) {
    console.error("Could not delete backup record:", error.message);
    res.status(500).json({ message: "Could not delete backup record" });
  }
});

router.post("/create", authMiddleware, async (req, res) => {
  if (!isSuperadmin(req.user)) {
    return res.status(403).json({ message: "Forbidden: Only Superadmin can create a backup" });
  }

  try {
    await ensureBackupLogsTable();

    const database = process.env.DB_NAME;
    if (!database) {
      return res.status(500).json({ message: "Database backup is not configured" });
    }

    const fileName = backupFileName();
    // Query before beginning the download so a database connection error can
    // still be returned to the UI as JSON rather than as a broken SQL file.
    const tableNames = await getBaseTableNames();
    res.setHeader("Content-Type", "application/sql; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename=\"${fileName}\"`);

    let bytesWritten = 0;
    const originalWrite = res.write.bind(res);
    res.write = (chunk, ...args) => {
      bytesWritten += Buffer.byteLength(chunk);
      return originalWrite(chunk, ...args);
    };

    await writeDatabaseDump(res, database, tableNames);

    await pool.query(
      `INSERT INTO backup_logs
        (file_name, file_size, created_by, created_by_name, created_by_role, backup_type)
       VALUES (?, ?, ?, ?, ?, 'manual')`,
      [
        fileName,
        bytesWritten,
        req.user.id || null,
        req.user.name || req.user.email || "Unknown user",
        req.user.role || null,
      ],
    );

    res.end();
  } catch (error) {
    console.error("Could not create backup:", error.message);
    if (!res.headersSent) return res.status(500).json({ message: "Could not create backup" });
    if (!res.writableEnded) res.end();
  }
});

module.exports = router;
