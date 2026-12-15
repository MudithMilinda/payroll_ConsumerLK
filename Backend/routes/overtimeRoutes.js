const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { parseISO } = require("date-fns");
const { formatInTimeZone } = require("date-fns-tz");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const { isMonthLocked } = require("../utils/checkPayrolllock");
const { getSalaryPeriodForDate } = require("../utils/salaryCycleHelper");
const { getAdditionalBasicsForEmployee } = require("../utils/additionalBasicsHelper");
const { isDateInEmploymentPeriod } = require("../utils/employmentPeriods");
const { appendEmployeeBranchScope, canAccessEmployeeBranch } = require("../utils/branchFeatureScope");
const { ensureOvertimePaymentSchema } = require('../utils/overtimePaymentSchema');

// Permission middleware relies on req.user and its current DB permissions.
router.use(authMiddleware);

const timeZone = "Asia/Colombo";

function timeToHours(timeStr) {
  if (!timeStr || timeStr === "00:00:00") return 0;
  try {
    const [hours, minutes, seconds] = timeStr.split(":").map(Number);
    return hours + minutes / 60 + (seconds || 0) / 3600;
  } catch (error) {
    console.warn(`Invalid time format: ${timeStr}`);
    return 0;
  }
}

function normalizeDate(dateInput) {
  try {
    let date;
    if (dateInput instanceof Date) {
      date = dateInput;
    } else if (typeof dateInput === "string") {
      date = parseISO(dateInput);
      if (isNaN(date.getTime())) throw new Error("Invalid date string");
    } else {
      throw new Error("Invalid date format");
    }
    return formatInTimeZone(date, timeZone, "yyyy-MM-dd");
  } catch (error) {
    console.warn(`Error normalizing date: ${dateInput}, error: ${error.message}`);
    return null;
  }
}

async function calculateOTDetails(employeeId, date, otHours, shiftId = null) {

  const [empData] = await pool.query(
    `SELECT e.id, e.employeeId, e.departmentId, e.status, e.deactivation_date
     FROM employees e
     WHERE e.id = ?`,
    [employeeId]
  );

  const employee = empData[0];
  if (!employee) {
    console.log(`OT skipped: Employee ${employeeId} was not found.`);
    return { type: "ineligible", amount: 0 };
  }

  const formattedDate = normalizeDate(date);
  if (!formattedDate) return { type: "normal", amount: 0 };

  if (!(await isDateInEmploymentPeriod(employeeId, formattedDate, pool))) {
    console.log(`OT skipped: Employee ${employeeId} has no active employment period on ${formattedDate}.`);
    return { type: "ineligible", amount: 0 };
  }

  if (employee.status === 'inactive' && !employee.deactivation_date) {
    console.log(`OT skipped: Employee ${employeeId} is inactive.`);
    return { type: "ineligible", amount: 0 };
  }

  const parsedDate = parseISO(formattedDate);
  const isSunday = parsedDate.getDay() === 0;

  const [holiday] = await pool.query(
    "SELECT holiday_type_id FROM public_holidays WHERE date = ?",
    [formattedDate]
  );

  const [companySettings] = await pool.query(
    "SELECT is_sunday_workday FROM company_settings LIMIT 1"
  );
  const isSundayWorkday = companySettings.length > 0 && companySettings[0].is_sunday_workday === 1;

  let dayType = 'normal';
  let holidayTypeId = null;

  if (holiday.length > 0 && holiday[0].holiday_type_id) {
    dayType = 'holiday';
    holidayTypeId = holiday[0].holiday_type_id;
  } else if (isSunday) {
    // A Sunday is normal only when the employee's assigned shift explicitly
    // schedules Sunday. Calls without a shift retain the company-level fallback.
    let hasSundaySchedule = isSundayWorkday;
    if (shiftId) {
      const [shiftRows] = await pool.query(
        "SELECT sunday_start_time FROM shifts WHERE id = ? LIMIT 1",
        [shiftId],
      );
      hasSundaySchedule = Boolean(shiftRows[0]?.sunday_start_time);
    }
    if (!hasSundaySchedule) dayType = 'sunday';
  }

  const { departmentId, employeeId: empIdString } = employee;
  if (!departmentId || !empIdString) return { type: dayType, amount: 0 };

  let queryStr = `SELECT os.calculation_type, os.rate, os.amount_per_hour, os.overtime_type
                  FROM overtime_settings os
                  JOIN employee_overtimes eo ON os.id = eo.overtimeId
                  WHERE eo.employeeId = ? AND os.day_type = ?`;
  let queryParams = [employeeId, dayType];

  if (dayType === 'holiday') {
     queryStr += ` AND os.holiday_type_id = ?`;
     queryParams.push(holidayTypeId);
  }
  queryStr += ` LIMIT 1`;

  let [settings] = await pool.query(queryStr, queryParams);

  if (!settings || settings.length === 0) {
    return { type: "ineligible", amount: 0 };
  }
  const type = settings[0].overtime_type || dayType;

  const { calculation_type, rate, amount_per_hour } = settings[0];
  let amount = 0;

  if (calculation_type === 'fixed') {
    amount = (Number(amount_per_hour) || 0) * otHours;
  } else {
  
    const [salRows] = await pool.query(
      `SELECT salary_type, basic_salary, daily_rate, shift_rate, base_amount
       FROM basic_salaries
       WHERE employee_id = ? AND effective_from <= ?
       AND (effective_to IS NULL OR effective_to >= ?)
       ORDER BY effective_from DESC, id DESC
       LIMIT 1`,
      [empIdString, formattedDate, formattedDate]
    );

    if (!salRows || salRows.length === 0) {
      console.warn(`No salary found for employee ${empIdString} on ${formattedDate}`);
      return { type, amount: 0 };
    }

    const sal = salRows[0];
    const salaryType = sal.salary_type || 'Monthly';

    if (salaryType === 'Hybrid') {
      return { type: "ineligible", amount: 0 };
    }

    const [companySettings] = await pool.query('SELECT salary_start_day, salary_end_day FROM company_settings LIMIT 1');
    const salaryStartDay = companySettings.length > 0 ? Number(companySettings[0].salary_start_day) : 1;
    const salaryEndDay = companySettings.length > 0 ? Number(companySettings[0].salary_end_day) : null;
    const period = getSalaryPeriodForDate(formattedDate, salaryStartDay, salaryEndDay);
    const monthYearStr = `${period.year}-${String(period.month).padStart(2, '0')}-01`;

    const basics = await getAdditionalBasicsForEmployee(employeeId, monthYearStr, pool);
    const otAllowance = Number(basics.ot_allowance) || 0;

    let baseHourlyRate = 0;
    switch (salaryType) {
      case 'Monthly': {
        const monthly = (Number(sal.base_amount) || Number(sal.basic_salary) || 0) + otAllowance;
        baseHourlyRate = monthly / 240;
        break;
      }
      case 'Daily': {
        baseHourlyRate = Number(sal.daily_rate) / 8;
        break;
      }
      case 'Shift': {
        baseHourlyRate = Number(sal.shift_rate) / 8;
        break;
      }
    }

    const otMultiplier = Number(rate) || 0;
    const ratePerHour = baseHourlyRate * otMultiplier;
    amount = ratePerHour * otHours;
    return { type, amount, ratePerHour };
  }

  return { type, amount, ratePerHour: otHours > 0 ? amount / otHours : 0 };
}

