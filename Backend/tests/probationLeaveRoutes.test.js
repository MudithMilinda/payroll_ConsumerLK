const test = require("node:test");
const assert = require("node:assert/strict");

const dbPath = require.resolve("../config/db");
const authPath = require.resolve("../middleware/authMiddleware");
const permissionsPath = require.resolve("../middleware/requirePermission");
const lockPath = require.resolve("../utils/checkPayrolllock");
const saved = [];
let policy = { enabled: 1, period: "monthly", unit: "half_days", allowance: "2" };
async function query(sql, args = []) {
  if (sql.startsWith("SELECT GET_LOCK")) return [[{ acquired: 1 }]];
  if (sql.startsWith("SELECT RELEASE_LOCK")) return [[{ released: 1 }]];
  if (sql.startsWith("CREATE TABLE")) return [[]];
  if (sql.startsWith("SHOW COLUMNS")) return [[{ Field: "carry_forward" }]];
  if (sql.includes("FROM probation_leave_settings")) return [[policy]];
  if (sql.includes("SELECT name FROM leave_types")) return [[{ name: args[0] === 9 ? "Probation Paid Leave" : "No Pay" }]];
  if (sql.includes("SELECT dateJoined") || sql.includes("DATE_FORMAT(dateJoined")) return [[{ dateJoined: "2026-03-10" }]];
  if (sql.includes("SELECT COALESCE(probation_months")) return [[{ probation_months: 6 }]];
  if (sql.includes("SELECT salary_start_day")) return [[{ salary_start_day: 1, salary_end_day: 31, is_saturday_workday: 0, is_sunday_workday: 0 }]];
  if (sql.includes("SUM(total_days)")) {
    const [employee, type, start, end, exclude] = args;
    const used = saved.filter(item => item.employee === employee && item.type === type && item.start >= start && item.start <= end && item.id !== exclude && ["pending", "approved"].includes(item.status)).reduce((sum, item) => sum + item.days, 0);
    return [[{ used }]];
  }
  if (sql.startsWith("SELECT DATE_FORMAT(start_date")) {
    const [employee, type, start, end, exclude] = args;
    return [saved.filter(item => item.employee === employee && item.type === type && item.start >= start && item.start < end && item.id !== exclude && ["pending", "approved"].includes(item.status)).map(item => ({ start_date: item.start, total_days: item.days }))];
  }
  if (sql.startsWith("SELECT day_type FROM leaves")) {
    const [employee, type, end, start, exclude] = args;
    return [saved.filter(item => item.employee === employee && item.type === type && item.start <= end && item.end >= start && item.id !== exclude && ["pending", "approved"].includes(item.status)).map(item => ({ day_type: item.dayType }))];
  }
  if (sql.includes("INSERT INTO leaves")) {
    const id = saved.length + 1;
    saved.push({ id, employee: args[0], type: args[1], dayType: args[2], start: args[3], end: args[4], days: args[6], status: args[10] });
    return [{ insertId: id }];
  }
  throw new Error(`Unexpected query: ${sql}`);
}
const connection = { query, release() {} };
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { query, getConnection: async () => connection } };
require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: (req, res, next) => { req.user = { role: "superadmin" }; next(); } };
require.cache[permissionsPath] = { id: permissionsPath, filename: permissionsPath, loaded: true, exports: () => (req, res, next) => next() };
require.cache[lockPath] = { id: lockPath, filename: lockPath, loaded: true, exports: { isMonthLocked: async () => false } };
const router = require("../routes/leaveRoutes");

