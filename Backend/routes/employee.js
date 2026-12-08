const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const multer = require("multer");
const multerS3 = require("multer-s3");
const s3 = require("../config/awsConfig");
const path = require("path");
const csv = require("csv-parser");
const { Parser } = require("json2csv");
const fs = require("fs");
const { GetObjectCommand } = require("@aws-sdk/client-s3");
const { Readable } = require("stream");
const { getSignedUrlForKey } = require("../utils/s3Utils");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission"); // 🔽 added
const { allowedBranchIds } = require("../utils/branchFeatureScope");
const {
  closeCurrentEmploymentPeriod,
  ensureInitialEmploymentPeriod,
  startRejoinedEmploymentPeriod,
  toDateOnly,
} = require("../utils/employmentPeriods");

router.use(authMiddleware);

let nicknameSchemaReady;
const ensureNicknameSchema = () => {
  if (!nicknameSchemaReady) {
    nicknameSchemaReady = (async () => {
      const [columns] = await pool.query("SHOW COLUMNS FROM employees LIKE 'nickname'");
      if (!columns.length) {
        await pool.query("ALTER TABLE employees ADD COLUMN nickname VARCHAR(100) NULL AFTER lastName");
      }
      const [whatsappColumns] = await pool.query("SHOW COLUMNS FROM employees LIKE 'whatsapp_number'");
      if (!whatsappColumns.length) {
        try { await pool.query("ALTER TABLE employees ADD COLUMN whatsapp_number VARCHAR(20) NULL AFTER phone"); }
        catch (error) { if (error.code !== "ER_DUP_FIELDNAME") throw error; }
      }
    })().catch((error) => {
      nicknameSchemaReady = null;
      throw error;
    });
  }
  return nicknameSchemaReady;
};

router.use(async (req, res, next) => {
  try {
    await ensureNicknameSchema();
    next();
  } catch (error) {
    next(error);
  }
});

const normalizeIdArray = (value) => {
  if (!value) return [];
  let arr = [];
  if (Array.isArray(value)) {
    arr = value;
  } else if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      arr = Array.isArray(parsed) ? parsed : [parsed];
    } catch (err) {
      arr = value.split(',').map((v) => v.trim()).filter(Boolean);
    }
  } else {
    arr = [value];
  }
  return [...new Set(arr.map((v) => String(v).trim()).filter(Boolean))];
};

// A default salary cycle is the company-wide payroll cycle.  New employees
// should receive it immediately so they are available in salary generation
// without a separate assignment step.
const assignDefaultSalaryCycleToEmployee = async (connection, employeeId, userId) => {
  const [[defaultCycle]] = await connection.query(
    `SELECT id
     FROM salary_cycles
     WHERE is_default = 1 AND is_active = 1
     LIMIT 1`
  );

  if (!defaultCycle) return;

  await connection.query(
    `INSERT INTO employee_salary_cycle_assignments
      (employee_id, salary_cycle_id, effective_from, is_active, created_by)
     VALUES (?, ?, CURDATE(), 1, ?)
     ON DUPLICATE KEY UPDATE
       salary_cycle_id = VALUES(salary_cycle_id),
       effective_from = VALUES(effective_from),
       is_active = 1,
       created_by = VALUES(created_by)`,
    [employeeId, defaultCycle.id, userId || null]
  );
};

const uploadToS3 = multer({
  storage: multerS3({
    s3: s3,
    bucket: process.env.AWS_BUCKET_NAME,
    metadata: (req, file, cb) => cb(null, { fieldName: file.fieldname }),
    key: (req, file, cb) => {
      const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
      let folder = "";

      if (file.mimetype.includes('csv')) {
        folder = 'csv/';
      } else if (file.fieldname === 'image') {
        folder = 'employee/profile/';
      } else if (file.fieldname === 'files') {
        folder = 'employee/documents/';
      } else {
        folder = 'employee/other/';
      }

      cb(
        null,
        `${folder}${file.fieldname}-${uniqueSuffix}${path.extname(file.originalname)}`
      );
    }

  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|pdf|doc|docx|mp4|mov|csv/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase());
    const isCsv = path.extname(file.originalname).toLowerCase() === '.csv';
    const mime = allowed.test(file.mimetype) || (isCsv && /excel|csv|octet-stream/.test(file.mimetype));

    if (ext && (mime || isCsv)) return cb(null, true);
    cb(new Error('Only images, documents, videos, and CSV files are allowed'));
  }
});

// 🔽 view permission required
router.get('/options', requirePermission('employee.view'), async (req, res) => {
  try {
    const { departmentId } = req.query;
    const [branches] = await pool.query('SELECT id, name FROM branches');
    const [departments] = await pool.query('SELECT id, name FROM departments');
    const [designations] = await pool.query('SELECT id, name FROM designations');
    const [employeeTypes] = await pool.query('SELECT id, name FROM employee_types');
    const [paymentMethods] = await pool.query('SELECT id, method_name FROM payment_methods');

    let overtimeQuery = `
      SELECT
        os.id,
        os.overtime_type,
        os.day_type AS dayType,
        os.department_id AS departmentId,
        ht.name AS holidayTypeName
      FROM overtime_settings os
      LEFT JOIN holiday_types ht ON os.holiday_type_id = ht.id
    `;
    const params = [];
    if (departmentId) {
      overtimeQuery += ' WHERE os.department_id = ?';
      params.push(departmentId);
    }
    const [overtimesettings] = await pool.query(overtimeQuery, params);

    res.json({
      branches: branches.map(b => ({ ...b, id: String(b.id) })),
      departments: departments.map(d => ({ ...d, id: String(d.id) })),
      designations: designations.map(d => ({ ...d, id: String(d.id) })),
      employeeTypes: employeeTypes.map(t => ({ ...t, id: String(t.id) })),
      paymentMethods: paymentMethods.map(pm => ({
        id: String(pm.id),
        name: pm.method_name
      })),
      overtimesettings: overtimesettings.map(o => ({
        ...o,
        id: String(o.id),
        departmentId: String(o.departmentId),
      }))
    });
  } catch (err) {
    console.error('Error fetching options:', err);
    res.status(500).json({ error: 'Failed to fetch options' });
  }
});

