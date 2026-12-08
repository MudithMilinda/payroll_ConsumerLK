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
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
      let folder = 'csv/';
      cb(null, `${folder}${file.fieldname}-${uniqueSuffix}${path.extname(file.originalname)}`);
    }
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /csv/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase());
    const mime = allowed.test(file.mimetype) || file.mimetype === 'text/csv' || file.mimetype === 'application/vnd.ms-excel';
    if (ext) return cb(null, true);
    cb(new Error('Only CSV files are allowed'));
  }
});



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
    const error = new Error("Cannot add commission outside the employee's active employment period");
    error.code = "DEACTIVATED_EMPLOYEE";
    throw error;
  }
}

router.get("/", authMiddleware, requirePermission("commission", "view"), async (req, res) => {
  try {
    const { month, year, dateFrom, dateTo } = req.query;
    let query = `
      SELECT 
        c.id,
        e.id AS employee_id,
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstname, ' ', e.lastname)) AS employee_name,
        e.employeeId,
        e.branchId AS branch_id, b.name AS branch_name,
        e.departmentId AS department_id, d.name AS department_name,
        c.commission_name,
        c.start_date,
        c.amount,
        c.description
      FROM commissions c
      JOIN employees e ON c.employee_id = e.id
      LEFT JOIN branches b ON b.id = e.branchId
      LEFT JOIN departments d ON d.id = e.departmentId
      WHERE (e.status = 'active' OR e.deactivation_date >= ?)
    `;
    let queryParams = [];

    if (dateFrom && dateTo) {
      query += ` AND c.start_date BETWEEN ? AND ?`;
      queryParams = [dateFrom, dateFrom, dateTo];
    } else if (month && year) {
      const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
      query += ` AND MONTH(c.start_date) = ? AND YEAR(c.start_date) = ?`;
      queryParams = [monthStart, month, year];
    } else {
      return res.status(400).json({ error: "Month/year or dateFrom/dateTo are required" });
    }

    const allowedBranches = allowedBranchIds(req, "commission");
    if (allowedBranches !== null) {
      if (!allowedBranches.length) query += " AND 1 = 0";
      else { query += " AND e.branchId IN (?)"; queryParams.push(allowedBranches); }
    }

    query += " ORDER BY c.start_date DESC";

    const [results] = await pool.query(query, queryParams);
    res.json(results);
  } catch (err) {
    console.error("GET /commission error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/create", authMiddleware, requirePermission("commission", "create"), async (req, res) => {
  try {
    const { employee_id, commission_name, start_date: rawStartDate, amount, description } = req.body;
    const userId = req.user.id;
    const userRole = req.user.role;

    if (!employee_id || !commission_name || !rawStartDate || !amount) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const start_date = formatDateForMySQL(rawStartDate);
    await ensureEmployeeCanReceivePayrollItem(employee_id, start_date);

    const startDateObj = new Date(start_date + "T00:00:00");
    const month = startDateObj.getMonth() + 1;
    const year = startDateObj.getFullYear();
    const locked = await isMonthLocked(month, year);
    if (locked && userRole !== "admin") {
      return res.status(403).json({ error: "This month is locked. Only admin can create." });
    }

    const [companySettings] = await pool.query('SELECT salary_start_day, salary_end_day FROM company_settings LIMIT 1');
    const { salary_start_day, salary_end_day } = companySettings[0];
    const period = getSalaryPeriodForDate(start_date, salary_start_day, salary_end_day);
    const monthYearStr = `${period.year}-${String(period.month).padStart(2, '0')}-01`;

    const [result] = await pool.query(
      `INSERT INTO commissions (employee_id, commission_name, start_date, month_year, amount, description, created_by, updated_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [employee_id, commission_name, start_date, monthYearStr, parseFloat(amount), description || null, userId, userId]
    );

    res.json({ id: result.insertId, message: "Commission created successfully" });
  } catch (err) {
    console.error("POST /commission error:", err);
    if (err.code === "DEACTIVATED_EMPLOYEE") return res.status(400).json({ error: err.message });
    res.status(500).json({ error: err.message });
  }
});
router.put("/:id", authMiddleware, requirePermission("commission", "edit"), async (req, res) => {
  try {
    const { id } = req.params;
    const { employee_id, commission_name, amount, start_date: rawStartDate, description } = req.body;
    const userId = req.user.id;
    const userRole = req.user.role;

    if (!rawStartDate) {
      return res.status(400).json({ error: "Start date is required" });
    }

    const start_date = formatDateForMySQL(rawStartDate);
    await ensureEmployeeCanReceivePayrollItem(employee_id, start_date);
    const startDateObj = new Date(start_date + "T00:00:00");
    const month = startDateObj.getMonth() + 1;
    const year = startDateObj.getFullYear();
    const locked = await isMonthLocked(month, year);
    if (locked && userRole !== "admin") {
      return res.status(403).json({ error: "This month is locked. Only admin can edit." });
    }

    const [companySettings] = await pool.query('SELECT salary_start_day, salary_end_day FROM company_settings LIMIT 1');
    const { salary_start_day, salary_end_day } = companySettings[0];
    const period = getSalaryPeriodForDate(start_date, salary_start_day, salary_end_day);
    const monthYearStr = `${period.year}-${String(period.month).padStart(2, '0')}-01`;

    const [result] = await pool.query(
      `UPDATE commissions 
       SET employee_id = ?, commission_name = ?, amount = ?, start_date = ?, month_year = ?, description = ?, updated_by = ?, updated_at = NOW() 
       WHERE id = ?`,
      [employee_id, commission_name, parseFloat(amount), start_date, monthYearStr, description || null, userId, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Commission not found" });
    }

    res.json({ message: "Commission updated successfully" });
  } catch (err) {
    console.error("PUT /commission/:id error:", err);
    if (err.code === "DEACTIVATED_EMPLOYEE") return res.status(400).json({ error: err.message });
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id", authMiddleware, requirePermission("commission", "delete"), async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const userRole = req.user.role;

    // Preserve the user-entered values before removing the row. The activity
    // logger uses this snapshot to show what was deleted.
    const [rows] = await pool.query("SELECT * FROM commissions WHERE id = ?", [id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: "Commission not found" });
    }

    res.locals.activityLogDetails = { deleted_record: rows[0] };

    const start_date = formatDateForMySQL(rows[0].start_date);
    const startDateObj = new Date(start_date + "T00:00:00");
    const month = startDateObj.getMonth() + 1;
    const year = startDateObj.getFullYear();
    const locked = await isMonthLocked(month, year);
    if (locked && userRole !== "admin") {
      return res.status(403).json({ error: "This month is locked. Only admin can delete." });
    }

    await pool.query("DELETE FROM commissions WHERE id = ?", [id]);
    res.json({ id, message: "Commission deleted successfully" });
  } catch (err) {
    console.error("DELETE /commission/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.get("/period/list", authMiddleware, requirePermission("commission", "view"), async (req, res) => {
  const { dateFrom, dateTo, employeeId } = req.query;

  if (!dateFrom || !dateTo) {
    return res.status(400).json({ error: "dateFrom and dateTo are required" });
  }

  try {
    let query = `
      SELECT 
        c.id,
        c.employee_id,
        e.employeeId,
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS name,
        c.commission_type,
        c.amount,
        c.sale_value,
        c.commission_rate,
        c.start_date,
        c.end_date,
        c.status,
        c.notes,
        c.created_at
      FROM commissions c
      LEFT JOIN employees e ON c.employee_id = e.id
      WHERE c.start_date <= ? AND (c.end_date IS NULL OR c.end_date >= ?)
    `;
    let params = [dateTo, dateFrom];

    if (employeeId) {
      query += " AND c.employee_id = ?";
      params.push(employeeId);
    }

    query += " ORDER BY c.start_date DESC";

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    console.error("GET /period/list error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/import", authMiddleware, uploadToS3.single("file"), async (req, res) => {
  const s3Key = req.file?.key;
  if (!s3Key) return res.status(400).json({ error: 'CSV file is required' });

  const userId = req.user.id;
  const userRole = req.user.role;
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // 1. Fetch file from S3
    const command = new GetObjectCommand({
      Bucket: process.env.AWS_BUCKET_NAME,
      Key: s3Key,
    });
    const response = await s3.send(command);
    const s3Stream = response.Body;

    // 2. Parse CSV Stream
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

    // 3. Load Master Data for mapping
    const [settings] = await connection.query("SELECT salary_start_day, salary_end_day FROM company_settings LIMIT 1");
    if (settings.length === 0) throw new Error("Company settings not found");
    const { salary_start_day, salary_end_day } = settings[0];

    const [employees] = await connection.query("SELECT id, employeeId FROM employees");
    const employeeMap = new Map();
    employees.forEach(e => {
        const idStr = String(e.employeeId).trim();
        employeeMap.set(idStr, e.id);
        if (!isNaN(idStr) && idStr !== "") {
            employeeMap.set(Number(idStr).toString(), e.id);
        }
    });

    const results = [];
    const errors = [];

    // 4. Process Rows
    for (const [index, row] of rows.entries()) {
      const rowNum = index + 2;
      try {
        // Skip empty rows
        if (!Object.values(row).some(val => val !== null && val !== undefined && String(val).trim() !== "")) {
            continue;
        }

        // Support both 'commission_name' and 'commissionType' for flexibility
        const commName = row.commission_name || row.commissionType;

        if (!row.employeeId || !commName || !row.amount || !row.date) {
          const foundKeys = Object.keys(row).join(', ');
          throw new Error(`Missing required fields. Found columns: [${foundKeys}]. Expected: [employeeId, commission_name, amount, date]`);
        }

        const employeeIdSearch = String(row.employeeId).trim();
        const empId = employeeMap.get(employeeIdSearch) || employeeMap.get(Number(employeeIdSearch).toString());
        if (!empId) throw new Error(`Employee ID "${employeeIdSearch}" not found in system`);

        const start_date = formatDateForMySQL(row.date);
        const dateObj = new Date(start_date);
        
        // Month Lock Check
        const locked = await isMonthLocked(dateObj.getMonth() + 1, dateObj.getFullYear());
        if (locked && userRole !== "admin") throw new Error(`Month is locked`);

        // Period Calculation
        const period = getSalaryPeriodForDate(start_date, salary_start_day, salary_end_day);
        const monthYearStr = `${period.year}-${String(period.month).padStart(2, "0")}-01`;

        results.push([
          empId, commName, start_date, monthYearStr, 
          parseFloat(row.amount), row.description || "Import",
          userId, userId, new Date(), new Date()
        ]);
      } catch (err) {
        errors.push(`Row ${rowNum}: ${err.message}`);
      }
    }

    // 5. Bulk Insert
    if (results.length > 0) {
      await connection.query(
        `INSERT INTO commissions 
        (employee_id, commission_name, start_date, month_year, amount, description, created_by, updated_by, created_at, updated_at) 
        VALUES ?`,
        [results]
      );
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
