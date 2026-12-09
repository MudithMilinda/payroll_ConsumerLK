const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const dbPath = require.resolve('../config/db');
const authPath = require.resolve('../middleware/authMiddleware');
let reportQuery;
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
  query: async sql => {
    if (sql.startsWith('CREATE TABLE')) return [{}];
    if (sql.includes('is_sunday_workday')) return [[{ is_sunday_workday: 0 }]];
    reportQuery = sql;
    return [[{ id: 1, employee_id: 2, date: '2026-12-02', payment_status: 'Paid', status: 'approved' }, { id: 2, employee_id: 3, date: '2026-12-03', payment_status: 'Unpaid', status: 'approved' }, { id: 3, employee_id: 4, date: '2026-12-04', payment_status: 'Not applicable', status: 'pending' }]];
  },
} };
require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: (req, res, next) => { req.user = { role: 'superadmin' }; next(); } };
const router = require('../routes/overtimereportRoute');

test('overtime report includes each record’s payment status and date', async () => {
  const app = express(); app.use('/report', router);
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/report/monthly?month=12&year=2026`);
    assert.equal(response.status, 200);
    const rows = await response.json();
    assert.deepEqual(rows.map(row => row.paymentStatus), ['Paid', 'Unpaid', 'Not applicable']);
    assert.equal(rows[0].date, '2026-12-02');
    assert.match(reportQuery, /LEFT JOIN overtime_payment_records payment ON payment\.overtime_record_id = ot\.id/);
    assert.match(reportQuery, /payment\.overtime_record_id IS NOT NULL THEN 'Paid'/);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
