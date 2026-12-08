const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");

const dbPath = require.resolve("../config/db");
const authPath = require.resolve("../middleware/authMiddleware");
let currentUser;
const queries = [];
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
  query: async (sql) => {
    queries.push(sql);
    if (sql.includes("SELECT type, employee_id")) return [[{ type: "absent", employee_id: 7 }]];
    if (sql.includes("SELECT 1 FROM employees")) return [[]];
    return [[]];
  },
} };
require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: (req, res, next) => { req.user = currentUser; next(); } };
const router = require("../routes/lateabsentRoutes");

test("late and absent API permissions are independent and branch scoped", async () => {
  const app = express();
  app.use(express.json());
  app.use("/lateabsent", router);
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/lateabsent`;
  try {
    currentUser = { role: "staff", permissions: ["late.view", "late.delete"], permissionManagementMode: "role" };
    assert.equal((await fetch(`${base}/employees?type=late`)).status, 200);
    assert.equal((await fetch(`${base}/employees?type=absent`)).status, 403);
    assert.equal((await fetch(`${base}/employees`)).status, 400);
    assert.equal((await fetch(`${base}/42`, { method: "DELETE" })).status, 403);
    assert.equal(queries.some((sql) => sql.startsWith("DELETE")), false);

    currentUser = { role: "staff", permissions: ["absent.delete"], permissionManagementMode: "user", branchFeaturePermissions: { absent: [3] } };
    assert.equal((await fetch(`${base}/42`, { method: "DELETE" })).status, 403);
    assert.equal(queries.some((sql) => sql.startsWith("DELETE")), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
