const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { z } = require("zod");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const { allowedBranchIds } = require("../utils/branchFeatureScope");

router.use(authMiddleware);

const salarySchema = z
  .object({
    employee_id: z.string().min(1, "Employee ID is required"),
    salary_type: z
      .enum(["Monthly", "Daily", "Shift", "Hourly", "Hybrid"])
      .default("Monthly"),
    basic_salary: z.coerce
      .number()
      .min(0, "Salary must be positive")
      .optional(),
    daily_rate: z.coerce
      .number()
      .min(0, "Daily rate must be positive")
      .optional(),
    shift_rate: z.coerce
      .number()
      .min(0, "Shift rate must be positive")
      .optional(),
    hourly_rate: z.coerce
      .number()
      .min(0, "Hourly rate must be positive")
      .optional(),
    base_amount: z.coerce
      .number()
      .min(0, "Base amount must be positive")
      .optional(),
    base_days: z.coerce
      .number()
      .int()
      .min(0, "Included days must be positive")
      .optional(),
    extra_day_rate: z.coerce
      .number()
      .min(0, "Extra day rate must be positive")
      .optional(),
    effective_from: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format"),
    effective_to: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional(),
    notes: z.string().optional(),
    // Frontend only ever sends rows with a real type + amount > 0 (it filters
    // before submit), so we enforce that strictly here too as a safety net
    // for any other caller of this API.
    incentives: z
      .array(
        z.object({
          incentive_type_id: z.coerce.string().min(1),
          amount: z.coerce
            .number()
            .gt(0, "Incentive amount must be greater than 0"),
        }),
      )
      .optional(),
  })
  .superRefine((data, ctx) => {
    const type = data.salary_type;

    if (type === "Monthly") {
      if (data.base_amount == null || Number(data.base_amount) <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["base_amount"],
          message: "Monthly amount is required",
        });
      }
    }

    if (type === "Daily") {
      if (data.daily_rate == null || Number(data.daily_rate) <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["daily_rate"],
          message: "Daily rate is required",
        });
      }
    }

    if (type === "Shift") {
      if (data.shift_rate == null || Number(data.shift_rate) <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["shift_rate"],
          message: "Shift rate is required",
        });
      }
    }

    if (type === "Hourly") {
      if (data.hourly_rate == null || Number(data.hourly_rate) <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["hourly_rate"],
          message: "Hourly rate is required",
        });
      }
    }

    if (type === "Hybrid") {
      if (data.base_amount == null || Number(data.base_amount) <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["base_amount"],
          message: "Base amount is required",
        });
      }

      if (data.base_days == null || Number(data.base_days) < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["base_days"],
          message: "Included days is required",
        });
      }

      if (data.extra_day_rate == null || Number(data.extra_day_rate) < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["extra_day_rate"],
          message: "Extra day rate is required",
        });
      }
    }
  });

const computeSalary = (data) => {
  const type = data.salary_type || "Monthly";
  const baseAmount = Number(data.base_amount) || 0;
  const dailyRate = Number(data.daily_rate) || 0;
  const shiftRate = Number(data.shift_rate) || 0;
  const hourlyRate = Number(data.hourly_rate) || 0;

  switch (type) {
    case "Daily":
      return dailyRate;
    case "Shift":
      return shiftRate;
    case "Hourly":
      return hourlyRate;
    case "Hybrid":
      return baseAmount;
    case "Monthly":
    default:
      return baseAmount || Number(data.basic_salary) || 0;
  }
};

// Attaches { incentives: [...] } to each row in `rows`, keyed by basic_salaries.id.
const attachIncentives = async (rows) => {
  if (rows.length === 0) return;

  const salaryIds = rows.map((r) => r.id);
  const [incentives] = await pool.query(
    `SELECT bsi.*, it.name as incentive_name
     FROM basic_salary_incentives bsi
     JOIN incentive_types it ON bsi.incentive_type_id = it.id
     WHERE bsi.basic_salary_id IN (?)`,
    [salaryIds],
  );

  const incentiveMap = {};
  incentives.forEach((inc) => {
    if (!incentiveMap[inc.basic_salary_id])
      incentiveMap[inc.basic_salary_id] = [];
    incentiveMap[inc.basic_salary_id].push(inc);
  });

  rows.forEach((row) => {
    row.incentives = incentiveMap[row.id] || [];
  });
};

// Inserts an incentives array for a basic_salaries record, skipping any
// incomplete rows and de-duping by incentive_type_id (defense in depth —
// the frontend already guarantees clean data, this just guards direct API use).
const insertIncentives = async (connOrPool, basicSalaryId, incentives) => {
  if (!incentives || !Array.isArray(incentives) || incentives.length === 0)
    return;

  const seenTypes = new Set();
  for (const inc of incentives) {
    if (!inc.incentive_type_id || Number(inc.amount) <= 0) continue;
    const typeId = String(inc.incentive_type_id);
    if (seenTypes.has(typeId)) continue;
    seenTypes.add(typeId);
    await connOrPool.query(
      "INSERT INTO basic_salary_incentives (basic_salary_id, incentive_type_id, amount) VALUES (?, ?, ?)",
      [basicSalaryId, typeId, Number(inc.amount)],
    );
  }
};