router.post("/initialize-monthly", requirePermission("overtime", "create"), async (req, res) => {
  const { month, year, dateFrom, dateTo } = req.body;
  const userId = req.user.id;
  const userRole = req.user.role;

  let startDate, endDate;
  let monthNum, yearNum;

  if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
  } else {
    monthNum = parseInt(month);
    yearNum = parseInt(year);

    if (!monthNum || !yearNum || isNaN(monthNum) || isNaN(yearNum) || monthNum < 1 || monthNum > 12) {
      return res.status(400).json({ error: "Invalid month or year" });
    }
    startDate = formatInTimeZone(new Date(yearNum, monthNum - 1, 1), timeZone, "yyyy-MM-dd");
    endDate = formatInTimeZone(new Date(yearNum, monthNum, 0), timeZone, "yyyy-MM-dd");
  }

  const locked = (monthNum && yearNum) ? await isMonthLocked(monthNum, yearNum) : await isMonthLocked(startDate);
  if (locked && userRole !== "admin") {
    return res.status(403).json({ error: "This period is locked. Only admin can initialize." });
  }

  let connection;
  try {
    await ensureOvertimePaymentSchema(pool);
    connection = await pool.getConnection();
    await connection.beginTransaction();

    let attendanceQuery = `
        SELECT a.employee_id, a.date, a.shift_id, a.overtime_hours
        FROM attendance a
        JOIN employees e ON e.id = a.employee_id
        WHERE a.date BETWEEN ? AND ?
          AND a.overtime_hours > '00:00:00'
          AND (e.deactivation_date IS NULL OR a.date <= e.deactivation_date)
      `;
    let attendanceParams = [startDate, endDate];
    ({ query: attendanceQuery, params: attendanceParams } = appendEmployeeBranchScope(req, "overtime", attendanceQuery, attendanceParams));
    const [attendances] = await connection.query(attendanceQuery, attendanceParams);

    for (const att of attendances) {
      const otHours = timeToHours(att.overtime_hours);
      if (!otHours) continue;

      const formattedDate = normalizeDate(att.date);
      if (!formattedDate) continue;

      const { type, amount, ratePerHour } = await calculateOTDetails(att.employee_id, formattedDate, otHours, att.shift_id);

      const [companySettings] = await connection.query('SELECT salary_start_day, salary_end_day FROM company_settings LIMIT 1');
      const { salary_start_day, salary_end_day } = companySettings[0];
      const period = getSalaryPeriodForDate(formattedDate, salary_start_day, salary_end_day);
      const monthYearStr = `${period.year}-${String(period.month).padStart(2, '0')}-01`;

      if (amount > 0) {
        await connection.query(
          `
            INSERT INTO overtime_records (employee_id, shift_id, date, month_year, ot_hours, overtime_type, amount, rate_per_hour, status, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
            ON DUPLICATE KEY UPDATE
            ot_hours = IF(EXISTS(SELECT 1 FROM overtime_payment_records p WHERE p.overtime_record_id = overtime_records.id), ot_hours, VALUES(ot_hours)),
            amount = IF(EXISTS(SELECT 1 FROM overtime_payment_records p WHERE p.overtime_record_id = overtime_records.id), amount, VALUES(amount)),
            rate_per_hour = IF(EXISTS(SELECT 1 FROM overtime_payment_records p WHERE p.overtime_record_id = overtime_records.id), rate_per_hour, VALUES(rate_per_hour)),
            updated_by = VALUES(updated_by),
            updated_at = CURRENT_TIMESTAMP
          `,
          [att.employee_id, att.shift_id, formattedDate, monthYearStr, otHours, type, amount, ratePerHour, userId, userId]
        );
      }
    }

    await connection.commit();
    res.json({ message: "Overtime records initialized from attendance for the selected period" });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("POST /initialize-monthly error:", error);
    res.status(500).json({ error: error.message || "Internal server error" });
  } finally {
    if (connection) connection.release();
  }
});

