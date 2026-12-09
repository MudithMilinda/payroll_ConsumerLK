const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const dbPath = require.resolve('../config/db');
const authPath = require.resolve('../middleware/authMiddleware');
let sqlText;
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
  execute: async () => [[{ salary_start_day: 1, salary_end_day: 31 }]],
  query: async sql => { sqlText = sql; return [[{ employee_id: 'E1', contributionBase: '50000.00', employeeEPF: '4000.00', employerEPF: '6000.00', totalContribution: '10000.00' }, { employee_id: 'E2', contributionBase: null, employeeEPF: '2000.00', employerEPF: '3000.00', totalContribution: '5000.00' }]]; },
} };
require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: (req, res, next) => { req.user = { role: 'superadmin' }; next(); } };
const router = require('../routes/epfreportRoutes');

test('EPF earnings use the contribution base and preserve missing values', async () => {
  const app = express(); app.use('/epf', router);
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/epf/monthly?dateFrom=2026-12-01&dateTo=2026-12-31`);
    assert.equal(response.status, 200);
    const rows = await response.json();
    assert.equal(rows[0].contributionBase, '50000.00');
    assert.equal(rows[1].contributionBase, null);
    assert.match(sqlText, /COUNT\(c\.contribution_base\) = COUNT\(c\.employee_id\)/);
    assert.match(sqlText, /SUM\(c\.contribution_base\)/);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