// Convert the ordered salary snapshots for one employee into display-ready
// changes. Keeping this comparison on the server makes the history endpoint
// useful to every client and ensures changes are always calculated against the
// immediately preceding effective record.
const buildSalaryChangeLog = (records) => {
  const changes = [];
  let previousRecord = null;

  records.forEach((record) => {
    const currentIncentives = new Map(
      (record.incentives || []).map((incentive) => [
        String(incentive.incentive_type_id),
        {
          name: incentive.incentive_name || "Unnamed incentive",
          amount: Number(incentive.amount) || 0,
        },
      ]),
    );
    const previousIncentives = new Map(
      (previousRecord?.incentives || []).map((incentive) => [
        String(incentive.incentive_type_id),
        {
          name: incentive.incentive_name || "Unnamed incentive",
          amount: Number(incentive.amount) || 0,
        },
      ]),
    );
    const changeDate = record.effective_from;
    const notes = record.notes || null;

    // The first record is intentionally included: it documents the initial
    // setup, while later rows only include components whose amount changed.
    if (!previousRecord || Number(previousRecord.basic_salary) !== Number(record.basic_salary)) {
      changes.push({
        record_id: record.id,
        change_date: changeDate,
        changed_item: "Basic Salary",
        item_type: "basic_salary",
        previous_amount: previousRecord ? Number(previousRecord.basic_salary) || 0 : null,
        new_amount: Number(record.basic_salary) || 0,
        notes,
        is_initial: !previousRecord,
      });
    }

    const incentiveIds = new Set([...previousIncentives.keys(), ...currentIncentives.keys()]);
    incentiveIds.forEach((incentiveId) => {
      const previous = previousIncentives.get(incentiveId);
      const current = currentIncentives.get(incentiveId);
      const previousAmount = previous?.amount ?? null;
      const currentAmount = current?.amount ?? null;

      if (previousAmount === currentAmount) return;

      changes.push({
        record_id: record.id,
        change_date: changeDate,
        changed_item: `Incentive: ${current?.name || previous?.name || "Unnamed incentive"}`,
        item_type: "incentive",
        incentive_type_id: Number(incentiveId),
        previous_amount: previousAmount,
        new_amount: currentAmount,
        notes,
        is_initial: !previousRecord,
      });
    });

    previousRecord = record;
  });

  return changes;
};

const dateKey = (value) => {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
};

const getCurrentSalaries = (feature) => async (req, res) => {
  try {
    const { search, department } = req.query;
    let query = `
      SELECT s.*, 
             COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employee_name, 
             e.epfNo, 
             e.epf_applicable_month,
             e.branchId AS branch_id, b.name AS branch_name,
             d.name AS department_name, d.id AS department_id
      FROM basic_salaries s
      INNER JOIN (
          SELECT id as max_id
          FROM basic_salaries bs1
          WHERE bs1.id = (
              SELECT id
              FROM basic_salaries
              WHERE employee_id = bs1.employee_id
                AND effective_from <= CURDATE()
              ORDER BY effective_from DESC, id DESC
              LIMIT 1
          )
      ) latest ON s.id = latest.max_id
      JOIN employees e ON s.employee_id = e.employeeId
      LEFT JOIN branches b ON b.id = e.branchId
      LEFT JOIN departments d ON e.departmentId = d.id
      WHERE 1=1
    `;

    const queryParams = [];

    if (search) {
      query += ` AND (e.firstName LIKE ? OR e.lastName LIKE ? OR e.epfNo LIKE ? OR s.employee_id LIKE ?)`;
      const searchPattern = `%${search}%`;
      queryParams.push(
        searchPattern,
        searchPattern,
        searchPattern,
        searchPattern,
      );
    }

    if (department) {
      query += ` AND e.departmentId = ?`;
      queryParams.push(department);
    }

    const allowedBranches = allowedBranchIds(req, feature);
    if (allowedBranches !== null) {
      if (!allowedBranches.length) query += " AND 1 = 0";
      else { query += " AND e.branchId IN (?)"; queryParams.push(allowedBranches); }
    }

    const [rows] = await pool.query(query, queryParams);
    await attachIncentives(rows);
    res.json(rows);
  } catch (error) {
    console.error("Error fetching current salaries:", error);
    res.status(500).json({ error: "Failed to fetch salaries" });
  }
};

// Basic Salary has its own branch scope.  EPF/ETF must not reuse that scope:
// the same user can be allowed to see salary setup while having no EPF/ETF
// branch access (or a different, narrower EPF/ETF branch set).
router.get("/current", requirePermission("basicsalary", "view"), getCurrentSalaries("basicsalary"));
router.get("/epf-etf-current", requirePermission("epf_etf", "view"), getCurrentSalaries("epf_etf"));
router.get("/report/current", requirePermission("reports_basicsalary", "view"), getCurrentSalaries("basicsalary"));

