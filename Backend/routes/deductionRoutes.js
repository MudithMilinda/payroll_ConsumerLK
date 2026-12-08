const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const { allowedBranchIds } = require("../utils/branchFeatureScope");
const { isMonthLocked } = require("../utils/checkPayrolllock");
const { getSalaryPeriodForDate } = require("../utils/salaryCycleHelper");
const { isDateInEmploymentPeriod } = require("../utils/employmentPeriods");
const multer = require('multer');
const multerS3 = require('multer-s3');
const path = require('path');
const s3 = require('../config/awsConfig');
const csv = require('csv-parser');
const { GetObjectCommand } = require("@aws-sdk/client-s3");
const uploadToS3 = multer({
  storage: multerS3({
    s3: s3,
    bucket: process.env.AWS_BUCKET_NAME,
    metadata: (req, file, cb) => cb(null, { fieldName: file.fieldname }),
    key: (req, file, cb) => {
      // Logic check: if S3 is not configured, this will fail here
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
      let folder = '';

      if (file.mimetype.includes('csv') || path.extname(file.originalname).toLowerCase() === '.csv') {
        folder = 'csv/';
      }

      cb(null, `${folder}${file.fieldname}-${uniqueSuffix}${path.extname(file.originalname)}`);
    }
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|pdf|doc|docx|mp4|mov|csv/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase());
    const mime = allowed.test(file.mimetype) || file.mimetype === 'text/csv' || file.mimetype === 'application/vnd.ms-excel';
    
    if (ext) return cb(null, true);
    cb(new Error('Only images, documents, videos, and CSV files are allowed'));
  }
});

