const express = require('express');
const pool = require('../config/db');
const auth = require('../middleware/authMiddleware');
const permission = require('../middleware/requirePermission');
const { calculateSalaryPeriodDates } = require('../utils/salaryCycleHelper');
const { appendEmployeeBranchScope, canAccessEmployeeBranch } = require('../utils/branchFeatureScope');
const { ensureOvertimePaymentSchema, salaryIncludesOvertime } = require('../utils/overtimePaymentSchema');
const router = express.Router();
router.use(auth);

async function period(month, year) {
  const [[settings]] = await pool.query('SELECT salary_start_day, salary_end_day FROM company_settings WHERE id = 1');
  const p = calculateSalaryPeriodDates(month, year, settings?.salary_start_day || 1, settings?.salary_end_day || 31);
  return [p.startDateStr, p.endDateStr];
}

function validPeriod(month, year) {
  return Number.isInteger(month) && month >= 1 && month <= 12 && Number.isInteger(year) && year >= 1900 && year <= 9999;
}

router.get('/', permission('overtime_payments', 'view'), async (req, res) => {
  const month = Number(req.query.month), year = Number(req.query.year);
  if (!validPeriod(month, year)) return res.status(400).json({ error: 'Invalid month or year' });
  try {
    await ensureOvertimePaymentSchema(pool);
    const [start, end] = await period(month, year);
    let query = `SELECT o.id, o.employee_id, e.employeeId AS employee_code,
      COALESCE(NULLIF(TRIM(e.nickname), ''), CONCAT(e.firstName, ' ', e.lastName)) AS employee_name,
      d.name AS department, DATE_FORMAT(o.date, '%Y-%m-%d') AS ot_date,
      o.ot_hours, o.amount, o.overtime_type, p.overtime_record_id AS paid_record_id,
      p.ot_hours AS paid_hours, p.amount AS paid_amount, DATE_FORMAT(p.payment_date, '%Y-%m-%d') AS payment_date,
      p.payment_method, p.reference_no, p.paid_by,
      (SELECT ms.allowances_details FROM monthly_salaries ms WHERE ms.employee_id = e.id AND ms.month = ? AND ms.year = ? ORDER BY ms.id DESC LIMIT 1) AS salary_allowances
      FROM overtime_records o JOIN employees e ON e.id = o.employee_id
      LEFT JOIN departments d ON d.id = e.departmentId
      LEFT JOIN overtime_payment_records p ON p.overtime_record_id = o.id
      WHERE ((p.overtime_record_id IS NULL AND o.status = 'approved' AND o.date BETWEEN ? AND ?)
        OR (p.period_month = ? AND p.period_year = ?))`;
    let params = [month, year, start, end, month, year];
    ({ query, params } = appendEmployeeBranchScope(req, 'overtime_payments', query, params));
    query += ' ORDER BY employee_name, o.date, o.id';
    const [rows] = await pool.query(query, params);
    res.json({ startDate: start, endDate: end, records: rows.map(({ salary_allowances, ...row }) => ({ ...row, payment_status: row.paid_record_id ? 'paid' : salaryIncludesOvertime(salary_allowances) ? 'in_payslip' : 'unpaid' })) });
  } catch (err) { console.error('OT payments list:', err); res.status(500).json({ error: 'Could not load OT payments' }); }
});

