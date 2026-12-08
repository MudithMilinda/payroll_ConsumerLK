const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const { allowedBranchIds, appendEmployeeBranchScope, canAccessEmployeeBranch } = require("../utils/branchFeatureScope");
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
    const error = new Error("Cannot add advance payment outside the employee's active employment period");
    error.code = "DEACTIVATED_EMPLOYEE";
    throw error;
  }
}

router.get("/", authMiddleware, requirePermission("advance", "view"), async (req, res) => {
  try {
    const { month, year, dateFrom, dateTo } = req.query;

    let query = `
      SELECT 
        ap.id,
        e.id AS employee_id,
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstname, ' ', e.lastname)) AS employee_name,
        e.employeeId,
        e.branchId AS branch_id, b.name AS branch_name,
        e.departmentId AS department_id, d.name AS department_name,
        ao.id AS advance_option_id,
        ao.name AS advance_option_name,
        ap.payment_date,
        ap.amount,
        ap.description
      FROM advance_payments ap
      JOIN employees e ON ap.employee_id = e.id
      JOIN advance_option ao ON ap.advance_option_id = ao.id
      LEFT JOIN branches b ON b.id = e.branchId
      LEFT JOIN departments d ON d.id = e.departmentId
      WHERE (e.status = 'active' OR e.deactivation_date >= ?)
    `;
    let params = [];

    if (dateFrom && dateTo) {
      query += " AND ap.payment_date BETWEEN ? AND ?";
      params = [dateFrom, dateFrom, dateTo];
    } else if (month && year) {
      const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
      query += " AND MONTH(ap.payment_date) = ? AND YEAR(ap.payment_date) = ?";
      params = [monthStart, month, year];
    } else {
      return res.status(400).json({ error: "Month/year or dateFrom/dateTo are required" });
    }

    const allowedBranches = allowedBranchIds(req, "advance");
    if (allowedBranches !== null) {
      if (!allowedBranches.length) query += " AND 1 = 0";
      else { query += " AND e.branchId IN (?)"; params.push(allowedBranches); }
    }

    query += " ORDER BY ap.payment_date DESC";

    const [results] = await pool.query(query, params);
    res.json(results);
  } catch (err) {
    console.error("GET /advance-payment error:", err);
    res.status(500).json({ error: err.message });
  }
});

// Advance Payment's employee picker has its own branch scope. Do not use the
// generic employee route here because it may allow a wider feature scope.
router.get("/employees", authMiddleware, requirePermission("advance", "view"), async (req, res) => {
  try {
    let query = `
      SELECT e.id, e.employeeId, e.status, e.phone, e.nic, e.staffTypeId,
             e.dateJoined AS joinDate, d.name AS department, des.name AS position,
             COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.title, ' ', e.firstName, ' ', e.lastName)) AS name
      FROM employees e
      LEFT JOIN departments d ON d.id = e.departmentId
      LEFT JOIN designations des ON des.id = e.designationId
      WHERE e.status = 'active'
    `;
    let params = [];
    ({ query, params } = appendEmployeeBranchScope(req, "advance", query, params));
    query += " ORDER BY e.employeeId ASC";
    const [employees] = await pool.query(query, params);
    res.json(employees);
  } catch (err) {
    console.error("GET /advance-payment/employees error:", err);
    res.status(500).json({ error: "Failed to fetch advance employees" });
  }
});

router.post("/create", authMiddleware, requirePermission("advance", "create"), async (req, res) => {
  try {
    const { employee_id, advance_option_id, payment_date: rawPaymentDate, amount, description } = req.body;
    const userId = req.user.id;
    const userRole = req.user.role;

    if (!employee_id || !advance_option_id || !rawPaymentDate || !amount) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    if (!await canAccessEmployeeBranch(pool, req, "advance", employee_id)) {
      return res.status(403).json({ error: "The selected employee is outside your Advance branch access" });
    }

    const payment_date = formatDateForMySQL(rawPaymentDate);
    await ensureEmployeeCanReceivePayrollItem(employee_id, payment_date);

    const paymentDateObj = new Date(payment_date);
    const month = paymentDateObj.getMonth() + 1;
    const year = paymentDateObj.getFullYear();

    const locked = await isMonthLocked(month, year);
    if (locked && userRole !== "admin") {
      return res.status(403).json({ error: "This month is locked. Only admin can create." });
    }

    const [companySettings] = await pool.query('SELECT salary_start_day, salary_end_day FROM company_settings LIMIT 1');
    const { salary_start_day, salary_end_day } = companySettings[0];
    const period = getSalaryPeriodForDate(payment_date, salary_start_day, salary_end_day);
    const monthYearStr = `${period.year}-${String(period.month).padStart(2, '0')}-01`;

    const [result] = await pool.query(
      `
      INSERT INTO advance_payments 
      (employee_id, advance_option_id, payment_date, month_year, amount, description, created_by, updated_by, created_at, updated_at) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
      `,
      [employee_id, advance_option_id, payment_date, monthYearStr, parseFloat(amount), description || null, userId, userId]
    );

    res.json({ id: result.insertId, message: "Advance payment created successfully" });
  } catch (err) {
    console.error("POST /advance-payment error:", err);
    if (err.code === "DEACTIVATED_EMPLOYEE") return res.status(400).json({ error: err.message });
    res.status(500).json({ error: err.message });
  }
});