test("probation half-day units can be taken as half days or a full day", async () => {
  const handler = router.stack.find(layer => layer.route?.path === "/create").route.stack.at(-1).handle;
  const submit = async (date, dayType = "half_morning") => {
    const request = { user: { role: "superadmin" }, body: { employee_id: 7, leave_type_id: 9, start_date: date, end_date: date, day_type: dayType, reason: "Personal" } };
    const response = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
    await handler(request, response);
    return response;
  };
  assert.equal((await submit("2026-04-06")).statusCode, 201);
  assert.match((await submit("2026-04-06")).body.error, /already exists/);
    assert.equal((await submit("2026-04-06", "half_afternoon")).statusCode, 201);
  const exhausted = await submit("2026-04-08");
  assert.equal(exhausted.statusCode, 400);
  assert.match(exhausted.body.error, /0 paid leave/);
  assert.equal((await submit("2026-05-04")).statusCode, 201);
  assert.equal((await submit("2026-09-10")).statusCode, 400);
  saved.length = 0;
  assert.equal((await submit("2026-04-06", "full")).statusCode, 201);
  assert.equal((await submit("2026-04-07")).statusCode, 400);
});

test("a 1.5-day probation-period allowance supports one full and one half day", async () => {
  saved.length = 0;
  policy = { enabled: 1, period: "probation", unit: "days", allowance: "1.5" };
  const handler = router.stack.find(layer => layer.route?.path === "/create").route.stack.at(-1).handle;
  const submit = async (date, dayType) => {
    const request = { user: { role: "superadmin" }, body: { employee_id: 7, leave_type_id: 9, start_date: date, end_date: date, day_type: dayType, reason: "Personal" } };
    const response = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
    await handler(request, response);
    return response;
  };
  assert.equal((await submit("2026-04-06", "full")).statusCode, 201);
  assert.equal((await submit("2026-04-07", "half_morning")).statusCode, 201);
  assert.equal((await submit("2026-05-04", "half_morning")).statusCode, 400);
  policy = { ...policy, enabled: 0 };
  assert.match((await submit("2026-05-05", "half_morning")).body.error, /not enabled/);
});

test("monthly carry forward includes unused prior months and can be disabled", async () => {
  saved.length = 0;
  policy = { enabled: 1, period: "monthly", unit: "days", allowance: "1", carry_forward: 1 };
  const handler = router.stack.find(layer => layer.route?.path === "/create").route.stack.at(-1).handle;
  const submit = async (date, dayType) => {
    const request = { user: { role: "superadmin" }, body: { employee_id: 7, leave_type_id: 9, start_date: date, end_date: date, day_type: dayType, reason: "Personal" } };
    const response = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
    await handler(request, response);
    return response;
  };
  assert.equal((await submit("2026-03-16", "half_morning")).statusCode, 201);
  assert.equal((await submit("2026-04-06", "full")).statusCode, 201);
  assert.equal((await submit("2026-04-07", "half_morning")).statusCode, 201);
  assert.equal((await submit("2026-04-08", "half_morning")).statusCode, 400);
  assert.equal((await submit("2026-05-04", "full")).statusCode, 201);
  saved.length = 0;
  policy = { ...policy, carry_forward: 0 };
  assert.equal((await submit("2026-04-06", "full")).statusCode, 201);
  assert.equal((await submit("2026-04-07", "half_morning")).statusCode, 400);
});

test("later carry-forward reservations cannot be overdrawn by an earlier request", async () => {
  saved.length = 0;
  policy = { enabled: 1, period: "monthly", unit: "days", allowance: "1", carry_forward: 1 };
  const handler = router.stack.find(layer => layer.route?.path === "/create").route.stack.at(-1).handle;
  const submit = async (start, end) => {
    const request = { user: { role: "superadmin" }, body: { employee_id: 7, leave_type_id: 9, start_date: start, end_date: end, day_type: "full", reason: "Personal" } };
    const response = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
    await handler(request, response);
    return response;
  };
  assert.equal((await submit("2026-04-06", "2026-04-07")).statusCode, 201);
  const earlier = await submit("2026-03-16", "2026-03-16");
  assert.equal(earlier.statusCode, 400);
  assert.match(earlier.body.error, /later month/);
});

