const express = require("express");
const pool = require("../config/db");
const auth = require("../middleware/authMiddleware");
const { appendEmployeeBranchScope } = require("../utils/branchFeatureScope");
const router = express.Router();

const categories = [
  { key: "leave", label: "Leave requests", path: "/attendance/leave", table: "leaves", alias: "r", where: "LOWER(r.status) = 'pending'" },
  { key: "loan", label: "Loan requests", path: "/payroll/loan", table: "loans", alias: "r", where: "LOWER(r.status) = 'pending'" },
  { key: "overtime", label: "Overtime records", path: "/payroll/overtime", table: "overtime_records", alias: "r", where: "LOWER(r.status) = 'pending'" },
  { key: "early_in", label: "Early in records", path: "/payroll/EarlyIn", table: "early_in_records", alias: "r", where: "LOWER(r.status) = 'pending'" },
  { key: "early_out", label: "Early out records", path: "/payroll/EarlyOut", table: "early_out_records", alias: "r", where: "LOWER(r.status) = 'pending'" },
  { key: "late", label: "Late records", path: "/payroll/Late", table: "late_absent_records", alias: "r", where: "LOWER(r.status) = 'pending' AND r.type = 'late'" },
  { key: "absent", label: "Absent records", path: "/payroll/Absent", table: "late_absent_records", alias: "r", where: "LOWER(r.status) = 'pending' AND r.type = 'absent'" },
  { key: "salary_sheet", label: "Paysheets", path: "/Paysheet", table: "monthly_salaries", alias: "r", where: "LOWER(r.status) = 'pending' AND r.id IN (SELECT latest.id FROM (SELECT MAX(id) AS id FROM monthly_salaries GROUP BY employee_id, month, year) latest)" },
];

function mayViewCategory(req, key) {
  if (String(req.user?.role || "").toLowerCase() === "superadmin") return true;
  const permissions = req.user?.permissions || [];
  const canApprove = permissions.includes(`${key}.approve`) || permissions.includes(`${key}.reject`);
  return canApprove && (key === "leave" || permissions.includes(`${key}.view`));
}

router.get("/", auth, async (req, res) => {
  const tasks = categories.filter(category => mayViewCategory(req, category.key)).map(async category => {
    const scoped = appendEmployeeBranchScope(req, category.key, `SELECT COUNT(*) AS total FROM ${category.table} ${category.alias} JOIN employees e ON e.id = ${category.alias}.employee_id WHERE ${category.where}`, []);
    const [[row]] = await pool.query(scoped.query, scoped.params);
    return { type: category.key, label: category.label, path: category.path, count: Number(row.total) || 0 };
  });
  const role = String(req.user?.role || "").toLowerCase();
  const permissions = req.user?.permissions || [];
  if (role === "superadmin" || (role === "admin" && permissions.includes("employee_activation.view") && permissions.includes("dashboard.view"))) {
    tasks.push((async () => {
      const scoped = appendEmployeeBranchScope(req, "employee_activation", "SELECT COUNT(*) AS total FROM employees e WHERE e.status = 'pending_rejoin'", []);
      const [[row]] = await pool.query(scoped.query, scoped.params);
      return { type: "employee_rejoin", label: "Employee rejoin requests", path: "/", count: Number(row.total) || 0 };
    })());
  }
  const results = await Promise.allSettled(tasks);
  const items = results.filter(result => result.status === "fulfilled").map(result => result.value).filter(item => item.count > 0);
  const failed = results.some(result => result.status === "rejected");
  if (failed) console.error("Could not load some approval notifications:", results.filter(result => result.status === "rejected").map(result => result.reason?.message));
  res.set("Cache-Control", "no-store").json({ items, total: items.reduce((sum, item) => sum + item.count, 0), partial: failed });
});

module.exports = router;
module.exports.mayViewCategory = mayViewCategory;