// Hourly pay is period-based: the configured rate alone does not show what is
// payable until worked attendance hours are included.
router.get("/hourly-report", requirePermission("basicsalary", "view"), async (req, res) => {
  try {
    const { dateFrom, dateTo, search, branchId, departmentId } = req.query;
    if (!dateFrom || !dateTo) {
      return res.status(400).json({ error: "dateFrom and dateTo are required" });
    }

    let query = `
      SELECT s.id AS salary_id, e.employeeId AS employee_id,
             COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employee_name, e.epfNo AS epf_no,
             b.name AS branch_name, d.name AS department_name, s.hourly_rate,
             s.effective_from, s.effective_to,
             COALESCE(ROUND(SUM(CASE WHEN a.is_absent = 0
               THEN ROUND(TIME_TO_SEC(a.work_hours) / 1800, 0) ELSE 0 END) / 2, 2), 0) AS worked_hours
      FROM basic_salaries s
      JOIN employees e ON e.employeeId = s.employee_id
      LEFT JOIN branches b ON b.id = e.branchId
      LEFT JOIN departments d ON d.id = e.departmentId
      LEFT JOIN attendance a ON a.employee_id = e.id
        AND a.date BETWEEN GREATEST(?, s.effective_from)
                       AND LEAST(?, COALESCE(s.effective_to, ?))
      WHERE s.salary_type = 'Hourly'
        AND e.salary_type = 'Hourly'
        AND s.effective_from <= ?
        AND (s.effective_to IS NULL OR s.effective_to >= ?)`;
    const params = [dateFrom, dateTo, dateTo, dateTo, dateFrom];

    if (search?.trim()) {
      const term = `%${search.trim()}%`;
      query += " AND (e.employeeId LIKE ? OR e.firstName LIKE ? OR e.lastName LIKE ? OR e.epfNo LIKE ?)";
      params.push(term, term, term, term);
    }
    if (branchId) {
      query += " AND e.branchId = ?";
      params.push(branchId);
    }
    if (departmentId) {
      query += " AND e.departmentId = ?";
      params.push(departmentId);
    }

    query += ` GROUP BY s.id, e.employeeId, e.firstName, e.lastName, e.epfNo, b.name, d.name,
                       s.hourly_rate, s.effective_from, s.effective_to
               ORDER BY e.employeeId, s.effective_from DESC`;
    const [rows] = await pool.query(query, params);
    res.json(rows.map((row) => {
      const hourlyRate = Number(row.hourly_rate) || 0;
      const workedHours = Number(row.worked_hours) || 0;
      return { ...row, hourly_rate: hourlyRate, worked_hours: workedHours,
        calculated_basic_salary: Number((hourlyRate * workedHours).toFixed(2)) };
    }));
  } catch (error) {
    console.error("Error fetching hourly salary report:", error);
    res.status(500).json({ error: "Failed to fetch hourly salary report" });
  }
});

router.get("/hourly-report/daily", requirePermission("basicsalary", "view"), async (req, res) => {
  try {
    const { dateFrom, dateTo, search, branchId, departmentId } = req.query;
    if (!dateFrom || !dateTo) {
      return res.status(400).json({ error: "dateFrom and dateTo are required" });
    }
    let query = `
      SELECT a.id AS attendance_id, e.employeeId AS employee_id,
             COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employee_name,
             b.name AS branch_name, d.name AS department_name,
             DATE_FORMAT(a.date, '%Y-%m-%d') AS work_date, s.hourly_rate,
             ROUND(TIME_TO_SEC(a.work_hours) / 1800, 0) / 2 AS worked_hours
      FROM attendance a
      JOIN employees e ON e.id = a.employee_id
      JOIN basic_salaries s ON s.employee_id = e.employeeId AND s.salary_type = 'Hourly'
        AND a.date >= s.effective_from AND (s.effective_to IS NULL OR a.date <= s.effective_to)
      LEFT JOIN branches b ON b.id = e.branchId
      LEFT JOIN departments d ON d.id = e.departmentId
      WHERE a.date BETWEEN ? AND ?
        AND a.is_absent = 0
        AND e.salary_type = 'Hourly'`;
    const params = [dateFrom, dateTo];
    if (search?.trim()) {
      const term = `%${search.trim()}%`;
      query += " AND (e.employeeId LIKE ? OR e.firstName LIKE ? OR e.lastName LIKE ? OR e.epfNo LIKE ?)";
      params.push(term, term, term, term);
    }
    if (branchId) {
      query += " AND e.branchId = ?";
      params.push(branchId);
    }
    if (departmentId) {
      query += " AND e.departmentId = ?";
      params.push(departmentId);
    }
    query += " ORDER BY e.employeeId, a.date";
    const [rows] = await pool.query(query, params);
    res.json(rows.map((row) => {
      const hourlyRate = Number(row.hourly_rate) || 0;
      const workedHours = Number(row.worked_hours) || 0;
      return { ...row, hourly_rate: hourlyRate, worked_hours: workedHours,
        day_payment: Number((hourlyRate * workedHours).toFixed(2)) };
    }));
  } catch (error) {
    console.error("Error fetching daily hourly report:", error);
    res.status(500).json({ error: "Failed to fetch daily hourly report" });
  }
});

