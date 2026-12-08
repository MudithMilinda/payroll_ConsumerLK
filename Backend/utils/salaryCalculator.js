
const pool = require('../config/db');

/**
 * Get count of unique worked days for an employee in a date range
 * Excludes absent days
 * 
 * @param {number} employeeId - Internal employee ID
 * @param {string} startDate - Start date (YYYY-MM-DD)
 * @param {string} endDate - End date (YYYY-MM-DD)
 * @returns {Promise<number>} Number of days worked
 */
async function getWorkedDays(employeeId, startDate, endDate) {
  try {
    const [summaryRows] = await pool.query(
      `SELECT worked_days FROM employee_attendance_summaries
       WHERE employee_id = ? AND period_start = ? AND period_end = ?`,
      [employeeId, startDate, endDate]
    );

    if (summaryRows.length > 0) {
      return Number(summaryRows[0].worked_days) || 0;
    }

    const [companySettings] = await pool.query(
      "SELECT is_sunday_workday FROM company_settings LIMIT 1"
    );
    const isSundayWorkday = companySettings.length > 0 && companySettings[0].is_sunday_workday === 1;

    const [rows] = await pool.query(
      `SELECT COUNT(DISTINCT DATE(date)) as worked_days
       FROM attendance
       WHERE employee_id = ?
         AND DATE(date) BETWEEN DATE(?) AND DATE(?)
         AND is_absent = 0
         AND (DAYOFWEEK(DATE(date)) != 1 OR ? = 1)
         AND DATE(date) NOT IN (SELECT DATE(date) FROM public_holidays)`,
      [employeeId, startDate, endDate, isSundayWorkday ? 1 : 0]
    );
    return Number(rows[0]?.worked_days) || 0;
  } catch (error) {
    console.error('Error in getWorkedDays:', error);
    return 0;
  }
}

/**
 * Get count of total shifts worked (can be multiple per day)
 * Excludes absent shifts
 * 
 * @param {number} employeeId - Internal employee ID
 * @param {string} startDate - Start date (YYYY-MM-DD)
 * @param {string} endDate - End date (YYYY-MM-DD)
 * @returns {Promise<number>} Number of shifts worked
 */
async function getShiftsWorked(employeeId, startDate, endDate) {
  try {
    const [summaryRows] = await pool.query(
      `SELECT worked_shifts FROM employee_attendance_summaries
       WHERE employee_id = ? AND period_start = ? AND period_end = ?`,
      [employeeId, startDate, endDate]
    );

    if (summaryRows.length > 0) {
      return Number(summaryRows[0].worked_shifts) || 0;
    }

    const [companySettings] = await pool.query(
      "SELECT is_sunday_workday FROM company_settings LIMIT 1"
    );
    const isSundayWorkday = companySettings.length > 0 && companySettings[0].is_sunday_workday === 1;

    const [rows] = await pool.query(
      `SELECT COUNT(*) as shifts_worked
       FROM attendance
       WHERE employee_id = ?
         AND DATE(date) BETWEEN DATE(?) AND DATE(?)
         AND is_absent = 0
         AND (DAYOFWEEK(DATE(date)) != 1 OR ? = 1)
         AND DATE(date) NOT IN (SELECT DATE(date) FROM public_holidays)`,
      [employeeId, startDate, endDate, isSundayWorkday ? 1 : 0]
    );
    return Number(rows[0]?.shifts_worked) || 0;
  } catch (error) {
    console.error('Error in getShiftsWorked:', error);
    return 0;
  }
}

/**
 * Payable ordinary hours for an hourly-paid employee. Attendance is rounded
 * to the nearest half-hour per work record before it is totalled; overtime is
 * deliberately excluded because it is paid through the overtime flow.
 */
async function getWorkedHours(employeeId, startDate, endDate) {
  try {
    const [rows] = await pool.query(
      `SELECT COALESCE(SUM(ROUND(TIME_TO_SEC(work_hours) / 1800, 0)) / 2, 0) AS worked_hours
       FROM attendance
       WHERE employee_id = ?
         AND DATE(date) BETWEEN DATE(?) AND DATE(?)
         AND is_absent = 0`,
      [employeeId, startDate, endDate],
    );
    return Number(rows[0]?.worked_hours) || 0;
  } catch (error) {
    console.error("Error in getWorkedHours:", error);
    return 0;
  }
}

/**
 * Get detailed attendance summary with shift breakdown
 * 
 * @param {number} employeeId - Internal employee ID
 * @param {string} startDate - Start date (YYYY-MM-DD)
 * @param {string} endDate - End date (YYYY-MM-DD)
 * @returns {Promise<Object>} Attendance summary object
 */