router.get("/overview", requirePermission("overtime", "view"), async (req, res) => {
  const { month, year, dateFrom, dateTo } = req.query;

  let startDate, endDate;

  if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
  } else {
    if (!month || !year || isNaN(month) || isNaN(year) || month < 1 || month > 12) {
      return res.status(400).json({ error: "Invalid month or year" });
    }
    startDate = `${year}-${String(month).padStart(2, "0")}-01`;
    endDate = `${year}-${String(month).padStart(2, "0")}-31`; 
  }

  try {
    let query = `
        SELECT 
            e.id,
            COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS name,
            d.name AS department,
            CAST(COALESCE(SUM(otr.ot_hours), 0) AS DECIMAL(10,2)) AS totalOTHours,
            CAST(COALESCE(SUM(otr.amount), 0) AS DECIMAL(10,2)) AS totalOTAmount,
            CASE 
                WHEN COUNT(otr.id) = 0 THEN 'pending'
                WHEN MIN(otr.status) = MAX(otr.status) THEN MIN(otr.status)
                ELSE 'mixed'
            END AS status,
            EXISTS (
              SELECT 1 FROM employee_overtimes eo WHERE eo.employeeId = e.id
            ) AS eligibility
        FROM employees e
        LEFT JOIN departments d ON e.departmentId = d.id
        LEFT JOIN overtime_records otr ON e.id = otr.employee_id
            AND otr.date BETWEEN ? AND ?
        WHERE (e.status = 'active' OR e.deactivation_date >= ?)
      `;
    let params = [startDate, endDate, startDate];
    ({ query, params } = appendEmployeeBranchScope(req, "overtime", query, params));
    query += " GROUP BY e.id HAVING COALESCE(SUM(otr.ot_hours), 0) > 0";
    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (error) {
    console.error("GET /overview error:", error);
    res.status(500).json({ error: error.message || "Internal server error" });
  }
});

// Manual OT picker: use Overtime's branch scope instead of the generic
// employee endpoint, which can have a different scope.
router.get("/employees", requirePermission("overtime", "view"), async (req, res) => {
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
    ({ query, params } = appendEmployeeBranchScope(req, "overtime", query, params));
    query += " ORDER BY e.employeeId ASC";
    const [employees] = await pool.query(query, params);
    res.json(employees);
  } catch (error) {
    console.error("GET /overtime/employees error:", error);
    res.status(500).json({ error: "Failed to fetch overtime employees" });
  }
});