// 🔽 view permission required — this is the main list endpoint used by Employee.js
router.get('/', requirePermission('employee.view'), async (req, res) => {
  try {
    const { status } = req.query;
    let query = `
   SELECT 
        e.id,
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.title, ' ', e.firstName, ' ', e.lastName)) AS name,
        e.nickname,
        e.email,
        d.name AS department,
        des.name AS position,
        e.phone,
        e.nic,
        e.employeeId,
        e.card_id,
        e.accountNumber,
        e.bankLocation,
        e.bankName,
        e.accountHolderName,
        bs.basic_salary AS basicSalary, 
        e.dateJoined AS joinDate,
        COALESCE(
          (SELECT DATE_FORMAT(ep.start_date, '%Y-%m-%d') FROM employee_employment_periods ep
           WHERE ep.employee_id = e.id
           ORDER BY ep.start_date DESC, ep.id DESC LIMIT 1 OFFSET 1),
          DATE_FORMAT(e.earlier_joined_date, '%Y-%m-%d')
        ) AS earlierJoinedDate,
        e.image,
        e.status,
        e.deactivation_date,
        e.salary_type,
        e.rating,
        e.branchId,
        e.departmentId,
        e.designationId,
        e.staffTypeId
      FROM employees e
      LEFT JOIN departments d ON e.departmentId = d.id
      LEFT JOIN designations des ON e.designationId = des.id
      LEFT JOIN basic_salaries bs ON bs.id = (
        SELECT id FROM basic_salaries 
        WHERE employee_id = e.employeeId 
          AND effective_from <= CURDATE()
        ORDER BY effective_from DESC, id DESC 
        LIMIT 1
      )
    `;

    const params = [];
    const where = ["1 = 1"];
    if (status) {
      where.push("e.status = ?");
      params.push(status);
    }
    const allowedBranches = allowedBranchIds(req, "employee");
    if (allowedBranches !== null) {
      if (!allowedBranches.length) where.push("1 = 0");
      else { where.push("e.branchId IN (?)"); params.push(allowedBranches); }
    }
    query += ` WHERE ${where.join(" AND ")}`;

    const [employees] = await pool.query(query, params);

    for (let emp of employees) {
      if (emp.image) {
        emp.imageUrl = await getSignedUrlForKey(emp.image.replace(`https://${process.env.AWS_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/`, ''));
      }
    }

    res.json(employees);
  } catch (err) {
    console.error('Error fetching employees:', err);
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
});

// 🔽 view permission required
router.get('/export', requirePermission('employee.view'), async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT 
        e.id,
        e.title,
        e.firstName,
        e.lastName,
        e.nic,
        e.phone,
        e.gender,
        e.dateOfBirth,
        e.email,
        e.address,
        e.emergencyContactName,
        e.emergencyContactPhone,
        e.emergencyContactRelationship,
        e.employeeId,
        e.card_id,
        e.epf_active,
        e.epfNo,
        e.epf_applicable_month,
        b.name AS branch,
        d.name AS department,
        des.name AS designation,
        GROUP_CONCAT(DISTINCT et.name ORDER BY et.name SEPARATOR ', ') AS employeeType,
        pm.method_name AS paymentMethod,
        e.dateJoined,
        e.accountHolderName,
        e.bankName,
        e.bankCode,
        e.bankLocation,
        e.status,
        e.rating,
        e.deactivation_reason,
        e.deactivation_date,
        e.deactivation_note
      FROM employees e
      LEFT JOIN branches b ON e.branchId = b.id
      LEFT JOIN departments d ON e.departmentId = d.id
      LEFT JOIN designations des ON e.designationId = des.id
      LEFT JOIN employee_employee_types eet ON e.id = eet.employee_id
      LEFT JOIN employee_types et ON eet.employee_type_id = et.id
      LEFT JOIN payment_methods pm ON e.paymentMethodId = pm.id
      GROUP BY
        e.id,
        e.title,
        e.firstName,
        e.lastName,
        e.nic,
        e.phone,
        e.gender,
        e.dateOfBirth,
        e.email,
        e.address,
        e.emergencyContactName,
        e.emergencyContactPhone,
        e.emergencyContactRelationship,
        e.employeeId,
        e.card_id,
        e.epf_active,
        e.epfNo,
        e.epf_applicable_month,
        b.name,
        d.name,
        des.name,
        pm.method_name,
        e.dateJoined,
        e.accountHolderName,
        e.bankName,
        e.bankCode,
        e.bankLocation,
        e.status,
        e.rating,
        e.deactivation_reason,
        e.deactivation_date,
        e.deactivation_note
    `);

    const fields = Object.keys(rows[0] || {});
    const csvData = new Parser({ fields }).parse(rows);

    res.header('Content-Type', 'text/csv');
    res.header('Content-Disposition', 'attachment; filename=employees.csv');
    res.status(200).send(csvData);
  } catch (err) {
    console.error('Export error:', err);
    res.status(500).json({ error: 'Error exporting CSV' });
  }
});

// 🔽 deactivate/rejoin actions gated on employee_activation.edit
router.put('/deactivate/:id', requirePermission('employee_activation.edit'), async (req, res) => {
  const { id } = req.params;
  const { reason, date, note } = req.body;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) {
    return res.status(400).json({ success: false, message: "A valid deactivation date is required" });
  }

  try {
    // Block deactivation if there's an unpaid active loan
    const [activeLoans] = await pool.query(
      `
      SELECT 
        l.id,
        l.loanID,
        l.finalAmount,
        (l.finalAmount - IFNULL(SUM(CASE WHEN lp.status = 'paid' THEN lp.payment_amount ELSE 0 END), 0)) AS remainingBalance
      FROM loans l
      LEFT JOIN loan_payments lp ON l.id = lp.loan_id
      WHERE l.employee_id = ? AND l.status IN ('approved', 'pending')
      GROUP BY l.id
      HAVING remainingBalance > 0
      `,
      [id]
    );

    if (activeLoans.length > 0) {
      const loan = activeLoans[0];
      return res.status(400).json({
        success: false,
        error: 'active_loan_exists',
        message: `Cannot deactivate this employee. Active loan (${loan.loanID}) still has Rs. ${Number(loan.remainingBalance).toLocaleString()} remaining balance. The loan must be fully paid before deactivation.`
      });
    }

    // Block deactivation if there are assets still assigned (not returned)
    const [assignedAssets] = await pool.query(
      `
      SELECT 
        aa.id AS assignment_id,
        a.item_name,
        a.asset_code,
        aa.qty
      FROM asset_assignments aa
      JOIN assets a ON aa.asset_id = a.id
      WHERE aa.employee_id = ? AND aa.actual_return_date IS NULL
      `,
      [id]
    );

    if (assignedAssets.length > 0) {
      const assetList = assignedAssets
        .map(a => `${a.item_name} (${a.asset_code}) x${a.qty}`)
        .join(', ');
      return res.status(400).json({
        success: false,
        error: 'assets_assigned',
        message: `Cannot deactivate this employee. The following assets are still assigned and must be returned first: ${assetList}`
      });
    }
    
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [employeeRows] = await connection.query(
        "SELECT status FROM employees WHERE id = ? FOR UPDATE",
        [id],
      );
      if (!employeeRows.length || employeeRows[0].status !== "active") {
        await connection.rollback();
        return res.status(400).json({ success: false, message: "Only an active employee can be deactivated" });
      }

      const query = `
            UPDATE employees 
            SET 
                status = 'inactive', 
                deactivation_reason = ?, 
                deactivation_date = ?, 
                deactivation_note = ? 
            WHERE id = ?`;

      await closeCurrentEmploymentPeriod(id, date, reason, connection);
      await connection.execute(query, [reason, date, note, id]);
      await connection.commit();
    } catch (transactionError) {
      await connection.rollback();
      throw transactionError;
    } finally {
      connection.release();
    }

    res.status(200).json({
      success: true,
      message: "Employee deactivated successfully"
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/deactivate/:id/date', requirePermission('employee_activation.edit'), async (req, res) => {
  const { id } = req.params;
  const { date } = req.body;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) {
    return res.status(400).json({ message: 'A valid deactivation date is required' });
  }

  try {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [result] = await connection.execute(
        `UPDATE employees
         SET deactivation_date = ?
         WHERE id = ? AND status = 'inactive'`,
        [date, id],
      );
      if (result.affectedRows === 0) {
        await connection.rollback();
        return res.status(404).json({ message: 'Inactive employee not found' });
      }
      await ensureInitialEmploymentPeriod(id, connection);
      await connection.query(
        `UPDATE employee_employment_periods
         SET end_date = ?
         WHERE employee_id = ? AND end_date IS NOT NULL
         ORDER BY end_date DESC
         LIMIT 1`,
        [date, id],
      );
      await connection.commit();
    } catch (transactionError) {
      await connection.rollback();
      throw transactionError;
    } finally {
      connection.release();
    }

    res.json({ success: true, message: 'Deactivation date updated successfully', deactivation_date: date });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/rejoin/:id', requirePermission('employee_activation.edit'), async (req, res) => {
  const { id } = req.params;
  const { dateJoined } = req.body;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateJoined || ''))) {
    return res.status(400).json({ success: false, message: "A valid rejoin date is required" });
  }

  try {
    const query = `
            UPDATE employees 
            SET 
                status = 'pending_rejoin', 
                pending_rejoin_date = COALESCE(?, dateJoined)
            WHERE id = ? AND status = 'inactive'`;

    const [result] = await pool.execute(query, [dateJoined, id]);
    if (!result.affectedRows) {
      return res.status(400).json({ success: false, message: "Only a deactivated employee can submit a rejoin request" });
    }

    res.status(200).json({
      success: true,
      message: "Employee rejoin request submitted for admin approval"
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 🔽 view permission required
router.get('/rejoin-requests', requirePermission('employee_activation.view'), async (req, res) => {
  try {
    const [requests] = await pool.query(`
      SELECT 
        e.id, 
        COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.title, ' ', e.firstName, ' ', e.lastName)) AS name,
        e.nickname,
        e.employeeId, 
        e.email, 
        e.phone, 
        d.name AS department,
        e.pending_rejoin_date AS pendingRejoinDate,
        e.deactivation_date AS deactivationDate,
        e.deactivation_reason AS deactivationReason,
        e.dateJoined AS earlierJoinedDate
      FROM employees e
      LEFT JOIN departments d ON e.departmentId = d.id
      WHERE e.status = 'pending_rejoin'
    `);
    res.json(requests);
  } catch (err) {
    console.error('Error fetching rejoin requests:', err);
    res.status(500).json({ error: 'Failed to fetch rejoin requests' });
  }
});

// Approve a rejoin request as an admin or superadmin.
router.post('/rejoin/approve/:id', async (req, res) => {
  if (!['admin', 'superadmin'].includes(String(req.user?.role || '').toLowerCase())) {
    return res.status(403).json({ error: 'Only admins and superadmins can approve rejoin requests.' });
  }

  const { id } = req.params;
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Fetch and lock the pending rejoin request before activating it.
    const [rows] = await connection.query(
      `SELECT pending_rejoin_date, dateJoined, deactivation_date, status
       FROM employees WHERE id = ? FOR UPDATE`,
      [id],
    );
    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Employee not found.' });
    }

    const { pending_rejoin_date, deactivation_date, status } = rows[0];
    if (status !== "pending_rejoin" || !pending_rejoin_date) {
      await connection.rollback();
      return res.status(400).json({ error: "A pending rejoin request is required." });
    }
    const rejoinDate = toDateOnly(pending_rejoin_date);
    const deactivationDate = toDateOnly(deactivation_date);
    if (!rejoinDate || (deactivation_date && !deactivationDate)) {
      await connection.rollback();
      return res.status(400).json({ error: "Invalid rejoin or deactivation date." });
    }
    if (deactivationDate && rejoinDate <= deactivationDate) {
      await connection.rollback();
      return res.status(400).json({ error: "Rejoin date must be after the deactivation date." });
    }
    
    let query = `
      UPDATE employees 
      SET 
        status = 'active',
        deactivation_reason = NULL,
        deactivation_date = NULL,
        deactivation_note = NULL,
        pending_rejoin_date = NULL
    `;
    const params = [];

    query += ` WHERE id = ?`;
    params.push(id);

    await startRejoinedEmploymentPeriod(id, rejoinDate, connection);
    const [probationSettings] = await connection.query("SELECT s.enabled, COALESCE(c.probation_months, 6) AS months FROM rejoin_probation_settings s CROSS JOIN company_settings c WHERE s.id = 1 AND c.id = 1");
    if (Number(probationSettings[0]?.enabled) === 1 && Number(probationSettings[0].months) > 0) {
      await connection.query("INSERT INTO rejoin_probation_periods (employee_id, start_date, months) VALUES (?, ?, ?)", [id, rejoinDate, probationSettings[0].months]);
    }
    await connection.query(query, params);

    await connection.commit();
    res.json({ success: true, message: 'Employee rejoin request approved successfully.' });
  } catch (err) {
    await connection.rollback();
    console.error('Error approving rejoin request:', err);
    res.status(500).json({ error: 'Failed to approve rejoin request.' });
  } finally {
    connection.release();
  }
});

// Reject a rejoin request (already admin-gated below; kept as-is)
router.post('/rejoin/reject/:id', async (req, res) => {
  if (!req.user || !req.user.role || req.user.role.toLowerCase() !== 'admin') {
    return res.status(403).json({ error: 'Only admins can reject rejoin requests.' });
  }

  const { id } = req.params;
  try {
    await pool.query(`
      UPDATE employees 
      SET 
        status = 'inactive',
        pending_rejoin_date = NULL
      WHERE id = ?
    `, [id]);

    res.json({ success: true, message: 'Employee rejoin request rejected.' });
  } catch (err) {
    console.error('Error rejecting rejoin request:', err);
    res.status(500).json({ error: 'Failed to reject rejoin request.' });
  }
});

// 🔽 view permission required
router.get('/:id', requirePermission('employee.view'), async (req, res) => {
  const { id } = req.params;
  try {
    const allowedBranches = allowedBranchIds(req, "employee");
    const branchPredicate = allowedBranches === null
      ? { sql: "", params: [] }
      : allowedBranches.length
        ? { sql: " AND e.branchId IN (?)", params: [allowedBranches] }
        : { sql: " AND 1 = 0", params: [] };
    const [employees] = await pool.query(`
      SELECT 
          e.*,
          d.name AS department,
          des.name AS position,
          b.name AS branch,
          pm.method_name AS paymentMethod,
          GROUP_CONCAT(DISTINCT eo.overtimeId) AS overtimesettings,
          GROUP_CONCAT(DISTINCT eet.employee_type_id) AS employeeTypeIds,
          GROUP_CONCAT(DISTINCT et2.name) AS employeeTypeNames
        FROM employees e
        LEFT JOIN departments d ON e.departmentId = d.id
        LEFT JOIN designations des ON e.designationId = des.id
        LEFT JOIN branches b ON e.branchId = b.id
        LEFT JOIN payment_methods pm ON e.paymentMethodId = pm.id
        LEFT JOIN employee_overtimes eo ON e.id = eo.employeeId
        LEFT JOIN employee_employee_types eet ON e.id = eet.employee_id
        LEFT JOIN employee_types et2 ON eet.employee_type_id = et2.id
        WHERE e.id = ?${branchPredicate.sql}
        GROUP BY e.id, d.name, des.name, b.name, pm.method_name
    `, [id, ...branchPredicate.params]);

    if (!employees.length) return res.status(404).json({ error: 'Employee not found' });

    const emp = employees[0];
    emp.documents = emp.documents ? JSON.parse(emp.documents) : [];
    emp.overtimesettings = emp.overtimesettings ? String(emp.overtimesettings).split(',').map(id => String(id)) : [];
    emp.employeeTypeIds = emp.employeeTypeIds
      ? String(emp.employeeTypeIds).split(',').map((typeId) => String(typeId))
      : [];

    emp.employeeTypeNames = emp.employeeTypeNames
      ? emp.employeeTypeNames.split(',')
      : (emp.employeeType ? [emp.employeeType] : []);

    if (emp.image) {
      emp.imageUrl = await getSignedUrlForKey(emp.image.replace(`https://${process.env.AWS_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/`, ''));
    }

    for (let doc of emp.documents) {
      if (doc.path) {
        doc.url = await getSignedUrlForKey(doc.path.replace(`https://${process.env.AWS_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/`, ''));
      }
    }

    const [customFieldsRows] = await pool.query(`
      SELECT cv.custom_field_id as id, cv.field_value as value, cf.field_name, cf.field_type, cf.tab_assignment
      FROM employee_custom_values cv
      JOIN custom_fields cf ON cv.custom_field_id = cf.id
      WHERE cv.employee_id = ?
    `, [id]);
    
    emp.custom_fields = customFieldsRows;

    res.json(emp);
  } catch (err) {
    console.error('Error fetching employee:', err);
    res.status(500).json({ error: 'Failed to fetch employee' });
  }
});

