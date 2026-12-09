const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const requirePermission = require("../middleware/requirePermission");
const { refreshAllDayTypeSummaries } = require("../utils/attendanceSummaryHelper");
const { getSalaryPeriodForDate, calculateSalaryPeriodDates } = require("../utils/salaryCycleHelper");
const { appendEmployeeBranchScope } = require("../utils/branchFeatureScope");
const { ensureAbsentCycleSchema, absentCycle } = require('../utils/absentCycle');

/**
 * GET /contributions/attendance-summary
 *
 * Returns normal_shifts (Mon-Sat non-holiday present shift count) as worked_shifts,
 * normal_days as worked_days, and total absent_amount for every employee in the period.
 *
 * Reads from attendance_day_type_summary keyed by SALARY-PERIOD month/year.
 * If the summary table has no rows for this period, triggers a live refresh first,
 * then falls back to a direct attendance query.
 *
 * Query params: month + year  OR  dateFrom + dateTo
 */
router.get("/attendance-summary", authMiddleware, requirePermission("epf_etf", "view"), async (req, res) => {
    const { month, year, dateFrom, dateTo } = req.query;

    try {
        await ensureAbsentCycleSchema();
        // ── 1. Resolve company salary-cycle settings ──────────────────────
        const [settings] = await pool.query(
            "SELECT salary_start_day, salary_end_day, absent_cycle_end_day FROM company_settings WHERE id = 1"
        );
        if (!settings.length) return res.status(500).json({ error: "Company settings not found" });
        const { salary_start_day, salary_end_day } = settings[0];

        // ── 2. Resolve salary-period month/year + date range ─────────────
        // attendance_day_type_summary is stored by salary-period month/year
        // (same as getSalaryPeriodForDate), NOT raw calendar month/year.
        let startDate, endDate, periodMonth, periodYear;

        if (dateFrom && dateTo) {
            startDate   = dateFrom;
            endDate     = dateTo;
            // Use the same getSalaryPeriodForDate logic that the summary writer uses
            const pInfo = getSalaryPeriodForDate(dateFrom, salary_start_day, salary_end_day);
            periodMonth = month ? Number(month) : pInfo.month;
            periodYear  = year ? Number(year) : pInfo.year;
        } else if (month && year) {
            periodMonth = parseInt(month);
            periodYear  = parseInt(year);
            // Derive correct date range from the salary cycle (handles cross-month cycles)
            const period = calculateSalaryPeriodDates(periodMonth, periodYear, salary_start_day, salary_end_day);
            startDate    = period.startDateStr;
            endDate      = period.endDateStr;
        } else {
            return res.status(400).json({ error: "month+year or dateFrom+dateTo are required" });
        }

        // ── 3. Try the pre-aggregated day-type summary table first ────────
        let summaryQuery = `SELECT
                 adts.employee_id,
                 e.employeeId       AS str_emp_id,
                 adts.normal_days   AS worked_days,
                 adts.normal_shifts AS worked_shifts
             FROM attendance_day_type_summary adts
             JOIN employees e ON adts.employee_id = e.id
             WHERE adts.month = ? AND adts.year = ?`;
        let summaryParams = [periodMonth, periodYear];
        ({ query: summaryQuery, params: summaryParams } = appendEmployeeBranchScope(req, "epf_etf", summaryQuery, summaryParams));
        let [summaryRows] = await pool.query(summaryQuery, summaryParams);

        // ── 4. If summary table is empty, trigger a refresh then re-query ─
        if (summaryRows.length === 0) {
            try {
                await refreshAllDayTypeSummaries(periodMonth, periodYear);
                summaryQuery = `SELECT
                         adts.employee_id,
                         e.employeeId       AS str_emp_id,
                         adts.normal_days   AS worked_days,
                         adts.normal_shifts AS worked_shifts
                     FROM attendance_day_type_summary adts
                     JOIN employees e ON adts.employee_id = e.id
                     WHERE adts.month = ? AND adts.year = ?`;
                summaryParams = [periodMonth, periodYear];
                ({ query: summaryQuery, params: summaryParams } = appendEmployeeBranchScope(req, "epf_etf", summaryQuery, summaryParams));
                [summaryRows] = await pool.query(summaryQuery, summaryParams);
            } catch (refreshErr) {
                console.warn("Day-type summary refresh failed, using live query:", refreshErr.message);
            }
        }

        // ── 5. Final fallback: live attendance query ───────────────────────
        // Used only when summary table is still empty after refresh attempt
        // (e.g. attendance_day_type_summary table doesn't exist yet or no attendance data)
        let sourceRows = summaryRows;
        if (summaryRows.length === 0) {
            const [companySettings] = await pool.query(
                "SELECT is_sunday_workday FROM company_settings LIMIT 1"
            );
            const isSundayWorkday = companySettings.length > 0 && companySettings[0].is_sunday_workday === 1;

            let fallbackQuery = `SELECT
                     e.employeeId AS str_emp_id,
                     COUNT(DISTINCT CASE
                         WHEN ph.date IS NULL AND (DAYOFWEEK(DATE(a.date)) != 1 OR ? = 1)
                         THEN DATE(a.date)
                     END) AS worked_days,
                     COUNT(CASE
                         WHEN ph.date IS NULL AND (DAYOFWEEK(DATE(a.date)) != 1 OR ? = 1)
                         THEN 1
                     END) AS worked_shifts
                 FROM attendance a
                 JOIN employees e ON a.employee_id = e.id
                 LEFT JOIN public_holidays ph ON ph.date = DATE(a.date)
                 WHERE DATE(a.date) BETWEEN DATE(?) AND DATE(?)
                   AND a.is_absent = 0`;
            let fallbackParams = [isSundayWorkday ? 1 : 0, isSundayWorkday ? 1 : 0, startDate, endDate];
            ({ query: fallbackQuery, params: fallbackParams } = appendEmployeeBranchScope(req, "epf_etf", fallbackQuery, fallbackParams));
            fallbackQuery += " GROUP BY e.employeeId";
            const [fallbackRows] = await pool.query(fallbackQuery, fallbackParams);
            sourceRows = fallbackRows;
        }

        // ── 6. Get absent amount from late_absent_records ─────────────────
        let absentQuery = `SELECT
                 e.employeeId    AS str_emp_id,
                 SUM(lar.amount) AS total_absent_amount
             FROM late_absent_records lar
             JOIN employees e ON lar.employee_id = e.id
             WHERE lar.date BETWEEN ? AND ?
               AND lar.type   = 'absent'
               AND lar.status = 'approved'`;
        const absentPeriod = absentCycle(periodMonth, periodYear, settings[0].absent_cycle_end_day);
        let absentParams = absentPeriod ? [absentPeriod.startDate, absentPeriod.endDate] : [startDate, endDate];
        ({ query: absentQuery, params: absentParams } = appendEmployeeBranchScope(req, "epf_etf", absentQuery, absentParams));
        absentQuery += " GROUP BY e.employeeId";
        const [absRows] = await pool.query(absentQuery, absentParams);

        // ── 7. Merge and return ───────────────────────────────────────────
        const summary = {};
        sourceRows.forEach(r => {
            summary[r.str_emp_id] = {
                worked_days:         Number(r.worked_days)   || 0,
                worked_shifts:       Number(r.worked_shifts) || 0,
                total_absent_amount: 0
            };
        });
        absRows.forEach(r => {
            if (!summary[r.str_emp_id]) {
                summary[r.str_emp_id] = { worked_days: 0, worked_shifts: 0, total_absent_amount: 0 };
            }
            summary[r.str_emp_id].total_absent_amount = Number(r.total_absent_amount) || 0;
        });

        res.json(summary);

    } catch (err) {
        console.error("Attendance summary error:", err);
        res.status(500).json({ error: err.message });
    }
});