router.get("/employee/:employeeId", requirePermission("overtime", "view"), async (req, res) => {
  const { employeeId } = req.params;
  const { month, year, dateFrom, dateTo } = req.query;

  let startDate, endDate;
  if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
  } else {
    if (!month || !year || isNaN(month) || isNaN(year) || month < 1 || month > 12) {
      return res.status(400).json({ error: "Invalid month or year" });
    }
    startDate = `${year}-${String(month).padStart(2, "0")}-01`;
    endDate = `${year}-${String(month).padStart(2, "0")}-31`;
  }

  try {
    if (!await canAccessEmployeeBranch(pool, req, "overtime", employeeId)) {
      return res.status(403).json({ error: "This employee is outside your Overtime branch access" });
    }
    const [employee] = await pool.query(
      `
        SELECT 
            e.id,
            COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS name,
            e.employeeId,
            d.name AS department,
            EXISTS (
              SELECT 1 FROM employee_overtimes eo WHERE eo.employeeId = e.id
            ) AS eligibility
        FROM employees e
        LEFT JOIN departments d ON e.departmentId = d.id
        WHERE e.id = ?
      `,
      [employeeId]
    );
    if (employee.length === 0) return res.status(404).json({ error: "Employee not found" });

    const [records] = await pool.query(
      `
        SELECT 
            otr.id,
            otr.date,
            otr.shift_id,
            s.name as shift_name,
            otr.ot_hours AS otHours,
            otr.overtime_type AS type,
            CAST(otr.rate_per_hour AS DECIMAL(10,2)) AS rate,
            CAST(otr.amount AS DECIMAL(10,2)) AS amount,
            otr.status,
            otr.created_by,
            otr.updated_by,
            a.id AS sourceId,
            CASE 
                WHEN ph.date IS NOT NULL THEN 'holiday'
                WHEN DAYOFWEEK(otr.date) = 1 THEN (CASE WHEN (SELECT is_sunday_workday FROM company_settings LIMIT 1) = 1 THEN 'normal' ELSE 'sunday' END)
                ELSE 'normal'
            END AS dayType,
            ht.name AS holidayTypeName
        FROM overtime_records otr
        LEFT JOIN attendance a ON otr.employee_id = a.employee_id AND otr.date = a.date AND (otr.shift_id = a.shift_id OR (otr.shift_id IS NULL AND a.shift_id IS NULL))
        LEFT JOIN shifts s ON otr.shift_id = s.id
        LEFT JOIN public_holidays ph ON otr.date = ph.date
        LEFT JOIN holiday_types ht ON ph.holiday_type_id = ht.id
        WHERE otr.employee_id = ? AND otr.date BETWEEN ? AND ?
        ORDER BY otr.date
      `,
      [employeeId, startDate, endDate]
    );

    const formattedRecords = records.map(r => ({
      ...r,
      date: normalizeDate(r.date),
    }));

    const [pending] = await pool.query(
      `
        SELECT 
            a.date,
            a.shift_id,
            s.name as shift_name,
            a.overtime_hours AS otHours,
            a.id AS sourceId,
            ph.date IS NOT NULL AS isHoliday
        FROM attendance a
        LEFT JOIN overtime_records otr 
            ON a.employee_id = otr.employee_id AND a.date = otr.date AND (a.shift_id = otr.shift_id OR (a.shift_id IS NULL AND otr.shift_id IS NULL))
        LEFT JOIN shifts s ON a.shift_id = s.id
        LEFT JOIN public_holidays ph ON a.date = ph.date
        WHERE a.employee_id = ? 
          AND a.date BETWEEN ? AND ? 
          AND a.overtime_hours > '00:00:00'
          AND otr.id IS NULL
        ORDER BY a.date
      `,
      [employeeId, startDate, endDate]
    );

    const formattedPending = await Promise.all(
      pending.map(async record => {
        const formattedDate = normalizeDate(record.date);
        if (!formattedDate) return null;

        const otHours = timeToHours(record.otHours);
        if (!otHours) return null;

        const { type, amount, dayType, holidayTypeId } = await calculateOTDetails(employeeId, formattedDate, otHours);
        const rate = otHours > 0 ? Number((amount / otHours).toFixed(2)) : 0;

        let holidayTypeName = null;
        if (dayType === 'holiday' && holidayTypeId) {
           const [ht] = await pool.query("SELECT name FROM holiday_types WHERE id = ?", [holidayTypeId]);
           if (ht.length > 0) holidayTypeName = ht[0].name;
        }

        return {
          date: formattedDate,
          shift_id: record.shift_id,
          shift_name: record.shift_name,
          otHours,
          type,
          dayType,
          holidayTypeName,
          rate,
          amount: Number(amount.toFixed(2)),
          status: "pending",
          sourceId: record.sourceId,
          isHoliday: !!record.isHoliday,
          created_by: null,
          updated_by: null
        };
      })
    ).then(results => results.filter(r => r !== null));

    const attendanceLog = [...formattedRecords, ...formattedPending].sort(
      (a, b) => new Date(a.date) - new Date(b.date)
    );

    res.json({ ...employee[0], attendanceLog });
  } catch (error) {
    console.error("GET /employee/:employeeId error:", error);
    res.status(500).json({ error: error.message || "Internal server error" });
  }
});

