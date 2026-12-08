const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");

router.use(authMiddleware);

function validatePeriods(periods) {
  if (!Array.isArray(periods) || periods.length === 0) return "At least one salary period is required";
  const normalized = periods.map((period, index) => ({
    start_day: Number(period.start_day),
    end_day: String(period.end_day).toUpperCase() === "EOM" ? 31 : Number(period.end_day),
    end_of_month: String(period.end_day).toUpperCase() === "EOM",
    period_order: index + 1,
  }));
  if (normalized.some((p) => !Number.isInteger(p.start_day) || !Number.isInteger(p.end_day) || p.start_day < 1 || p.end_day > 31)) return "Each period must use valid start and end days";
  // A one-period cycle may cross calendar months (e.g. 5th → 4th next month),
  // matching the legacy company salary-cycle configuration.
  const isCrossMonthSinglePeriod = normalized.length === 1 && normalized[0].start_day > normalized[0].end_day;
  if (!isCrossMonthSinglePeriod && (normalized[0].start_day !== 1 || normalized[normalized.length - 1].end_day !== 31)) return "Periods must start on day 1 and finish at EOM";
  if (normalized.some((p, index) => index > 0 && p.start_day !== normalized[index - 1].end_day + 1)) return "Periods must cover the month without gaps or overlaps";
  return normalized;
}

async function assignDefaultCycleToActiveEmployees(connection, cycleId, userId) {
  await connection.query(
    `INSERT INTO employee_salary_cycle_assignments
       (employee_id, salary_cycle_id, effective_from, is_active, created_by)
     SELECT id, ?, CURDATE(), 1, ? FROM employees WHERE status = 'active'
     ON DUPLICATE KEY UPDATE salary_cycle_id = VALUES(salary_cycle_id), is_active = 1`,
    [cycleId, userId],
  );
}

router.get("/", requirePermission("system_setting", "view"), async (_req, res) => {
  try {
    const [cycles] = await pool.query("SELECT sc.*, (SELECT COUNT(*) FROM employee_salary_cycle_assignments a WHERE a.salary_cycle_id = sc.id) AS assignment_count FROM salary_cycles sc ORDER BY sc.name");
    if (!cycles.length) return res.json([]);
    const [periods] = await pool.query("SELECT * FROM salary_cycle_periods WHERE salary_cycle_id IN (?) ORDER BY salary_cycle_id, period_order", [cycles.map((cycle) => cycle.id)]);
    res.json(cycles.map((cycle) => ({ ...cycle, periods: periods.filter((period) => period.salary_cycle_id === cycle.id) })));
  } catch (error) { console.error("Salary cycles fetch failed:", error); res.status(500).json({ error: "Failed to fetch salary cycles" }); }
});

router.get("/assignments/employees", requirePermission("system_setting", "view"), async (_req, res) => {
  try {
    const [rows] = await pool.query(`SELECT e.id, e.employeeId, COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS name,
      d.name AS department_name, sc.name AS salary_cycle_name
      FROM employees e LEFT JOIN departments d ON d.id = e.departmentId
      LEFT JOIN employee_salary_cycle_assignments a ON a.id = (SELECT id FROM employee_salary_cycle_assignments WHERE employee_id = e.id AND is_active = 1 ORDER BY effective_from DESC, id DESC LIMIT 1)
      LEFT JOIN salary_cycles sc ON sc.id = a.salary_cycle_id WHERE e.status = 'active' ORDER BY e.employeeId`);
    res.json(rows);
  } catch (error) { res.status(500).json({ error: "Failed to fetch employees" }); }
});

router.post("/assignments", requirePermission("system_setting", "edit"), async (req, res) => {
  try {
    const employeeIds = [...new Set((req.body.employee_ids || []).map(Number).filter(Number.isInteger))];
    const cycleId = Number(req.body.salary_cycle_id); const effectiveFrom = req.body.effective_from || new Date().toISOString().slice(0, 10);
    if (!employeeIds.length || !cycleId) return res.status(400).json({ error: "Employees and a salary cycle are required" });
    const [[cycle]] = await pool.query("SELECT id FROM salary_cycles WHERE id = ? AND is_active = 1", [cycleId]);
    if (!cycle) return res.status(400).json({ error: "Select an active salary cycle" });
    await pool.query("INSERT INTO employee_salary_cycle_assignments (employee_id, salary_cycle_id, effective_from, is_active, created_by) VALUES ? ON DUPLICATE KEY UPDATE salary_cycle_id = VALUES(salary_cycle_id), is_active = 1", [employeeIds.map((id) => [id, cycleId, effectiveFrom, 1, req.user.id])]);
    res.json({ message: `Assigned ${employeeIds.length} employee(s)` });
  } catch (error) { res.status(500).json({ error: "Failed to assign salary cycle" }); }
});

