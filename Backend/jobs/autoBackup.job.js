const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const pool = require("../config/db");

const BACKUP_ROOT = path.resolve(process.cwd(), "Backup Payroll");
const RETENTION_MONTHS = 3;

const quoteIdentifier = (value) => `\`${String(value).replace(/`/g, "``")}\``;
const sqlValue = (value) => {
  if (value === null || value === undefined) return "NULL";
  if (Buffer.isBuffer(value)) return `X'${value.toString("hex")}'`;
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NULL";
  if (typeof value === "bigint") return value.toString();
  const text = typeof value === "object" ? JSON.stringify(value) : String(value);
  return `'${text.replace(/\\/g, "\\\\").replace(/\u0000/g, "\\0").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\x1a/g, "\\Z").replace(/'/g, "\\'")}'`;
};

function colomboParts(date = new Date()) {
  return Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date).filter(({ type }) => type !== "literal").map(({ type, value }) => [type, value]));
}

function resolveStoredBackupPath(storedPath) {
  if (!storedPath || typeof storedPath !== "string") return null;
  const resolved = path.resolve(storedPath);
  return resolved === BACKUP_ROOT || resolved.startsWith(`${BACKUP_ROOT}${path.sep}`) ? resolved : null;
}

async function addColumnIfMissing(table, column, definition) {
  const [rows] = await pool.query(`SHOW COLUMNS FROM ${quoteIdentifier(table)} LIKE ?`, [column]);
  if (!rows.length) await pool.query(`ALTER TABLE ${quoteIdentifier(table)} ADD COLUMN ${quoteIdentifier(column)} ${definition}`);
}

async function ensureAutoBackupSchema() {
  await pool.query(`CREATE TABLE IF NOT EXISTS backup_logs (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, file_name VARCHAR(255) NOT NULL,
    file_size BIGINT UNSIGNED NOT NULL DEFAULT 0, created_by INT NULL,
    created_by_name VARCHAR(255) NULL, created_by_role VARCHAR(100) NULL,
    backup_type VARCHAR(20) NOT NULL DEFAULT 'manual', backup_file_path VARCHAR(500) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (id),
    INDEX idx_backup_logs_created_at (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await addColumnIfMissing("backup_logs", "backup_type", "VARCHAR(20) NOT NULL DEFAULT 'manual'");
  await addColumnIfMissing("backup_logs", "backup_file_path", "VARCHAR(500) NULL");
  await addColumnIfMissing("company_settings", "automatic_backup_enabled", "TINYINT(1) NOT NULL DEFAULT 0");
  await addColumnIfMissing("company_settings", "backup_every_days", "INT NOT NULL DEFAULT 30");
  await addColumnIfMissing("company_settings", "automatic_backup_last_run_at", "DATETIME NULL");
}

async function writeDump(destination) {
  const stream = fs.createWriteStream(destination, { encoding: "utf8" });
  const write = (text) => new Promise((resolve, reject) => {
    if (stream.write(text)) return resolve();
    stream.once("drain", resolve); stream.once("error", reject);
  });
  try {
    const [tables] = await pool.query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'");
    await write(`-- Zeenath Payroll automatic database backup\n-- Generated: ${new Date().toISOString()}\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\n`);
    for (const row of tables) {
      const tableName = Object.values(row)[0];
      const table = quoteIdentifier(tableName);
      const [createRows] = await pool.query("SHOW CREATE TABLE ??", [tableName]);
      const create = createRows[0]?.["Create Table"];
      if (!create) continue;
      const [columnRows] = await pool.query("SHOW COLUMNS FROM ??", [tableName]);
      const columns = columnRows.map((column) => column.Field);
      await write(`\nDROP TABLE IF EXISTS ${table};\n${create};\n`);
      if (!columns.length) continue;
      const [rows] = await pool.query("SELECT * FROM ??", [tableName]);
      for (let i = 0; i < rows.length; i += 200) {
        const values = rows.slice(i, i + 200).map((record) => `(${columns.map((column) => sqlValue(record[column])).join(", ")})`).join(",\n");
        await write(`INSERT INTO ${table} (${columns.map(quoteIdentifier).join(", ")}) VALUES\n${values};\n`);
      }
    }
    await write("SET FOREIGN_KEY_CHECKS=1;\n");
    await new Promise((resolve, reject) => stream.end(resolve).once("error", reject));
  } catch (error) {
    stream.destroy();
    throw error;
  }
}

async function createAutomaticBackup() {
  const stamp = colomboParts();
  const fileName = `payroll_auto_backup_${stamp.year}-${stamp.month}-${stamp.day}_${stamp.hour}-${stamp.minute}-${stamp.second}.sql`;
  await fsp.mkdir(BACKUP_ROOT, { recursive: true });
  const filePath = path.join(BACKUP_ROOT, fileName);
  try {
    await writeDump(filePath);
    const size = (await fsp.stat(filePath)).size;
    await pool.query(`INSERT INTO backup_logs (file_name, file_size, created_by_name, backup_type, backup_file_path)
      VALUES (?, ?, 'System', 'automatic', ?)`, [fileName, size, filePath]);
    await pool.query("UPDATE company_settings SET automatic_backup_last_run_at = NOW() WHERE id = 1");
  } catch (error) {
    await fsp.unlink(filePath).catch(() => {});
    throw error;
  }
}

async function cleanupAutomaticBackups() {
  await ensureAutoBackupSchema();
  const [expired] = await pool.query("SELECT backup_file_path FROM backup_logs WHERE backup_type = 'automatic' AND created_at < DATE_SUB(NOW(), INTERVAL 3 MONTH)");
  await Promise.all(expired.map(({ backup_file_path }) => {
    const filePath = resolveStoredBackupPath(backup_file_path);
    return filePath ? fsp.unlink(filePath).catch(() => {}) : Promise.resolve();
  }));
  // History follows the same three-month retention window. Manual exports
  // have no server file, but their audit record should not outlive it either.
  await pool.query("DELETE FROM backup_logs WHERE created_at < DATE_SUB(NOW(), INTERVAL 3 MONTH)");
}

let running = false;
async function runAutomaticBackupCheck() {
  if (running) return;
  running = true;
  try {
    await ensureAutoBackupSchema();
    await cleanupAutomaticBackups();
    const [[settings]] = await pool.query("SELECT automatic_backup_enabled, backup_every_days, automatic_backup_last_run_at FROM company_settings WHERE id = 1");
    if (!settings || !Number(settings.automatic_backup_enabled)) return;
    const interval = Math.max(1, Math.min(365, Number(settings.backup_every_days) || 30));
    const last = settings.automatic_backup_last_run_at ? new Date(settings.automatic_backup_last_run_at).getTime() : Date.now();
    if (Date.now() - last >= interval * 24 * 60 * 60 * 1000) await createAutomaticBackup();
  } catch (error) {
    console.error("Automatic backup check failed:", error.message);
  } finally { running = false; }
}

module.exports = { ensureAutoBackupSchema, resolveStoredBackupPath, cleanupAutomaticBackups, runAutomaticBackupCheck };
