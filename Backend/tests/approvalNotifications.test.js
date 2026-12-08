const test = require("node:test");
const assert = require("node:assert/strict");
const dbPath = require.resolve("../config/db");
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {} };
const { mayViewCategory } = require("../routes/approvalNotificationRoutes");
const { appendEmployeeBranchScope } = require("../utils/branchFeatureScope");

test("approval notifications require both access to the page and approval permission", () => {
  const request = permissions => ({ user: { role: "user", permissions } });
  assert.equal(mayViewCategory(request(["loan.approve"]), "loan"), false);
  assert.equal(mayViewCategory(request(["loan.view"]), "loan"), false);
  assert.equal(mayViewCategory(request(["loan.view", "loan.approve"]), "loan"), true);
  assert.equal(mayViewCategory(request(["leave.reject"]), "leave"), true);
  assert.equal(mayViewCategory({ user: { role: "superadmin" } }, "loan"), true);
});

test("notification queries honour user-wise branch restrictions", () => {
  const req = { user: { role: "user", permissionManagementMode: "user", branchFeaturePermissions: { loan: [3] } } };
  assert.deepEqual(appendEmployeeBranchScope(req, "loan", "SELECT 1 WHERE 1=1", []), { query: "SELECT 1 WHERE 1=1 AND e.branchId IN (?)", params: [[3]] });
  assert.match(appendEmployeeBranchScope(req, "overtime", "SELECT 1 WHERE 1=1", []).query, /AND 1 = 0/);
});