router.put("/:id", authMiddleware, requirePermission("advance", "edit"), async (req, res) => {
  try {
    const { id } = req.params;
    const { employee_id, advance_option_id, amount, payment_date: rawPaymentDate, description } = req.body;
    const userId = req.user.id;
    const userRole = req.user.role;

    if (!rawPaymentDate) {
      return res.status(400).json({ error: "Payment date is required" });
    }

    const payment_date = formatDateForMySQL(rawPaymentDate);
    await ensureEmployeeCanReceivePayrollItem(employee_id, payment_date);
    const paymentDateObj = new Date(payment_date);
    const month = paymentDateObj.getMonth() + 1;
    const year = paymentDateObj.getFullYear();
    const locked = await isMonthLocked(month, year);
    if (locked && userRole !== "admin") {
      return res.status(403).json({ error: "This month is locked. Only admin can edit." });
    }

    const [companySettings] = await pool.query('SELECT salary_start_day, salary_end_day FROM company_settings LIMIT 1');
    const { salary_start_day, salary_end_day } = companySettings[0];
    const period = getSalaryPeriodForDate(payment_date, salary_start_day, salary_end_day);
    const monthYearStr = `${period.year}-${String(period.month).padStart(2, '0')}-01`;

    const [result] = await pool.query(
      `
      UPDATE advance_payments 
      SET employee_id = ?, 
          advance_option_id = ?, 
          amount = ?, 
          payment_date = ?, 
          month_year = ?, 
          description = ?, 
          updated_by = ?, 
          updated_at = NOW() 
      WHERE id = ?
      `,
      [employee_id, advance_option_id, parseFloat(amount), payment_date, monthYearStr, description || null, userId, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Advance payment not found" });
    }

    res.json({ message: "Advance payment updated successfully" });
  } catch (err) {
    console.error("PUT /advance-payment/:id error:", err);
    if (err.code === "DEACTIVATED_EMPLOYEE") return res.status(400).json({ error: err.message });
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id", authMiddleware, requirePermission("advance", "delete"), async (req, res) => {
  try {
    const { id } = req.params;
    const userRole = req.user.role;

    // Keep a snapshot for the activity log before this row is removed.
    // A DELETE request has no body, so without this the audit trail cannot
    // show the deleted payment's data.
    const [rows] = await pool.query("SELECT * FROM advance_payments WHERE id = ?", [id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: "Advance payment not found" });
    }

    res.locals.activityLogDetails = {
      deleted_record: rows[0],
    };

    const paymentDateObj = new Date(rows[0].payment_date);
    const month = paymentDateObj.getMonth() + 1;
    const year = paymentDateObj.getFullYear();
    const locked = await isMonthLocked(month, year);
    if (locked && userRole !== "admin") {
      return res.status(403).json({ error: "This month is locked. Only admin can delete." });
    }

    await pool.query("DELETE FROM advance_payments WHERE id = ?", [id]);
    res.json({ id, message: "Advance payment deleted successfully" });
  } catch (err) {
    console.error("DELETE /advance-payment/:id error:", err);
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

    const command = new GetObjectCommand({
      Bucket: process.env.AWS_BUCKET_NAME,
      Key: s3Key,
    });
    const response = await s3.send(command);
    const s3Stream = response.Body;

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

    const [settings] = await connection.query("SELECT salary_start_day, salary_end_day FROM company_settings LIMIT 1");
    if (settings.length === 0) throw new Error("Company settings not found");
    const { salary_start_day, salary_end_day } = settings[0];

    const [employees] = await connection.query("SELECT id, employeeId FROM employees");
    const [advanceOptions] = await connection.query("SELECT id, name FROM advance_option");

    const employeeMap = new Map();
    employees.forEach(e => {
        const idStr = String(e.employeeId).trim();
        employeeMap.set(idStr, e.id);
        if (!isNaN(idStr) && idStr !== "") {
            employeeMap.set(Number(idStr).toString(), e.id);
        }
    });

    const advanceMap = Object.fromEntries(advanceOptions.map((ao) => [ao.name.toLowerCase().trim(), ao.id]));

    const results = [];
    // Keep the resolved values alongside the bulk-insert arrays. These are
    // written to the activity log after the transaction commits so an import
    // can be audited as the actual records that were inserted.
    const importedRecords = [];
    const errors = [];

    for (const [index, row] of rows.entries()) {
      const rowNum = index + 2;
      try {
        if (!Object.values(row).some(val => val !== null && val !== undefined && String(val).trim() !== "")) {
            continue;
        }

        const advanceType = row.advance_name || row.advanceType;

        if (!row.employeeId || !advanceType || !row.amount || !row.date) {
          const foundKeys = Object.keys(row).join(', ');
          throw new Error(`Missing required fields. Found columns: [${foundKeys}]. Expected: [employeeId, advance_name, amount, date]`);
        }

        const employeeIdSearch = String(row.employeeId).trim();
        const empId = employeeMap.get(employeeIdSearch) || employeeMap.get(Number(employeeIdSearch).toString());
        if (!empId) throw new Error(`Employee ID "${employeeIdSearch}" not found in system`);

        const advanceId = advanceMap[advanceType.toLowerCase().trim()];
        if (!advanceId) throw new Error(`Advance Type "${advanceType}" not found`);

        const payment_date = formatDateForMySQL(row.date);
        await ensureEmployeeCanReceivePayrollItem(empId, payment_date, connection);
        const dateObj = new Date(payment_date);
        
        const locked = await isMonthLocked(dateObj.getMonth() + 1, dateObj.getFullYear());
        if (locked && userRole !== "admin") throw new Error(`Month is locked`);

        const period = getSalaryPeriodForDate(payment_date, salary_start_day, salary_end_day);
        const monthYearStr = `${period.year}-${String(period.month).padStart(2, "0")}-01`;

        results.push([
          empId, advanceId, payment_date, monthYearStr, 
          parseFloat(row.amount), row.description || "Import",
          userId, userId, new Date(), new Date()
        ]);
        importedRecords.push({
          employee_id: empId,
          employee_code: employeeIdSearch,
          advance_option_id: advanceId,
          advance_name: advanceType.trim(),
          payment_date,
          salary_period: monthYearStr,
          amount: parseFloat(row.amount),
          description: row.description || "Import",
        });
      } catch (err) {
        errors.push(`Row ${rowNum}: ${err.message}`);
      }
    }

    if (results.length > 0) {
      await connection.query(
        `INSERT INTO advance_payments 
        (employee_id, advance_option_id, payment_date, month_year, amount, description, created_by, updated_by, created_at, updated_at) 
        VALUES ?`,
        [results]
      );
    }

    await connection.commit();
    res.locals.activityLogDetails = {
      event: "advance_payment_import",
      message: `${importedRecords.length} advance payment record(s) imported from ${req.file.originalname}.`,
      file_name: req.file.originalname,
      imported_records: importedRecords,
      failed_rows: errors,
    };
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

router.get("/period/list", authMiddleware, requirePermission("advance", "view"), async (req, res) => {
  const { dateFrom, dateTo, employeeId } = req.query;

  if (!dateFrom || !dateTo) {
    return res.status(400).json({ error: "dateFrom and dateTo are required" });
  }

  try {
    let query = `
      SELECT 
        ap.id,
        ap.employee_id,
        e.employeeId,
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS name,
        ap.amount,
        ap.payment_date,
        ap.repayment_start_date,
        ap.num_installments,
        ap.repaid_amount,
        ap.status,
        ap.reason,
        ap.created_at
      FROM advance_payments ap
      LEFT JOIN employees e ON ap.employee_id = e.id
      WHERE ap.payment_date >= ? AND ap.payment_date <= ?
    `;
    let params = [dateFrom, dateTo];

    if (employeeId) {
      query += " AND ap.employee_id = ?";
      params.push(employeeId);
    }

    query += " ORDER BY ap.payment_date DESC";

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    console.error("GET /period/list error:", err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