router.put("/update/:employeeId", requirePermission("overtime", "edit"), async (req, res) => {
    const { employeeId } = req.params;
  const { date, shift_id, otHours } = req.body;
  const userId = req.user.id;
  const userRole = req.user.role;

  try {
    await ensureOvertimePaymentSchema(pool);
    if (!await canAccessEmployeeBranch(pool, req, "overtime", employeeId)) {
      return res.status(403).json({ error: "This employee is outside your Overtime branch access" });
    }
    if (isNaN(otHours) || otHours < 0) return res.status(400).json({ error: "Invalid overtime hours" });

    const formattedDate = normalizeDate(date);
    if (!formattedDate) return res.status(400).json({ error: "Invalid date format" });
    const [paid] = await pool.query('SELECT 1 FROM overtime_records o JOIN overtime_payment_records p ON p.overtime_record_id = o.id WHERE o.employee_id = ? AND o.date = ? AND o.shift_id <=> ? LIMIT 1', [employeeId, formattedDate, shift_id || null]);
    if (paid.length) return res.status(409).json({ error: 'This overtime has already been paid and cannot be edited.' });

    const locked = await isMonthLocked(formattedDate);
    if (locked && userRole !== "admin") {
      return res.status(403).json({ error: "This month is locked. Only admin can edit." });
    }

    const { type, amount, ratePerHour } = await calculateOTDetails(employeeId, formattedDate, otHours);

    const [companySettings] = await pool.query('SELECT salary_start_day, salary_end_day FROM company_settings LIMIT 1');
    const { salary_start_day, salary_end_day } = companySettings[0];
    const period = getSalaryPeriodForDate(formattedDate, salary_start_day, salary_end_day);
    const monthYearStr = `${period.year}-${String(period.month).padStart(2, '0')}-01`;

    const [result] = await pool.query(
      `
        INSERT INTO overtime_records (employee_id, shift_id, date, month_year, ot_hours, overtime_type, amount, rate_per_hour, status, created_by, updated_by, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON DUPLICATE KEY UPDATE
        ot_hours = IF(EXISTS(SELECT 1 FROM overtime_payment_records p WHERE p.overtime_record_id = overtime_records.id), ot_hours, VALUES(ot_hours)),
        overtime_type = IF(EXISTS(SELECT 1 FROM overtime_payment_records p WHERE p.overtime_record_id = overtime_records.id), overtime_type, VALUES(overtime_type)),
        amount = IF(EXISTS(SELECT 1 FROM overtime_payment_records p WHERE p.overtime_record_id = overtime_records.id), amount, VALUES(amount)),
        rate_per_hour = IF(EXISTS(SELECT 1 FROM overtime_payment_records p WHERE p.overtime_record_id = overtime_records.id), rate_per_hour, VALUES(rate_per_hour)),
        status = IF(EXISTS(SELECT 1 FROM overtime_payment_records p WHERE p.overtime_record_id = overtime_records.id), status, 'pending'),
        updated_by = ?,
        updated_at = CURRENT_TIMESTAMP
      `,
      [employeeId, shift_id || null, formattedDate, monthYearStr, otHours, type, amount, ratePerHour, userId, userId, userId]
    );

    res.json({ message: "Overtime record updated", created_by: userId, updated_by: userId });
  } catch (error) {
    console.error("PUT /update/:employeeId error:", error);
    res.status(500).json({ error: error.message || "Internal server error" });
  }
});

router.get("/manual", requirePermission("overtime", "view"), async (req, res) => {
  const { month, year } = req.query;
  if (!month || !year) return res.status(400).json({ error: "month & year required" });
  try {
    let query = `SELECT otr.id, otr.date, otr.ot_hours, otr.overtime_type, otr.amount, otr.status,
              e.employeeId, COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employeeName, d.name AS department
       FROM overtime_records otr JOIN employees e ON e.id = otr.employee_id
       LEFT JOIN departments d ON d.id = e.departmentId
       WHERE otr.shift_id IS NULL AND MONTH(otr.date) = ? AND YEAR(otr.date) = ?`;
    let params = [month, year];
    ({ query, params } = appendEmployeeBranchScope(req, "overtime", query, params));
    query += " ORDER BY otr.date DESC, employeeName ASC";
    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (error) { res.status(500).json({ error: "Failed to load manual overtime entries" }); }
});

router.post("/manual", requirePermission("overtime", "create"), async (req, res) => {
  const { employeeId, date, otHours } = req.body;
  const userId = req.user.id;
  const formattedDate = normalizeDate(date);
  if (!employeeId || !formattedDate || !Number(otHours) || Number(otHours) <= 0) return res.status(400).json({ error: "employee, date, and positive overtime hours are required" });
  try {
    if (!await canAccessEmployeeBranch(pool, req, "overtime", employeeId)) {
      return res.status(403).json({ error: "This employee is outside your Overtime branch access" });
    }
    const { type, amount, ratePerHour } = await calculateOTDetails(employeeId, formattedDate, Number(otHours));
    if (type === "ineligible") return res.status(400).json({ error: "This employee is not eligible for overtime on the selected date" });
    const [settings] = await pool.query("SELECT salary_start_day, salary_end_day FROM company_settings LIMIT 1");
    const period = getSalaryPeriodForDate(formattedDate, settings[0]?.salary_start_day || 1, settings[0]?.salary_end_day || null);
    const monthYear = `${period.year}-${String(period.month).padStart(2, "0")}-01`;
    const [result] = await pool.query(
      `INSERT INTO overtime_records (employee_id, shift_id, date, month_year, ot_hours, overtime_type, amount, rate_per_hour, status, created_by, updated_by)
       VALUES (?, NULL, ?, ?, ?, ?, ?, ?, 'approved', ?, ?)`,
      [employeeId, formattedDate, monthYear, Number(otHours), type, amount, ratePerHour, userId, userId]
    );
    res.status(201).json({ id: result.insertId, message: "Manual overtime entry created" });
  } catch (error) { res.status(500).json({ error: error.message || "Failed to create manual overtime entry" }); }
});

router.post("/approve/:employeeId", requirePermission("overtime", "approve"), async (req, res) => {
  const { employeeId } = req.params;
  const { month, year, dateFrom, dateTo } = req.body;
  const userId = req.user.id;
  const userRole = req.user.role;

  let startDate, endDate;
  let monthNum, yearNum;

  if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
  } else {
    monthNum = parseInt(month);
    yearNum = parseInt(year);

    if (!monthNum || !yearNum || isNaN(monthNum) || isNaN(yearNum) || monthNum < 1 || monthNum > 12) {
      return res.status(400).json({ error: "Invalid month or year" });
    }
    startDate = `${yearNum}-${String(monthNum).padStart(2, "0")}-01`;
    endDate = `${yearNum}-${String(monthNum).padStart(2, "0")}-31`;
  }
  const locked = (monthNum && yearNum) ? await isMonthLocked(monthNum, yearNum) : await isMonthLocked(startDate);
  if (locked && userRole !== "admin") {
    return res.status(403).json({ error: "This period is locked. Only admin can approve." });
  }

  try {
    const [result] = await pool.query(
      `
        UPDATE overtime_records 
        SET status = 'approved', updated_by = ?, updated_at = CURRENT_TIMESTAMP
        WHERE employee_id = ? AND date BETWEEN ? AND ? AND status = 'pending'
      `,
      [userId, employeeId, startDate, endDate]
    );

    if (result.affectedRows === 0) {
      console.warn(`No pending overtime records found for employee ${employeeId}`);
      return res.status(404).json({ error: "No pending overtime records found" });
    }

    res.json({ message: "Overtime approved successfully", updated_by: userId });
  } catch (error) {
    console.error(`POST /approve/${employeeId} error:`, error.message);
    res.status(500).json({ error: "Failed to approve overtime" });
  }
});

