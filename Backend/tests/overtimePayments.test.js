const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const dbPath = require.resolve('../config/db');
const authPath = require.resolve('../middleware/authMiddleware');
let user = { id: 1, role: 'superadmin' };
let paid = new Set();
let pending = new Set();
let legacy = false;
let listQuery = '';
let listParams = [];
let allowBranch = false;
const conn = {
  beginTransaction: async () => { pending = new Set(); }, commit: async () => { for (const id of pending) paid.add(id); }, rollback: async () => { pending.clear(); }, release: () => {},
  query: async (sql, params) => {
    if (sql.startsWith('SELECT allowances_details')) return [legacy ? [{ allowances_details: '[{"type":"Overtime","amount":100}]' }] : []];
    if (sql.startsWith('SELECT id, ot_hours')) return [[{ id: Number(params[0]) === 7 ? 12 : 13, ot_hours: 2, amount: 100 }]];
    if (sql.startsWith('SELECT overtime_record_id')) return [params[0].filter(id => paid.has(id)).map(id => ({ overtime_record_id: id }))];
    if (sql.startsWith('INSERT INTO overtime_payment_records')) { pending.add(params[0]); return [{ affectedRows: 1 }]; }
    throw new Error(`Unexpected query: ${sql}`);
  },
};
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
  query: async (sql, params) => {
    if (sql.startsWith('CREATE TABLE')) return [{}];
    if (sql.startsWith('SELECT salary_start_day')) return [[{ salary_start_day: 1, salary_end_day: 31 }]];
    if (sql.startsWith('SELECT 1 FROM employees')) return [allowBranch ? [{ 1: 1 }] : []];
    if (sql.includes('FROM overtime_records o JOIN employees e')) { listQuery = sql; listParams = params; return [[]]; }
    throw new Error(`Unexpected query: ${sql}`);
  },
  getConnection: async () => conn,
} };
require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: (req, res, next) => { req.user = user; next(); } };
const router = require('../routes/overtimePaymentRoutes');

test('OT payment requires permission and acknowledgement for payslip OT, and cannot be paid twice', async () => {
  const app = express(); app.use(express.json()); app.use('/payments', router);
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/payments`;
  const body = { employeeId: 7, recordIds: [12], month: 12, year: 2026, paymentDate: '2026-12-20', paymentMethod: 'Cash', referenceNo: '' };
  const send = () => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    user = { id: 1, role: 'staff', permissions: ['salary_sheet.view', 'salary_sheet.create'], permissionManagementMode: 'role' };
    assert.equal((await fetch(`${url}?month=12&year=2026`)).status, 403);
    assert.equal((await send()).status, 403);
    user = { id: 1, role: 'staff', permissions: ['overtime_payments.view'], permissionManagementMode: 'user', branchFeaturePermissions: { overtime_payments: [3] } };
    assert.equal((await fetch(`${url}?month=12&year=2026`)).status, 200);
    assert.match(listQuery, /e\.branchId IN \(\?\)/);
    assert.deepEqual(listParams.at(-1), [3]);
    assert.equal((await send()).status, 403);
    user = { id: 1, role: 'staff', permissions: ['overtime_payments.create'], permissionManagementMode: 'user', branchFeaturePermissions: { overtime_payments: [3] } };
    assert.equal((await send()).status, 403);
    allowBranch = true;
    assert.equal((await send()).status, 403);
    user.permissions = ['overtime_payments.approve'];
    assert.equal((await send()).status, 201);
    paid = new Set();
    allowBranch = false;
    user = { id: 1, role: 'superadmin' };
    legacy = true;
    assert.equal((await send()).status, 409);
    body.acknowledgeIncludedInPayslip = true;
    assert.equal((await send()).status, 201);
    assert.equal((await send()).status, 409);
    paid = new Set();
    body.acknowledgeIncludedInPayslip = false;
    legacy = false;
    assert.equal((await send()).status, 201);
    assert.equal((await send()).status, 409);
    paid = new Set();
    const bulk = { ...body, payments: [{ employeeId: 7, recordIds: [12], expectedAmount: 100, expectedHours: 2 }, { employeeId: 8, recordIds: [13], expectedAmount: 999, expectedHours: 2 }] };
    const sendBulk = () => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bulk) });
    assert.equal((await sendBulk()).status, 409);
    assert.deepEqual([...paid], []);
    bulk.payments[1].expectedAmount = 100;
    assert.equal((await sendBulk()).status, 201);
    assert.deepEqual([...paid], [12, 13]);
    assert.equal((await sendBulk()).status, 409);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