router.get("/all", requirePermission("basicsalary", "view"), async (req, res) => {
  try {
    let query = `
      SELECT s.*, 
             COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employee_name, 
             e.epfNo, e.epf_applicable_month, e.status, e.deactivation_date
      FROM basic_salaries s
      JOIN employees e ON s.employee_id = e.employeeId
      WHERE 1 = 1`;
    const params = [];
    const allowedBranches = allowedBranchIds(req, "basicsalary");
    if (allowedBranches !== null) {
      if (!allowedBranches.length) query += " AND 1 = 0";
      else { query += " AND e.branchId IN (?)"; params.push(allowedBranches); }
    }
    query += " ORDER BY s.employee_id, s.effective_from DESC";
    const [rows] = await pool.query(query, params);
    await attachIncentives(rows);
    res.json(rows);
  } catch (error) {
    console.error("Error fetching all salaries:", error);
    res.status(500).json({ error: "Failed to fetch all salaries" });
  }
});

// Provides the salary snapshot used by the incentive table plus only the
// incentive (never basic salary) changes needed for its inline row details.
router.get("/incentive-breakdown", requirePermission("basicsalary", "view"), async (req, res) => {
  try {
    const month = req.query.month && req.query.month !== "all" ? Number(req.query.month) : null;
    const year = Number(req.query.year) || new Date().getFullYear();
    const { search, department } = req.query;

    if (month && (!Number.isInteger(month) || month < 1 || month > 12)) {
      return res.status(400).json({ error: "month must be between 1 and 12" });
    }

    const periodStart = month ? `${year}-${String(month).padStart(2, "0")}-01` : null;
    const periodEnd = month ? new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10) : null;
    const snapshotDate = periodEnd;
    const params = month ? [snapshotDate, periodStart] : [];
    let query = `
      SELECT s.*, COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employee_name,
             e.epfNo, d.id AS department_id, d.name AS department_name
      FROM basic_salaries s
      JOIN employees e ON s.employee_id = e.employeeId
      LEFT JOIN departments d ON e.departmentId = d.id
      WHERE s.id = (
        SELECT candidate.id
        FROM basic_salaries candidate
        WHERE candidate.employee_id = s.employee_id
          AND candidate.effective_from <= ${month ? "?" : "CURDATE()"}
          ${month ? "AND (candidate.effective_to IS NULL OR candidate.effective_to >= ?)" : ""}
        ORDER BY candidate.effective_from DESC, candidate.id DESC
        LIMIT 1
      )`;

    if (search?.trim()) {
      const term = `%${search.trim()}%`;
      query += " AND (e.employeeId LIKE ? OR e.firstName LIKE ? OR e.lastName LIKE ? OR e.epfNo LIKE ?)";
      params.push(term, term, term, term);
    }
    if (department && department !== "all") {
      query += " AND e.departmentId = ?";
      params.push(department);
    }
    query += " ORDER BY e.employeeId";

    const [rows] = await pool.query(query, params);
    await attachIncentives(rows);

    const employeeIds = rows.map((row) => row.employee_id);
    const changesByEmployee = {};
    if (employeeIds.length > 0) {
      const [historyRows] = await pool.query(
        `SELECT s.* FROM basic_salaries s
         WHERE s.employee_id IN (?)
         ORDER BY s.employee_id ASC, s.effective_from ASC, s.id ASC`,
        [employeeIds],
      );
      await attachIncentives(historyRows);
      historyRows.forEach((record) => {
        if (!changesByEmployee[record.employee_id]) changesByEmployee[record.employee_id] = [];
        changesByEmployee[record.employee_id].push(record);
      });
      Object.keys(changesByEmployee).forEach((employeeId) => {
        changesByEmployee[employeeId] = buildSalaryChangeLog(changesByEmployee[employeeId])
          .filter((change) => change.item_type === "incentive" && !change.is_initial)
          .filter((change) => !month || dateKey(change.change_date).slice(0, 7) === periodStart.slice(0, 7));
      });
    }

    const filteredRows = month
      ? rows.filter((row) => (changesByEmployee[row.employee_id] || []).length > 0)
      : rows;
    res.json({ rows: filteredRows, changes_by_employee: changesByEmployee, month, year });
  } catch (error) {
    console.error("Error fetching incentive breakdown:", error);
    res.status(500).json({ error: "Failed to fetch incentive breakdown" });
  }
});