async function getAttendanceSummary(employeeId, startDate, endDate) {
  try {
    const [companySettings] = await pool.query(
      "SELECT is_sunday_workday FROM company_settings LIMIT 1"
    );
    const isSundayWorkday = companySettings.length > 0 && companySettings[0].is_sunday_workday === 1;

    const [summary] = await pool.query(
      `SELECT 
         COUNT(DISTINCT DATE(date)) as total_days,
         COUNT(DISTINCT CASE 
           WHEN is_absent = 0 
           AND (DAYOFWEEK(DATE(date)) != 1 OR ? = 1)
           AND DATE(date) NOT IN (SELECT DATE(date) FROM public_holidays) 
           THEN DATE(date) 
         END) as worked_days,
         COUNT(DISTINCT CASE WHEN is_absent = 1 THEN DATE(date) END) as absent_days,
         COUNT(*) as total_shifts,
         COUNT(CASE 
           WHEN is_absent = 0 
           AND (DAYOFWEEK(DATE(date)) != 1 OR ? = 1)
           AND DATE(date) NOT IN (SELECT DATE(date) FROM public_holidays) 
           THEN 1 
         END) as worked_shifts,
         COUNT(CASE WHEN is_absent = 1 THEN 1 END) as absent_shifts,
         ROUND(SUM(CASE WHEN is_absent = 0 THEN TIME_TO_SEC(work_hours) END) / 3600, 2) as total_hours,
         ROUND(SUM(CASE WHEN is_absent = 0 THEN TIME_TO_SEC(overtime_hours) END) / 3600, 2) as overtime_hours,
         SUM(CASE WHEN is_absent = 0 THEN late_minutes END) as total_late_minutes
       FROM attendance
       WHERE employee_id = ?
         AND DATE(date) BETWEEN DATE(?) AND DATE(?)`,
      [isSundayWorkday ? 1 : 0, isSundayWorkday ? 1 : 0, employeeId, startDate, endDate]
    );

    return {
      totalDays: Number(summary[0]?.total_days) || 0,
      workedDays: Number(summary[0]?.worked_days) || 0,
      absentDays: Number(summary[0]?.absent_days) || 0,
      totalShifts: Number(summary[0]?.total_shifts) || 0,
      workedShifts: Number(summary[0]?.worked_shifts) || 0,
      absentShifts: Number(summary[0]?.absent_shifts) || 0,
      totalHours: Number(summary[0]?.total_hours) || 0,
      overtimeHours: Number(summary[0]?.overtime_hours) || 0,
      totalLateMinutes: Number(summary[0]?.total_late_minutes) || 0,
    };
  } catch (error) {
    console.error('Error in getAttendanceSummary:', error);
    return {
      totalDays: 0,
      workedDays: 0,
      absentDays: 0,
      totalShifts: 0,
      workedShifts: 0,
      absentShifts: 0,
      totalHours: 0,
      overtimeHours: 0,
      totalLateMinutes: 0,
    };
  }
}

/**
 * Get shift-wise breakdown of attendance
 * 
 * @param {number} employeeId - Internal employee ID
 * @param {string} startDate - Start date (YYYY-MM-DD)
 * @param {string} endDate - End date (YYYY-MM-DD)
 * @returns {Promise<Array>} Array of shift summaries
 */
async function getShiftBreakdown(employeeId, startDate, endDate) {
  try {
    const [breakdown] = await pool.query(
      `SELECT 
         s.id as shift_id,
         s.name as shift_name,
         COUNT(*) as total_shifts,
         COUNT(CASE WHEN a.is_absent = 0 THEN 1 END) as worked_shifts,
         ROUND(SUM(CASE WHEN a.is_absent = 0 THEN TIME_TO_SEC(a.work_hours) END) / 3600, 2) as total_hours
       FROM attendance a
       LEFT JOIN shifts s ON a.shift_id = s.id
       WHERE a.employee_id = ?
         AND a.date BETWEEN ? AND ?
       GROUP BY s.id, s.name
       ORDER BY worked_shifts DESC`,
      [employeeId, startDate, endDate]
    );

    return breakdown.map(row => ({
      shiftId: row.shift_id,
      shiftName: row.shift_name || 'Unassigned',
      totalShifts: Number(row.total_shifts) || 0,
      workedShifts: Number(row.worked_shifts) || 0,
      totalHours: Number(row.total_hours) || 0,
    }));
  } catch (error) {
    console.error('Error in getShiftBreakdown:', error);
    return [];
  }
}

/**
 * Calculate basic salary based on salary type and attendance
 * 
 * @param {number} employeeId - Internal employee ID
 * @param {Object} salaryConfig - Salary configuration from basic_salaries table
 * @param {string} startDate - Start date (YYYY-MM-DD)
 * @param {string} endDate - End date (YYYY-MM-DD)
 * @param {string} employeeSalaryType - Salary type from employee master (optional, takes priority)
 * @returns {Promise<Object>} Calculated salary with details
 */
