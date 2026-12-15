const express = require("express");
const router = express.Router();
const multer = require("multer");
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const multerS3 = require("multer-s3");
const s3 = require("../config/awsConfig");
const path = require("path");

const uploadToS3 = multer({
  storage: multerS3({
    s3,
    bucket: process.env.AWS_BUCKET_NAME,
    metadata: (req, file, cb) =>
      cb(null, { fieldName: file.fieldname }),
    key: (req, file, cb) => {
      const unique = Date.now() + "-" + Math.round(Math.random() * 1e9);

      let folder = "company/other/";
      if (file.fieldname === "logo") folder = "company/logo/";
      if (file.fieldname === "favicon") folder = "company/favicon/";

      cb(null, `${folder}${file.fieldname}-${unique}${path.extname(file.originalname)}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|ico/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase());
    const mime = allowed.test(file.mimetype);
    if (ext && mime) cb(null, true);
    else cb(new Error("Only image files are allowed"));
  },
});


const { getSignedUrlForKey } = require("../utils/s3Utils");
const { ensureAutoBackupSchema } = require("../jobs/autoBackup.job");
const ensureOvertimeGracePeriodColumn = require("../migrations/ensureOvertimeGracePeriodColumn");
const ensureMultipleFingerprintPunchesColumn = require("../migrations/ensureMultipleFingerprintPunchesColumn");
const { ensureAbsentCycleSchema, absentCycle } = require('../utils/absentCycle');

const DATE_FORMATS = new Set(["YYYY-MM-DD", "DD/MM/YYYY", "MM/DD/YYYY", "DD-MM-YYYY"]);
const { loadTaxSlabs, normalize: normalizeTaxSlabs } = require('../utils/taxSettings');
const { normalizeProbationLeavePolicy, ensureProbationLeaveTable, loadProbationLeavePolicy } = require("../utils/probationLeavePolicy");
const { ensureRejoinProbationSchema } = require("../utils/rejoinProbation");
const { ensureAutoCheckoutSchema, loadAutoCheckoutSettings } = require("../services/autoCheckoutSettings");
const requirePermission = require("../middleware/requirePermission");
const whatsapp = require("../services/whatsappConnection");

router.get("/whatsapp-setting", authMiddleware, requirePermission("system_setting", "view"), async (req, res) => {
  try { res.json({ enabled: await whatsapp.getWhatsAppEnabled(pool) }); }
  catch (error) { res.status(500).json({ error: "Could not load WhatsApp setting." }); }
});

router.post("/whatsapp-setting", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can change WhatsApp settings." });
  if (typeof req.body?.enabled !== "boolean") return res.status(400).json({ error: "Invalid WhatsApp setting." });
  try {
    await whatsapp.ensureWhatsAppSettings(pool);
    await pool.query("UPDATE whatsapp_settings SET enabled = ? WHERE id = 1", [req.body.enabled ? 1 : 0]);
    if (!req.body.enabled) await whatsapp.stopWhatsApp();
    res.json({ enabled: req.body.enabled });
  } catch (error) { res.status(500).json({ error: "Could not save WhatsApp setting." }); }
});

router.get("/whatsapp/status", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can manage WhatsApp connections." });
  try {
    if (!await whatsapp.getWhatsAppEnabled(pool)) return res.status(403).json({ error: "WhatsApp connection is disabled." });
    res.set("Cache-Control", "no-store").json(whatsapp.getWhatsAppStatus());
  } catch (error) { res.status(500).json({ error: "Could not load WhatsApp connection." }); }
});

router.post("/whatsapp/connect", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can manage WhatsApp connections." });
  try {
    if (!await whatsapp.getWhatsAppEnabled(pool)) return res.status(403).json({ error: "WhatsApp connection is disabled." });
    await whatsapp.startWhatsApp();
    res.json(whatsapp.getWhatsAppStatus());
  } catch (error) { res.status(500).json({ error: "Could not start WhatsApp connection." }); }
});

router.post("/whatsapp/logout", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can manage WhatsApp connections." });
  try {
    if (!await whatsapp.getWhatsAppEnabled(pool)) return res.status(403).json({ error: "WhatsApp connection is disabled." });
    await whatsapp.logoutWhatsApp();
    res.json({ status: "disconnected" });
  } catch (error) {
    console.error("WhatsApp logout failed:", error.message);
    res.status(500).json({ error: "Could not log out from WhatsApp. Check Linked Devices on your phone." });
  }
});

router.post("/whatsapp/reset-session", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can manage WhatsApp connections." });
  try {
    if (!await whatsapp.getWhatsAppEnabled(pool)) return res.status(403).json({ error: "WhatsApp connection is disabled." });
    await whatsapp.resetWhatsAppSession();
    res.json({ status: "disconnected" });
  } catch (error) {
    console.error("WhatsApp session reset failed:", error.message);
    res.status(409).json({ error: error.message || "Could not reset the WhatsApp session." });
  }
});

router.get("/auto-checkout", authMiddleware, requirePermission("system_setting", "view"), async (req, res) => {
  try { res.json(await loadAutoCheckoutSettings(pool)); }
  catch (error) { res.status(500).json({ error: "Could not load automatic checkout settings." }); }
});

router.post("/auto-checkout/enabled", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can change automatic checkout." });
  if (typeof req.body?.enabled !== "boolean") return res.status(400).json({ error: "Invalid setting." });
  try {
    await ensureAutoCheckoutSchema(pool);
    await pool.query("UPDATE auto_checkout_settings SET enabled = ? WHERE id = 1", [req.body.enabled ? 1 : 0]);
    res.json({ enabled: req.body.enabled });
  } catch (error) { res.status(500).json({ error: "Could not save automatic checkout setting." }); }
});

router.post("/auto-checkout/days", authMiddleware, requirePermission("system_setting", "edit"), async (req, res) => {
  const days = Number(req.body?.days);
  if (!Number.isInteger(days) || days < 1 || days > 365) return res.status(400).json({ error: "Days must be a whole number between 1 and 365." });
  try {
    await ensureAutoCheckoutSchema(pool);
    await pool.query("UPDATE auto_checkout_settings SET delay_days = ? WHERE id = 1", [days]);
    res.json({ days });
  } catch (error) { res.status(500).json({ error: "Could not save automatic checkout days." }); }
});

router.get("/rejoin-probation", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can manage rejoin probation." });
  try {
    await ensureRejoinProbationSchema(pool);
    const [rows] = await pool.query("SELECT enabled FROM rejoin_probation_settings WHERE id = 1");
    res.json({ enabled: Boolean(Number(rows[0]?.enabled)) });
  } catch (error) { res.status(500).json({ error: "Could not load rejoin probation setting." }); }
});

router.post("/rejoin-probation", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can manage rejoin probation." });
  if (typeof req.body?.enabled !== "boolean") return res.status(400).json({ error: "Enabled must be a boolean." });
  try {
    await ensureRejoinProbationSchema(pool);
    await pool.query("INSERT INTO rejoin_probation_settings (id, enabled) VALUES (1, ?) ON DUPLICATE KEY UPDATE enabled = VALUES(enabled)", [req.body.enabled ? 1 : 0]);
    res.json({ enabled: req.body.enabled });
  } catch (error) { res.status(500).json({ error: "Could not save rejoin probation setting." }); }
});

router.get("/probation-leave-settings", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can manage probation leave settings." });
  try { res.json({ data: await loadProbationLeavePolicy(pool) }); }
  catch (error) { res.status(500).json({ error: "Could not load probation leave settings." }); }
});

router.post("/probation-leave-settings", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can manage probation leave settings." });
  let policy;
  try { policy = normalizeProbationLeavePolicy(req.body); }
  catch (error) { return res.status(400).json({ error: error.message }); }
  try {
    await ensureProbationLeaveTable(pool);
    if (policy.enabled) {
      await pool.query("INSERT IGNORE INTO leave_types (name, days, is_prorated) VALUES ('Probation Paid Leave', 0, 0)");
    }
    await pool.query("INSERT INTO probation_leave_settings (id, enabled, period, unit, allowance, carry_forward) VALUES (1, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE enabled = VALUES(enabled), period = VALUES(period), unit = VALUES(unit), allowance = VALUES(allowance), carry_forward = VALUES(carry_forward)", [policy.enabled ? 1 : 0, policy.period, policy.unit, policy.allowance, policy.carryForward ? 1 : 0]);
    res.json({ message: "Probation leave settings saved.", data: policy });
  } catch (error) { res.status(500).json({ error: "Could not save probation leave settings." }); }
});

async function ensurePayslipDesignTable() {
  await pool.query("CREATE TABLE IF NOT EXISTS payslip_design_settings (id INT PRIMARY KEY, design LONGTEXT NOT NULL)");
  await pool.query("CREATE TABLE IF NOT EXISTS payslip_designs (id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, name VARCHAR(120) NOT NULL, design LONGTEXT NOT NULL)");
  await pool.query("CREATE TABLE IF NOT EXISTS payslip_design_active (id INT PRIMARY KEY, design_id INT NULL)");
  await pool.query("INSERT IGNORE INTO payslip_design_active (id, design_id) VALUES (1, NULL)");
}

router.get("/payslip-design", authMiddleware, async (_req, res) => {
  try {
    await ensurePayslipDesignTable();
    const [rows] = await pool.query("SELECT COALESCE(d.design, legacy.design) AS design FROM payslip_design_active a LEFT JOIN payslip_designs d ON d.id = a.design_id LEFT JOIN payslip_design_settings legacy ON legacy.id = 1 WHERE a.id = 1");
    res.json({ design: rows[0]?.design ? JSON.parse(rows[0].design) : null });
  } catch (err) {
    res.status(500).json({ error: "Could not load payslip design." });
  }
});

router.get("/payslip-designs", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can manage payslip designs." });
  try {
    await ensurePayslipDesignTable();
    const [[active]] = await pool.query("SELECT design_id FROM payslip_design_active WHERE id = 1");
    const [legacy] = await pool.query("SELECT design FROM payslip_design_settings WHERE id = 1");
    const [rows] = await pool.query("SELECT id, name, design FROM payslip_designs ORDER BY id");
    const designs = [
      ...legacy.map(row => ({ id: 0, name: "Original design", design: JSON.parse(row.design), active: active.design_id == null })),
      ...rows.map(row => ({ id: row.id, name: row.name, design: JSON.parse(row.design), active: row.id === active.design_id })),
    ];
    res.json({ designs });
  } catch (err) {
    res.status(500).json({ error: "Could not load payslip designs." });
  }
});

router.post("/payslip-designs/:id/activate", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can manage payslip designs." });
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 0 || !/^\d+$/.test(req.params.id)) return res.status(400).json({ error: "Invalid design." });
  let connection;
  try {
    await ensurePayslipDesignTable();
    connection = await pool.getConnection();
    await connection.beginTransaction();
    await connection.query("SELECT id FROM payslip_design_active WHERE id = 1 FOR UPDATE");
    const [rows] = id === 0
      ? await connection.query("SELECT id FROM payslip_design_settings WHERE id = 1")
      : await connection.query("SELECT id FROM payslip_designs WHERE id = ?", [id]);
    if (!rows.length) { await connection.rollback(); return res.status(404).json({ error: "Payslip design not found." }); }
    await connection.query("UPDATE payslip_design_active SET design_id = ? WHERE id = 1", [id || null]);
    await connection.commit();
    res.json({ message: "Payslip design activated." });
  } catch (err) {
    if (connection) await connection.rollback();
    res.status(500).json({ error: "Could not activate payslip design." });
  } finally { if (connection) connection.release(); }
});

router.post("/payslip-design", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can change payslip design." });
  const design = req.body?.design;
  const types = new Set(["text", "line", "signature", "companyName", "companyAddress", "logo", "employeeId", "employeeName", "designation", "period", "basicSalary", "allowances", "deductions", "totalAllowances", "totalDeductions", "grossSalary", "tax", "netPay", "workedDays", "otDays", "epfEmployer", "etfEmployer", "table", "earningsTable"]);
  const tableFields = new Set(["text", "signature", "companyName", "companyAddress", "period", "employeeId", "employeeName", "designation", "department", "paymentMethod", "epfNumber", "absentDays", "workedDays", "otDays", "basicSalary", "totalAllowances", "grossSalary", "totalDeductions", "tax", "netPay", "epfEmployer", "etfEmployer"]);
  const validTables = Array.isArray(design?.items) && design.items.every(item => {
    if (item?.type !== "table") return true;
    const table = item.table;
    return table && Number.isInteger(table.rows) && table.rows >= 1 && table.rows <= 12 && Number.isInteger(table.columns) && table.columns >= 1 && table.columns <= 6 &&
      /^#[0-9a-f]{6}$/i.test(table.borderColor) && /^#[0-9a-f]{6}$/i.test(table.headerColor) &&
      (table.columnWidths === undefined || (Array.isArray(table.columnWidths) && table.columnWidths.length === table.columns && table.columnWidths.every(n => typeof n === "number" && Number.isFinite(n) && n >= 1 && n <= 100) && Math.abs(table.columnWidths.reduce((sum, n) => sum + n, 0) - 100) < 0.01)) &&
      (table.rowHeights === undefined || (Array.isArray(table.rowHeights) && table.rowHeights.length === table.rows && table.rowHeights.every(n => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 300))) &&
      Array.isArray(table.cells) && table.cells.length <= 72 &&
      table.cells.every(cell => cell && Number.isInteger(cell.row) && cell.row >= 0 && cell.row < table.rows && Number.isInteger(cell.col) && cell.col >= 0 && cell.col < table.columns &&
        Number.isInteger(cell.span) && cell.span >= 1 && cell.col + cell.span <= table.columns && (cell.rowSpan === undefined || (Number.isInteger(cell.rowSpan) && cell.rowSpan >= 1 && cell.row + cell.rowSpan <= table.rows)) && tableFields.has(cell.field) &&
        typeof cell.text === "string" && cell.text.length <= 200 && (cell.height === undefined || (typeof cell.height === "number" && Number.isFinite(cell.height) && cell.height >= 0 && cell.height <= 300)) && (cell.bold === undefined || typeof cell.bold === "boolean") &&
        (cell.header === undefined || typeof cell.header === "boolean") && (cell.align === undefined || ["left", "center", "right"].includes(cell.align))) &&
      new Set(table.cells.map(cell => `${cell.row}:${cell.col}`)).size === table.cells.length;
  });
  const validCustomSize = design?.paper !== "custom" || [design.paperWidth, design.paperHeight].every(value => typeof value === "number" && Number.isFinite(value) && value >= 30 && value <= 1000);
  const printLayout = design?.printLayout;
  const validPrintLayout = printLayout === undefined || (printLayout && typeof printLayout === "object" && !Array.isArray(printLayout) &&
    ["A4", "A5", "custom"].includes(printLayout.paper) && ["portrait", "landscape"].includes(printLayout.orientation) &&
    [printLayout.width, printLayout.height].every(value => typeof value === "number" && Number.isFinite(value) && value >= 30 && value <= 1000) &&
    [printLayout.columns, printLayout.rows].every(value => Number.isInteger(value) && value >= 1 && value <= 4) &&
    [printLayout.margin, printLayout.gap].every(value => value === undefined || (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 30)));
  const validGaps = Array.isArray(design?.items) && design.items.every(item => item && (item.gapBefore === undefined || (typeof item.gapBefore === "number" && Number.isFinite(item.gapBefore) && item.gapBefore >= 0 && item.gapBefore <= 100)) && (item.flowHeight === undefined || (typeof item.flowHeight === "number" && Number.isFinite(item.flowHeight) && item.flowHeight >= 0 && item.flowHeight <= 100)));
  const validLineStyles = Array.isArray(design?.items) && design.items.every(item => item && (item.lineStyle === undefined || (item.type === "line" && ["solid", "dotted", "double"].includes(item.lineStyle))));
  const validOpacity = Array.isArray(design?.items) && design.items.every(item => item && (item.opacity === undefined || (typeof item.opacity === "number" && Number.isFinite(item.opacity) && item.opacity >= 0 && item.opacity <= 100)));
  const validTableColors = Array.isArray(design?.items) && design.items.every(item => item && ["borderColor", "headerColor"].every(key => item[key] === undefined || (item.type === "earningsTable" && typeof item[key] === "string" && /^#[0-9a-f]{6}$/i.test(item[key]))));
  const validTableLayouts = Array.isArray(design?.items) && design.items.every(item => item && (item.tableLayout === undefined || (item.type === "earningsTable" && ["sideBySide", "vertical"].includes(item.tableLayout))));
  const validEarningsStyles = Array.isArray(design?.items) && design.items.every(item => {
    if (item?.earningsStyle === undefined) return true;
    const style = item.earningsStyle;
    if (item.type !== "earningsTable" || !style || typeof style !== "object" || Array.isArray(style)) return false;
    const numeric = { labelWidth: [20, 80], headerHeight: [0, 200], entryHeight: [0, 200], totalHeight: [0, 200] };
    const alignments = ["headerAlign", "labelAlign", "amountAlign"];
    const booleans = ["headerBold", "entryBold", "totalBold"];
    return Object.keys(style).every(key => Object.prototype.hasOwnProperty.call(numeric, key) || alignments.includes(key) || booleans.includes(key)) &&
      Object.entries(numeric).every(([key, [min, max]]) => style[key] === undefined || (typeof style[key] === "number" && Number.isFinite(style[key]) && style[key] >= min && style[key] <= max)) &&
      alignments.every(key => style[key] === undefined || ["left", "center", "right"].includes(style[key])) &&
      booleans.every(key => style[key] === undefined || typeof style[key] === "boolean");
  });
  const validEarningsCells = Array.isArray(design?.items) && design.items.every(item => {
    if (item?.earningsCells === undefined) return true;
    const cells = item.earningsCells;
    if (item.type !== "earningsTable" || !cells || typeof cells !== "object" || Array.isArray(cells) || Object.keys(cells).length > 300) return false;
    const staticKeys = new Set(["earningsHeading", "deductionsHeading", "earningsDescriptionHeading", "deductionsDescriptionHeading", "earningsAmountHeading", "deductionsAmountHeading", "earningsTotalLabel", "earningsTotalAmount", "deductionsTotalLabel", "deductionsTotalAmount", "netLabel", "netAmount"]);
    const textKeys = new Set(["earningsHeading", "deductionsHeading", "earningsDescriptionHeading", "deductionsDescriptionHeading", "earningsAmountHeading", "deductionsAmountHeading", "earningsTotalLabel", "deductionsTotalLabel", "netLabel"]);
    return Object.entries(cells).every(([key, cell]) =>
      (staticKeys.has(key) || /^(earnings|deductions):\d{1,3}:(label|amount)$/.test(key)) &&
      cell && typeof cell === "object" && !Array.isArray(cell) &&
      Object.keys(cell).every(field => ["text", "height", "align", "bold", "backgroundColor"].includes(field)) &&
      (cell.text === undefined || (textKeys.has(key) && typeof cell.text === "string" && cell.text.length <= 120)) &&
      (cell.height === undefined || (typeof cell.height === "number" && Number.isFinite(cell.height) && cell.height >= 0 && cell.height <= 200)) &&
      (cell.align === undefined || ["left", "center", "right"].includes(cell.align)) &&
      (cell.bold === undefined || typeof cell.bold === "boolean") &&
      (cell.backgroundColor === undefined || (typeof cell.backgroundColor === "string" && /^#[0-9a-f]{6}$/i.test(cell.backgroundColor)))
    );
  });
  const validTableHeights = Array.isArray(design?.items) && design.items.every(item => item && (item.tableHeightEnabled === undefined || (item.type === "table" && typeof item.tableHeightEnabled === "boolean")));
  const valid = design && ["A4", "A5", "custom"].includes(design.paper) && validCustomSize && ["portrait", "landscape"].includes(design.orientation) && Array.isArray(design.items) && design.items.length > 0 && design.items.length <= 100 && design.items.every(item => item && types.has(item.type) && typeof item.id === "string" && item.id.length <= 80 && typeof item.text === "string" && item.text.length <= 500 && [item.x, item.y, item.width, item.height].every(n => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100) && item.width >= 5 && item.height >= 2 && item.x + item.width <= 100.001 && item.y + item.height <= 100.001 && typeof item.fontSize === "number" && item.fontSize >= 6 && item.fontSize <= 36 && ["left", "center", "right"].includes(item.align) && typeof item.bold === "boolean" && typeof item.border === "boolean");
  if (!valid || !validGaps || !validLineStyles || !validOpacity || !validTables || !validTableColors || !validTableHeights || !validTableLayouts || !validEarningsStyles || !validEarningsCells || !validPrintLayout) return res.status(400).json({ error: "Invalid payslip design." });
  const legacyRequest = !Object.prototype.hasOwnProperty.call(req.body, "designId");
  const id = req.body.designId;
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  if (!legacyRequest && ((id !== null && (!Number.isSafeInteger(id) || id < 0)) || (id !== 0 && (!name || name.length > 120)))) return res.status(400).json({ error: "Enter a valid design name." });
  let connection;
  try {
    await ensurePayslipDesignTable();
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [[active]] = await connection.query("SELECT design_id FROM payslip_design_active WHERE id = 1 FOR UPDATE");
    let savedId = id;
    if (legacyRequest || id === 0) {
      await connection.query("INSERT INTO payslip_design_settings (id, design) VALUES (1, ?) ON DUPLICATE KEY UPDATE design = VALUES(design)", [JSON.stringify(design)]);
      savedId = 0;
    } else if (id === null) {
      const [legacy] = await connection.query("SELECT id FROM payslip_design_settings WHERE id = 1");
      const [result] = await connection.query("INSERT INTO payslip_designs (name, design) VALUES (?, ?)", [name, JSON.stringify(design)]);
      savedId = result.insertId;
      if (active.design_id == null && !legacy.length) await connection.query("UPDATE payslip_design_active SET design_id = ? WHERE id = 1", [savedId]);
    } else {
      const [existing] = await connection.query("SELECT id FROM payslip_designs WHERE id = ?", [id]);
      if (!existing.length) { await connection.rollback(); return res.status(404).json({ error: "Payslip design not found." }); }
      await connection.query("UPDATE payslip_designs SET name = ?, design = ? WHERE id = ?", [name, JSON.stringify(design), id]);
    }
    await connection.commit();
    res.json({ message: "Payslip design saved successfully.", id: savedId });
  } catch (err) {
    if (connection) await connection.rollback();
    res.status(500).json({ error: "Could not save payslip design." });
  } finally { if (connection) connection.release(); }
});

async function ensurePayslipDesignTable() {
  await pool.query("CREATE TABLE IF NOT EXISTS payslip_design_settings (id INT PRIMARY KEY, design LONGTEXT NOT NULL)");
  await pool.query("CREATE TABLE IF NOT EXISTS payslip_designs (id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, name VARCHAR(120) NOT NULL, design LONGTEXT NOT NULL)");
  await pool.query("CREATE TABLE IF NOT EXISTS payslip_design_active (id INT PRIMARY KEY, design_id INT NULL)");
  await pool.query("INSERT IGNORE INTO payslip_design_active (id, design_id) VALUES (1, NULL)");
}

router.get("/payslip-design", authMiddleware, async (_req, res) => {
  try {
    await ensurePayslipDesignTable();
    const [rows] = await pool.query("SELECT COALESCE(d.design, legacy.design) AS design FROM payslip_design_active a LEFT JOIN payslip_designs d ON d.id = a.design_id LEFT JOIN payslip_design_settings legacy ON legacy.id = 1 WHERE a.id = 1");
    res.json({ design: rows[0]?.design ? JSON.parse(rows[0].design) : null });
  } catch (err) {
    res.status(500).json({ error: "Could not load payslip design." });
  }
});

router.get("/payslip-designs", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can manage payslip designs." });
  try {
    await ensurePayslipDesignTable();
    const [[active]] = await pool.query("SELECT design_id FROM payslip_design_active WHERE id = 1");
    const [legacy] = await pool.query("SELECT design FROM payslip_design_settings WHERE id = 1");
    const [rows] = await pool.query("SELECT id, name, design FROM payslip_designs ORDER BY id");
    const designs = [
      ...legacy.map(row => ({ id: 0, name: "Original design", design: JSON.parse(row.design), active: active.design_id == null })),
      ...rows.map(row => ({ id: row.id, name: row.name, design: JSON.parse(row.design), active: row.id === active.design_id })),
    ];
    res.json({ designs });
  } catch (err) {
    res.status(500).json({ error: "Could not load payslip designs." });
  }
});

router.post("/payslip-designs/:id/activate", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can manage payslip designs." });
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 0 || !/^\d+$/.test(req.params.id)) return res.status(400).json({ error: "Invalid design." });
  let connection;
  try {
    await ensurePayslipDesignTable();
    connection = await pool.getConnection();
    await connection.beginTransaction();
    await connection.query("SELECT id FROM payslip_design_active WHERE id = 1 FOR UPDATE");
    const [rows] = id === 0
      ? await connection.query("SELECT id FROM payslip_design_settings WHERE id = 1")
      : await connection.query("SELECT id FROM payslip_designs WHERE id = ?", [id]);
    if (!rows.length) { await connection.rollback(); return res.status(404).json({ error: "Payslip design not found." }); }
    await connection.query("UPDATE payslip_design_active SET design_id = ? WHERE id = 1", [id || null]);
    await connection.commit();
    res.json({ message: "Payslip design activated." });
  } catch (err) {
    if (connection) await connection.rollback();
    res.status(500).json({ error: "Could not activate payslip design." });
  } finally { if (connection) connection.release(); }
});

router.post("/payslip-design", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can change payslip design." });
  const design = req.body?.design;
  const types = new Set(["text", "line", "signature", "companyName", "companyAddress", "logo", "employeeId", "employeeName", "designation", "period", "basicSalary", "allowances", "deductions", "totalAllowances", "totalDeductions", "grossSalary", "tax", "netPay", "workedDays", "otDays", "epfEmployer", "etfEmployer", "table", "earningsTable"]);
  const tableFields = new Set(["text", "signature", "companyName", "companyAddress", "period", "employeeId", "employeeName", "designation", "department", "paymentMethod", "epfNumber", "absentDays", "workedDays", "otDays", "basicSalary", "totalAllowances", "grossSalary", "totalDeductions", "tax", "netPay", "epfEmployer", "etfEmployer"]);
  const validTables = Array.isArray(design?.items) && design.items.every(item => {
    if (item?.type !== "table") return true;
    const table = item.table;
    return table && Number.isInteger(table.rows) && table.rows >= 1 && table.rows <= 12 && Number.isInteger(table.columns) && table.columns >= 1 && table.columns <= 6 &&
      /^#[0-9a-f]{6}$/i.test(table.borderColor) && /^#[0-9a-f]{6}$/i.test(table.headerColor) &&
      (table.columnWidths === undefined || (Array.isArray(table.columnWidths) && table.columnWidths.length === table.columns && table.columnWidths.every(n => typeof n === "number" && Number.isFinite(n) && n >= 1 && n <= 100) && Math.abs(table.columnWidths.reduce((sum, n) => sum + n, 0) - 100) < 0.01)) &&
      (table.rowHeights === undefined || (Array.isArray(table.rowHeights) && table.rowHeights.length === table.rows && table.rowHeights.every(n => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 300))) &&
      Array.isArray(table.cells) && table.cells.length <= 72 &&
      table.cells.every(cell => cell && Number.isInteger(cell.row) && cell.row >= 0 && cell.row < table.rows && Number.isInteger(cell.col) && cell.col >= 0 && cell.col < table.columns &&
        Number.isInteger(cell.span) && cell.span >= 1 && cell.col + cell.span <= table.columns && (cell.rowSpan === undefined || (Number.isInteger(cell.rowSpan) && cell.rowSpan >= 1 && cell.row + cell.rowSpan <= table.rows)) && tableFields.has(cell.field) &&
        typeof cell.text === "string" && cell.text.length <= 200 && (cell.height === undefined || (typeof cell.height === "number" && Number.isFinite(cell.height) && cell.height >= 0 && cell.height <= 300)) && (cell.bold === undefined || typeof cell.bold === "boolean") &&
        (cell.header === undefined || typeof cell.header === "boolean") && (cell.align === undefined || ["left", "center", "right"].includes(cell.align))) &&
      new Set(table.cells.map(cell => `${cell.row}:${cell.col}`)).size === table.cells.length;
  });
  const validCustomSize = design?.paper !== "custom" || [design.paperWidth, design.paperHeight].every(value => typeof value === "number" && Number.isFinite(value) && value >= 30 && value <= 1000);
  const printLayout = design?.printLayout;
  const validPrintLayout = printLayout === undefined || (printLayout && typeof printLayout === "object" && !Array.isArray(printLayout) &&
    ["A4", "A5", "custom"].includes(printLayout.paper) && ["portrait", "landscape"].includes(printLayout.orientation) &&
    [printLayout.width, printLayout.height].every(value => typeof value === "number" && Number.isFinite(value) && value >= 30 && value <= 1000) &&
    [printLayout.columns, printLayout.rows].every(value => Number.isInteger(value) && value >= 1 && value <= 4) &&
    [printLayout.margin, printLayout.gap].every(value => value === undefined || (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 30)));
  const validGaps = Array.isArray(design?.items) && design.items.every(item => item && (item.gapBefore === undefined || (typeof item.gapBefore === "number" && Number.isFinite(item.gapBefore) && item.gapBefore >= 0 && item.gapBefore <= 100)) && (item.flowHeight === undefined || (typeof item.flowHeight === "number" && Number.isFinite(item.flowHeight) && item.flowHeight >= 0 && item.flowHeight <= 100)));
  const validLineStyles = Array.isArray(design?.items) && design.items.every(item => item && (item.lineStyle === undefined || (item.type === "line" && ["solid", "dotted", "double"].includes(item.lineStyle))));
  const validOpacity = Array.isArray(design?.items) && design.items.every(item => item && (item.opacity === undefined || (typeof item.opacity === "number" && Number.isFinite(item.opacity) && item.opacity >= 0 && item.opacity <= 100)));
  const validTableColors = Array.isArray(design?.items) && design.items.every(item => item && ["borderColor", "headerColor"].every(key => item[key] === undefined || (item.type === "earningsTable" && typeof item[key] === "string" && /^#[0-9a-f]{6}$/i.test(item[key]))));
  const validTableLayouts = Array.isArray(design?.items) && design.items.every(item => item && (item.tableLayout === undefined || (item.type === "earningsTable" && ["sideBySide", "vertical"].includes(item.tableLayout))));
  const validEarningsStyles = Array.isArray(design?.items) && design.items.every(item => {
    if (item?.earningsStyle === undefined) return true;
    const style = item.earningsStyle;
    if (item.type !== "earningsTable" || !style || typeof style !== "object" || Array.isArray(style)) return false;
    const numeric = { labelWidth: [20, 80], headerHeight: [0, 200], entryHeight: [0, 200], totalHeight: [0, 200] };
    const alignments = ["headerAlign", "labelAlign", "amountAlign"];
    const booleans = ["headerBold", "entryBold", "totalBold"];
    return Object.keys(style).every(key => Object.prototype.hasOwnProperty.call(numeric, key) || alignments.includes(key) || booleans.includes(key)) &&
      Object.entries(numeric).every(([key, [min, max]]) => style[key] === undefined || (typeof style[key] === "number" && Number.isFinite(style[key]) && style[key] >= min && style[key] <= max)) &&
      alignments.every(key => style[key] === undefined || ["left", "center", "right"].includes(style[key])) &&
      booleans.every(key => style[key] === undefined || typeof style[key] === "boolean");
  });
  const validEarningsCells = Array.isArray(design?.items) && design.items.every(item => {
    if (item?.earningsCells === undefined) return true;
    const cells = item.earningsCells;
    if (item.type !== "earningsTable" || !cells || typeof cells !== "object" || Array.isArray(cells) || Object.keys(cells).length > 300) return false;
    const staticKeys = new Set(["earningsHeading", "deductionsHeading", "earningsDescriptionHeading", "deductionsDescriptionHeading", "earningsAmountHeading", "deductionsAmountHeading", "earningsTotalLabel", "earningsTotalAmount", "deductionsTotalLabel", "deductionsTotalAmount", "netLabel", "netAmount"]);
    const textKeys = new Set(["earningsHeading", "deductionsHeading", "earningsDescriptionHeading", "deductionsDescriptionHeading", "earningsAmountHeading", "deductionsAmountHeading", "earningsTotalLabel", "deductionsTotalLabel", "netLabel"]);
    return Object.entries(cells).every(([key, cell]) =>
      (staticKeys.has(key) || /^(earnings|deductions):\d{1,3}:(label|amount)$/.test(key)) &&
      cell && typeof cell === "object" && !Array.isArray(cell) &&
      Object.keys(cell).every(field => ["text", "height", "align", "bold", "backgroundColor"].includes(field)) &&
      (cell.text === undefined || (textKeys.has(key) && typeof cell.text === "string" && cell.text.length <= 120)) &&
      (cell.height === undefined || (typeof cell.height === "number" && Number.isFinite(cell.height) && cell.height >= 0 && cell.height <= 200)) &&
      (cell.align === undefined || ["left", "center", "right"].includes(cell.align)) &&
      (cell.bold === undefined || typeof cell.bold === "boolean") &&
      (cell.backgroundColor === undefined || (typeof cell.backgroundColor === "string" && /^#[0-9a-f]{6}$/i.test(cell.backgroundColor)))
    );
  });
  const validTableHeights = Array.isArray(design?.items) && design.items.every(item => item && (item.tableHeightEnabled === undefined || (item.type === "table" && typeof item.tableHeightEnabled === "boolean")));
  const valid = design && ["A4", "A5", "custom"].includes(design.paper) && validCustomSize && ["portrait", "landscape"].includes(design.orientation) && Array.isArray(design.items) && design.items.length > 0 && design.items.length <= 100 && design.items.every(item => item && types.has(item.type) && typeof item.id === "string" && item.id.length <= 80 && typeof item.text === "string" && item.text.length <= 500 && [item.x, item.y, item.width, item.height].every(n => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100) && item.width >= 5 && item.height >= 2 && item.x + item.width <= 100.001 && item.y + item.height <= 100.001 && typeof item.fontSize === "number" && item.fontSize >= 6 && item.fontSize <= 36 && ["left", "center", "right"].includes(item.align) && typeof item.bold === "boolean" && typeof item.border === "boolean");
  if (!valid || !validGaps || !validLineStyles || !validOpacity || !validTables || !validTableColors || !validTableHeights || !validTableLayouts || !validEarningsStyles || !validEarningsCells || !validPrintLayout) return res.status(400).json({ error: "Invalid payslip design." });
  const legacyRequest = !Object.prototype.hasOwnProperty.call(req.body, "designId");
  const id = req.body.designId;
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  if (!legacyRequest && ((id !== null && (!Number.isSafeInteger(id) || id < 0)) || (id !== 0 && (!name || name.length > 120)))) return res.status(400).json({ error: "Enter a valid design name." });
  let connection;
  try {
    await ensurePayslipDesignTable();
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [[active]] = await connection.query("SELECT design_id FROM payslip_design_active WHERE id = 1 FOR UPDATE");
    let savedId = id;
    if (legacyRequest || id === 0) {
      await connection.query("INSERT INTO payslip_design_settings (id, design) VALUES (1, ?) ON DUPLICATE KEY UPDATE design = VALUES(design)", [JSON.stringify(design)]);
      savedId = 0;
    } else if (id === null) {
      const [legacy] = await connection.query("SELECT id FROM payslip_design_settings WHERE id = 1");
      const [result] = await connection.query("INSERT INTO payslip_designs (name, design) VALUES (?, ?)", [name, JSON.stringify(design)]);
      savedId = result.insertId;
      if (active.design_id == null && !legacy.length) await connection.query("UPDATE payslip_design_active SET design_id = ? WHERE id = 1", [savedId]);
    } else {
      const [existing] = await connection.query("SELECT id FROM payslip_designs WHERE id = ?", [id]);
      if (!existing.length) { await connection.rollback(); return res.status(404).json({ error: "Payslip design not found." }); }
      await connection.query("UPDATE payslip_designs SET name = ?, design = ? WHERE id = ?", [name, JSON.stringify(design), id]);
    }
    await connection.commit();
    res.json({ message: "Payslip design saved successfully.", id: savedId });
  } catch (err) {
    if (connection) await connection.rollback();
    res.status(500).json({ error: "Could not save payslip design." });
  } finally { if (connection) connection.release(); }
});

router.get("/tax-settings", authMiddleware, async (req, res) => {
  try {
    res.json({ data: await loadTaxSlabs() });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post("/tax-settings", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can manage tax settings." });
  let slabs;
  try { slabs = normalizeTaxSlabs(req.body.slabs); } catch (err) { return res.status(400).json({ error: err.message }); }
  try {
    await pool.query("CREATE TABLE IF NOT EXISTS tax_settings (id INT PRIMARY KEY, slabs TEXT NOT NULL)");
    await pool.query("INSERT INTO tax_settings (id, slabs) VALUES (1, ?) ON DUPLICATE KEY UPDATE slabs = VALUES(slabs)", [JSON.stringify(slabs)]);
    res.json({ message: "Tax settings saved." });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

function normalizeGracePeriod(value, fallback = 15) {
  if (value === undefined || value === null || value === "") return fallback;
  const minutes = Number(value);
  return Number.isInteger(minutes) && minutes >= 0 && minutes <= 1440 ? minutes : null;
}

function normalizeBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === "") return fallback ? 1 : 0;
  return value === true || value === 1 || value === "1" || value === "true" ? 1 : 0;
}

async function ensureDateFormatSchema() {
  const [columns] = await pool.query("SHOW COLUMNS FROM company_settings LIKE 'date_format'");
  if (!columns.length) {
    await pool.query("ALTER TABLE company_settings ADD COLUMN date_format VARCHAR(20) NOT NULL DEFAULT 'YYYY-MM-DD'");
  }
}

async function ensurePermissionManagementModeSchema() {
  const [columns] = await pool.query("SHOW COLUMNS FROM company_settings LIKE 'permission_management_mode'");
  if (!columns.length) {
    await pool.query("ALTER TABLE company_settings ADD COLUMN permission_management_mode VARCHAR(20) NOT NULL DEFAULT 'role'");
  }
}

router.get('/absent-period/:month/:year', authMiddleware, async (req, res) => {
  try {
    const month = Number(req.params.month), year = Number(req.params.year);
    if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 1900 || year > 9999) return res.status(400).json({ error: 'Invalid month or year' });
    await ensureAbsentCycleSchema();
    const [[settings]] = await pool.query('SELECT absent_cycle_end_day, salary_start_day, salary_end_day FROM company_settings WHERE id = 1');
    if (!settings) return res.status(404).json({ error: 'Company settings not found' });
    const range = absentCycle(month, year, settings.absent_cycle_end_day);
    if (!range) {
      const { calculateSalaryPeriodDates } = require('../utils/salaryCycleHelper');
      const period = calculateSalaryPeriodDates(month, year, settings.salary_start_day || 1, settings.salary_end_day || 31);
      return res.json({ data: { period_start: period.startDateStr, period_end: period.endDateStr } });
    }
    res.json({ data: { period_start: range.startDate, period_end: range.endDate } });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/", authMiddleware, async (req, res) => {
  try {
    await ensureAbsentCycleSchema();
    await ensureAutoBackupSchema();
    await ensureDateFormatSchema();
    await ensurePermissionManagementModeSchema();
    await ensureOvertimeGracePeriodColumn();
    await ensureMultipleFingerprintPunchesColumn();
    const [results] = await pool.query("SELECT * FROM company_settings WHERE id = 1");
    if (results.length === 0) return res.json({ data: {} });

    const company = results[0];

    if (company.logo) company.logo = await getSignedUrlForKey(company.logo.replace(`https://${process.env.AWS_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/`, ""));
    if (company.favicon) company.favicon = await getSignedUrlForKey(company.favicon.replace(`https://${process.env.AWS_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/`, ""));

    res.json({ data: company });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Automatic backups are intentionally configured separately from the broad
// company-profile form, so the server can strictly protect this setting.
router.post("/automatic-backup", authMiddleware, async (req, res) => {
  try {
    const isSuperAdmin = String(req.user.role || "").toLowerCase() === "superadmin";
    const permissions = req.user.permissions || [];
    const canUpdateSettings = isSuperAdmin || [
      "system_setting.create",
      "system_setting.edit",
      "system_setting.delete",
      "system_setting.manage",
    ].some((permission) => permissions.includes(permission));
    if (!canUpdateSettings) {
      return res.status(403).json({ error: "Company Settings create, edit, or delete permission is required." });
    }
    await ensureAutoBackupSchema();
    const enabled = req.body?.automatic_backup_enabled ? 1 : 0;
    const days = Number(req.body?.backup_every_days);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      return res.status(400).json({ error: "Backup Every (Days) must be a whole number from 1 to 365." });
    }
    const [[existing]] = await pool.query("SELECT automatic_backup_enabled, backup_every_days FROM company_settings WHERE id = 1");
    if (!existing) return res.status(404).json({ error: "Company settings not found." });
    const resetSchedule = enabled && (!Number(existing.automatic_backup_enabled) || Number(existing.backup_every_days) !== days);
    await pool.query(
      `UPDATE company_settings SET automatic_backup_enabled = ?, backup_every_days = ?,
       automatic_backup_last_run_at = CASE WHEN ? THEN NOW() WHEN ? = 0 THEN NULL ELSE automatic_backup_last_run_at END WHERE id = 1`,
      [enabled, days, resetSchedule ? 1 : 0, enabled],
    );
    res.json({ message: "Automatic backup settings saved successfully." });
  } catch (err) {
    console.error("Automatic backup settings error:", err.message);
    res.status(500).json({ error: "Could not save automatic backup settings." });
  }
});


router.post(
  "/save",
  authMiddleware,
  uploadToS3.fields([
    { name: "logo", maxCount: 1 },
    { name: "favicon", maxCount: 1 },
  ]),
  async (req, res) => {
    const {
      name,
      page_title,
      address,
      city,
      state,
      post_code,
      country,
      telephone,
      email,
      weekday_start,
      weekday_end,
      saturday_start,
      saturday_end,
      weekday_absent_amount,
      saturday_absent_amount,
      late_calculation_type,
      early_out_calculation_type,
      early_in_calculation_type,
      is_saturday_workday,
      saturday_work_type,
      is_sunday_workday,
      sunday_start,
      sunday_end,
      salary_start_day,
      salary_end_day,
      absent_cycle_end_day,
      payment_date,
      grace_period,
      shift_grace_counts_from_scheduled_time,
      overtime_grace_period,
      overtime_grace_counts_from_scheduled_time,
      probation_months,
      nopay_calculation_type,
      is_tax,
      max_employees,
      loan_deduction_type,
      loan_deduction_mode,
      renewal_date,
      date_format,
    } = req.body;

    const logo = req.files?.logo?.[0]?.location || null;
    const favicon = req.files?.favicon?.[0]?.location || null;

    // Normalize to only "auto" or "manual" — anything else falls back to "manual"
    const normalizedLoanDeductionType =
      String(loan_deduction_type).toLowerCase() === "auto" ? "auto" : "manual";

    const userId = req.user.id;
    const requestedDateFormat = DATE_FORMATS.has(date_format) ? date_format : null;

    // Server-side guard — max_employees & renewal_date are superadmin-only fields.
    // The frontend already hides these from non-superadmins, but we don't trust the client:
    // a non-superadmin hitting this endpoint directly should not be able to change them.
    // Adjust `req.user.role` below to whatever field your authMiddleware actually sets
    // (e.g. req.user.role, req.user.userRole, req.user.type ...).
    const isSuperAdmin = String(req.user.role || "").toLowerCase() === "superadmin";
    const resolvedLoanDeductionMode = loan_deduction_mode === "auto" ? "auto" : "manual";

    try {
      await ensureAbsentCycleSchema();
      await ensureDateFormatSchema();
      await ensureOvertimeGracePeriodColumn();
      await ensureMultipleFingerprintPunchesColumn();
      const [existing] = await pool.query("SELECT * FROM company_settings WHERE id = 1");
      const absentCutoff = absent_cycle_end_day === undefined ? (existing[0]?.absent_cycle_end_day ?? null) : (absent_cycle_end_day === '' ? null : Number(absent_cycle_end_day));
      if (absentCutoff !== null && (!Number.isInteger(absentCutoff) || absentCutoff < 1 || absentCutoff > 31)) return res.status(400).json({ error: 'Absent cycle end day must be between 1 and 31.' });
      const resolvedDateFormat = requestedDateFormat || existing[0]?.date_format || "YYYY-MM-DD";

      // Resolve the two superadmin-only fields: keep existing DB value unless the
      // requester is a superadmin, in which case use whatever they sent (including clearing it).
      const existingMaxEmployees = existing[0]?.max_employees ?? null;
      const existingRenewalDate = existing[0]?.renewal_date ?? null;
      const resolvedGracePeriod = normalizeGracePeriod(grace_period, existing[0]?.grace_period ?? 15);
      const resolvedOvertimeGracePeriod = normalizeGracePeriod(overtime_grace_period, existing[0]?.overtime_grace_period ?? 0);
      const resolvedShiftGraceMode = normalizeBoolean(
        shift_grace_counts_from_scheduled_time,
        Boolean(Number(existing[0]?.shift_grace_counts_from_scheduled_time)),
      );
      const resolvedOvertimeGraceMode = normalizeBoolean(
        overtime_grace_counts_from_scheduled_time,
        Boolean(Number(existing[0]?.overtime_grace_counts_from_scheduled_time)),
      );
      const resolvedMultipleFingerprintPunches = normalizeBoolean(
        undefined,
        existing[0]?.allow_multiple_fingerprint_punches === undefined
          ? false
          : Boolean(Number(existing[0].allow_multiple_fingerprint_punches)),
      );

      if (resolvedGracePeriod === null || resolvedOvertimeGracePeriod === null) {
        return res.status(400).json({ error: "Shift and overtime grace periods must be whole numbers from 0 to 1440 minutes." });
      }

      const resolvedMaxEmployees = isSuperAdmin
        ? (max_employees != null && max_employees !== "" ? parseInt(max_employees) || null : null)
        : existingMaxEmployees;

      const resolvedRenewalDate = isSuperAdmin
        ? (renewal_date ? renewal_date : null)
        : existingRenewalDate;

      if (existing.length === 0) {
        await pool.query(
          `INSERT INTO company_settings
           (id, name, page_title, address, city, state, post_code, country, telephone, email,
            weekday_start, weekday_end, saturday_start, saturday_end,
            weekday_absent_amount, saturday_absent_amount,
            late_calculation_type,early_out_calculation_type,early_in_calculation_type,
            logo, favicon, created_by, updated_by, is_saturday_workday, saturday_work_type,
            is_sunday_workday, sunday_start, sunday_end, salary_start_day, salary_end_day,
            payment_date, grace_period, shift_grace_counts_from_scheduled_time, overtime_grace_period, overtime_grace_counts_from_scheduled_time, allow_multiple_fingerprint_punches, probation_months, nopay_calculation_type, is_tax,
            max_employees, loan_deduction_type, loan_deduction_mode, renewal_date, date_format, absent_cycle_end_day)
           VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            name,
            page_title,
            address,
            city,
            state,
            post_code,
            country,
            telephone,
            email,
            weekday_start,
            weekday_end,
            saturday_start,
            saturday_end,
            weekday_absent_amount || 0,
            saturday_absent_amount || 0,
            late_calculation_type || 'tier',
            early_out_calculation_type || 'tier',
            early_in_calculation_type || 'tier',
            logo,
            favicon,
            userId,
            userId,
            is_saturday_workday || false,
            saturday_work_type || 'half_day',
            is_sunday_workday || false,
            sunday_start || '00:00:00',
            sunday_end || '00:00:00',
            salary_start_day,
            salary_end_day,
            payment_date,
            resolvedGracePeriod,
            resolvedShiftGraceMode,
            resolvedOvertimeGracePeriod,
            resolvedOvertimeGraceMode,
            resolvedMultipleFingerprintPunches,
            probation_months || 6,
            nopay_calculation_type || 'basic_ratio',
            is_tax || 0,
            resolvedMaxEmployees,
            normalizedLoanDeductionType,
            resolvedLoanDeductionMode,
            resolvedRenewalDate,
            resolvedDateFormat,
            absentCutoff,
          ]
        );
      } else {
        const updatedLogo = logo || existing[0].logo;
        const updatedFavicon = favicon || existing[0].favicon;

        await pool.query(
          `UPDATE company_settings SET
            name=?, page_title=?, address=?, city=?, state=?, post_code=?, country=?, telephone=?, email=?,
            weekday_start=?, weekday_end=?, saturday_start=?, saturday_end=?,
            weekday_absent_amount=?, saturday_absent_amount=?,
            late_calculation_type=?,
            early_out_calculation_type=?,
            early_in_calculation_type=?,
            logo=?, favicon=?, updated_by=?,
            is_saturday_workday=?,
            saturday_work_type=?,
            is_sunday_workday=?,
            sunday_start=?,
            sunday_end=?,
            salary_start_day=?,
            salary_end_day=?,
            payment_date=?,
            grace_period=?,
            shift_grace_counts_from_scheduled_time=?,
            overtime_grace_period=?,
            overtime_grace_counts_from_scheduled_time=?,
            allow_multiple_fingerprint_punches=?,
            probation_months=?,
            nopay_calculation_type=?,
            is_tax=?,
            loan_deduction_mode=?,
            max_employees=?,
            loan_deduction_type=?,
            renewal_date=?,
            date_format=?, absent_cycle_end_day=?

           WHERE id = 1`,
          [
            name,
            page_title,
            address,
            city,
            state,
            post_code,
            country,
            telephone,
            email,
            weekday_start,
            weekday_end,
            saturday_start,
            saturday_end,
            weekday_absent_amount || 0,
            saturday_absent_amount || 0,
            late_calculation_type || 'tier',
            early_out_calculation_type || 'tier',
            early_in_calculation_type || 'tier',
            updatedLogo,
            updatedFavicon,
            userId,
            is_saturday_workday || false,
            saturday_work_type || 'half_day',
            is_sunday_workday || false,
            sunday_start || '00:00:00',
            sunday_end || '00:00:00',
            salary_start_day,
            salary_end_day,
            payment_date,
            resolvedGracePeriod,
            resolvedShiftGraceMode,
            resolvedOvertimeGracePeriod,
            resolvedOvertimeGraceMode,
            resolvedMultipleFingerprintPunches,
            probation_months || 6,
            nopay_calculation_type || 'basic_ratio',
            is_tax || 0,
            resolvedLoanDeductionMode,
            resolvedMaxEmployees,
            normalizedLoanDeductionType,
            resolvedRenewalDate,
            resolvedDateFormat,
            absentCutoff,
          ]
        );
      }

      res.json({ message: "Company settings saved successfully." });
    } catch (err) {
      console.error("DB Error:", err);
      res.status(500).json({ error: err.message });
    }
  }
);

router.post("/fingerprint-punch-mode", authMiddleware, async (req, res) => {
  if (String(req.user.role || "").toLowerCase() !== "superadmin") return res.status(403).json({ error: "Only superadmin can update fingerprint punch settings." });
  if (typeof req.body?.allow_multiple_fingerprint_punches !== "boolean") return res.status(400).json({ error: "Fingerprint punch setting must be a boolean." });
  try {
    await ensureMultipleFingerprintPunchesColumn();
    const [result] = await pool.query("UPDATE company_settings SET allow_multiple_fingerprint_punches = ? WHERE id = 1", [req.body.allow_multiple_fingerprint_punches ? 1 : 0]);
    if (!result.affectedRows) return res.status(404).json({ error: "Company settings not found." });
    res.json({ message: "Fingerprint punch setting saved." });
  } catch (err) {
    res.status(500).json({ error: "Could not save fingerprint punch setting." });
  }
});

// POST /company/save-license — updates the license start/end dates and
// logs the change into license_history so past renewals can be reviewed later.
// Superadmin only. Kept separate from the main /company/save route so the
// License Period card on the frontend can have its own dedicated Save button.
router.post("/save-license", authMiddleware, async (req, res) => {
  try {
    const isSuperAdmin = String(req.user.role || "").toLowerCase() === "superadmin";
    if (!isSuperAdmin) {
      return res.status(403).json({ error: "Only superadmin can update the license period." });
    }

    const { license_start_date, license_end_date } = req.body;
    const userId = req.user.id;

    await pool.query(
      `UPDATE company_settings
       SET license_start_date = ?, license_end_date = ?
       WHERE id = 1`,
      [license_start_date || null, license_end_date || null]
    );

    // Record this change in the history table so it can be looked up later.
    await pool.query(
      `INSERT INTO license_history (license_start_date, license_end_date, changed_by)
       VALUES (?, ?, ?)`,
      [license_start_date || null, license_end_date || null, userId]
    );

    res.json({ message: "License period saved successfully." });
  } catch (err) {
    console.error("POST /company/save-license error:", err);
    res.status(500).json({ error: err.message });
  }
});

// POST /company/employee-count-limit — updates the licensed employee capacity.
// This is deliberately separate from the general company settings form.
router.post("/employee-count-limit", authMiddleware, async (req, res) => {
  try {
    if (String(req.user.role || "").toLowerCase() !== "superadmin") {
      return res.status(403).json({ error: "Only superadmin can update the employee license limit." });
    }

    const rawLimit = req.body?.max_employees;
    if (rawLimit !== "" && rawLimit != null && (!Number.isInteger(Number(rawLimit)) || Number(rawLimit) < 0)) {
      return res.status(400).json({ error: "Employee limit must be a whole number of zero or more." });
    }

    const limit = rawLimit === "" || rawLimit == null || Number(rawLimit) === 0 ? null : Number(rawLimit);
    await pool.query("UPDATE company_settings SET max_employees = ? WHERE id = 1", [limit]);
    res.json({ message: "Employee license limit saved successfully.", max_employees: limit });
  } catch (err) {
    console.error("POST /company/employee-count-limit error:", err);
    res.status(500).json({ error: "Could not save employee license limit." });
  }
});

// POST /company/permission-management-mode — chooses how permissions should
// be administered. This organization-level setting is superadmin-only.
router.post("/permission-management-mode", authMiddleware, async (req, res) => {
  try {
    if (String(req.user.role || "").toLowerCase() !== "superadmin") {
      return res.status(403).json({ error: "Only superadmin can update permission management mode." });
    }
    const mode = req.body?.permission_management_mode;
    if (!['user', 'role'].includes(mode)) {
      return res.status(400).json({ error: "Permission management mode must be 'user' or 'role'." });
    }
    await ensurePermissionManagementModeSchema();
    await pool.query("UPDATE company_settings SET permission_management_mode = ? WHERE id = 1", [mode]);
    res.json({ message: "Permission management mode saved successfully.", permission_management_mode: mode });
  } catch (err) {
    console.error("POST /company/permission-management-mode error:", err);
    res.status(500).json({ error: "Could not save permission management mode." });
  }
});

// GET /company/license-history — returns past license renewals, newest first.
// Superadmin only.
router.get("/license-history", authMiddleware, async (req, res) => {
  try {
    const isSuperAdmin = String(req.user.role || "").toLowerCase() === "superadmin";
    if (!isSuperAdmin) {
      return res.status(403).json({ error: "Only superadmin can view license history." });
    }

    const [rows] = await pool.query(
      `SELECT lh.id, lh.license_start_date, lh.license_end_date, lh.changed_at,
              u.name AS changed_by_name
       FROM license_history lh
       LEFT JOIN users u ON u.id = lh.changed_by
       ORDER BY lh.changed_at DESC
       LIMIT 100`
    );

    res.json({ data: rows });
  } catch (err) {
    console.error("GET /company/license-history error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.get("/salary-period/:month/:year", authMiddleware, async (req, res) => {
  try {
    const { month, year } = req.params;
    const [results] = await pool.query(
      "SELECT salary_start_day, salary_end_day FROM company_settings WHERE id = 1"
    );

    if (results.length === 0) {
      return res.status(404).json({ error: "Company settings not found" });
    }

    const { salary_start_day, salary_end_day } = results[0];
    const { calculateSalaryPeriodDates } = require("../utils/salaryCycleHelper");

    const periodDates = calculateSalaryPeriodDates(month, year, salary_start_day, salary_end_day);

    res.json({
      data: {
        month: parseInt(month),
        year: parseInt(year),
        salary_start_day,
        salary_end_day,
        period_start: periodDates.startDateStr,
        period_end: periodDates.endDateStr,
        display_text: `Period: ${periodDates.startDateStr} to ${periodDates.endDateStr}`,
      },
    });
  } catch (err) {
    console.error("Error fetching salary period:", err);
    res.status(500).json({ error: err.message });
  }
});

router.get("/salary-period-current", authMiddleware, async (req, res) => {
  try {
    const [results] = await pool.query(
      "SELECT salary_start_day, salary_end_day FROM company_settings WHERE id = 1"
    );

    if (results.length === 0) {
      return res.status(404).json({ error: "Company settings not found" });
    }

    const { salary_start_day, salary_end_day } = results[0];
    const { getCurrentSalaryPeriod } = require("../utils/salaryCycleHelper");

    const periodDates = getCurrentSalaryPeriod(salary_start_day, salary_end_day);

    res.json({
      data: {
        salary_start_day,
        salary_end_day,
        month: periodDates.month,
        year: periodDates.year,
        period_start: periodDates.startDateStr,
        period_end: periodDates.endDateStr,
        display_text: `Current Period: ${periodDates.startDateStr} to ${periodDates.endDateStr}`,
      },
    });
  } catch (err) {
    console.error("Error fetching current salary period:", err);
    res.status(500).json({ error: err.message });
  }
});

// GET /company/employee-count-limit — returns current employee count vs limit
// Accessible by any authenticated user (used by employee list page)
router.get("/employee-count-limit", authMiddleware, async (req, res) => {
  try {
    const [[settings]] = await pool.query(
      "SELECT max_employees FROM company_settings WHERE id = 1"
    );
    const [[countRow]] = await pool.query(
      "SELECT COUNT(*) AS total FROM employees"
    );
    const limit = settings?.max_employees ?? null;
    const current = countRow?.total ?? 0;
    res.json({
      current,
      limit,
      limitSet: limit !== null && limit > 0,
      limitReached: limit !== null && limit > 0 && current >= limit
    });
  } catch (err) {
    console.error("GET /company/employee-count-limit error:", err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
