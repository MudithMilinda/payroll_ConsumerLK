const express = require("express");
const pool = require("../config/db");
const auth = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const { appendEmployeeBranchScope } = require("../utils/branchFeatureScope");
const { normalizeWhatsAppNumber } = require("../utils/whatsappPhone");
const whatsapp = require("../services/whatsappConnection");
const { getSalaryRecords, getCompanySettings } = require("./salaryRoutes");
const { renderPayslip } = require("../services/generated/payslipRenderer");
const fs = require("fs");
const path = require("path");
const router = express.Router();

async function callHandler(handler, req) {
  let status = 200;
  let data;
  await handler(req, { status(code) { status = code; return this; }, json(value) { data = value; return this; } });
  if (status >= 400) throw new Error(data?.error || "Could not load payslip data.");
  return data;
}

router.get("/whatsapp-payslips/setting", auth, requirePermission("salary_sheet", "view"), async (req, res) => {
  try { res.json({ enabled: await whatsapp.getWhatsAppEnabled(pool) }); }
  catch { res.status(500).json({ error: "Could not load WhatsApp setting." }); }
});

router.post("/whatsapp-payslips/send", auth, requirePermission("salary_sheet", "view"), async (req, res) => {
  const { salaryIds } = req.body || {};
  if (!Array.isArray(salaryIds) || !salaryIds.length || salaryIds.length > 500 || salaryIds.some(id => !Number.isSafeInteger(Number(id)) || Number(id) <= 0)) return res.status(400).json({ error: "Select valid salary records." });
  const ids = [...new Set(salaryIds.map(Number))];
  try {
    if (!await whatsapp.getWhatsAppEnabled(pool)) return res.status(403).json({ error: "WhatsApp is disabled in System Settings." });
    if (whatsapp.getWhatsAppStatus().status !== "connected") return res.status(409).json({ error: "Connect WhatsApp in Company Settings first." });
    const scoped = appendEmployeeBranchScope(req, "salary_sheet", `SELECT ms.id, ms.month, ms.year, e.employeeId AS employeeCode, e.firstName, e.lastName, e.whatsapp_number FROM monthly_salaries ms JOIN employees e ON e.id = ms.employee_id WHERE ms.id IN (?)`, [ids]);
    const [rows] = await pool.query(scoped.query, scoped.params);
    if (rows.length !== ids.length) return res.status(403).json({ error: "Some selected salary records are unavailable or outside your branch access." });
    const company = await callHandler(getCompanySettings, req);
    await pool.query("CREATE TABLE IF NOT EXISTS payslip_design_settings (id INT PRIMARY KEY, design LONGTEXT NOT NULL)");
    await pool.query("CREATE TABLE IF NOT EXISTS payslip_designs (id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, name VARCHAR(120) NOT NULL, design LONGTEXT NOT NULL)");
    await pool.query("CREATE TABLE IF NOT EXISTS payslip_design_active (id INT PRIMARY KEY, design_id INT NULL)");
    await pool.query("INSERT IGNORE INTO payslip_design_active (id, design_id) VALUES (1, NULL)");
    const [[designRow]] = await pool.query("SELECT COALESCE(d.design, legacy.design) AS design FROM payslip_design_active a LEFT JOIN payslip_designs d ON d.id = a.design_id LEFT JOIN payslip_design_settings legacy ON legacy.id = 1 WHERE a.id = 1");
    const design = designRow?.design ? JSON.parse(designRow.design) : null;
    const periods = [...new Set(rows.map(row => `${row.year}-${row.month}`))];
    const salaryRecords = (await Promise.all(periods.map(period => {
      const [year, month] = period.split("-");
      return callHandler(getSalaryRecords, { ...req, query: { month, year } });
    }))).flat();
    const recordsById = new Map(salaryRecords.map(record => [Number(record.id), record]));
    if (rows.some(row => !recordsById.has(Number(row.id)))) return res.status(409).json({ error: "Some selected payslips have changed. Refresh the page and select them again." });
    let css = "";
    if (!design) {
      const cssDir = path.join(__dirname, "../../Frontend/build/static/css");
      const cssFile = fs.readdirSync(cssDir).find(file => /^main\..*\.css$/.test(file));
      if (!cssFile) throw new Error("Payslip styles are unavailable. Build the frontend first.");
      css = fs.readFileSync(path.join(cssDir, cssFile), "utf8");
    }
    const results = [];
    for (const row of rows) {
      const name = `${row.firstName || ""} ${row.lastName || ""}`.trim();
      const result = { salaryId: row.id, employeeCode: row.employeeCode, name, status: "failed" };
      const number = normalizeWhatsAppNumber(row.whatsapp_number);
      if (!number) { result.reason = "Missing or invalid WhatsApp number."; results.push(result); continue; }
      try {
        const { markup, dimensions } = renderPayslip(recordsById.get(Number(row.id)), company, design);
        const html = `<!doctype html><html><head><meta charset="utf-8"><style>${css}\nhtml,body{margin:0;padding:0;background:white;-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${markup}</body></html>`;
        await whatsapp.sendPayslip(number, html, `Payslip_${row.id}.pdf`, { design, width: dimensions[0], height: dimensions[1] }); result.status = "sent";
      }
      catch (error) { console.error("WhatsApp payslip send failed:", error.message); result.reason = error.message || "Send failed."; }
      results.push(result);
    }
    res.json({ results });
  } catch (error) { console.error("WhatsApp payslip error:", error.message); res.status(500).json({ error: "Could not process WhatsApp payslips." }); }
});

module.exports = router;