router.post("/reject/:employeeId", requirePermission("overtime", "approve"), async (req, res) => {
  const { employeeId } = req.params;
  const { month, year, dateFrom, dateTo } = req.body;
  const userId = req.user.id;
  const userRole = req.user.role;

  let startDate, endDate;
  let monthNum, yearNum;

  if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
  } else {
    monthNum = parseInt(month);
    yearNum = parseInt(year);

    if (!monthNum || !yearNum || isNaN(monthNum) || isNaN(yearNum)) {
      return res.status(400).json({ error: "Invalid month or year" });
    }
    startDate = `${yearNum}-${String(monthNum).padStart(2, "0")}-01`;
    endDate = `${yearNum}-${String(monthNum).padStart(2, "0")}-31`;
  }

  const locked = (monthNum && yearNum) ? await isMonthLocked(monthNum, yearNum) : await isMonthLocked(startDate);
  if (locked && userRole !== "admin") {
    return res.status(403).json({ error: "This period is locked. Only admin can reject." });
  }

  try {
    const [result] = await pool.query(
      `
        UPDATE overtime_records 
        SET status = 'rejected', updated_by = ?, updated_at = CURRENT_TIMESTAMP
        WHERE employee_id = ? AND date BETWEEN ? AND ? AND status = 'pending'
      `,
      [userId, employeeId, startDate, endDate]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "No pending overtime records found" });
    }

    res.json({ message: "Overtime rejected successfully", updated_by: userId });
  } catch (error) {
    console.error("POST /reject/:employeeId error:", error);
    res.status(500).json({ error: error.message || "Failed to reject overtime" });
  }
});

router.post("/reverse-approval/:employeeId", requirePermission("overtime", "approve"), async (req, res) => {
  const { employeeId } = req.params;
  const { month, year, dateFrom, dateTo, date, shiftId } = req.body;
  const userId = req.user.id;
  const userRole = req.user.role;

  let startDate;
  let endDate;
  let shiftFilter = "";
  let shiftParam;

  if (date) {
    const normalizedDate = normalizeDate(date);
    if (!normalizedDate) return res.status(400).json({ error: "Invalid date" });
    startDate = normalizedDate;
    endDate = normalizedDate;
    if (shiftId === null || shiftId === undefined) {
      shiftFilter = " AND shift_id IS NULL";
    } else {
      shiftFilter = " AND shift_id = ?";
      shiftParam = shiftId;
    }
  } else if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
  } else {
    const monthNum = parseInt(month, 10);
    const yearNum = parseInt(year, 10);
    if (!monthNum || !yearNum || monthNum < 1 || monthNum > 12) {
      return res.status(400).json({ error: "Invalid month or year" });
    }
    startDate = `${yearNum}-${String(monthNum).padStart(2, "0")}-01`;
    endDate = `${yearNum}-${String(monthNum).padStart(2, "0")}-31`;
  }

  try {
    await ensureOvertimePaymentSchema(pool);
    const locked = await isMonthLocked(startDate);
    if (locked && userRole !== "admin") {
      return res.status(403).json({ error: "This period is locked. Only admin can reverse approval." });
    }

    const params = [userId, employeeId, startDate, endDate];
    if (shiftParam !== undefined) params.push(shiftParam);
    const [result] = await pool.query(
      `UPDATE overtime_records
       SET status = 'pending', updated_by = ?, updated_at = CURRENT_TIMESTAMP
       WHERE employee_id = ? AND date BETWEEN ? AND ? AND status = 'approved'${shiftFilter}
         AND NOT EXISTS (SELECT 1 FROM overtime_payment_records p WHERE p.overtime_record_id = overtime_records.id)`,
      params
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "No approved overtime records found" });
    }

    res.json({ message: "Overtime approval reversed successfully", updated_by: userId });
  } catch (error) {
    console.error(`POST /reverse-approval/${employeeId} error:`, error);
    res.status(500).json({ error: error.message || "Failed to reverse overtime approval" });
  }
});

