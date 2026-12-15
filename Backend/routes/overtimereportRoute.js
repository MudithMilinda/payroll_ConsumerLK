const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const { appendBranchScope } = require("../utils/branchFeatureScope");
const { ensureOvertimePaymentSchema } = require('../utils/overtimePaymentSchema');

router.use(authMiddleware);
router.get("/monthly", async (req, res) => {
  const { month, year, branch_id, department_id, overtime_type, day_type, dateFrom, dateTo, search } = req.query;

  // 1. Validation Logic
  if (!dateFrom || !dateTo) {
    if (
      !month || !year ||
      isNaN(month) || isNaN(year) ||
      month < 1 || month > 12 ||
      year < 2000 || year > 2030
    ) {
      return res.status(400).json({ error: "Invalid month/year or date range required" });
    }
  }

  try {
    await ensureOvertimePaymentSchema(pool);
    console.log(`Fetching overtime data for ${dateFrom && dateTo ? `${dateFrom} to ${dateTo}` : `${month}/${year}`}`);

    const [companySettings] = await pool.query(
      "SELECT is_sunday_workday FROM company_settings LIMIT 1"
    );
    const isSundayWorkday = companySettings.length > 0 && companySettings[0].is_sunday_workday === 1;

    // Initialize WHERE clause and parameters array
    let where = "";
    const params = [];

    // 2. Date Filtering
    if (dateFrom && dateTo) {
      where = " WHERE ot.date BETWEEN ? AND ?";
      params.push(dateFrom, dateTo);
    } else {
      where = " WHERE YEAR(ot.date) = ? AND MONTH(ot.date) = ?";
      params.push(year, month);
    }

    // 3. Branch Filter
    if (branch_id) {
      where += " AND e.branchId = ?";
      params.push(branch_id);
    }

    // 4. Department Filter
    if (department_id) {
      where += " AND e.departmentId = ?";
      params.push(department_id);
    }

    // 4a. Overtime Type Filter
    if (overtime_type) {
      where += " AND ot.overtime_type = ?";
      params.push(overtime_type);
    }

    // 4b. Day Type Filter
    if (day_type) {
      if (day_type === 'sunday') {
        if (isSundayWorkday) {
          where += " AND 1 = 0";
        } else {
          where += " AND DAYOFWEEK(ot.date) = 1";
        }
      } else if (day_type === 'holiday') {
        where += " AND EXISTS (SELECT 1 FROM public_holidays WHERE date = ot.date)";
      } else if (day_type === 'normal') {
        if (isSundayWorkday) {
          where += " AND NOT EXISTS (SELECT 1 FROM public_holidays WHERE date = ot.date)";
        } else {
          where += " AND DAYOFWEEK(ot.date) != 1 AND NOT EXISTS (SELECT 1 FROM public_holidays WHERE date = ot.date)";
        }
      }
    }

    // 5. Search Filter (FIXED: changed 'query' to 'where')
    if (search) {
      where += ` AND (
        e.firstName LIKE ? 
        OR e.lastName LIKE ? 
        OR e.nic LIKE ?
        OR e.epfNo LIKE ?
        OR e.employeeId LIKE ?
      )`;

      const searchText = `%${search}%`;
      params.push(searchText, searchText, searchText, searchText, searchText);
    }

    const scopedBranchAccess = appendBranchScope(req, "overtime", where, params);
    where = scopedBranchAccess.where;
    params.splice(0, params.length, ...scopedBranchAccess.params);

    // 6. Execute Main Query
    const sql = `
      SELECT 
        ot.id,
        ot.employee_id,
        ot.date,
        e.employeeId AS employeeCode,
        CONCAT(
          COALESCE(e.title, ''), ' ',
          e.firstName, ' ',
          COALESCE(e.lastName, '')
        ) AS name,
        des.name AS designation,
        d.name AS departmentName,
        b.name AS branchName,
        ot.ot_hours,
        ot.overtime_type,
        ot.amount,
        ot.rate_per_hour,
        et.name AS staffTypeName,
        ot.status,
        CASE WHEN payment.overtime_record_id IS NOT NULL THEN 'Paid'
             WHEN LOWER(ot.status) = 'approved' THEN 'Unpaid'
             ELSE 'Not applicable' END AS payment_status,
        ot.created_at,
        EXISTS (SELECT 1 FROM public_holidays ph WHERE ph.date = ot.date) AS isHoliday
      FROM overtime_records ot
      LEFT JOIN overtime_payment_records payment ON payment.overtime_record_id = ot.id
      INNER JOIN employees e ON ot.employee_id = e.id
      LEFT JOIN departments d ON e.departmentId = d.id
      LEFT JOIN designations des ON e.designationId = des.id
      LEFT JOIN branches b ON e.branchId = b.id
      LEFT JOIN employee_types et ON e.staffTypeId = et.id
      ${where}
      ORDER BY ot.date DESC, e.employeeId ASC
    `;

    const [rows] = await pool.query(sql, params);

    // 7. Data Mapping for Frontend
    const overtimeData = rows.map((ot) => ({
      id: ot.id,
      employee_id: ot.employee_id,
      employeeId: ot.employeeCode || `EMP${String(ot.employee_id).padStart(4, "0")}`,
      name: ot.name?.trim() || "Unknown Employee",
      designation: ot.designation || "-",
      department: ot.departmentName || "-",
      branch: ot.branchName || "-",
      epfNo: ot.epfNo || "-",
      date: ot.date,
      staffTypeName: ot.staffTypeName || "-",
      ot_hours: Number(ot.ot_hours || 0),
      overtime_type: ot.overtime_type || "-",
      dayType: ot.isHoliday ? "Holiday" : (new Date(ot.date).getDay() === 0 && !isSundayWorkday ? "Sunday" : "Normal"),
      amount: Number(ot.amount || 0),
      rate: Number(ot.rate_per_hour || 0),
      status: ot.status || "pending",
      paymentStatus: ot.payment_status,
    }));

    res.json(overtimeData);

  } catch (err) {
    console.error("Overtime monthly error:", err);
    res.status(500).json({
      error: "Server error while fetching overtime data",
      message: err.message,
    });
  }
});

router.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "OK", message: "Overtime service is healthy" });
  } catch (err) {
    res.status(500).json({ status: "ERROR", message: err.message });
  }
});

module.exports = router;
