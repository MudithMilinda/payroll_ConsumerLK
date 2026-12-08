const test = require("node:test");
const assert = require("node:assert/strict");
const { ensureSriLankaHolidayTypes } = require("../services/sriLankaHolidays");

test("adds each observed category once and recognizes existing type aliases", async () => {
  const calls = [];
  const db = { query: async (sql, params) => { calls.push({ sql, params }); return [{}]; } };
  await ensureSriLankaHolidayTypes(db, [
    { categories: ["public", "bank", "mercantile"], poya: true },
    { categories: ["public", "unknown"], poya: true },
  ]);
  assert.deepEqual(calls.map(call => call.params[0]), ["Public Holiday", "Bank Holiday", "Mercantile Holiday", "Poya"]);
  assert.ok(calls.every(call => call.sql.includes("WHERE NOT EXISTS")));
  assert.ok(calls[2].params[1].includes("mercantile"));
});

test("does not create types when provider returns no categories", async () => {
  let called = false;
  await ensureSriLankaHolidayTypes({ query: async () => { called = true; } }, []);
  assert.equal(called, false);
});
