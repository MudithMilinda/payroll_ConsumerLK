const test = require('node:test');
const assert = require('node:assert/strict');

const dbPath = require.resolve('../config/db');
let applied = false;
const roles = new Set(['clerk:salary_sheet.view', 'clerk:salary_sheet.create', 'viewer:salary_sheet.view', 'admin:salary_sheet.approve']);
const users = new Set(['1:salary_sheet.view', '1:salary_sheet.create']);
const branches = new Set(['1:salary_sheet:3']);
const conn = {
  beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {},
  query: async (sql, params) => {
    if (sql.startsWith('INSERT IGNORE INTO app_migrations')) { const changed = !applied; applied = true; return [{ affectedRows: changed ? 1 : 0 }]; }
    if (sql.startsWith('INSERT INTO role_permissions')) {
      const [target, source] = params;
      for (const key of [...roles]) { const [role, permission] = key.split(':'); if (permission === source) roles.add(`${role}:${target}`); }
    } else if (sql.startsWith('INSERT IGNORE INTO user_permissions')) {
      const [target, source] = params;
      for (const key of [...users]) { const [id, permission] = key.split(':'); if (permission === source) users.add(`${id}:${target}`); }
    } else if (sql.startsWith('INSERT IGNORE INTO user_branch_feature_permissions')) {
      for (const key of [...branches]) { const [id, feature, branch] = key.split(':'); if (feature === 'salary_sheet') branches.add(`${id}:overtime_payments:${branch}`); }
    } else throw new Error(`Unexpected query: ${sql}`);
    return [{}];
  },
};
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { query: async () => [{}], getConnection: async () => conn } };
const migrate = require('../migrations/splitOvertimePaymentPermissions');

test('existing access and branch scope are copied once and later changes remain independent', async () => {
  const { PAGE_MODULES } = require('../config/permissionsConfig');
  assert.deepEqual(PAGE_MODULES.find(module => module.key === 'overtime_payments').actions, ['view', 'approve']);
  await migrate();
  assert.ok(roles.has('clerk:overtime_payments.view'));
  assert.ok(!roles.has('clerk:overtime_payments.approve'));
  assert.ok(roles.has('viewer:overtime_payments.view'));
  assert.ok(!roles.has('admin:overtime_payments.approve'));
  assert.ok(!users.has('1:overtime_payments.approve'));
  assert.ok(branches.has('1:overtime_payments:3'));
  roles.delete('clerk:overtime_payments.view');
  users.delete('1:overtime_payments.view');
  branches.delete('1:overtime_payments:3');
  await migrate();
  assert.ok(!roles.has('clerk:overtime_payments.view'));
  assert.ok(!users.has('1:overtime_payments.view'));
  assert.ok(!branches.has('1:overtime_payments:3'));
});
