const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const { appendEmployeeBranchScope, canAccessEmployeeBranch } = require("../utils/branchFeatureScope");

// Accepts "YYYY-MM-DD" (or ISO string) and returns "YYYY-MM-DD", otherwise null
function normDate(value) {
  if (!value) return null;
  const s = String(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

// The rule-level effective_from is what decides whether a rule is picked up for a
// period at all. If an employee has an EARLIER personal Effective From than the
// rule's own date (rule-level date is hidden in the edit form), the rule must
// start at the earliest of them, otherwise that employee would be skipped.
function resolveRuleEffectiveFrom(ruleFrom, selectedEmployees) {
  const dates = (selectedEmployees || [])
    .map((e) => normDate(e.effective_from))
    .filter(Boolean);
  const base = normDate(ruleFrom);
  if (dates.length === 0) return base;
  const earliest = dates.reduce((a, b) => (a < b ? a : b));
  if (!base) return null; // no rule-level start => already applies from the beginning
  return earliest < base ? earliest : base;
}

const getSelectedEmployees = async (connection, req, ruleId) => {
  let query = `
    SELECT are.employee_id, are.amount,
           DATE_FORMAT(are.effective_from, '%Y-%m-%d') AS effective_from,
           e.employeeId, e.firstName AS firstname, e.lastName AS lastname,
           COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS name,
           d.name AS department
    FROM allowance_rule_employees are
    JOIN employees e ON e.id = are.employee_id
    LEFT JOIN departments d ON d.id = e.departmentId
    WHERE are.rule_id = ?
  `;
  let params = [ruleId];
  ({ query, params } = appendEmployeeBranchScope(req, "allowance_rule", query, params));
  return connection.query(query, params);
};

// Employee picker used by the allowance-rule editor.  Do not reuse the
// generic employee endpoint here: Allowance Rules have their own branch scope.
router.get("/employees", authMiddleware, requirePermission("allowance_rule", "view"), async (req, res) => {
  try {
    let query = `
      SELECT e.id, e.employeeId, e.firstName, e.lastName,
             e.firstName AS firstname, e.lastName AS lastname, e.nickname,
             e.departmentId, e.staffTypeId AS employeeTypeId,
             COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS name,
             d.name AS department
      FROM employees e
      LEFT JOIN departments d ON d.id = e.departmentId
      WHERE e.status = 'active'
    `;
    let params = [];
    ({ query, params } = appendEmployeeBranchScope(req, "allowance_rule", query, params));
    query += " ORDER BY e.employeeId ASC";
    const [employees] = await pool.query(query, params);
    res.json(employees);
  } catch (err) {
    console.error("GET /allowance-rules/employees error:", err);
    res.status(500).json({ error: "Failed to fetch allowance employees" });
  }
});

const selectedEmployeesAreAllowed = async (connection, req, selectedEmployees = []) => {
  for (const employee of selectedEmployees) {
    if (!await canAccessEmployeeBranch(connection, req, "allowance_rule", employee.employee_id)) {
      return false;
    }
  }
  return true;
};

router.get("/", authMiddleware, requirePermission("allowance_rule", "view"), async (req, res) => {
  try {
    const [rules] = await pool.query(`
      SELECT ar.*
      FROM allowance_rules ar
      ORDER BY ar.created_at DESC
    `);

    for (let rule of rules) {
      const [tiers] = await pool.query(
        "SELECT id, min_days as minDays, amount FROM allowance_rule_tiers WHERE rule_id = ? ORDER BY min_days",
        [rule.id]
      );
      rule.tiers = tiers;

      const [selectedEmployees] = await getSelectedEmployees(pool, req, rule.id);
      rule.selectedEmployees = selectedEmployees.map((row) => ({
        employee_id: row.employee_id,
        amount: row.amount,
        effective_from: row.effective_from,
        employeeId: row.employeeId,
        name: row.name,
        firstname: row.firstname,
        lastname: row.lastname,
        department: row.department,
      }));

      const [selectedTypes] = await pool.query(
        "SELECT et.id, et.name FROM allowance_rule_employee_types art JOIN employee_types et ON art.employee_type_id = et.id WHERE art.rule_id = ?",
        [rule.id]
      );
      rule.selectedEmployeeTypes = selectedTypes.map((row) => ({ id: row.id, name: row.name }));

      rule.appliesTo = rule.applies_to;
      rule.minDays = rule.min_days;
      rule.requireFullAttendance = rule.require_full_attendance;
      rule.fixedAmount = rule.fixed_amount;
      rule.effectiveFrom = rule.effective_from;
      rule.effectiveTo = rule.effective_to;
      rule.createdAt = rule.created_at;
      // map snake_case DB column -> camelCase used by the frontend
      rule.alsoDeduct = rule.also_deduct;
    }

    res.json(rules);
  } catch (err) {
    console.error("GET /allowance-rules error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.get("/:id", authMiddleware, requirePermission("allowance_rule", "view"), async (req, res) => {
  const { id } = req.params;
  try {
    const [rules] = await pool.query(`
      SELECT ar.*
      FROM allowance_rules ar
      WHERE ar.id = ?
    `, [id]);

    if (rules.length === 0) {
      return res.status(404).json({ error: "Rule not found" });
    }

    const rule = rules[0];

    const [tiers] = await pool.query(
      "SELECT id, min_days as minDays, amount FROM allowance_rule_tiers WHERE rule_id = ? ORDER BY min_days",
      [rule.id]
    );
    rule.tiers = tiers;

    const [selectedEmployees] = await getSelectedEmployees(pool, req, rule.id);
    rule.selectedEmployees = selectedEmployees.map((row) => ({
      employee_id: row.employee_id,
      amount: row.amount,
      effective_from: row.effective_from,
      employeeId: row.employeeId,
      name: row.name,
      firstname: row.firstname,
      lastname: row.lastname,
      department: row.department,
    }));

    const [selectedTypes] = await pool.query(
      "SELECT et.id, et.name FROM allowance_rule_employee_types art JOIN employee_types et ON art.employee_type_id = et.id WHERE art.rule_id = ?",
      [rule.id]
    );
    rule.selectedEmployeeTypes = selectedTypes.map((row) => ({ id: row.id, name: row.name }));

    rule.appliesTo = rule.applies_to;
    rule.minDays = rule.min_days;
    rule.requireFullAttendance = rule.require_full_attendance;
    rule.fixedAmount = rule.fixed_amount;
    rule.effectiveFrom = rule.effective_from;
    rule.effectiveTo = rule.effective_to;
    rule.createdAt = rule.created_at;
    rule.alsoDeduct = rule.also_deduct;

    res.json(rule);
  } catch (err) {
    console.error("GET /allowance-rules/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/", authMiddleware, requirePermission("allowance_rule", "create"), async (req, res) => {
  const {
    name,
    type,
    applies_to,
    employee_type_id,
    min_days,
    require_full_attendance,
    fixed_amount,
    effective_from,
    effective_to,
    tiers,
    active,
    selected_employees,
    selected_employee_types,
    include_in_ot,
    include_in_late,
    include_in_early_out,
    include_in_absent,
    also_deduct
  } = req.body;

  const userId = req.user.id;
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    if (applies_to === "Selected Employees" && !await selectedEmployeesAreAllowed(connection, req, selected_employees)) {
      await connection.rollback();
      return res.status(403).json({ error: "One or more selected employees are outside your Allowance branch access" });
    }

    const ruleEffectiveFrom =
      applies_to === "Selected Employees"
        ? resolveRuleEffectiveFrom(effective_from, selected_employees)
        : (effective_from || null);

    const [result] = await connection.query(
      `INSERT INTO allowance_rules 
      (name, type, applies_to, employee_type_id, min_days, require_full_attendance, 
       fixed_amount, effective_from, effective_to, active, created_by, updated_by,
       include_in_ot, include_in_late, include_in_early_out, include_in_absent, also_deduct) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        type,
        applies_to,
        employee_type_id || null,
        min_days || 0,
        require_full_attendance ? 1 : 0,
        fixed_amount || 0,
        ruleEffectiveFrom,
        effective_to || null,
        active !== false ? 1 : 0,
        userId,
        userId,
        include_in_ot ? 1 : 0,
        include_in_late ? 1 : 0,
        include_in_early_out ? 1 : 0,
        include_in_absent ? 1 : 0,
        also_deduct ? 1 : 0
      ]
    );

    const ruleId = result.insertId;

    if (type === "Tier Based" && tiers && tiers.length > 0) {
      const tierValues = tiers.map(t => [ruleId, t.minDays, t.amount]);
      await connection.query(
        "INSERT INTO allowance_rule_tiers (rule_id, min_days, amount) VALUES ?",
        [tierValues]
      );
    }

    if (applies_to === "Selected Employees" && selected_employees && selected_employees.length > 0) {
      const empValues = selected_employees.map(emp => [
        ruleId,
        emp.employee_id,
        emp.amount !== undefined && emp.amount !== null && emp.amount !== "" ? parseFloat(emp.amount) : null,
        normDate(emp.effective_from)
      ]);
      await connection.query(
        "INSERT INTO allowance_rule_employees (rule_id, employee_id, amount, effective_from) VALUES ?",
        [empValues]
      );
    }

    if (applies_to === "Employee Type" && selected_employee_types && selected_employee_types.length > 0) {
      const typeValues = selected_employee_types.map(typeId => [ruleId, typeId]);
      await connection.query(
        "INSERT INTO allowance_rule_employee_types (rule_id, employee_type_id) VALUES ?",
        [typeValues]
      );
    }

    await connection.commit();
    res.json({ id: ruleId, message: "Rule created successfully" });
  } catch (err) {
    await connection.rollback();
    console.error("POST /allowance-rules error:", err);
    res.status(500).json({ error: err.message });
  } finally {
    connection.release();
  }
});

router.put("/:id", authMiddleware, requirePermission("allowance_rule", "edit"), async (req, res) => {
  const { id } = req.params;
  const {
    name,
    type,
    applies_to,
    employee_type_id,
    min_days,
    require_full_attendance,
    fixed_amount,
    effective_from,
    effective_to,
    tiers,
    active,
    selected_employees,
    selected_employee_types,
    include_in_ot,
    include_in_late,
    include_in_early_out,
    include_in_absent,
    also_deduct
  } = req.body;

  const userId = req.user.id;
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    if (applies_to === "Selected Employees" && !await selectedEmployeesAreAllowed(connection, req, selected_employees)) {
      await connection.rollback();
      return res.status(403).json({ error: "One or more selected employees are outside your Allowance branch access" });
    }

    const ruleEffectiveFrom =
      applies_to === "Selected Employees"
        ? resolveRuleEffectiveFrom(effective_from, selected_employees)
        : (effective_from || null);

    await connection.query(
      `UPDATE allowance_rules SET 
        name = ?, type = ?, applies_to = ?, employee_type_id = ?,
        min_days = ?, require_full_attendance = ?, fixed_amount = ?,
        effective_from = ?, effective_to = ?, active = ?, updated_by = ?, updated_at = NOW(),
        include_in_ot = ?, include_in_late = ?, include_in_early_out = ?, include_in_absent = ?,
        also_deduct = ?
      WHERE id = ?`,
      [
        name,
        type,
        applies_to,
        employee_type_id || null,
        min_days || 0,
        require_full_attendance ? 1 : 0,
        fixed_amount || 0,
        ruleEffectiveFrom,
        effective_to || null,
        active !== false ? 1 : 0,
        userId,
        include_in_ot ? 1 : 0,
        include_in_late ? 1 : 0,
        include_in_early_out ? 1 : 0,
        include_in_absent ? 1 : 0,
        also_deduct ? 1 : 0,
        id
      ]
    );

    await connection.query("DELETE FROM allowance_rule_tiers WHERE rule_id = ?", [id]);
    if (type === "Tier Based" && tiers && tiers.length > 0) {
      const tierValues = tiers.map(t => [id, t.minDays, t.amount]);
      await connection.query(
        "INSERT INTO allowance_rule_tiers (rule_id, min_days, amount) VALUES ?",
        [tierValues]
      );
    }

    // NOTE: rows are deleted and re-inserted, so the frontend MUST send every
    // employee's effective_from (it does) or the saved dates would be lost.
    await connection.query("DELETE FROM allowance_rule_employees WHERE rule_id = ?", [id]);
    if (applies_to === "Selected Employees" && selected_employees && selected_employees.length > 0) {
      const empValues = selected_employees.map(emp => [
        id,
        emp.employee_id,
        emp.amount !== undefined && emp.amount !== null && emp.amount !== "" ? parseFloat(emp.amount) : null,
        normDate(emp.effective_from)
      ]);
      await connection.query(
        "INSERT INTO allowance_rule_employees (rule_id, employee_id, amount, effective_from) VALUES ?",
        [empValues]
      );
    }

    await connection.query("DELETE FROM allowance_rule_employee_types WHERE rule_id = ?", [id]);
    if (applies_to === "Employee Type" && selected_employee_types && selected_employee_types.length > 0) {
      const typeValues = selected_employee_types.map(typeId => [id, typeId]);
      await connection.query(
        "INSERT INTO allowance_rule_employee_types (rule_id, employee_type_id) VALUES ?",
        [typeValues]
      );
    }

    await connection.commit();
    res.json({ message: "Rule updated successfully" });
  } catch (err) {
    await connection.rollback();
    console.error("PUT /allowance-rules/:id error:", err);
    res.status(500).json({ error: err.message });
  } finally {
    connection.release();
  }
});

router.delete("/:id", authMiddleware, requirePermission("allowance_rule", "delete"), async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query("DELETE FROM allowance_rules WHERE id = ?", [id]);
    res.json({ message: "Rule deleted successfully" });
  } catch (err) {
    console.error("DELETE /allowance-rules/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/:id/clone", authMiddleware, requirePermission("allowance_rule", "create"), async (req, res) => {
  const { id } = req.params;
  const { new_name, effective_from, effective_to } = req.body;
  const userId = req.user.id;
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [existing] = await connection.query("SELECT * FROM allowance_rules WHERE id = ?", [id]);
    if (existing.length === 0) {
      await connection.rollback();
      connection.release();
      return res.status(404).json({ error: "Source rule not found" });
    }

    const src = existing[0];
    const ruleName = new_name || `${src.name} (Copy)`;

    const [result] = await connection.query(
      `INSERT INTO allowance_rules 
      (name, type, applies_to, employee_type_id, min_days, require_full_attendance, 
       fixed_amount, effective_from, effective_to, active, created_by, updated_by,
       include_in_ot, include_in_late, include_in_early_out, include_in_absent, also_deduct) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ruleName,
        src.type,
        src.applies_to,
        src.employee_type_id,
        src.min_days,
        src.require_full_attendance,
        src.fixed_amount,
        effective_from || src.effective_from,
        effective_to || src.effective_to,
        1,
        userId,
        userId,
        src.include_in_ot,
        src.include_in_late,
        src.include_in_early_out,
        src.include_in_absent,
        src.also_deduct
      ]
    );

    const newRuleId = result.insertId;

    // Copy tiers if applicable
    const [tiers] = await connection.query("SELECT min_days, amount FROM allowance_rule_tiers WHERE rule_id = ?", [id]);
    if (tiers.length > 0) {
      const tierValues = tiers.map(t => [newRuleId, t.min_days, t.amount]);
      await connection.query("INSERT INTO allowance_rule_tiers (rule_id, min_days, amount) VALUES ?", [tierValues]);
    }

    // Copy employee amounts + per-employee effective_from if applicable
    const [empRows] = await getSelectedEmployees(connection, req, id);
    if (empRows.length > 0) {
      const empValues = empRows.map(e => [newRuleId, e.employee_id, e.amount, e.effective_from || null]);
      await connection.query("INSERT INTO allowance_rule_employees (rule_id, employee_id, amount, effective_from) VALUES ?", [empValues]);
    }

    // Copy employee types if applicable
    const [typeRows] = await connection.query("SELECT employee_type_id FROM allowance_rule_employee_types WHERE rule_id = ?", [id]);
    if (typeRows.length > 0) {
      const typeValues = typeRows.map(t => [newRuleId, t.employee_type_id]);
      await connection.query("INSERT INTO allowance_rule_employee_types (rule_id, employee_type_id) VALUES ?", [typeValues]);
    }

    await connection.commit();
    res.json({ id: newRuleId, message: "Rule cloned successfully", name: ruleName });
  } catch (err) {
    await connection.rollback();
    console.error("POST /allowance-rules/:id/clone error:", err);
    res.status(500).json({ error: err.message });
  } finally {
    connection.release();
  }
});

router.post("/calculate", authMiddleware, async (req, res) => {
  const { dateFrom, dateTo, month } = req.body;

  let startDate, endDate, periodMonthDate;

  if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
    periodMonthDate = `${new Date(dateFrom).getFullYear()}-${String(new Date(dateFrom).getMonth() + 1).padStart(2, '0')}-01`;
  } else if (month) {
    periodMonthDate = month;
    const monthDate = new Date(month);
    startDate = month;
    const nextMonth = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0);
    endDate = nextMonth.toISOString().split('T')[0];
  } else {
    return res.status(400).json({ error: "Either (dateFrom & dateTo) or month is required" });
  }

  try {
    const [companySettings] = await pool.query(
      "SELECT is_saturday_workday, saturday_work_type FROM company_settings LIMIT 1"
    );
    const isSaturdayWorkday = companySettings.length > 0 && companySettings[0].is_saturday_workday === 1;
    const saturdayWorkType = companySettings.length > 0 ? companySettings[0].saturday_work_type : 'half_day';

    const [rules] = await pool.query(
      `SELECT * FROM allowance_rules 
       WHERE active = TRUE
       AND (effective_from IS NULL OR effective_from <= ?)
       AND (effective_to IS NULL OR effective_to >= ?)`,
      [endDate, startDate]
    );

    const [employees] = await pool.query(`
      SELECT 
        e.id,
        e.staffTypeId as employee_type_id,
        COUNT(DISTINCT CASE WHEN a.is_absent = 0 AND DAYOFWEEK(a.date) NOT IN (1, 7) THEN a.date END) as weekday_working_days,
        COUNT(DISTINCT CASE WHEN a.is_absent = 0 AND DAYOFWEEK(a.date) = 7 THEN a.date END) as saturday_working_days,
        COUNT(DISTINCT CASE WHEN a.is_absent = 0 THEN a.date END) as total_working_days,
        (CASE WHEN COUNT(DISTINCT l.id) > 0 THEN 1 ELSE 0 END) as leave_days
      FROM employees e
      LEFT JOIN attendance a ON e.id = a.employee_id
        AND a.date BETWEEN ? AND ?
      LEFT JOIN leaves l ON e.id = l.employee_id
        AND l.status = 'Approved'
        AND (l.start_date <= ? AND l.end_date >= ?)
      GROUP BY e.id
    `, [startDate, endDate, endDate, startDate]);

    const periodStart = String(startDate).slice(0, 10);
    const periodEnd = String(endDate).slice(0, 10);
    const calculations = [];

    for (const rule of rules) {
      const [tiers] = await pool.query(
        "SELECT * FROM allowance_rule_tiers WHERE rule_id = ? ORDER BY min_days DESC",
        [rule.id]
      );

      // Per-employee amounts + effective_from (only meaningful for "Selected Employees")
      const [customAmountsRows] = await getSelectedEmployees(pool, req, rule.id);
      const customAmountsMap = {};
      const employeeStartMap = {};
      customAmountsRows.forEach(r => {
        customAmountsMap[r.employee_id] = r.amount;
        employeeStartMap[r.employee_id] = r.effective_from; // 'YYYY-MM-DD' or null
      });

      let applicableEmployees = employees;

      if (rule.applies_to === 'Employee Type') {
        const [selectedTypes] = await pool.query(
          "SELECT employee_type_id FROM allowance_rule_employee_types WHERE rule_id = ?",
          [rule.id]
        );
        const typeIds = selectedTypes.map(t => t.employee_type_id);

        if (typeIds.length > 0) {
          applicableEmployees = employees.filter(e => typeIds.includes(e.employee_type_id));
        } else {
          applicableEmployees = employees.filter(e => e.employee_type_id === rule.employee_type_id);
        }
      } else if (rule.applies_to === 'Selected Employees') {
        applicableEmployees = employees.filter(e => {
          if (!(e.id in customAmountsMap)) return false;
          // Skip this employee for periods that end before their own Effective From
          const empFrom = employeeStartMap[e.id];
          if (empFrom && empFrom > periodEnd) return false;
          return true;
        });

        // Mid-period start: if the employee's Effective From falls INSIDE the period,
        // count attendance only from that date onward (working days, Saturdays,
        // min-days and tier checks all use these numbers).
        applicableEmployees = await Promise.all(
          applicableEmployees.map(async (e) => {
            const empFrom = employeeStartMap[e.id];
            if (!empFrom || empFrom <= periodStart) return e;

            const [[counts]] = await pool.query(
              `SELECT
                 COUNT(DISTINCT CASE WHEN is_absent = 0 AND DAYOFWEEK(date) NOT IN (1, 7) THEN date END) AS weekday_working_days,
                 COUNT(DISTINCT CASE WHEN is_absent = 0 AND DAYOFWEEK(date) = 7 THEN date END) AS saturday_working_days,
                 COUNT(DISTINCT CASE WHEN is_absent = 0 THEN date END) AS total_working_days
               FROM attendance
               WHERE employee_id = ? AND date BETWEEN ? AND ?`,
              [e.id, empFrom, endDate]
            );
            return { ...e, ...counts };
          })
        );
      }

      for (const emp of applicableEmployees) {
        let amount = 0;
        let qualifies = true;

        if (emp.total_working_days < rule.min_days) {
          qualifies = false;
        }

        if (rule.require_full_attendance && emp.leave_days > 0) {
          qualifies = false;
        }

        if (qualifies) {
          const empCustomAmt = customAmountsMap[emp.id];
          const hasCustomAmt = empCustomAmt !== undefined && empCustomAmt !== null;

          if (rule.type === 'Fixed' || rule.type === 'Conditional') {
            amount = hasCustomAmt ? Number(empCustomAmt) : rule.fixed_amount;
          } else if (rule.type === 'Attendance Based') {
            const ratePerDay = rule.fixed_amount || 0;
            const weekdayAmount = emp.weekday_working_days * ratePerDay;

            let saturdayAmount = 0;
            if (isSaturdayWorkday && emp.saturday_working_days > 0) {
              const saturdayRate = saturdayWorkType === 'half_day' ? ratePerDay * 0.5 : ratePerDay;
              saturdayAmount = emp.saturday_working_days * saturdayRate;
            }

            amount = weekdayAmount + saturdayAmount;
          } else if (rule.type === 'Tier Based') {
            const tier = tiers.find(t => emp.total_working_days >= t.min_days);
            if (tier) {
              amount = tier.amount;
            }
          }
        }

        if (amount > 0) {
          calculations.push({
            employee_id: emp.id,
            rule_id: rule.id,
            month: periodMonthDate,
            working_days: emp.total_working_days,
            has_leave: emp.leave_days > 0,
            calculated_amount: amount
          });
        }
      }
    }

    if (calculations.length > 0) {
      const values = calculations.map(c => [
        c.employee_id,
        c.rule_id,
        c.month,
        c.working_days,
        c.has_leave,
        c.calculated_amount
      ]);

      await pool.query(
        `INSERT INTO employee_allowances 
        (employee_id, rule_id, month, working_days, has_leave, calculated_amount)
        VALUES ?
        ON DUPLICATE KEY UPDATE 
          working_days = VALUES(working_days),
          has_leave = VALUES(has_leave),
          calculated_amount = VALUES(calculated_amount)`,
        [values]
      );
    }

    res.json({
      message: "Allowances calculated successfully",
      calculated: calculations.length,
      period: { startDate, endDate }
    });
  } catch (err) {
    console.error("POST /allowance-rules/calculate error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.get("/employee/:employeeId/month/:month", authMiddleware, async (req, res) => {
  const { employeeId, month } = req.params;

  try {
    const [allowances] = await pool.query(`
      SELECT 
        ea.*,
        ar.name as rule_name,
        ar.type as rule_type
      FROM employee_allowances ea
      JOIN allowance_rules ar ON ea.rule_id = ar.id
      WHERE ea.employee_id = ? AND ea.month = ?
      ORDER BY ar.name
    `, [employeeId, month]);

    res.json(allowances);
  } catch (err) {
    console.error("GET employee allowances error:", err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