router.get("/history/:employeeId", requirePermission("basicsalary", "view"), async (req, res) => {
  try {
    const { employeeId } = req.params;
    const [rows] = await pool.query(
      `
      SELECT s.*, 
             CONCAT(e.firstName, ' ', e.lastName) AS employee_name, 
             e.epfNo, e.status, e.deactivation_date
      FROM basic_salaries s
      JOIN employees e ON s.employee_id = e.employeeId
      WHERE s.employee_id = ?
      ORDER BY s.effective_from DESC
    `,
      [employeeId],
    );
    await attachIncentives(rows);
    res.json(rows);
  } catch (error) {
    console.error("Error fetching salary history:", error);
    res.status(500).json({ error: "Failed to fetch salary history" });
  }
});

// A separate endpoint preserves the existing raw history API while exposing
// the comparison-based log required by the salary history UI.
router.get("/history/:employeeId/changes", requirePermission("basicsalary", "view"), async (req, res) => {
  try {
    const { employeeId } = req.params;
    const [rows] = await pool.query(
      `
      SELECT s.*,
             COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employee_name,
             e.epfNo
      FROM basic_salaries s
      JOIN employees e ON s.employee_id = e.employeeId
      WHERE s.employee_id = ?
      ORDER BY s.effective_from ASC, s.id ASC
    `,
      [employeeId],
    );
    await attachIncentives(rows);
    res.json({
      employee: rows[0]
        ? {
            employee_id: rows[0].employee_id,
            employee_name: rows[0].employee_name,
            epfNo: rows[0].epfNo,
          }
        : null,
      records: rows,
      changes: buildSalaryChangeLog(rows),
    });
  } catch (error) {
    console.error("Error fetching salary change log:", error);
    res.status(500).json({ error: "Failed to fetch salary change log" });
  }
});

router.get("/employees", requirePermission("basicsalary", "view"), async (req, res) => {
  try {
    const { editingEmployeeId } = req.query;

    let query = `
      SELECT e.employeeId AS id, COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS name, e.epfNo, e.salary_type
      FROM employees e
      LEFT JOIN basic_salaries s 
        ON e.employeeId = s.employee_id 
        AND s.id = (
          SELECT id
          FROM basic_salaries
          WHERE employee_id = e.employeeId
            AND effective_from <= CURDATE()
          ORDER BY effective_from DESC, id DESC
          LIMIT 1
        )
      WHERE s.id IS NULL
    `;

    const queryParams = [];

    if (editingEmployeeId) {
      query = query.replace("WHERE s.id IS NULL", "WHERE (s.id IS NULL OR e.employeeId = ?)");
      queryParams.push(editingEmployeeId);
    } else {
      query += ` AND e.status = 'active'`;
    }

    const allowedBranches = allowedBranchIds(req, "basicsalary");
    if (allowedBranches !== null) {
      if (!allowedBranches.length) query += " AND 1 = 0";
      else { query += " AND e.branchId IN (?)"; queryParams.push(allowedBranches); }
    }

    const [rows] = await pool.query(query, queryParams);
    res.json(rows);
  } catch (error) {
    console.error("Error fetching employees:", error);
    res.status(500).json({ error: "Failed to fetch employees" });
  }
});

