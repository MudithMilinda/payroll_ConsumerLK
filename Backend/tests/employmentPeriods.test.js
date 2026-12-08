const test = require('node:test');
const assert = require('node:assert/strict');
const { toDateOnly, startRejoinedEmploymentPeriod, closeCurrentEmploymentPeriod } = require('../utils/employmentPeriods');

test('preserves calendar dates returned by MySQL', () => {
  assert.equal(toDateOnly(new Date(2026, 10, 26)), '2026-11-26');
  assert.equal(toDateOnly('2026-11-26'), '2026-11-26');
});

test('creates a closed initial period before the rejoin period for a legacy employee', async () => {
  const inserts = [];
  const executor = { query: async (sql, args) => {
    if (sql.includes('SELECT id FROM employee_employment_periods') && sql.includes('end_date IS NULL')) return [[]];
    if (sql.includes('SELECT id FROM employee_employment_periods')) return [[]];
    if (sql.includes('SELECT dateJoined')) return [[{ dateJoined: new Date(2025, 4, 26), deactivation_date: new Date(2026, 10, 19), deactivation_reason: 'Resign', status: 'pending_rejoin' }]];
    if (sql.includes('INSERT INTO employee_employment_periods')) { inserts.push(args); return [{}]; }
    throw new Error(`Unexpected query: ${sql}`);
  } };
  await startRejoinedEmploymentPeriod(62, '2026-11-26', executor);
  assert.deepEqual(inserts, [[62, '2025-05-26', '2026-11-19', 'Resign'], [62, '2026-11-26']]);
});

test('first deactivation creates and closes an open initial period', async () => {
  const calls = [];
  const executor = { query: async (sql, args) => {
    calls.push({ sql, args });
    if (sql.includes('SELECT id FROM employee_employment_periods')) return [[]];
    if (sql.includes('SELECT dateJoined')) return [[{ dateJoined: '2025-05-26', status: 'active' }]];
    if (sql.includes('INSERT INTO employee_employment_periods')) return [{}];
    if (sql.includes('UPDATE employee_employment_periods')) return [{ affectedRows: 1 }];
    throw new Error(`Unexpected query: ${sql}`);
  } };
  await closeCurrentEmploymentPeriod(58, '2026-12-07', 'Resign', executor);
  assert.deepEqual(calls[2].args, [58, '2025-05-26', null, null]);
  assert.deepEqual(calls[3].args, ['2026-12-07', 'Resign', 58]);
});

test('deactivation closes an existing active employment period', async () => {
  const calls = [];
  const executor = { query: async (sql, args) => {
    calls.push({ sql, args });
    if (sql.includes('SELECT id FROM employee_employment_periods')) return [[{ id: 3 }]];
    if (sql.includes('UPDATE employee_employment_periods')) return [{ affectedRows: 1 }];
    throw new Error(`Unexpected query: ${sql}`);
  } };
  await closeCurrentEmploymentPeriod(58, '2026-12-07', 'Resign', executor);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].args, ['2026-12-07', 'Resign', 58]);
});
