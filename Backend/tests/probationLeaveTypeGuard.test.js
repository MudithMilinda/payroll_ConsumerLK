const test = require("node:test");
const assert = require("node:assert/strict");
const dbPath = require.resolve("../config/db");
const authPath = require.resolve("../middleware/authMiddleware");
const permissionPath = require.resolve("../middleware/requirePermission");
const calls = [];
const connection = {
  async query(sql) {
    calls.push(sql);
    if (sql.startsWith("SELECT name FROM leave_types")) return [[{ name: "Probation Paid Leave" }]];
    if (sql.includes("INFORMATION_SCHEMA.COLUMNS")) return [[{ COLUMN_NAME: "joining_month" }]];
    if (sql.startsWith("INSERT INTO leave_types")) return [{ insertId: 15 }];
    return [[]];
  },
  async beginTransaction() {}, async commit() {}, async rollback() {}, release() {},
};
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { getConnection: async () => connection, query: connection.query } };
require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: (req, res, next) => next() };
require.cache[permissionPath] = { id: permissionPath, filename: permissionPath, loaded: true, exports: () => (req, res, next) => next() };
const router = require("../routes/leaveTypeRoutes");
const response = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });

test("normal leave types remain creatable and the probation type is protected", async () => {
  const create = router.stack.find(layer => layer.route?.path === "/" && layer.route.methods.post).route.stack.at(-1).handle;
  const update = router.stack.find(layer => layer.route?.path === "/:id" && layer.route.methods.put).route.stack.at(-1).handle;
  const del = router.stack.find(layer => layer.route?.path === "/:id" && layer.route.methods.delete).route.stack.at(-1).handle;
  const normal = response();
  await create({ body: { name: "Other", days: 2, is_prorated: false }, user: { id: 1 } }, normal);
  assert.equal(normal.statusCode, 201);
  const forbidden = response();
  await update({ params: { id: "9" }, body: { name: "Other", days: 2 }, user: { id: 1 } }, forbidden);
  assert.equal(forbidden.statusCode, 403);
  const deletion = response();
  await del({ params: { id: "9" } }, deletion);
  assert.equal(deletion.statusCode, 403);
  assert.ok(calls.some(sql => sql.startsWith("INSERT INTO leave_types")));
});