router.delete("/:id", requirePermission("overtime", "delete"), async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;
  const userRole = req.user.role;

  try {
    await ensureOvertimePaymentSchema(pool);
    const [rows] = await pool.query("SELECT date FROM overtime_records WHERE id = ?", [id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: "Overtime record not found" });
    }
    const recordDate = rows[0].date;

    const locked = await isMonthLocked(recordDate);
    if (locked && userRole !== "admin") {
      return res.status(403).json({ error: "This month is locked. Only admin can delete." });
    }

    const [deleted] = await pool.query("DELETE FROM overtime_records WHERE id = ? AND NOT EXISTS (SELECT 1 FROM overtime_payment_records p WHERE p.overtime_record_id = overtime_records.id)", [id]);
    if (!deleted.affectedRows) return res.status(409).json({ error: 'This overtime has already been paid and cannot be deleted.' });

    res.json({ id, message: "Overtime record deleted successfully" });
  } catch (err) {
    console.error("DELETE /overtime/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.get("/reports", requirePermission("overtime", "view"), async (req, res) => {
  const { month, year, dateFrom, dateTo } = req.query;

  let startDate, endDate;
  if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
  } else {
    const monthNum = parseInt(month);
    const yearNum = parseInt(year);

    if (!monthNum || !yearNum || isNaN(monthNum) || isNaN(yearNum) || monthNum < 1 || monthNum > 12) {
      return res.status(400).json({ error: "Invalid month or year" });
    }
    startDate = formatInTimeZone(new Date(yearNum, monthNum - 1, 1), timeZone, "yyyy-MM-dd");
    endDate = formatInTimeZone(new Date(yearNum, monthNum, 0), timeZone, "yyyy-MM-dd");
  }

  try {
  
    let query = `SELECT otr.overtime_type, CAST(COALESCE(SUM(otr.ot_hours),0) AS DECIMAL(10,2)) AS totalHours,
      COUNT(DISTINCT otr.employee_id) AS employeesInvolved, CAST(COALESCE(SUM(otr.amount),0) AS DECIMAL(10,2)) AS totalAmount
      FROM overtime_records otr JOIN employees e ON e.id = otr.employee_id WHERE otr.date BETWEEN ? AND ?`;
    let params = [startDate, endDate];
    ({ query, params } = appendEmployeeBranchScope(req, "overtime", query, params));
    query += " GROUP BY otr.overtime_type";
    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (error) {
    console.error("GET /reports detailed error:", {
      message: error.message,
      stack: error.stack,
      params: { startDate, endDate, month, year }
    });
    res.status(500).json({
      error: "Internal server error in OT reports",
      details: error.message,
      period: { startDate, endDate }
    });
  }
});