router.post('/', permission('overtime_payments', 'approve'), async (req, res) => {
  const { paymentDate, paymentMethod, referenceNo = '', acknowledgeIncludedInPayslip = false } = req.body;
  const payments = req.body.payments ?? [{ employeeId: req.body.employeeId, recordIds: req.body.recordIds }];
  const month = Number(req.body.month), year = Number(req.body.year);
  if (!Array.isArray(payments) || !payments.length || payments.length > 500 || payments.some(p => !p || !Number.isInteger(Number(p.employeeId)) || Number(p.employeeId) <= 0 || !Array.isArray(p.recordIds) || !p.recordIds.length || p.recordIds.some(id => !Number.isInteger(Number(id)) || Number(id) <= 0))) return res.status(400).json({ error: 'Invalid payment selection' });
  const allIds = payments.flatMap(p => p.recordIds.map(Number));
  if (!validPeriod(month, year) || allIds.length > 1000 || new Set(allIds).size !== allIds.length || new Set(payments.map(p => Number(p.employeeId))).size !== payments.length || !/^\d{4}-\d{2}-\d{2}$/.test(paymentDate || '') || !['Bank transfer', 'Cash', 'Cheque'].includes(paymentMethod) || typeof referenceNo !== 'string' || referenceNo.length > 150) return res.status(400).json({ error: 'Invalid payment details' });
  const parsedDate = new Date(`${paymentDate}T00:00:00Z`);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== paymentDate) return res.status(400).json({ error: 'Invalid payment date' });
  let conn;
  try {
    await ensureOvertimePaymentSchema(pool);
    for (const p of payments) if (!await canAccessEmployeeBranch(pool, req, 'overtime_payments', p.employeeId)) return res.status(403).json({ error: 'Employee is outside your branch access' });
    const [start, end] = await period(month, year);
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const paidBy = String(req.user.id);
    for (const { employeeId, recordIds, expectedAmount, expectedHours } of [...payments].sort((a, b) => Number(a.employeeId) - Number(b.employeeId))) {
      const [salary] = await conn.query('SELECT allowances_details FROM monthly_salaries WHERE employee_id = ? AND month = ? AND year = ? ORDER BY id DESC LIMIT 1 FOR UPDATE', [employeeId, month, year]);
      if (salaryIncludesOvertime(salary[0]?.allowances_details) && acknowledgeIncludedInPayslip !== true) { await conn.rollback(); return res.status(409).json({ error: 'OT is already included in a selected employee’s payslip. Confirm it has been paid before recording the status.' }); }
      const [records] = await conn.query("SELECT id, ot_hours, amount FROM overtime_records WHERE employee_id = ? AND id IN (?) AND date BETWEEN ? AND ? AND status = 'approved' ORDER BY id FOR UPDATE", [employeeId, recordIds.map(Number), start, end]);
      if (records.length !== recordIds.length || records.some(r => Number(r.amount) <= 0)) { await conn.rollback(); return res.status(409).json({ error: 'OT records changed. No payments were recorded; refresh and try again.' }); }
      const amount = records.reduce((sum, row) => sum + Number(row.amount), 0);
      const hours = records.reduce((sum, row) => sum + Number(row.ot_hours), 0);
      if ((expectedAmount !== undefined && (!Number.isFinite(Number(expectedAmount)) || Math.abs(amount - Number(expectedAmount)) > 0.005)) || (expectedHours !== undefined && (!Number.isFinite(Number(expectedHours)) || Math.abs(hours - Number(expectedHours)) > 0.005))) { await conn.rollback(); return res.status(409).json({ error: 'OT amounts or hours changed. No payments were recorded; refresh and try again.' }); }
      const [existing] = await conn.query('SELECT overtime_record_id FROM overtime_payment_records WHERE overtime_record_id IN (?)', [recordIds.map(Number)]);
      if (existing.length) { await conn.rollback(); return res.status(409).json({ error: 'Some OT records have already been paid. No payments were recorded; refresh and try again.' }); }
      for (const row of records) await conn.query('INSERT INTO overtime_payment_records (overtime_record_id, employee_id, period_month, period_year, ot_hours, amount, payment_date, payment_method, reference_no, paid_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [row.id, employeeId, month, year, row.ot_hours, row.amount, paymentDate, paymentMethod, referenceNo.trim(), paidBy]);
    }
    await conn.commit();
    res.status(201).json({ message: 'OT payment recorded' });
  } catch (err) {
    if (conn) await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Some OT records have already been paid. Refresh and try again.' });
    console.error('OT payment:', err); res.status(500).json({ error: 'Could not record OT payment' });
  } finally { if (conn) conn.release(); }
});

module.exports = router;