module.exports = { uploadToS3 };
function formatDateForMySQL(dateInput) {
  if (!dateInput) return null;

  const date = new Date(dateInput);
  if (isNaN(date.getTime())) {
    throw new Error("Invalid date string");
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

async function ensureEmployeeCanReceivePayrollItem(employeeId, itemDate, executor = pool) {
  if (!(await isDateInEmploymentPeriod(employeeId, itemDate, executor))) {
    const error = new Error("Cannot add deduction outside the employee's active employment period");
    error.code = "DEACTIVATED_EMPLOYEE";
    throw error;
  }
}

// Build list of dates (YYYY-MM-DD) starting from start_date's month.
// - If endMonth (YYYY-MM) is given: up to and including that month.
// - If endMonth is empty: DEFAULT_OPEN_ENDED_MONTHS months (including the start month).
// Same day-of-month is used; clamped to last day for shorter months.
const MAX_RECURRING_MONTHS = 60;
const DEFAULT_OPEN_ENDED_MONTHS = 12;
function buildRecurringDates(startDate, endMonth) {
  const [sy, sm, sd] = startDate.split("-").map(Number);

  let totalMonths;
  const hasEndMonth = !!(endMonth && String(endMonth).trim());

  if (hasEndMonth) {
    if (!/^\d{4}-\d{2}$/.test(String(endMonth))) {
      throw new Error("End month format is invalid");
    }

    const [ey, em] = endMonth.split("-").map(Number);
    const diff = (ey - sy) * 12 + (em - sm);

    if (diff < 0) {
      throw new Error("End month must be the same as or after the start month");
    }
    totalMonths = diff + 1;
  } else {
    totalMonths = DEFAULT_OPEN_ENDED_MONTHS;
  }

  if (totalMonths > MAX_RECURRING_MONTHS) {
    throw new Error(`Recurring deduction cannot exceed ${MAX_RECURRING_MONTHS} months`);
  }

  const dates = [];
  for (let i = 0; i < totalMonths; i++) {
    const y = sy + Math.floor((sm - 1 + i) / 12);
    const m = ((sm - 1 + i) % 12) + 1;
    const lastDay = new Date(y, m, 0).getDate();
    const d = Math.min(sd, lastDay);
    dates.push(`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  }
  return { dates, openEnded: !hasEndMonth };
}

router.get("/", authMiddleware, requirePermission("deduction", "view"), async (req, res) => {
  try {
    const { month, year, dateFrom, dateTo } = req.query;

    let query = `
      SELECT 
        d.id,
        e.id AS employee_id,
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstname, ' ', e.lastname)) AS employee_name,
        e.employeeId,
        e.branchId AS branch_id, b.name AS branch_name,
        e.departmentId AS department_id, dep.name AS department_name,
        do.id AS deduction_option_id,
        do.name AS deduction_option,
        d.start_date,
        d.amount,
        d.description
      FROM deductions d
      JOIN employees e ON d.employee_id = e.id
      JOIN deduction_options do ON d.deduction_option_id = do.id
      LEFT JOIN branches b ON b.id = e.branchId
      LEFT JOIN departments dep ON dep.id = e.departmentId
      WHERE (e.status = 'active' OR e.deactivation_date >= ?)
    `;
    let queryParams = [];

    if (dateFrom && dateTo) {
      query += ` AND d.start_date BETWEEN ? AND ?`;
      queryParams = [dateFrom, dateFrom, dateTo];
    } else if (month && year) {
      const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
      query += ` AND MONTH(d.start_date) = ? AND YEAR(d.start_date) = ?`;
      queryParams = [monthStart, month, year];
    } else {
      return res.status(400).json({ error: "Month/year or dateFrom/dateTo are required" });
    }

    const allowedBranches = allowedBranchIds(req, "deduction");
    if (allowedBranches !== null) {
      if (!allowedBranches.length) query += " AND 1 = 0";
      else { query += " AND e.branchId IN (?)"; queryParams.push(allowedBranches); }
    }

    query += " ORDER BY d.start_date DESC";

    const [results] = await pool.query(query, queryParams);
    res.json(results);
  } catch (err) {
    console.error("GET /deduction error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/create", authMiddleware, requirePermission("deduction", "create"), async (req, res) => {
  let connection = null;
  try {
    const {
      employee_id,
      deduction_option_id,
      start_date: rawStartDate,
      amount,
      description,
      is_recurring,
      end_month,
    } = req.body;
    const userId = req.user.id;
    const userRole = req.user.role;

    if (!employee_id || !deduction_option_id || !rawStartDate || !amount) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const start_date = formatDateForMySQL(rawStartDate);

    // Decide which dates to create (single, or one per month until end_month / default horizon)
    let dates = [start_date];
    let openEnded = false;
    if (is_recurring) {
      try {
        const built = buildRecurringDates(start_date, end_month);
        dates = built.dates;
        openEnded = built.openEnded;
      } catch (e) {
        return res.status(400).json({ error: e.message });
      }
    }

    for (const dateStr of dates) {
      await ensureEmployeeCanReceivePayrollItem(employee_id, dateStr);
    }

    // Month lock check for every month involved
    for (const dateStr of dates) {
      const [y, m] = dateStr.split("-").map(Number);
      const locked = await isMonthLocked(m, y);
      if (locked && userRole !== "admin") {
        const label = `${y}-${String(m).padStart(2, "0")}`;
        return res.status(403).json({
          error: `Month ${label} is locked. Only admin can create.`,
        });
      }
    }

    const [companySettings] = await pool.query('SELECT salary_start_day, salary_end_day FROM company_settings LIMIT 1');
    const { salary_start_day, salary_end_day } = companySettings[0];

    const rows = dates.map((dateStr) => {
      const period = getSalaryPeriodForDate(dateStr, salary_start_day, salary_end_day);
      const monthYearStr = `${period.year}-${String(period.month).padStart(2, '0')}-01`;
      return [
        employee_id,
        deduction_option_id,
        dateStr,
        monthYearStr,
        parseFloat(amount),
        description || null,
        userId,
        userId,
        new Date(),
        new Date(),
      ];
    });

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [result] = await connection.query(
      `
      INSERT INTO deductions 
      (employee_id, deduction_option_id, start_date, month_year, amount, description, created_by, updated_by, created_at, updated_at) 
      VALUES ?
      `,
      [rows]
    );

    await connection.commit();

    let message = "Deduction created successfully";
    if (rows.length > 1) {
      message = openEnded
        ? `Recurring deduction created for the next ${rows.length} months (no end month set)`
        : `Recurring deduction created for ${rows.length} months`;
    }

    res.json({
      id: result.insertId,
      count: rows.length,
      message,
    });
  } catch (err) {
    if (connection) {
      try { await connection.rollback(); } catch (_) {}
    }
    console.error("POST /deduction error:", err);
    if (err.code === "DEACTIVATED_EMPLOYEE") return res.status(400).json({ error: err.message });
    res.status(500).json({ error: err.message });
  } finally {
    if (connection) connection.release();
  }
});

router.put("/:id", authMiddleware, requirePermission("deduction", "edit"), async (req, res) => {
  let connection = null;
  try {
    const { id } = req.params;
    const {
      employee_id,
      deduction_option_id,
      amount,
      start_date: rawStartDate,
      description,
      apply_to_following,
    } = req.body;
    const userId = req.user.id;
    const userRole = req.user.role;

    if (!rawStartDate) {
      return res.status(400).json({ error: "Start date is required" });
    }

    const start_date = formatDateForMySQL(rawStartDate);
    await ensureEmployeeCanReceivePayrollItem(employee_id, start_date);

    const startDateObj = new Date(start_date);
    const month = startDateObj.getMonth() + 1;
    const year = startDateObj.getFullYear();
    const locked = await isMonthLocked(month, year);

    if (locked && userRole !== "admin") {
      return res.status(403).json({ error: "This month is locked. Only admin can edit." });
    }

    // Original row (needed to find the following rows of the same series)
    const [origRows] = await pool.query(
      "SELECT employee_id, deduction_option_id, amount, description, start_date FROM deductions WHERE id = ?",
      [id]
    );
    if (origRows.length === 0) {
      return res.status(404).json({ message: "Deduction not found" });
    }
    const orig = origRows[0];

    // Find following rows (same employee + type + amount + description, later start_date)
    let followingRows = [];
    if (apply_to_following) {
      if (
        String(orig.employee_id) !== String(employee_id) ||
        String(orig.deduction_option_id) !== String(deduction_option_id)
      ) {
        return res.status(400).json({
          error: "Employee and deduction type cannot be changed when applying to following months",
        });
      }

      const [found] = await pool.query(
        `
        SELECT id, start_date
        FROM deductions
        WHERE employee_id = ?
          AND deduction_option_id = ?
          AND amount = ?
          AND description <=> ?
          AND start_date > ?
          AND id <> ?
        ORDER BY start_date ASC
        `,
        [
          orig.employee_id,
          orig.deduction_option_id,
          orig.amount,
          orig.description,
          orig.start_date,
          id,
        ]
      );
      followingRows = found;

      // Month lock check for every following month
      for (const row of followingRows) {
        const d = new Date(row.start_date);
        const m = d.getMonth() + 1;
        const y = d.getFullYear();
        const rowLocked = await isMonthLocked(m, y);
        if (rowLocked && userRole !== "admin") {
          return res.status(403).json({
            error: `Month ${y}-${String(m).padStart(2, "0")} is locked. Only admin can edit.`,
          });
        }
      }
    }

    const [companySettings] = await pool.query('SELECT salary_start_day, salary_end_day FROM company_settings LIMIT 1');
    const { salary_start_day, salary_end_day } = companySettings[0];
    const period = getSalaryPeriodForDate(start_date, salary_start_day, salary_end_day);
    const monthYearStr = `${period.year}-${String(period.month).padStart(2, '0')}-01`;

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [result] = await connection.query(
      `
      UPDATE deductions 
      SET employee_id = ?, deduction_option_id = ?, amount = ?, start_date = ?, month_year = ?, 
          description = ?, updated_by = ?, updated_at = NOW() 
      WHERE id = ?
      `,
      [employee_id, deduction_option_id, parseFloat(amount), start_date, monthYearStr, description || null, userId, id]
    );

    if (result.affectedRows === 0) {
      await connection.rollback();
      return res.status(404).json({ message: "Deduction not found" });
    }

    // Apply new amount + description to following months
    if (followingRows.length > 0) {
      const ids = followingRows.map((r) => r.id);
      await connection.query(
        `
        UPDATE deductions
        SET amount = ?, description = ?, updated_by = ?, updated_at = NOW()
        WHERE id IN (?)
        `,
        [parseFloat(amount), description || null, userId, ids]
      );
    }

    await connection.commit();

    res.json({
      message:
        followingRows.length > 0
          ? `Deduction updated for this month and ${followingRows.length} following month(s)`
          : "Deduction updated successfully",
      updatedFollowing: followingRows.length,
    });
  } catch (err) {
    if (connection) {
      try { await connection.rollback(); } catch (_) {}
    }
    console.error("PUT /deduction/:id error:", err);
    if (err.code === "DEACTIVATED_EMPLOYEE") return res.status(400).json({ error: err.message });
    res.status(500).json({ error: err.message });
  } finally {
    if (connection) connection.release();
  }
});

router.delete("/:id", authMiddleware, requirePermission("deduction", "delete"), async (req, res) => {
  try {
    const { id } = req.params;
    const userRole = req.user.role;

    const [rows] = await pool.query("SELECT start_date FROM deductions WHERE id = ?", [id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: "Deduction not found" });
    }

    const startDateObj = new Date(rows[0].start_date);
    const month = startDateObj.getMonth() + 1;
    const year = startDateObj.getFullYear();
    const locked = await isMonthLocked(month, year);

    if (locked && userRole !== "admin") {
      return res.status(403).json({ error: "This month is locked. Only admin can delete." });
    }

    await pool.query("DELETE FROM deductions WHERE id = ?", [id]);
    res.json({ id, message: "Deduction deleted successfully" });
  } catch (err) {
    console.error("DELETE /deduction/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.get("/period/list", authMiddleware, requirePermission("deduction", "view"), async (req, res) => {
  const { dateFrom, dateTo, employeeId } = req.query;

  if (!dateFrom || !dateTo) {
    return res.status(400).json({ error: "dateFrom and dateTo are required" });
  }

  try {
    let query = `
      SELECT 
        d.id,
        d.employee_id,
        e.employeeId,
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS name,
        d.deduction_type_id,
        dt.name AS deduction_type,
        d.amount,
        d.start_date,
        d.end_date,
        d.reason,
        d.created_at
      FROM deductions d
      LEFT JOIN employees e ON d.employee_id = e.id
      LEFT JOIN deduction_types dt ON d.deduction_type_id = dt.id
      WHERE d.start_date <= ? AND (d.end_date IS NULL OR d.end_date >= ?)
    `;
    let params = [dateTo, dateFrom];

    if (employeeId) {
      query += " AND d.employee_id = ?";
      params.push(employeeId);
    }

    query += " ORDER BY d.start_date DESC";

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    console.error("GET /period/list error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post('/import', authMiddleware, uploadToS3.single('file'), async (req, res) => {
  // 1. Check if Multer successfully uploaded to S3
  const s3Key = req.file?.key;
  if (!s3Key) return res.status(400).json({ error: 'CSV file is required' });

  const userId = req.user.id;
  const userRole = req.user.role;
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // 2. Fetch file from S3
    const command = new GetObjectCommand({
      Bucket: process.env.AWS_BUCKET_NAME,
      Key: s3Key,
    });
    const response = await s3.send(command);
    const s3Stream = response.Body;

    // 3. Parse CSV Stream
    const rows = await new Promise((resolve, reject) => {
      const data = [];
      s3Stream
        .pipe(csv({
          mapHeaders: ({ header }) => header.trim().replace(/^\uFEFF/, '')
        }))
        .on('data', (row) => data.push(row))
        .on('end', () => data.length === 0 ? reject(new Error('CSV file is empty')) : resolve(data))
        .on('error', (err) => reject(err));
    });

    // 4. Load Master Data for mapping
    const [settings] = await connection.query("SELECT salary_start_day, salary_end_day FROM company_settings LIMIT 1");
    const { salary_start_day, salary_end_day } = settings[0];

    const [employees] = await connection.query("SELECT id, employeeId FROM employees");
    const [deductionOptions] = await connection.query("SELECT id, name FROM deduction_options");

    const employeeMap = new Map();
    employees.forEach(e => {
        const idStr = String(e.employeeId).trim();
        employeeMap.set(idStr, e.id);
        // Also map numeric version to handle Excel stripping leading zeros
        if (!isNaN(idStr) && idStr !== "") {
            employeeMap.set(Number(idStr).toString(), e.id);
        }
    });
    const deductionMap = Object.fromEntries(deductionOptions.map((d) => [d.name.toLowerCase().trim(), d.id]));

    console.log(`Import: Processing ${rows.length} rows. Mapping found: ${Object.keys(employeeMap).length} employees, ${Object.keys(deductionMap).length} types.`);

    const results = [];
    const errors = [];

    // 5. Process Rows
    for (const [index, row] of rows.entries()) {
      const rowNum = index + 2;
      try {
        // Skip empty rows
        if (!Object.values(row).some(val => val !== null && val !== undefined && String(val).trim() !== "")) {
            continue;
        }

        if (!row.employeeId || !row.deductionType || !row.amount || !row.date) {
          const foundKeys = Object.keys(row).join(', ');
          throw new Error(`Missing required fields. Found columns: [${foundKeys}]. Expected: [employeeId, deductionType, amount, date]`);
        }

        const employeeIdSearch = String(row.employeeId).trim();
        const empId = employeeMap.get(employeeIdSearch) || employeeMap.get(Number(employeeIdSearch).toString());
        if (!empId) throw new Error(`Employee ID "${employeeIdSearch}" not found in system`);

        const deductionId = deductionMap[row.deductionType.toLowerCase().trim()];
        if (!deductionId) throw new Error(`Deduction Type "${row.deductionType}" not found`);

        const start_date = formatDateForMySQL(row.date);
        await ensureEmployeeCanReceivePayrollItem(empId, start_date, connection);
        const dateObj = new Date(start_date);
        
        // Month Lock Check
        const locked = await isMonthLocked(dateObj.getMonth() + 1, dateObj.getFullYear());
        if (locked && userRole !== "admin") throw new Error(`Month is locked`);

        // Period Calculation
        const period = getSalaryPeriodForDate(start_date, salary_start_day, salary_end_day);
        const monthYearStr = `${period.year}-${String(period.month).padStart(2, "0")}-01`;

        results.push([
          empId, deductionId, start_date, monthYearStr, 
          parseFloat(row.amount), row.description || "S3 Import",
          userId, userId, new Date(), new Date()
        ]);
      } catch (err) {
        errors.push(`Row ${rowNum}: ${err.message}`);
      }
    }

    // 6. Bulk Insert
    if (results.length > 0) {
      console.log(`Importing ${results.length} records into deductions table...`);
      await connection.query(
        `INSERT INTO deductions 
        (employee_id, deduction_option_id, start_date, month_year, amount, description, created_by, updated_by, created_at, updated_at) 
        VALUES ?`,
        [results]
      );
    } else if (errors.length === 0) {
      console.warn("No valid records found to import.");
    }

    await connection.commit();
    res.json({
      success: true,
      message: `${results.length} records imported successfully.${errors.length > 0 ? ` ${errors.length} rows failed.` : ''}`,
      errorCount: errors.length,
      errors: errors
    });

  } catch (err) {
    await connection.rollback();
    res.status(400).json({ error: err.message });
  } finally {
    connection.release();
  }
});

module.exports = router;
