
const pool = require('../config/db');
const { calculateSalaryPeriodDates, getSalaryPeriodForDate } = require('./salaryCycleHelper');

/**
 * Update summary for a specific employee and date
 * Finds the relevant salary period and recalculates metrics
 * 
 * @param {number} employeeId 
 * @param {string} date - 'YYYY-MM-DD'
 */
async function updateSummaryForEmployee(employeeId, date) {
    try {
     
        const [settings] = await pool.query(
            "SELECT salary_start_day, salary_end_day FROM company_settings WHERE id = 1"
        );

        if (settings.length === 0) return;
        const { salary_start_day, salary_end_day } = settings[0];
        const targetDate = new Date(date);
        const periodInfo = getSalaryPeriodForDate(date, salary_start_day, salary_end_day);
        const periodMonth = periodInfo.month;
        const periodYear = periodInfo.year;

        const period = calculateSalaryPeriodDates(periodMonth, periodYear, salary_start_day, salary_end_day);

        const [summary] = await pool.query(
            `SELECT 
         COUNT(DISTINCT date) as worked_days,
         COUNT(*) as worked_shifts,
         ROUND(SUM(TIME_TO_SEC(work_hours)) / 3600, 2) as total_hours,
         ROUND(SUM(TIME_TO_SEC(overtime_hours)) / 3600, 2) as ot_hours,
         SUM(late_minutes) as late_minutes
       FROM attendance
       WHERE employee_id = ?
         AND date BETWEEN ? AND ?
         AND is_absent = 0`,
            [employeeId, period.startDateStr, period.endDateStr]
        );

        const data = summary[0] || { worked_days: 0, worked_shifts: 0, total_hours: 0, ot_hours: 0, late_minutes: 0 };

        await pool.query(
            `INSERT INTO employee_attendance_summaries 
       (employee_id, month, year, period_start, period_end, worked_days, worked_shifts, total_hours, ot_hours, late_minutes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE 
         worked_days = VALUES(worked_days),
         worked_shifts = VALUES(worked_shifts),
         total_hours = VALUES(total_hours),
         ot_hours = VALUES(ot_hours),
         late_minutes = VALUES(late_minutes),
         period_start = VALUES(period_start),
         period_end = VALUES(period_end),
         updated_at = CURRENT_TIMESTAMP`,
            [
                employeeId,
                period.month,
                period.year,
                period.startDateStr,
                period.endDateStr,
                data.worked_days || 0,
                data.worked_shifts || 0,
                data.total_hours || 0,
                data.ot_hours || 0,
                data.late_minutes || 0
            ]
        );

        // Keep day-type summary in sync
        await updateDayTypeSummaryForEmployee(employeeId, date);

    } catch (error) {
        console.error('Error in updateSummaryForEmployee:', error);
    }
}

async function refreshAllSummaries(month, year) {
    try {
        const [settings] = await pool.query(
            "SELECT salary_start_day, salary_end_day FROM company_settings WHERE id = 1"
        );
        if (settings.length === 0) return;
        const { salary_start_day, salary_end_day } = settings[0];

        const period = calculateSalaryPeriodDates(month, year, salary_start_day, salary_end_day);

        const [employees] = await pool.query(
            "SELECT DISTINCT employee_id FROM attendance WHERE date BETWEEN ? AND ?",
            [period.startDateStr, period.endDateStr]
        );

        for (const emp of employees) {
            await updateSummaryForEmployee(emp.employee_id, period.startDateStr);
        }
    } catch (error) {
        console.error('Error in refreshAllSummaries:', error);
    }
}

/**
 * Upsert the attendance_day_type_summary row for a given employee and salary period.
 *
 * Day-type priority rules:
 *   1. Public Holiday  → holiday  (highest priority, even when it falls on a Sunday)
 *   2. Sunday          → sunday
 *   3. Mon–Sat         → normal
 *
 * Only present records (is_absent = 0) are counted.
 * One row per (employee_id, month, year).
 *
 * @param {number} employeeId - employees.id (internal)
 * @param {string} date       - any date inside the target salary period ('YYYY-MM-DD')
 */
