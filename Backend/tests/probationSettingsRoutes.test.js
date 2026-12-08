const test = require("node:test");
const assert = require("node:assert/strict");

const dbPath = require.resolve("../config/db");
const authPath = require.resolve("../middleware/authMiddleware");
const queries = [];
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
  query: async (sql, args = []) => {
    queries.push({ sql, args });
    if (sql.startsWith("SHOW COLUMNS")) return [[{ Field: "carry_forward" }]];
    if (sql.startsWith("SELECT enabled")) return [[]];
    return [{}];
  },
} };
require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: (req, res, next) => next() };
process.env.AWS_BUCKET_NAME ||= "test-bucket";
const router = require("../routes/companyRoutes");

test("probation settings reject non-superadmins and save a validated policy for superadmins", async () => {
  const handler = router.stack.find(layer => layer.route?.path === "/probation-leave-settings" && layer.route.methods.post).route.stack.at(-1).handle;
  const getHandler = router.stack.find(layer => layer.route?.path === "/probation-leave-settings" && layer.route.methods.get).route.stack.at(-1).handle;
  const submit = async (role, body) => {
    const req = { user: { role }, body };
    const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } };
    await handler(req, res);
    return res;
  };
  const input = { enabled: true, period: "monthly", unit: "days", allowance: 1.5 };
  const readResponse = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } };
  await getHandler({ user: { role: "admin" } }, readResponse);
  assert.equal(readResponse.statusCode, 403);
  assert.equal((await submit("admin", input)).statusCode, 403);
  assert.equal(queries.length, 0);
  assert.equal((await submit("superadmin", { ...input, allowance: 1.25 })).statusCode, 400);
  assert.equal((await submit("superadmin", input)).statusCode, 200);
  const insert = queries.find(entry => entry.sql.startsWith("INSERT INTO probation_leave_settings"));
  assert.deepEqual(insert.args, [1, "monthly", "days", 1.5, 0]);
  assert.ok(queries.some(entry => entry.sql.startsWith("INSERT IGNORE INTO leave_types")));
});