router.post("/", requirePermission("basicsalary", "create"), async (req, res) => {
  try {
    const data = salarySchema.parse(req.body);
    const userId = req.user.id;
    const computedSalary = computeSalary(data);

    const [employee] = await pool.query(
      "SELECT employeeId, salary_type FROM employees WHERE employeeId = ?",
      [data.employee_id],
    );

    if (employee.length === 0) {
      return res.status(404).json({ error: "Employee not found" });
    }

    if (employee[0].salary_type !== data.salary_type) {
      await pool.query("UPDATE employees SET salary_type = ? WHERE employeeId = ?", [
        data.salary_type,
        data.employee_id,
      ]);
    }

    if (!data.effective_to) {
      const [existingSalary] = await pool.query(
        "SELECT id FROM basic_salaries WHERE employee_id = ? AND effective_to IS NULL",
        [data.employee_id],
      );

      if (existingSalary.length > 0) {
        return res
          .status(400)
          .json({ error: "Employee already has an active salary record" });
      }
    }

    const [result] = await pool.query(
      `
      INSERT INTO basic_salaries
      (
        employee_id,
        salary_type,
        basic_salary,
        daily_rate,
        shift_rate,
        hourly_rate,
        base_amount,
        base_days,
        extra_day_rate,
        effective_from,
        effective_to,
        notes,
        created_by,
        updated_by,
        created_at,
        updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
    `,
      [
        data.employee_id,
        data.salary_type,
        computedSalary,
        data.daily_rate || 0,
        data.shift_rate || 0,
        data.hourly_rate || 0,
        data.base_amount || 0,
        data.base_days || 0,
        data.extra_day_rate || 0,
        data.effective_from,
        data.effective_to || null,
        data.notes || null,
        userId,
        userId,
      ],
    );

    const salaryId = result.insertId;
    await insertIncentives(pool, salaryId, data.incentives);

    res.status(201).json({
      id: salaryId,
      ...data,
      basic_salary: computedSalary,
      created_by: userId,
      updated_by: userId,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error("Error creating salary:", error);
    res.status(500).json({ error: "Failed to create salary" });
  }
});

router.post("/increment", requirePermission("basicsalary", "create"), async (req, res) => {
  let connection;
  try {
    const {
      employee_id,
      basic_salary,
      increment_amount,
      increment_percentage,
      increment_targets,
      incentives,
      effective_from,
      effective_to,
      notes,
    } = req.body;

    const userId = req.user.id;

    if (!employee_id || basic_salary == null || !effective_from) {
      return res.status(400).json({
        error: "employee_id, basic_salary, and effective_from are required",
      });
    }

    const [employee] = await pool.query(
      "SELECT employeeId FROM employees WHERE employeeId = ?",
      [employee_id],
    );

    if (employee.length === 0) {
      return res.status(404).json({ error: "Employee not found" });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [existing] = await connection.query(
      "SELECT * FROM basic_salaries WHERE employee_id = ? ORDER BY effective_from DESC LIMIT 1",
      [employee_id],
    );

    if (existing.length === 0) {
      await connection.rollback();
      return res
        .status(400)
        .json({ error: "No salary record found to increment" });
    }

    const oldRecord = existing[0];
    // For hourly staff the increment form's "basic salary" is the new rate,
    // not a period total. Keep both persisted fields aligned.
    const incrementedHourlyRate = oldRecord.salary_type === "Hourly"
      ? Number(basic_salary) || 0
      : oldRecord.hourly_rate || 0;

    const newEffectiveDate = new Date(effective_from);
    const oldEffectiveDate = new Date(oldRecord.effective_from);

    if (newEffectiveDate <= oldEffectiveDate) {
      await connection.rollback();
      return res.status(400).json({
        error:
          "Increment effective date must be after the current salary effective date",
      });
    }

    const effectiveToDate = new Date(newEffectiveDate);
    effectiveToDate.setDate(effectiveToDate.getDate() - 1);
    const formattedEffectiveTo = effectiveToDate.toISOString().split("T")[0];

    await connection.query(
      "UPDATE basic_salaries SET effective_to = ?, updated_by = ?, updated_at = NOW() WHERE id = ?",
      [formattedEffectiveTo, userId, oldRecord.id],
    );

    const [result] = await connection.query(
      `
      INSERT INTO basic_salaries
      (
        employee_id,
        salary_type,
        basic_salary,
        daily_rate,
        shift_rate,
        hourly_rate,
        base_amount,
        base_days,
        extra_day_rate,
        effective_from,
        effective_to,
        increment_amount,
        increment_percentage,
        notes,
        created_by,
        updated_by,
        created_at,
        updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
    `,
      [
        employee_id,
        oldRecord.salary_type || "Monthly",
        basic_salary,
        oldRecord.daily_rate || 0,
        oldRecord.shift_rate || 0,
        incrementedHourlyRate,
        oldRecord.base_amount || 0,
        oldRecord.base_days || 0,
        oldRecord.extra_day_rate || 0,
        effective_from,
        effective_to || null,
        increment_amount || null,
        increment_percentage || null,
        notes || null,
        userId,
        userId,
      ],
    );

    const newSalaryId = result.insertId;
    await insertIncentives(connection, newSalaryId, incentives);

    await connection.commit();

    res.status(201).json({
      id: newSalaryId,
      employee_id,
      basic_salary,
      effective_from,
      message: "Increment applied successfully",
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error creating salary increment:", error);
    res.status(500).json({ error: "Failed to create salary increment" });
  } finally {
    if (connection) connection.release();
  }
});

/**
 * PUT /:id — edit an existing salary record.
 *
 * IMPORTANT: If effective_from is unchanged, this is treated as a genuine
 * in-place correction (e.g. fixing a typo) and the row is updated directly —
 * this does NOT affect any other period's history.
 *
 * If effective_from IS changed, that means the user is really describing a
 * *new* salary period (e.g. "starting next month, pay is different"). In
 * that case we must NOT mutate the existing row, because it may represent
 * a past period whose values should stay exactly as they were. Instead we:
 *   1. Close the existing row at (new effective_from - 1 day)
 *   2. Insert a new row with the new values starting at the new effective_from
 * This mirrors exactly what POST /increment already does, so past months
 * are preserved automatically.
 */
router.put("/:id", requirePermission("basicsalary", "edit"), async (req, res) => {
  let connection;
  try {
    const { id } = req.params;
    const data = salarySchema.parse(req.body);
    const userId = req.user.id;
    const computedSalary = computeSalary(data);

    const [employee] = await pool.query(
      "SELECT employeeId, salary_type FROM employees WHERE employeeId = ?",
      [data.employee_id],
    );

    if (employee.length === 0) {
      return res.status(404).json({ error: "Employee not found" });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    if (employee[0].salary_type !== data.salary_type) {
      await connection.query("UPDATE employees SET salary_type = ? WHERE employeeId = ?", [
        data.salary_type,
        data.employee_id,
      ]);
    }

    const [existingRows] = await connection.query(
      "SELECT * FROM basic_salaries WHERE id = ?",
      [id],
    );

    if (existingRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: "Salary record not found" });
    }

    const existing = existingRows[0];
    // existing.effective_from comes back as a Date object from mysql2
    const oldEffectiveFrom = existing.effective_from instanceof Date
      ? existing.effective_from.toISOString().split("T")[0]
      : String(existing.effective_from).split("T")[0];

    const effectiveFromChanged = data.effective_from !== oldEffectiveFrom;

    if (effectiveFromChanged) {
      // --- New period: split instead of overwrite ---

      // Guard: don't allow creating a second "open" record if one already
      // exists elsewhere for this employee (excluding the row we're splitting).
      if (!data.effective_to) {
        const [openElsewhere] = await connection.query(
          "SELECT id FROM basic_salaries WHERE employee_id = ? AND effective_to IS NULL AND id != ?",
          [data.employee_id, id],
        );
        if (openElsewhere.length > 0) {
          await connection.rollback();
          return res
            .status(400)
            .json({ error: "Employee already has an active salary record" });
        }
      }

      const newEffFromDate = new Date(data.effective_from);
      const oldEffFromDate = new Date(oldEffectiveFrom);

      let closeDate;
      if (newEffFromDate > oldEffFromDate) {
        // New period starts later -> close the existing row the day before.
        const dayBefore = new Date(newEffFromDate);
        dayBefore.setDate(dayBefore.getDate() - 1);
        closeDate = dayBefore.toISOString().split("T")[0];
      } else {
        // New period starts earlier than the row currently starts -> just
        // move the existing row's start date out to make room, no split needed
        // on the old row's own effective_to.
        closeDate = existing.effective_to
          ? (existing.effective_to instanceof Date
              ? existing.effective_to.toISOString().split("T")[0]
              : String(existing.effective_to).split("T")[0])
          : null;
      }

      if (newEffFromDate > oldEffFromDate) {
        await connection.query(
          "UPDATE basic_salaries SET effective_to = ?, updated_by = ?, updated_at = NOW() WHERE id = ?",
          [closeDate, userId, existing.id],
        );
      }

      const [result] = await connection.query(
        `
        INSERT INTO basic_salaries
        (
          employee_id,
          salary_type,
          basic_salary,
          daily_rate,
          shift_rate,
          hourly_rate,
          base_amount,
          base_days,
          extra_day_rate,
          effective_from,
          effective_to,
          notes,
          created_by,
          updated_by,
          created_at,
          updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
      `,
        [
          data.employee_id,
          data.salary_type,
          computedSalary,
          data.daily_rate || 0,
          data.shift_rate || 0,
          data.hourly_rate || 0,
          data.base_amount || 0,
          data.base_days || 0,
          data.extra_day_rate || 0,
          data.effective_from,
          data.effective_to || null,
          data.notes || null,
          userId,
          userId,
        ],
      );

      const newSalaryId = result.insertId;
      await insertIncentives(connection, newSalaryId, data.incentives);

      await connection.commit();

      return res.status(201).json({
        id: newSalaryId,
        ...data,
        basic_salary: computedSalary,
        updated_by: userId,
        split_from_id: existing.id,
        message:
          "Effective date changed — previous record was preserved as history and a new record was created.",
      });
    }

    // --- Same period: genuine in-place correction ---

    if (!data.effective_to) {
      const [existingSalary] = await connection.query(
        "SELECT id FROM basic_salaries WHERE employee_id = ? AND effective_to IS NULL AND id != ?",
        [data.employee_id, id],
      );

      if (existingSalary.length > 0) {
        await connection.rollback();
        return res
          .status(400)
          .json({ error: "Employee already has an active salary record" });
      }
    }

    const [result] = await connection.query(
      `
      UPDATE basic_salaries
      SET employee_id = ?,
          salary_type = ?,
          basic_salary = ?,
          daily_rate = ?,
          shift_rate = ?,
          hourly_rate = ?,
          base_amount = ?,
          base_days = ?,
          extra_day_rate = ?,
          effective_from = ?,
          effective_to = ?,
          notes = ?,
          updated_by = ?,
          updated_at = NOW()
      WHERE id = ?
    `,
      [
        data.employee_id,
        data.salary_type,
        computedSalary,
        data.daily_rate || 0,
        data.shift_rate || 0,
        data.hourly_rate || 0,
        data.base_amount || 0,
        data.base_days || 0,
        data.extra_day_rate || 0,
        data.effective_from,
        data.effective_to || null,
        data.notes || null,
        userId,
        id,
      ],
    );

    if (result.affectedRows === 0) {
      await connection.rollback();
      return res.status(404).json({ error: "Salary record not found" });
    }

    // Replace incentives wholesale for this record.
    await connection.query(
      "DELETE FROM basic_salary_incentives WHERE basic_salary_id = ?",
      [id],
    );
    await insertIncentives(connection, id, data.incentives);

    await connection.commit();

    res.json({ id, ...data, basic_salary: computedSalary, updated_by: userId });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error("Error updating salary:", error);
    res.status(500).json({ error: "Failed to update salary" });
  } finally {
    if (connection) connection.release();
  }
});

router.delete("/:id", requirePermission("basicsalary", "delete"), async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await pool.query(
      "DELETE FROM basic_salaries WHERE id = ?",
      [id],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Salary record not found" });
    }

    res.status(204).send();
  } catch (error) {
    console.error("Error deleting salary:", error);
    res.status(500).json({ error: "Failed to delete salary" });
  }
});

router.get("/departments", requirePermission("basicsalary", "view"), async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT id, name
      FROM departments
      ORDER BY name
    `);
    res.json(rows);
  } catch (error) {
    console.error("Error fetching departments:", error);
    res.status(500).json({ error: "Failed to fetch departments" });
  }
});

router.get("/:employeeId", requirePermission("basicsalary", "view"), async (req, res) => {
  const { employeeId } = req.params;
  try {
    const [rows] = await pool.query(
      `
      SELECT basic_salary
      FROM basic_salaries
      WHERE employee_id = ?
        AND effective_to IS NULL
    `,
      [employeeId],
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "No salary found" });
    }

    res.json({ basic_salary: rows[0].basic_salary });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.post("/bulk-import", requirePermission("basicsalary", "create"), async (req, res) => {
  let connection;
  try {
    const salaries = req.body;
    if (!Array.isArray(salaries) || salaries.length === 0) {
      return res
        .status(400)
        .json({ error: "No data provided or invalid format" });
    }

    const userId = req.user.id;
    let successCount = 0;
    let errors = [];

    connection = await pool.getConnection();
    await connection.beginTransaction();

    for (const data of salaries) {
      try {
        const employeeId = String(data.employee_id).trim();
        const basicSalary = Number(data.basic_salary) || 0;
        const salaryType = data.salary_type || "Monthly";
        const effectiveFrom =
          data.effective_from || new Date().toISOString().split("T")[0];

        if (!employeeId) {
          errors.push("Row missing employee ID.");
          continue;
        }

        const [employee] = await connection.query(
          "SELECT employeeId, salary_type FROM employees WHERE employeeId = ?",
          [employeeId],
        );

        if (employee.length === 0) {
          errors.push(`Employee ${employeeId} not found.`);
          continue;
        }

        if (employee[0].salary_type !== salaryType) {
          await connection.query("UPDATE employees SET salary_type = ? WHERE employeeId = ?", [salaryType, employeeId]);
        }

        const [existingSalary] = await connection.query(
          "SELECT id FROM basic_salaries WHERE employee_id = ? AND effective_to IS NULL",
          [employeeId],
        );

        if (existingSalary.length > 0) {
          await connection.query(
            "UPDATE basic_salaries SET effective_to = ?, updated_by = ?, updated_at = NOW() WHERE id = ?",
            [effectiveFrom, userId, existingSalary[0].id],
          );
        }

        let base_amount = 0;
        let daily_rate = 0;
        let shift_rate = 0;
        let hourly_rate = 0;
        let base_days = 0;
        let extra_day_rate = 0;

        if (salaryType === "Monthly" || salaryType === "Hybrid") {
          base_amount = basicSalary;
        } else if (salaryType === "Daily") {
          daily_rate = basicSalary;
        } else if (salaryType === "Shift") {
          shift_rate = basicSalary;
        } else if (salaryType === "Hourly") {
          hourly_rate = basicSalary;
        }

        await connection.query(
          `
          INSERT INTO basic_salaries
          (
            employee_id, salary_type, basic_salary, daily_rate, shift_rate, hourly_rate, base_amount,
            base_days, extra_day_rate, effective_from, effective_to, notes,
            created_by, updated_by, created_at, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, NOW(), NOW())
          `,
          [
            employeeId,
            salaryType,
            basicSalary,
            daily_rate,
            shift_rate,
            hourly_rate,
            base_amount,
            base_days,
            extra_day_rate,
            effectiveFrom,
            "Bulk imported from Excel",
            userId,
            userId,
          ],
        );

        successCount++;
      } catch (err) {
        errors.push(`Failed to process ${data.employee_id}: ${err.message}`);
      }
    }

    await connection.commit();
    res.json({
      message: "Bulk import completed",
      success: true,
      successCount,
      totalProcessed: salaries.length,
      errors: errors.length > 0 ? errors : null,
    });
  } catch (err) {
    if (connection) {
      await connection.rollback();
    }
    console.error("Bulk import error:", err);
    res.status(500).json({ error: "Bulk import failed: " + err.message });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

module.exports = router;