async function updateDayTypeSummaryForEmployee(employeeId, date) {
    try {
        const [settings] = await pool.query(
            'SELECT salary_start_day, salary_end_day FROM company_settings WHERE id = 1'
        );
        if (settings.length === 0) return;

        const { salary_start_day, salary_end_day } = settings[0];
        const periodInfo = getSalaryPeriodForDate(date, salary_start_day, salary_end_day);
        const period     = calculateSalaryPeriodDates(periodInfo.month, periodInfo.year, salary_start_day, salary_end_day);

        // Single query – classify each present attendance record by day type.
        // Holiday takes priority over Sunday; Sunday takes priority over normal.
        const [rows] = await pool.query(
            `SELECT
               -- Holiday: public holiday date (Mon-Sun, holiday beats Sunday)
               COUNT(DISTINCT CASE
                 WHEN ph.date IS NOT NULL AND a.is_absent = 0
                 THEN a.date END)                                         AS holiday_days,

               COUNT(CASE
                 WHEN ph.date IS NOT NULL AND a.is_absent = 0
                 THEN 1 END)                                              AS holiday_shifts,

               -- Sunday without a shift-specific Sunday schedule (non-holiday)
               COUNT(DISTINCT CASE
                 WHEN s.sunday_start_time IS NULL AND ph.date IS NULL AND DAYOFWEEK(a.date) = 1 AND a.is_absent = 0
                 THEN a.date END)                                         AS sunday_days,

               COUNT(CASE
                 WHEN s.sunday_start_time IS NULL AND ph.date IS NULL AND DAYOFWEEK(a.date) = 1 AND a.is_absent = 0
                 THEN 1 END)                                              AS sunday_shifts,

               -- Normal: Mon-Sat, non-holiday, or a Sunday scheduled for this shift.
               COUNT(DISTINCT CASE
                 WHEN ph.date IS NULL AND a.is_absent = 0 AND (DAYOFWEEK(a.date) != 1 OR s.sunday_start_time IS NOT NULL)
                 THEN a.date END)                                         AS normal_days,

               COUNT(CASE
                 WHEN ph.date IS NULL AND a.is_absent = 0 AND (DAYOFWEEK(a.date) != 1 OR s.sunday_start_time IS NOT NULL)
                 THEN 1 END)                                              AS normal_shifts

             FROM attendance a
             LEFT JOIN shifts s ON s.id = a.shift_id
             LEFT JOIN public_holidays ph ON ph.date = a.date
             WHERE a.employee_id = ?
               AND a.date BETWEEN ? AND ?`,
            [
                employeeId,
                period.startDateStr,
                period.endDateStr
            ]
        );

        const d = rows[0] || {};

        await pool.query(
            `INSERT INTO attendance_day_type_summary
               (employee_id, month, year, period_start, period_end,
                normal_days, normal_shifts,
                sunday_days, sunday_shifts,
                holiday_days, holiday_shifts)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               period_start   = VALUES(period_start),
               period_end     = VALUES(period_end),
               normal_days    = VALUES(normal_days),
               normal_shifts  = VALUES(normal_shifts),
               sunday_days    = VALUES(sunday_days),
               sunday_shifts  = VALUES(sunday_shifts),
               holiday_days   = VALUES(holiday_days),
               holiday_shifts = VALUES(holiday_shifts),
               updated_at     = CURRENT_TIMESTAMP`,
            [
                employeeId,
                period.month,
                period.year,
                period.startDateStr,
                period.endDateStr,
                Number(d.normal_days)   || 0,
                Number(d.normal_shifts) || 0,
                Number(d.sunday_days)   || 0,
                Number(d.sunday_shifts) || 0,
                Number(d.holiday_days)  || 0,
                Number(d.holiday_shifts)|| 0
            ]
        );

    } catch (error) {
        console.error('Error in updateDayTypeSummaryForEmployee:', error);
    }
}

/**
 * Refresh day-type summaries for ALL employees who have attendance in a given period.
 *
 * @param {number} month
 * @param {number} year
 */
async function refreshAllDayTypeSummaries(month, year) {
    try {
        const [settings] = await pool.query(
            'SELECT salary_start_day, salary_end_day FROM company_settings WHERE id = 1'
        );
        if (settings.length === 0) return;

        const { salary_start_day, salary_end_day } = settings[0];
        const period = calculateSalaryPeriodDates(month, year, salary_start_day, salary_end_day);

        const [employees] = await pool.query(
            'SELECT DISTINCT employee_id FROM attendance WHERE date BETWEEN ? AND ?',
            [period.startDateStr, period.endDateStr]
        );

        for (const emp of employees) {
            await updateDayTypeSummaryForEmployee(emp.employee_id, period.startDateStr);
        }

        return employees.length;
    } catch (error) {
        console.error('Error in refreshAllDayTypeSummaries:', error);
        throw error;
    }
}

module.exports = {
    updateSummaryForEmployee,
    refreshAllSummaries,
    updateDayTypeSummaryForEmployee,
    refreshAllDayTypeSummaries,
};