// 🔽 create permission required
router.post('/', requirePermission('employee.create'), uploadToS3.fields([
  { name: 'image', maxCount: 1 },
  { name: 'files', maxCount: 15 },
  { name: 'customFieldFiles', maxCount: 20 }
]), async (req, res) => {
  const {
  title, firstName, lastName, nickname, nic, phone, whatsapp_number, gender, dateOfBirth, email, address,
  emergencyContactName, emergencyContactPhone, emergencyContactRelationship,
  employeeId, card_id, epfNo, epf_applicable_month, branchId, departmentId, designationId, employeeTypeId, employeeTypeIds, paymentMethodId, dateJoined,
  accountHolderName, accountNumber, bankName, bankCode, bankLocation, overtimesettings,
  documentNames, epf_active, salary_type, rating,
  custom_fields
} = req.body;

  if (whatsapp_number && !/^\+?\d{7,15}$/.test(String(whatsapp_number).trim())) return res.status(400).json({ error: "Invalid WhatsApp number." });

  if (!salary_type || !['Monthly', 'Daily', 'Shift', 'Hourly', 'Hybrid'].includes(salary_type)) {
    return res.status(400).json({ error: 'Valid Salary Type is required (Monthly, Daily, Shift, Hourly, or Hybrid)' });
  }

  const image = req.files?.image?.[0]?.location || null;
  const names = Array.isArray(documentNames) ? documentNames : JSON.parse(documentNames || '[]');
  const documents = req.files?.files?.map((file, index) => ({
    name: names[index] || file.originalname,
    path: file.location
  })) || [];
  const overtimeIds = normalizeIdArray(overtimesettings);
  const selectedEmployeeTypeIds = normalizeIdArray(employeeTypeIds);
  if (!selectedEmployeeTypeIds.length && employeeTypeId) {
    selectedEmployeeTypeIds.push(String(employeeTypeId));
  }
  const primaryEmployeeTypeId = selectedEmployeeTypeIds[0] || employeeTypeId || null;

  // ── Employee count limit check ──────────────────────────────────────────
  try {
    const [[limitSettings]] = await pool.query(
      'SELECT max_employees FROM company_settings WHERE id = 1'
    );
    const maxEmp = limitSettings?.max_employees;
    if (maxEmp !== null && maxEmp !== undefined && Number(maxEmp) > 0) {
      const [[countRow]] = await pool.query(
        'SELECT COUNT(*) AS total FROM employees'
      );
      const currentCount = Number(countRow?.total ?? 0);
      if (currentCount >= Number(maxEmp)) {
        return res.status(403).json({
          error: 'employee_limit_reached',
          message: `Employee limit of ${maxEmp} has been reached (current: ${currentCount}). To increase your employee limit, please contact Softvision IT Group (Pvt) Ltd - 011 2670833.`,
          current: currentCount,
          limit: Number(maxEmp)
        });
      }
    }
  } catch (_limitErr) {
    console.warn('Employee limit check failed (non-fatal):', _limitErr.message);
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [employeeResult] = await connection.query(`
    INSERT INTO employees (
    title, firstName, lastName, nickname, nic, phone, whatsapp_number, gender, dateOfBirth, email, address,
    emergencyContactName, emergencyContactPhone, emergencyContactRelationship,
    image, employeeId, card_id, epfNo, epf_applicable_month, branchId, departmentId, designationId, paymentMethodId, dateJoined,
    accountHolderName, accountNumber, bankName, bankCode, bankLocation, documents, epf_active, salary_type, rating
  )VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`,
        [
          title,
          firstName,
          lastName,
          nickname?.trim() || null,
          nic,
          phone,
          whatsapp_number?.trim() || null,
          gender,
          dateOfBirth,
          email,
          address,
          emergencyContactName || null,
          emergencyContactPhone || null,
          emergencyContactRelationship || null,
          image,
          employeeId,
          card_id || null,
          epfNo || null,
          epf_applicable_month || null,
          branchId,
          departmentId,
          designationId,
          paymentMethodId,
          dateJoined,
          accountHolderName,
          accountNumber,
          bankName,
          bankCode,
          bankLocation,
          JSON.stringify(documents),
          epf_active,
          salary_type || "Monthly",
          rating !== undefined ? Number(rating) : 3,
        ],
      );

    const insertedId = employeeResult.insertId;

    await assignDefaultSalaryCycleToEmployee(connection, insertedId, req.user?.id);

    if (overtimeIds.length > 0) {
      const overtimeRows = overtimeIds.map(otId => [insertedId, otId]);
      await connection.query('INSERT INTO employee_overtimes (employeeId, overtimeId) VALUES ?', [overtimeRows]);
    }

    if (selectedEmployeeTypeIds.length > 0) {
      const typeRows = selectedEmployeeTypeIds.map((typeId) => [insertedId, typeId]);
      await connection.query('INSERT INTO employee_employee_types (employee_id, employee_type_id) VALUES ?', [typeRows]);
    }


    if (custom_fields) {
      let parsedCustomFields = [];
      try {
        parsedCustomFields = typeof custom_fields === 'string' ? JSON.parse(custom_fields) : custom_fields;
        
        // Map custom field files
        const customFieldFiles = req.files?.customFieldFiles || [];
        parsedCustomFields = parsedCustomFields.map(cf => {
          if (cf.value && typeof cf.value === 'object' && cf.value.isFile) {
            const file = customFieldFiles[cf.value.fileIndex];
            if (file) {
              cf.value = file.location; // Store the S3 location
            } else {
              cf.value = null;
            }
          }
          return cf;
        });
      } catch (e) {
        console.error('Error parsing custom_fields:', e);
      }
      if (parsedCustomFields && parsedCustomFields.length > 0) {
        const customRows = parsedCustomFields.map(cf => [insertedId, cf.id, cf.value]);
        await connection.query('INSERT INTO employee_custom_values (employee_id, custom_field_id, field_value) VALUES ?', [customRows]);
      }
    }

    await connection.commit();
    res.status(201).json({ message: 'Employee created successfully', employeeId: insertedId });
  } catch (err) {
    await connection.rollback();
    console.error('Error creating employee:', err);
    res.status(500).json({ error: err.message || 'Failed to create employee' });
  } finally {
    connection.release();
  }
});