async function calculateBasicSalary(employeeId, salaryConfig, startDate, endDate, employeeSalaryType = null) {
  const {
    salary_type: configSalaryType,
    basic_salary,
    daily_rate,
    shift_rate,
    hourly_rate,
    base_amount,
    base_days,
    extra_day_rate
  } = salaryConfig;

  const salary_type = employeeSalaryType || configSalaryType || 'Monthly';

  let calculatedSalary = 0;
  let calculation_details = '';
  let attendanceData = {};

  try {
    switch (salary_type) {
      case 'Monthly': {
        calculatedSalary = Number(base_amount) || Number(basic_salary) || 0;
        calculation_details = `Monthly fixed: ₹${calculatedSalary.toFixed(2)}`;
        break;
      }

      case 'Daily': {
        // Read normal_shifts from attendance_day_type_summary — same source as EPF/ETF page
        const [dsRows] = await pool.query(
          `SELECT normal_shifts FROM attendance_day_type_summary
           WHERE employee_id = ? AND period_start = ? AND period_end = ?
           LIMIT 1`,
          [employeeId, startDate, endDate]
        );
        let workedDays = dsRows.length > 0
          ? Number(dsRows[0].normal_shifts) || 0
          : await getWorkedDays(employeeId, startDate, endDate);   // fallback

        const rate = Number(daily_rate) || 0;
        calculatedSalary = rate * workedDays;

        attendanceData = { workedDays };
        calculation_details = `${workedDays} days × ₹${rate.toFixed(2)} = ₹${calculatedSalary.toFixed(2)}`;
        break;
      }

      case 'Shift': {
        // Read normal_shifts from attendance_day_type_summary — same source as EPF/ETF page
        const [ssRows] = await pool.query(
          `SELECT normal_shifts FROM attendance_day_type_summary
           WHERE employee_id = ? AND period_start = ? AND period_end = ?
           LIMIT 1`,
          [employeeId, startDate, endDate]
        );
        let shiftsWorked = ssRows.length > 0
          ? Number(ssRows[0].normal_shifts) || 0
          : await getShiftsWorked(employeeId, startDate, endDate);  // fallback

        const rate = Number(shift_rate) || 0;
        calculatedSalary = rate * shiftsWorked;

        attendanceData = { shiftsWorked };
        calculation_details = `${shiftsWorked} shifts × ₹${rate.toFixed(2)} = ₹${calculatedSalary.toFixed(2)}`;
        break;
      }

      case 'Hourly': {
        const workedHours = await getWorkedHours(employeeId, startDate, endDate);
        const rate = Number(hourly_rate) || 0;
        calculatedSalary = rate * workedHours;
        attendanceData = { workedHours };
        calculation_details = `${workedHours} payable hours (30-min rounded) × ₹${rate.toFixed(2)} = ₹${calculatedSalary.toFixed(2)}`;
        break;
      }

      case 'Hybrid': {
        // Read normal_shifts from attendance_day_type_summary — same source as EPF/ETF page
        const [hsRows] = await pool.query(
          `SELECT normal_shifts FROM attendance_day_type_summary
           WHERE employee_id = ? AND period_start = ? AND period_end = ?
           LIMIT 1`,
          [employeeId, startDate, endDate]
        );
        let workedDays = hsRows.length > 0
          ? Number(hsRows[0].normal_shifts) || 0
          : await getWorkedDays(employeeId, startDate, endDate);    // fallback

        const base      = Number(base_amount)    || 0;
        const baseDaysCount = Number(base_days)  || 0;
        const extraRate = Number(extra_day_rate) || 0;
        // Shifts beyond base_days are each paid at extra_day_rate
        const extraDays = Math.max(0, workedDays - baseDaysCount);

        calculatedSalary = base + (extraRate * extraDays);

        attendanceData = { workedDays, baseDays: baseDaysCount, extraDays };
        calculation_details = `Base ₹${base.toFixed(2)} + (${extraDays} extra shifts × ₹${extraRate.toFixed(2)}) = ₹${calculatedSalary.toFixed(2)}`;
        break;
      }

      default: {
        calculatedSalary = Number(basic_salary) || 0;
        calculation_details = `Default: ₹${calculatedSalary.toFixed(2)}`;
      }
    }
  } catch (error) {
    console.error('Error in calculateBasicSalary:', error);
    calculatedSalary = Number(basic_salary) || 0;
    calculation_details = `Error - using fallback: ₹${calculatedSalary.toFixed(2)}`;
  }

  return {
    basic_salary: calculatedSalary,
    salary_type,
    calculation_details,
    attendance_data: attendanceData
  };
}