/**
 * POST /contributions/monthly
 * Upsert EPF/ETF contribution records for a month.
 */
router.post("/monthly", authMiddleware, requirePermission("epf_etf", "edit"), async (req, res) => {
    const { records } = req.body;

    if (!records || !Array.isArray(records) || records.length === 0) {
        return res.status(400).json({ error: "No records provided" });
    }

    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        let employeeScopeQuery = "SELECT id, employeeId, branchId FROM employees WHERE 1=1";
        let employeeScopeParams = [];
        ({ query: employeeScopeQuery, params: employeeScopeParams } = appendEmployeeBranchScope(req, "epf_etf", employeeScopeQuery, employeeScopeParams, "employees"));
        const [empRows] = await conn.query(employeeScopeQuery, employeeScopeParams);
        const idMap = {};
        empRows.forEach(row => { idMap[row.employeeId] = row.id; });

        const values = records.map(r => {
            const intId = idMap[r.employee_id];
            if (!intId) {
                console.warn(`Skipping unknown employee ID: ${r.employee_id}`);
                return null;
            }
            return [
                intId,
                r.year,
                r.month,
                r.basic_salary,
                r.worked_days,
                r.absent_amount,
                r.late_amount,
                r.contribution_base,
                r.epf_employee,
                r.epf_employer,
                r.etf_employer,
                r.net_payable,
                r.is_manual_override ? 1 : 0   // persist override flag
            ];
        }).filter(Boolean);

        if (values.length > 0) {
            await conn.query(
                `INSERT INTO epf_etf_contributions
                 (employee_id, year, month, basic_salary, worked_days, absent_amount,
                  late_amount, contribution_base, epf_employee, epf_employer, etf_employer,
                  net_payable, is_manual_override)
                 VALUES ?
                 ON DUPLICATE KEY UPDATE
                   basic_salary        = VALUES(basic_salary),
                   worked_days         = VALUES(worked_days),
                   absent_amount       = VALUES(absent_amount),
                   late_amount         = VALUES(late_amount),
                   contribution_base   = VALUES(contribution_base),
                   epf_employee        = VALUES(epf_employee),
                   epf_employer        = VALUES(epf_employer),
                   etf_employer        = VALUES(etf_employer),
                   net_payable         = VALUES(net_payable),
                   is_manual_override  = VALUES(is_manual_override),
                   updated_at          = CURRENT_TIMESTAMP`,
                [values]
            );
        }

        await conn.commit();
        res.json({ message: "Contributions saved successfully" });

    } catch (err) {
        await conn.rollback();
        console.error("Error saving contributions:", err);
        res.status(500).json({ error: "Failed to save contributions" });
    } finally {
        conn.release();
    }
});

/**
 * GET /contributions/monthly
 * Return saved EPF/ETF contributions for a month (for audit / history display only).
 */
router.get("/monthly", authMiddleware, requirePermission("epf_etf", "view"), async (req, res) => {
    const { year, month } = req.query;

    if (!year || !month) {
        return res.status(400).json({ error: "Year and month are required" });
    }

    try {
        let query = `SELECT t.*, e.employeeId AS str_emp_id
             FROM epf_etf_contributions t
             JOIN employees e ON t.employee_id = e.id
             WHERE t.year = ? AND t.month = ?`;
        let params = [year, month];
        ({ query, params } = appendEmployeeBranchScope(req, "epf_etf", query, params));
        const [rows] = await pool.query(query, params);

        res.json(rows.map(row => ({ ...row, employee_id: row.str_emp_id })));
    } catch (err) {
        console.error("Error fetching monthly contributions:", err);
        res.status(500).json({ error: "Failed to fetch contributions" });
    }
});

module.exports = router;
