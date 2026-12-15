const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const dbPath = require.resolve('../config/db');
const authPath = require.resolve('../middleware/authMiddleware');
let salarySql;
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
  query: async sql => {
    if (sql.includes('FROM monthly_salaries ms')) {
      salarySql = sql;
      const entries = [{ employee_id: 1, firstName: 'Amal', status: 'Paid' }, { employee_id: 2, firstName: 'Nimal', status: 'Pending' }];
      if (sql.includes("<> 'paid'")) return [entries.filter(entry => entry.status !== 'Paid')];
      if (sql.includes("= 'paid'")) return [entries.filter(entry => entry.status === 'Paid')];
      return [entries];
    }
    if (sql.includes('FROM company_settings')) return [[{}]];
    throw new Error(`Unexpected query: ${sql}`);
  },
} };
require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: (req, res, next) => { req.user = { role: 'superadmin' }; next(); } };
const router = require('../routes/paysheetreportRoutes');

test('salary report returns and filters the latest salary payment status', async () => {
  const app = express(); app.use(router);
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/paysheet?from_date=2026-12-01`;
  try {
    const all = await (await fetch(url)).json();
    assert.deepEqual(all.employees.map(row => row.status), ['Paid', 'Pending']);
    assert.match(salarySql, /MAX\(id\)/);
    const paid = await (await fetch(`${url}&status=Paid`)).json();
    assert.deepEqual(paid.employees.map(row => row.status), ['Paid']);
    const unpaid = await (await fetch(`${url}&status=Pending`)).json();
    assert.deepEqual(unpaid.employees.map(row => row.status), ['Pending']);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