/**
 * Get expected working days in a month (for reference/comparison)
 * Excludes Sundays and public holidays
 * 
 * @param {string} startDate - Start date (YYYY-MM-DD)
 * @param {string} endDate - End date (YYYY-MM-DD)
 * @returns {Promise<number>} Expected working days
 */
async function getExpectedWorkingDays(startDate, endDate) {
  try {
    const [companySettings] = await pool.query(
      "SELECT is_sunday_workday FROM company_settings LIMIT 1"
    );
    const isSundayWorkday = companySettings.length > 0 && companySettings[0].is_sunday_workday === 1;

    const [result] = await pool.query(
      `SELECT 
         SUM(CASE 
           WHEN ? = 0 AND DAYOFWEEK(dates.date) = 1 THEN 0  -- Sunday
           WHEN EXISTS (
             SELECT 1 FROM public_holidays ph 
             WHERE ph.date = dates.date
           ) THEN 0
           ELSE 1
         END) as working_days
       FROM (
         SELECT DATE(?) + INTERVAL (a.a + (10 * b.a) + (100 * c.a)) DAY as date
         FROM (SELECT 0 AS a UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 
               UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 
               UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) AS a
         CROSS JOIN (SELECT 0 AS a UNION ALL SELECT 1 UNION ALL SELECT 2 
                     UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 
                     UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 
                     UNION ALL SELECT 9) AS b
         CROSS JOIN (SELECT 0 AS a UNION ALL SELECT 1 UNION ALL SELECT 2 
                     UNION ALL SELECT 3) AS c
       ) dates
       WHERE dates.date BETWEEN ? AND ?`,
      [isSundayWorkday ? 1 : 0, startDate, startDate, endDate]
    );

    return Number(result[0]?.working_days) || 0;
  } catch (error) {
    console.error('Error in getExpectedWorkingDays:', error);
    return 0;
  }
}

/**
 * Get comprehensive salary breakdown for an employee
 * Includes basic salary + attendance summary + shift breakdown
 * 
 * @param {number} employeeId - Internal employee ID
 * @param {Object} salaryConfig - Salary configuration from basic_salaries table
 * @param {string} startDate - Start date (YYYY-MM-DD)
 * @param {string} endDate - End date (YYYY-MM-DD)
 * @returns {Promise<Object>} Complete salary breakdown
 */
async function getCompleteSalaryBreakdown(employeeId, salaryConfig, startDate, endDate) {
  try {
    const [salaryCalc, attendanceSummary, shiftBreakdown] = await Promise.all([
      calculateBasicSalary(employeeId, salaryConfig, startDate, endDate),
      getAttendanceSummary(employeeId, startDate, endDate),
      getShiftBreakdown(employeeId, startDate, endDate)
    ]);

    return {
      ...salaryCalc,
      attendance_summary: attendanceSummary,
      shift_breakdown: shiftBreakdown
    };
  } catch (error) {
    console.error('Error in getCompleteSalaryBreakdown:', error);
    throw error;
  }
}

/**
 * Validate salary configuration for a given salary type
 * 
 * @param {Object} salaryConfig - Salary configuration object
 * @returns {Object} Validation result { valid: boolean, errors: [] }
 */
function validateSalaryConfig(salaryConfig) {
  const errors = [];
  const { salary_type, basic_salary, daily_rate, shift_rate, hourly_rate, base_amount, base_days, extra_day_rate } = salaryConfig;

  switch (salary_type) {
    case 'Monthly':
      if (!base_amount && !basic_salary) {
        errors.push('Monthly salary requires base_amount or basic_salary');
      }
      break;

    case 'Daily':
      if (!daily_rate || daily_rate <= 0) {
        errors.push('Daily salary requires positive daily_rate');
      }
      break;

    case 'Shift':
      if (!shift_rate || shift_rate <= 0) {
        errors.push('Shift salary requires positive shift_rate');
      }
      break;
    case 'Hourly':
      if (!hourly_rate || hourly_rate <= 0) {
        errors.push('Hourly salary requires positive hourly_rate');
      }
      break;

    case 'Hybrid':
      if (!base_amount || base_amount <= 0) {
        errors.push('Hybrid salary requires positive base_amount');
      }
      if (!extra_day_rate || extra_day_rate <= 0) {
        errors.push('Hybrid salary requires positive extra_day_rate');
      }
      if (!base_days || base_days <= 0) {
        errors.push('Hybrid salary requires positive base_days');
      }
      break;

    default:
      errors.push(`Unknown salary type: ${salary_type}`);
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

module.exports = {
  getWorkedDays,
  getShiftsWorked,
  getWorkedHours,
  calculateBasicSalary,

  getAttendanceSummary,
  getShiftBreakdown,
  getCompleteSalaryBreakdown,

  getExpectedWorkingDays,
  validateSalaryConfig
};