// 🔽 edit permission required
router.put('/:id', requirePermission('employee.edit'), uploadToS3.fields([
  { name: 'image', maxCount: 1 },
  { name: 'files', maxCount: 15 },
  { name: 'customFieldFiles', maxCount: 20 }
]), async (req, res) => {
  const { id } = req.params;
  const {

  title, firstName, lastName, nickname, nic, phone, whatsapp_number, gender, dateOfBirth, email, address,
  emergencyContactName, emergencyContactPhone, emergencyContactRelationship,
  employeeId, card_id, epfNo, epf_applicable_month, branchId, departmentId, designationId, employeeTypeId, employeeTypeIds, paymentMethodId, dateJoined,
  accountHolderName, accountNumber, bankName, bankCode, bankLocation, overtimesettings,
  documentNames, epf_active, salary_type, rating,
  custom_fields
} = req.body;

  if (whatsapp_number && !/^\+?\d{7,15}$/.test(String(whatsapp_number).trim())) return res.status(400).json({ error: "Invalid WhatsApp number." });



  const image = req.files?.image?.[0]?.location;
  const names = Array.isArray(documentNames) ? documentNames : JSON.parse(documentNames || '[]');
  const documents = req.files?.files?.map((file, index) => ({
    name: names[index] || file.originalname,
    path: file.location
  })) || [];
  const overtimeIds = normalizeIdArray(overtimesettings);
  const selectedEmployeeTypeIds = normalizeIdArray(employeeTypeIds);
  if (!selectedEmployeeTypeIds.length && employeeTypeId) {
    selectedEmployeeTypeIds.push(String(employeeTypeId));
  }
  const primaryEmployeeTypeId = selectedEmployeeTypeIds[0] || employeeTypeId || null;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // 👇 also pull dateJoined here (in addition to branchId/departmentId/
    // designationId) so we can tell, after the UPDATE below, whether it
    // actually changed and needs to be synced onto the promotion chain.
    const [existing] = await connection.query(
      'SELECT documents, branchId, departmentId, designationId, dateJoined, whatsapp_number FROM employees WHERE id = ?',
      [id]
    );
    if (!existing.length) {
      await connection.rollback();
      return res.status(404).json({ error: 'Employee not found' });
    }

    const oldEmp = existing[0];
    const currentDocs = JSON.parse(oldEmp.documents || '[]');
    const updatedDocs = [...currentDocs, ...documents];

    await connection.query(`
  UPDATE employees SET
    title=?, firstName=?, lastName=?, nickname=?, nic=?, phone=?, whatsapp_number=?, gender=?, dateOfBirth=?,
    email=?, address=?, emergencyContactName=?, emergencyContactPhone=?, emergencyContactRelationship=?,
    image=COALESCE(?, image), employeeId=?, card_id=?, epfNo=?, epf_applicable_month=?, branchId=?, departmentId=?, designationId=?, paymentMethodId=?, dateJoined=?,
    accountHolderName=?, accountNumber=?, bankName=?, bankCode=?, bankLocation=?, documents=?, epf_active=?, salary_type=?, rating=?
  WHERE id=?`,
       [
          title,
          firstName,
          lastName,
          nickname?.trim() || null,
          nic,
          phone,
          whatsapp_number === undefined ? oldEmp.whatsapp_number : whatsapp_number.trim() || null,
          gender,
          dateOfBirth,
          email,
          address,
          emergencyContactName || null,
          emergencyContactPhone || null,
          emergencyContactRelationship || null,
          image || null,
          employeeId,
          card_id || null,
          epfNo || null,
          epf_applicable_month || null,
          branchId,
          departmentId,
          designationId,
          paymentMethodId,
          dateJoined,
          accountHolderName,
          accountNumber,
          bankName,
          bankCode,
          bankLocation,
          JSON.stringify(updatedDocs),
          epf_active,
          salary_type || "Monthly",
          rating !== undefined ? Number(rating) : 3,
          id,
        ],
      );

    const dateJoinedChanged =
      dateJoined && String(dateJoined).slice(0, 10) !== String(oldEmp.dateJoined).slice(0, 10);

    if (dateJoinedChanged) {
      const [chain] = await connection.query(
        'SELECT id, effective_date FROM employee_promotion WHERE employee_id = ? ORDER BY effective_date ASC, id ASC',
        [id]
      );

      if (chain.length > 0) {
        const initialRecord = chain[0];
        const nextRecord = chain[1] || null;
        const newEffectiveDate = String(dateJoined).slice(0, 10);

        const safeToShift =
          !nextRecord || new Date(newEffectiveDate) < new Date(nextRecord.effective_date);

        if (safeToShift) {
          await connection.query(
            'UPDATE employee_promotion SET effective_date = ? WHERE id = ?',
            [newEffectiveDate, initialRecord.id]
          );
        } else {
          console.warn(
            `Skipped syncing dateJoined -> employee_promotion.effective_date for employee ${id}: ` +
            `new date (${newEffectiveDate}) would land on/after the next stint (${nextRecord.effective_date}). ` +
            `Fix the promotion history manually if needed.`
          );
        }
      }
    }

    const branchChanged = branchId != null && String(branchId) !== String(oldEmp.branchId);
    const deptChanged   = departmentId != null && String(departmentId) !== String(oldEmp.departmentId);
    const desigChanged  = designationId != null && String(designationId) !== String(oldEmp.designationId);

    if (branchChanged || deptChanged || desigChanged) {
      const todayDate = new Date().toISOString().slice(0, 10);

      const [openRows] = await connection.query(
        'SELECT * FROM employee_promotion WHERE employee_id = ? AND end_date IS NULL ORDER BY id DESC LIMIT 1',
        [id]
      );
      const previous = openRows[0] || null;

      if (previous && new Date(todayDate) <= new Date(previous.effective_date)) {
        await connection.query(
          'UPDATE employee_promotion SET branchId = ?, departmentId = ?, designationId = ? WHERE id = ?',
          [
            branchId ?? oldEmp.branchId,
            departmentId ?? oldEmp.departmentId,
            designationId ?? oldEmp.designationId,
            previous.id
          ]
        );
      } else {
        if (previous) {
          await connection.query('UPDATE employee_promotion SET end_date = ? WHERE id = ?', [todayDate, previous.id]);
        }
        await connection.query(
          `INSERT INTO employee_promotion
            (employee_id, branchId, departmentId, designationId, basic_salary, effective_date, end_date, change_type, reason)
           VALUES (?, ?, ?, ?, ?, ?, NULL, 'Update', 'Updated via employee edit')`,
          [
            id,
            branchId ?? oldEmp.branchId,
            departmentId ?? oldEmp.departmentId,
            designationId ?? oldEmp.designationId,
            previous ? previous.basic_salary : null,
            todayDate
          ]
        );
      }
    }


    await connection.query('DELETE FROM employee_overtimes WHERE employeeId = ?', [id]);
    if (overtimeIds.length > 0) {
      const overtimeRows = overtimeIds.map(otId => [id, otId]);
      await connection.query('INSERT INTO employee_overtimes (employeeId, overtimeId) VALUES ?', [overtimeRows]);
    }

    await connection.query('DELETE FROM employee_employee_types WHERE employee_id = ?', [id]);
    if (selectedEmployeeTypeIds.length > 0) {
      const typeRows = selectedEmployeeTypeIds.map((typeId) => [id, typeId]);
      await connection.query('INSERT INTO employee_employee_types (employee_id, employee_type_id) VALUES ?', [typeRows]);
    }

    if (custom_fields) {
      let parsedCustomFields = [];
      try {
        parsedCustomFields = typeof custom_fields === 'string' ? JSON.parse(custom_fields) : custom_fields;
        
        const customFieldFiles = req.files?.customFieldFiles || [];
        parsedCustomFields = parsedCustomFields.map(cf => {
          if (cf.value && typeof cf.value === 'object' && cf.value.isFile) {
            const file = customFieldFiles[cf.value.fileIndex];
            if (file) {
              cf.value = file.location;
            } else {
              cf.value = cf.value.existingUrl || null;
            }
          }
          return cf;
        });
      } catch (e) {
        console.error('Error parsing custom_fields:', e);
      }
      
      if (parsedCustomFields && parsedCustomFields.length > 0) {
        await connection.query('DELETE FROM employee_custom_values WHERE employee_id = ?', [id]);
        const customRows = parsedCustomFields.map(cf => [id, cf.id, cf.value]);
        await connection.query('INSERT INTO employee_custom_values (employee_id, custom_field_id, field_value) VALUES ?', [customRows]);
      }
    }

    await connection.commit();
    res.json({ message: 'Employee updated successfully' });
  } catch (err) {
    await connection.rollback();
    console.error('Error updating employee:', err);
    res.status(500).json({ error: err.message || 'Failed to update employee' });
  } finally {
    connection.release();
  }
});