router.post("/", requirePermission("system_setting", "edit"), async (req, res) => {
  let connection;
  try {
    const name = String(req.body.name || "").trim();
    const periods = validatePeriods(req.body.periods);
    if (!name) return res.status(400).json({ error: "Salary cycle name is required" });
    if (typeof periods === "string") return res.status(400).json({ error: periods });
    connection = await pool.getConnection(); await connection.beginTransaction();
    if (req.body.is_default) await connection.query("UPDATE salary_cycles SET is_default = 0");
    const [result] = await connection.query("INSERT INTO salary_cycles (name, cycle_type, is_active, is_default, created_by, updated_by) VALUES (?, ?, ?, ?, ?, ?)", [name, req.body.cycle_type || "monthly", req.body.is_active ? 1 : 0, req.body.is_default ? 1 : 0, req.user.id, req.user.id]);
    await connection.query("INSERT INTO salary_cycle_periods (salary_cycle_id, period_order, start_day, end_day, end_of_month) VALUES ?", [periods.map((p) => [result.insertId, p.period_order, p.start_day, p.end_of_month ? null : p.end_day, p.end_of_month ? 1 : 0])]);
    if (req.body.is_default) await assignDefaultCycleToActiveEmployees(connection, result.insertId, req.user.id);
    await connection.commit();
    res.status(201).json({ id: result.insertId, name, is_active: !!req.body.is_active, periods });
  } catch (error) { if (connection) await connection.rollback(); console.error("Salary cycle create failed:", error); res.status(error.code === "ER_DUP_ENTRY" ? 400 : 500).json({ error: error.code === "ER_DUP_ENTRY" ? "Salary cycle name already exists" : "Failed to create salary cycle" }); }
  finally { if (connection) connection.release(); }
});

router.put("/:id", requirePermission("system_setting", "edit"), async (req, res) => {
  let connection;
  try {
    const name = String(req.body.name || "").trim(); const periods = validatePeriods(req.body.periods);
    if (!name) return res.status(400).json({ error: "Salary cycle name is required" });
    if (typeof periods === "string") return res.status(400).json({ error: periods });
    connection = await pool.getConnection(); await connection.beginTransaction();
    if (req.body.is_default) await connection.query("UPDATE salary_cycles SET is_default = 0 WHERE id != ?", [req.params.id]);
    const [updated] = await connection.query("UPDATE salary_cycles SET name = ?, is_active = ?, is_default = ?, updated_by = ? WHERE id = ?", [name, req.body.is_active ? 1 : 0, req.body.is_default ? 1 : 0, req.user.id, req.params.id]);
    if (!updated.affectedRows) { await connection.rollback(); return res.status(404).json({ error: "Salary cycle not found" }); }
    await connection.query("DELETE FROM salary_cycle_periods WHERE salary_cycle_id = ?", [req.params.id]);
    await connection.query("INSERT INTO salary_cycle_periods (salary_cycle_id, period_order, start_day, end_day, end_of_month) VALUES ?", [periods.map((p) => [req.params.id, p.period_order, p.start_day, p.end_of_month ? null : p.end_day, p.end_of_month ? 1 : 0])]);
    if (req.body.is_default) await assignDefaultCycleToActiveEmployees(connection, req.params.id, req.user.id);
    await connection.commit(); res.json({ message: "Salary cycle updated" });
  } catch (error) { if (connection) await connection.rollback(); res.status(error.code === "ER_DUP_ENTRY" ? 400 : 500).json({ error: error.code === "ER_DUP_ENTRY" ? "Salary cycle name already exists" : "Failed to update salary cycle" }); }
  finally { if (connection) connection.release(); }
});

router.delete("/:id", requirePermission("system_setting", "edit"), async (req, res) => {
  try {
    const [[usage]] = await pool.query("SELECT COUNT(*) AS count FROM employee_salary_cycle_assignments WHERE salary_cycle_id = ?", [req.params.id]);
    if (usage.count > 0) return res.status(409).json({ error: "This salary cycle is assigned to employees and cannot be deleted" });
    const [result] = await pool.query("DELETE FROM salary_cycles WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: "Salary cycle not found" });
    res.status(204).send();
  } catch (error) { console.error("Salary cycle delete failed:", error); res.status(500).json({ error: "Failed to delete salary cycle" }); }
});

module.exports = router;
