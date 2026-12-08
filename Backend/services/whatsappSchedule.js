const pool = require("../config/db");
const whatsapp = require("./whatsappConnection");
const { normalizeWhatsAppNumber } = require("../utils/whatsappPhone");
let schemaPromise;
let running = false;

function ensureScheduleSchema() {
  if (!schemaPromise) schemaPromise = (async () => {
    await pool.query(`CREATE TABLE IF NOT EXISTS whatsapp_message_batches (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      message TEXT NOT NULL, scheduled_at DATETIME NOT NULL, attachment_name VARCHAR(255) NULL,
      attachment_type VARCHAR(150) NULL, attachment_data MEDIUMBLOB NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    await pool.query(`CREATE TABLE IF NOT EXISTS whatsapp_message_recipients (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, batch_id BIGINT UNSIGNED NOT NULL,
      employee_id INT NOT NULL, employee_name VARCHAR(255) NOT NULL, phone VARCHAR(20) NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'pending', error_message VARCHAR(500) NULL,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX whatsapp_pending (status, batch_id), CONSTRAINT whatsapp_batch_fk FOREIGN KEY (batch_id) REFERENCES whatsapp_message_batches(id) ON DELETE CASCADE
    )`);
  })().catch(error => { schemaPromise = null; throw error; });
  return schemaPromise;
}

async function runScheduledWhatsApp() {
  if (running) return;
  running = true;
  try {
    await ensureScheduleSchema();
    await pool.query("UPDATE whatsapp_message_recipients SET status='unknown', error_message='Sending was interrupted. Check the WhatsApp chat before retrying.' WHERE status='sending' AND updated_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 10 MINUTE)");
    if (!await whatsapp.getWhatsAppEnabled(pool) || whatsapp.getWhatsAppStatus().status !== "connected") return;
    const [rows] = await pool.query(`SELECT r.id, r.phone, b.message, b.attachment_name, b.attachment_type, b.attachment_data
      FROM whatsapp_message_recipients r JOIN whatsapp_message_batches b ON b.id=r.batch_id
      WHERE r.status='pending' AND b.scheduled_at <= UTC_TIMESTAMP() ORDER BY b.scheduled_at, r.id LIMIT 25`);
    for (const row of rows) {
      if (whatsapp.getWhatsAppStatus().status !== "connected") break;
      const [claim] = await pool.query("UPDATE whatsapp_message_recipients SET status='sending', updated_at=UTC_TIMESTAMP() WHERE id=? AND status='pending'", [row.id]);
      if (!claim.affectedRows) continue;
      const number = normalizeWhatsAppNumber(row.phone);
      if (!number) { await pool.query("UPDATE whatsapp_message_recipients SET status='failed', error_message=? WHERE id=? AND status='sending'", ["Missing or invalid WhatsApp number.", row.id]); continue; }
      try {
        const result = await whatsapp.sendScheduledMessage(number, row.message, row.attachment_data && { name: row.attachment_name, type: row.attachment_type, data: row.attachment_data });
        await pool.query("UPDATE whatsapp_message_recipients SET status=?, error_message=? WHERE id=? AND status='sending'", [result.status, result.reason || null, row.id]);
      } catch (error) {
        console.error("Scheduled WhatsApp message error:", error.message);
        await pool.query("UPDATE whatsapp_message_recipients SET status='unknown', error_message=? WHERE id=? AND status='sending'", ["Send could not be confirmed. Check the WhatsApp chat before retrying.", row.id]);
      }
    }
  } catch (error) { console.error("Scheduled WhatsApp check failed:", error.message); }
  finally { running = false; }
}

module.exports = { ensureScheduleSchema, runScheduledWhatsApp };
