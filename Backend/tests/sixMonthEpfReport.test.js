const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const dbPath = require.resolve('../config/db');
const authPath = require.resolve('../middleware/authMiddleware');
let user = { role: 'staff', permissions: ['reports_epf.view'], permissionManagementMode: 'user', branchFeaturePermissions: { epf_etf: [3] } };
let lastQuery, lastParams;
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
  query: async (sql, params) => { lastQuery = sql; lastParams = params; return [[{ employee_internal_id: 7, employee_id: 'E7', year: 2026, month: 1, contribution_base: '1000.00', epf_employee: '80.00', epf_employer: '120.00', etf_employer: '30.00' }]]; },
} };
require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: (req, res, next) => { req.user = user; next(); } };
const router = require('../routes/epfreportRoutes');

test('six distinct months require EPF view access and enforce branch scope', async () => {
  const app = express(); app.use('/epf', router);
  const server = app.listen(0); await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/epf/six-month`;
  try {
    user.permissions = [];
    assert.equal((await fetch(`${base}?months=2026-01,2026-02,2026-03,2026-04,2026-05,2026-06`)).status, 403);
    user.permissions = ['reports_epf.view'];
    assert.equal((await fetch(`${base}?months=2026-01,2026-01,2026-03,2026-04,2026-05,2026-06`)).status, 400);
    assert.equal((await fetch(`${base}?months=2026-01,2026-02`)).status, 400);
    const response = await fetch(`${base}?months=2026-06,2025-12,2026-04,2026-03,2026-02,2026-01`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(body.months, ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-06']);
    assert.equal(body.records[0].contribution_base, '1000.00');
    assert.match(lastQuery, /e\.branchId IN \(\?\)/);
    assert.deepEqual(lastParams.at(-1), [3]);
    assert.equal(lastParams.length, 13);
    const rangeUrl = `http://127.0.0.1:${server.address().port}/epf/c-report`;
    assert.equal((await fetch(`${rangeUrl}?from_month=2027-01&to_month=2026-12`)).status, 400);
    assert.equal((await fetch(`${rangeUrl}?from_month=2026-13&to_month=2027-01`)).status, 400);
    const range = await fetch(`${rangeUrl}?from_month=2025-11&to_month=2026-12`);
    assert.equal(range.status, 200);
    assert.deepEqual(lastParams, [2025, 2025, 11, 2026, 2026, 12, [3]]);
    assert.match(lastQuery, /e\.branchId IN \(\?\)/);
    assert.equal((await range.json()).records[0].employee_id, 'E7');
    user.permissions = [];
    assert.equal((await fetch(`${rangeUrl}?from_month=2025-11&to_month=2026-12`)).status, 403);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
