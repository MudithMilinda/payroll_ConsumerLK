async function ensureOvertimePaymentSchema(pool) {
  await pool.query(`CREATE TABLE IF NOT EXISTS overtime_payment_records (
    overtime_record_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    employee_id BIGINT UNSIGNED NOT NULL,
    period_month TINYINT UNSIGNED NOT NULL,
    period_year SMALLINT UNSIGNED NOT NULL,
    ot_hours DECIMAL(12,2) NOT NULL,
    amount DECIMAL(14,2) NOT NULL,
    payment_date DATE NOT NULL,
    payment_method VARCHAR(50) NOT NULL,
    reference_no VARCHAR(150) NOT NULL DEFAULT '',
    paid_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_overtime_payment_period (period_year, period_month, employee_id)
  ) ENGINE=InnoDB`);
}

function salaryIncludesOvertime(details) {
  if (!details) return false;
  try {
    const items = typeof details === 'string' ? JSON.parse(details) : details;
    return Array.isArray(items) && items.some(item => String(item.type || '').trim().toLowerCase() === 'overtime' && Number(item.amount) > 0);
  } catch (_) {
    // An unreadable existing payslip cannot safely be treated as unpaid OT.
    return true;
  }
}

module.exports = { ensureOvertimePaymentSchema, salaryIncludesOvertime };