router.get("/salary", requirePermission("overtime", "view"), async (req, res) => {
  const { month, year } = req.query;
  if (!month || !year) return res.status(400).json({ error: "Invalid month or year" });

  try {
    let query = `
        SELECT 
            otr.employee_id,
            CAST(COALESCE(SUM(otr.ot_hours),0) AS DECIMAL(10,2)) AS totalOTHours,
            CAST(COALESCE(SUM(otr.amount),0) AS DECIMAL(10,2)) AS totalOTAmount
        FROM overtime_records otr
        JOIN employees e ON e.id = otr.employee_id
        WHERE status = 'approved' AND MONTH(otr.date) = ? AND YEAR(otr.date) = ?`;
    let params = [month, year];
    ({ query, params } = appendEmployeeBranchScope(req, "overtime", query, params));
    query += " GROUP BY otr.employee_id";
    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (error) {
    console.error("GET /salary error:", error);
    res.status(500).json({ error: error.message || "Failed to fetch overtime for salary" });
  }
});

router.get("/reports/details", requirePermission("overtime", "view"), async (req, res) => {
  const { month, year, type, dateFrom, dateTo } = req.query;

  let startDate, endDate;
  if (dateFrom && dateTo) {
    startDate = dateFrom;
    endDate = dateTo;
  } else {
    if (!month || !year || !type) {
      return res.status(400).json({ error: "Invalid month, year, or overtime type" });
    }
    startDate = `${year}-${String(month).padStart(2, "0")}-01`;
    endDate = `${year}-${String(month).padStart(2, "0")}-31`;
  }

  try {
    let query = `
        SELECT 
            otr.employee_id,
            COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employeeName,
            d.name AS department,
            otr.date,
            otr.ot_hours AS otHours,
            otr.overtime_type AS type,
            CAST(otr.amount / NULLIF(otr.ot_hours,0) AS DECIMAL(10,2)) AS rate,
            CAST(otr.amount AS DECIMAL(10,2)) AS amount,
            otr.status,
            otr.created_by,
            otr.updated_by,
            ph.date IS NOT NULL AS isHoliday
        FROM overtime_records otr
        JOIN employees e ON otr.employee_id = e.id
        LEFT JOIN departments d ON e.departmentId = d.id
        LEFT JOIN public_holidays ph ON otr.date = ph.date
        WHERE otr.date BETWEEN ? AND ? AND otr.overtime_type = ?`;
    let params = [startDate, endDate, type];
    ({ query, params } = appendEmployeeBranchScope(req, "overtime", query, params));
    query += " ORDER BY otr.date, e.id";
    const [rows] = await pool.query(query, params);

    const formattedRows = rows.map(row => ({
      ...row,
      date: normalizeDate(row.date),
    }));

    res.json(formattedRows);
  } catch (error) {
    console.error("GET /reports/details error:", error);
    res.status(500).json({ error: error.message || "Internal server error" });
  }
});

router.get("/period/overview", requirePermission("overtime", "view"), async (req, res) => {
  const { dateFrom, dateTo } = req.query;
  if (!dateFrom || !dateTo) {
    return res.status(400).json({ error: "dateFrom and dateTo are required" });
  }

  try {
    const [rows] = await pool.query(
      `
        SELECT 
            e.id,
            COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS name,
            d.name AS department,
            CAST(COALESCE(SUM(otr.ot_hours), 0) AS DECIMAL(10,2)) AS totalOTHours,
            CAST(COALESCE(SUM(otr.amount), 0) AS DECIMAL(10,2)) AS totalOTAmount,
            CASE 
                WHEN COUNT(otr.id) = 0 THEN 'pending'
                WHEN MIN(otr.status) = MAX(otr.status) THEN MIN(otr.status)
                ELSE 'mixed'
            END AS status,
            EXISTS (
              SELECT 1 FROM employee_overtimes eo WHERE eo.employeeId = e.id
            ) AS eligibility
        FROM employees e
        LEFT JOIN departments d ON e.departmentId = d.id
        LEFT JOIN overtime_records otr ON e.id = otr.employee_id
            AND otr.date >= ? AND otr.date <= ?
        GROUP BY e.id
        HAVING COALESCE(SUM(otr.ot_hours), 0) > 0
      `,
      [dateFrom, dateTo]
    );
    res.json(rows);
  } catch (error) {
    console.error("GET /period/overview error:", error);
    res.status(500).json({ error: error.message || "Internal server error" });
  }
});

router.get("/period/employee/:employeeId", requirePermission("overtime", "view"), async (req, res) => {
  const { employeeId } = req.params;
  const { dateFrom, dateTo } = req.query;
  if (!dateFrom || !dateTo) {
    return res.status(400).json({ error: "dateFrom and dateTo are required" });
  }

  try {
    const [employee] = await pool.query(
      `
        SELECT 
            e.id,
            COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS name,
            e.employeeId,
            d.name AS department,
            EXISTS (
              SELECT 1 FROM employee_overtimes eo WHERE eo.employeeId = e.id
            ) AS eligibility
        FROM employees e
        LEFT JOIN departments d ON e.departmentId = d.id
        WHERE e.id = ?
      `,
      [employeeId]
    );
    if (employee.length === 0) return res.status(404).json({ error: "Employee not found" });

    const [records] = await pool.query(
      `
        SELECT 
            otr.id,
            otr.date,
            otr.ot_hours AS otHours,
            otr.overtime_type AS type,
            CAST(otr.amount / NULLIF(otr.ot_hours,0) AS DECIMAL(10,2)) AS rate,
            CAST(otr.amount AS DECIMAL(10,2)) AS amount,
            otr.status,
            otr.created_by,
            otr.updated_by,
            a.id AS sourceId,
            ph.date IS NOT NULL AS isHoliday
        FROM overtime_records otr
        LEFT JOIN attendance a ON otr.employee_id = a.employee_id AND otr.date = a.date
        LEFT JOIN public_holidays ph ON otr.date = ph.date
        WHERE otr.employee_id = ? AND otr.date >= ? AND otr.date <= ?
        ORDER BY otr.date DESC
      `,
      [employeeId, dateFrom, dateTo]
    );

    const [stats] = await pool.query(
      `
        SELECT 
            CAST(COALESCE(SUM(ot_hours), 0) AS DECIMAL(10,2)) AS totalOTHours,
            CAST(COALESCE(SUM(amount), 0) AS DECIMAL(10,2)) AS totalAmount
        FROM overtime_records
        WHERE employee_id = ? AND date >= ? AND date <= ?
      `,
      [employeeId, dateFrom, dateTo]
    );

    res.json({
      employee: employee[0],
      records,
      stats: stats[0],
    });
  } catch (error) {
    console.error("GET /period/employee error:", error);
    res.status(500).json({ error: error.message || "Internal server error" });
  }
});

module.exports = router;