// 🔽 delete permission required
router.delete('/:id', requirePermission('employee.delete'), async (req, res) => {
  const { id } = req.params;
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.query('DELETE FROM employee_overtimes WHERE employeeId = ?', [id]);
    const [result] = await connection.query('DELETE FROM employees WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Employee not found' });
    }
    await connection.commit();
    res.json({ message: 'Employee deleted successfully' });
  } catch (err) {
    await connection.rollback();
    console.error('Error deleting employee:', err);
    res.status(500).json({ error: 'Failed to delete employee' });
  } finally {
    connection.release();
  }
});

function fixScientific(value) {
  if (value === undefined || value === null || value === "") return null;

  let str = String(value).trim();

  str = str.replace(/^'/, "");

  if (/^\d+(\.\d+)?e\+?\d+$/i.test(str)) {
    return Number(str).toLocaleString("fullwide", { useGrouping: false });
  }

  return str;
}
function formatDate(dateValue) {
  if (!dateValue) return null;

  let str = String(dateValue).trim();

  str = str.replace(/^'/, "");

  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }

  if (/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(str)) {
    const [y, m, d] = str.split("/");
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(str)) {
    const [d, m, y] = str.split("/");
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  return null;
}

// 🔽 create permission required (bulk import creates employees)
router.post('/import', requirePermission('employee.create'), uploadToS3.single('csv'), async (req, res) => {
  const s3Key = req.file?.key;
  if (!s3Key) return res.status(400).json({ error: 'CSV file is required' });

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
        .pipe(csv())
        .on('data', (row) => data.push(row))
        .on('end', () =>
          data.length === 0
            ? reject(new Error('CSV file is empty'))
            : resolve(data)
        )
        .on('error', reject);
    });

    let rowIndex = 1;

    const [[limitSettings]] = await connection.query(
      'SELECT max_employees FROM company_settings WHERE id = 1'
    );
    const maxEmp = limitSettings?.max_employees;
    if (maxEmp !== null && maxEmp !== undefined && Number(maxEmp) > 0) {
      const [[countRow]] = await connection.query(
        'SELECT COUNT(*) AS total FROM employees'
      );
      const currentCount = Number(countRow?.total ?? 0);
      const remaining = Number(maxEmp) - currentCount;
      if (remaining <= 0) {
        await connection.rollback();
        connection.release();
        return res.status(403).json({
          error: 'employee_limit_reached',
          message: `Employee limit of ${maxEmp} has been reached (current: ${currentCount}). To increase your employee limit, please contact Softvision IT Group (Pvt) Ltd - 011 2670833.`,
          current: currentCount,
          limit: Number(maxEmp)
        });
      }
      if (rows.length > remaining) {
        await connection.rollback();
        connection.release();
        return res.status(403).json({
          error: 'employee_limit_exceeded',
          message: `Import blocked: Your CSV contains ${rows.length} employees, but only ${remaining} slot(s) remain before hitting the limit of ${maxEmp}. Please contact Softvision IT Group (Pvt) Ltd - 011 2670833 to increase your limit.`,
          current: currentCount,
          limit: Number(maxEmp),
          remaining,
          requested: rows.length
        });
      }
    }

    
    for (const row of rows) {
      rowIndex++;

      const dob = formatDate(row.dateOfBirth);
      const joinedDate = formatDate(row.dateJoined);

      if (!dob) throw new Error(`Invalid dateOfBirth format at row ${rowIndex}`);
      if (!joinedDate) throw new Error(`Invalid dateJoined format at row ${rowIndex}`);

      const salaryType = row.salaryType || row.salary_type || 'Monthly';

      if (!['Monthly', 'Daily', 'Shift', 'Hourly', 'Hybrid'].includes(salaryType)) {
        throw new Error(`Invalid salaryType "${salaryType}" at row ${rowIndex}`);
      }

      const [branches] = await connection.query(
        'SELECT id FROM branches WHERE name = ?',
        [row.branch]
      );
      if (!branches.length) throw new Error(`Invalid Branch: "${row.branch}" at row ${rowIndex}`);
      const branchId = branches[0].id;

      const [depts] = await connection.query(
        'SELECT id FROM departments WHERE name = ?',
        [row.department]
      );
      if (!depts.length) throw new Error(`Invalid Department: "${row.department}" at row ${rowIndex}`);
      const departmentId = depts[0].id;

      const [desigs] = await connection.query(
        'SELECT id FROM designations WHERE name = ?',
        [row.designation]
      );
      if (!desigs.length) throw new Error(`Invalid Designation: "${row.designation}" at row ${rowIndex}`);
      const designationId = desigs[0].id;

      const [pay] = await connection.query(
        'SELECT id FROM payment_methods WHERE method_name = ?',
        [row.paymentMethod]
      );
      if (!pay.length) throw new Error(`Invalid Payment Method: "${row.paymentMethod}" at row ${rowIndex}`);
      const paymentMethodId = pay[0].id;

      const csvRating = isNaN(parseInt(row.rating)) ? 3 : Math.min(5, Math.max(1, parseInt(row.rating)));
      const [employeeResult] = await connection.query(
        `INSERT INTO employees (
          title, firstName, lastName, nic, phone, gender, dateOfBirth, email, address,
          emergencyContactName, emergencyContactPhone, emergencyContactRelationship,
          employeeId, epf_active, epfNo, branchId, departmentId, designationId,
          paymentMethodId, dateJoined, accountHolderName, accountNumber,
          bankName, bankCode, bankLocation, documents, salary_type, rating
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          row.title || null,
          row.firstName || null,
          row.lastName || null,
          fixScientific(row.nic),
          fixScientific(row.phone),
          row.gender || null,
          dob,
          row.email || null,
          row.address || null,
          row.emergencyContactName || null,
          fixScientific(row.emergencyContactPhone),
          row.emergencyContactRelationship || null,
          fixScientific(row.employeeId),
          row.epf_active === undefined || row.epf_active === '' ? 1 : row.epf_active,
          row.epfNo || null,
          branchId,
          departmentId,
          designationId,
          paymentMethodId,
          joinedDate,
          row.accountHolderName || null,
          fixScientific(row.accountNumber),
          row.bankName || null,
          row.bankCode || null,
          row.bankLocation || null,
          '[]',
          salaryType,
          csvRating
        ]
      );

      const insertedEmployeeDbId = employeeResult.insertId;

      await assignDefaultSalaryCycleToEmployee(connection, insertedEmployeeDbId, req.user?.id);

      await connection.query(
        `INSERT INTO employee_promotion
          (employee_id, branchId, departmentId, designationId, basic_salary, effective_date, end_date, change_type)
         VALUES (?, ?, ?, ?, NULL, ?, NULL, 'Initial')`,
        [insertedEmployeeDbId, branchId, departmentId, designationId, joinedDate]
      );

      const staffTypes = String(row.staffType || '')
        .split(/[,|]/)
        .map(v => v.trim())
        .filter(Boolean);

      if (staffTypes.length > 0) {
        const placeholders = staffTypes.map(() => '?').join(',');
        const [types] = await connection.query(
          `SELECT id, name FROM employee_types WHERE name IN (${placeholders})`,
          staffTypes
        );

        if (types.length !== staffTypes.length) {
          const foundNames = types.map(t => t.name);
          const missing = staffTypes.filter(name => !foundNames.includes(name));
          throw new Error(`Invalid staffType: "${missing.join(', ')}" at row ${rowIndex}`);
        }

        const typeRows = types.map(t => [insertedEmployeeDbId, t.id]);

        await connection.query(
          'INSERT INTO employee_employee_types (employee_id, employee_type_id) VALUES ?',
          [typeRows]
        );
      }
    }

    await connection.commit();
    res.json({ message: `${rows.length} employees imported successfully!` });

  } catch (err) {
    await connection.rollback();
    console.error('Import Error:', err.message);
    res.status(400).json({ error: err.message });
  } finally {
    connection.release();
  }
});

router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError || err.message.includes('CSV')) {
    return res.status(400).json({ error: err.message });
  }
  next(err);
});

module.exports = router;
