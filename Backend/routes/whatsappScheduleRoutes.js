const express = require("express");
const multer = require("multer");
const pool = require("../config/db");
const auth = require("../middleware/authMiddleware");
const whatsapp = require("../services/whatsappConnection");
const { ensureScheduleSchema, runScheduledWhatsApp } = require("../services/whatsappSchedule");
const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });

router.use(auth, async (req, res, next) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can manage scheduled messages." });
  try {
    if (!await whatsapp.getWhatsAppEnabled(pool)) return res.status(403).json({ error: "WhatsApp is disabled in System Settings." });
    await ensureScheduleSchema();
    next();
  } catch { res.status(500).json({ error: "Could not access scheduled messages." }); }
});

router.get("/employees", async (req, res) => {
  try {
    const [rows] = await pool.query(`SELECT e.id, e.employeeId AS code, CONCAT_WS(' ', e.firstName, e.lastName) AS name,
      e.whatsapp_number, e.departmentId AS departmentId, d.name AS departmentName
      FROM employees e LEFT JOIN departments d ON d.id = e.departmentId
      WHERE e.status = 'active' AND e.whatsapp_number IS NOT NULL AND TRIM(e.whatsapp_number) <> ''
      ORDER BY e.firstName, e.lastName`);
    res.json(rows);
  } catch { res.status(500).json({ error: "Could not load employees." }); }
});

router.get("/", async (req, res) => {
  try {
    const [rows] = await pool.query(`SELECT b.id, b.message, DATE_FORMAT(b.scheduled_at, '%Y-%m-%dT%H:%i:%sZ') AS scheduledAt, b.attachment_name AS attachmentName,
      r.id AS recipientId, r.employee_id AS employeeId, r.employee_name AS employeeName, r.status, r.error_message AS error
      FROM whatsapp_message_batches b JOIN whatsapp_message_recipients r ON r.batch_id=b.id
      WHERE b.id IN (SELECT id FROM (SELECT id FROM whatsapp_message_batches ORDER BY id DESC LIMIT 20) recent)
      ORDER BY b.id DESC, r.id`);
    const batches = [];
    for (const row of rows) {
      let batch = batches[batches.length - 1];
      if (!batch || batch.id !== row.id) { batch = { id: row.id, message: row.message, scheduledAt: row.scheduledAt, attachmentName: row.attachmentName, recipients: [] }; batches.push(batch); }
      batch.recipients.push({ id: row.recipientId, employeeId: row.employeeId, name: row.employeeName, status: row.status, error: row.error });
    }
    res.json(batches);
  } catch { res.status(500).json({ error: "Could not load scheduled messages." }); }
});

router.post("/", (req, res, next) => upload.single("attachment")(req, res, error => error ? res.status(400).json({ error: error.code === "LIMIT_FILE_SIZE" ? "Attachment must be 10 MB or smaller." : "Could not upload attachment." }) : next()), async (req, res) => {
  let ids;
  try { ids = JSON.parse(req.body.employeeIds); } catch { return res.status(400).json({ error: "Select employees." }); }
  if (!Array.isArray(ids) || !ids.length || ids.length > 10000 || ids.some(id => !Number.isSafeInteger(Number(id)) || Number(id) <= 0)) return res.status(400).json({ error: "Select valid employees (up to 10,000)." });
  ids = [...new Set(ids.map(Number))];
  const message = String(req.body.message || "").trim();
  if ((!message && !req.file) || message.length > 4000) return res.status(400).json({ error: "Enter a message or attach a file; messages can be up to 4000 characters." });
  const allowed = /^(image\/(jpeg|png|webp)|application\/(pdf|msword|vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet)|vnd\.ms-excel)|text\/plain)$/;
  if (req.file && !allowed.test(req.file.mimetype)) return res.status(400).json({ error: "Use a JPG, PNG, WebP, PDF, Word, Excel or text file." });
  const when = req.body.sendNow === "true" ? new Date() : new Date(req.body.scheduledAt);
  if (Number.isNaN(when.getTime()) || (req.body.sendNow !== "true" && when.getTime() <= Date.now())) return res.status(400).json({ error: "Select a future date and time." });
  let connection;
  try {
    const [employees] = await pool.query("SELECT id, CONCAT_WS(' ', firstName, lastName) AS name, whatsapp_number FROM employees WHERE id IN (?) AND status='active' AND whatsapp_number IS NOT NULL AND TRIM(whatsapp_number) <> ''", [ids]);
    if (employees.length !== ids.length) return res.status(400).json({ error: "Some selected employees are unavailable or have no WhatsApp number. Refresh and try again." });
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const utc = when.toISOString().slice(0, 19).replace("T", " ");
    const filename = req.file ? req.file.originalname.replace(/[\x00-\x1f\\/]/g, "_").slice(0, 255) : null;
    const [batch] = await connection.query("INSERT INTO whatsapp_message_batches (message, scheduled_at, attachment_name, attachment_type, attachment_data) VALUES (?, ?, ?, ?, ?)", [message, utc, filename, req.file?.mimetype || null, req.file?.buffer || null]);
    await connection.query("INSERT INTO whatsapp_message_recipients (batch_id, employee_id, employee_name, phone) VALUES ?", [employees.map(e => [batch.insertId, e.id, e.name, e.whatsapp_number || null])]);
    await connection.commit();
    res.status(201).json({ id: batch.insertId });
    runScheduledWhatsApp();
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    console.error("WhatsApp schedule create failed:", error.message);
    res.status(500).json({ error: "Could not save the scheduled message." });
  } finally { connection?.release(); }
});

router.post("/:id/cancel", async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: "Invalid message." });
  try {
    const [result] = await pool.query("UPDATE whatsapp_message_recipients SET status='cancelled' WHERE batch_id=? AND status='pending'", [req.params.id]);
    res.json({ cancelled: result.affectedRows });
  } catch { res.status(500).json({ error: "Could not cancel scheduled messages." }); }
});

module.exports = router;
