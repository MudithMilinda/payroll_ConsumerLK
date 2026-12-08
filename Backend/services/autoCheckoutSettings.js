async function ensureAutoCheckoutSchema(db) {
  await db.query("CREATE TABLE IF NOT EXISTS auto_checkout_settings (id INT PRIMARY KEY, enabled TINYINT(1) NOT NULL DEFAULT 0, delay_days INT NOT NULL DEFAULT 3)");
  await db.query("CREATE TABLE IF NOT EXISTS auto_checkout_audit (attendance_id INT PRIMARY KEY, scheduled_out DATETIME NOT NULL, is_active TINYINT(1) NOT NULL DEFAULT 1, applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, resolved_at TIMESTAMP NULL DEFAULT NULL)");
  await db.query("INSERT IGNORE INTO auto_checkout_settings (id, enabled, delay_days) VALUES (1, 0, 3)");
}

async function loadAutoCheckoutSettings(db) {
  await ensureAutoCheckoutSchema(db);
  const [[row]] = await db.query("SELECT enabled, delay_days FROM auto_checkout_settings WHERE id = 1");
  return { enabled: Number(row.enabled) === 1, days: Number(row.delay_days) };
}

module.exports = { ensureAutoCheckoutSchema, loadAutoCheckoutSettings };
