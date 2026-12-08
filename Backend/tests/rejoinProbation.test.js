const test = require("node:test");
const assert = require("node:assert/strict");
const { getProbationStart } = require("../utils/rejoinProbation");
const { probationEnd } = require("../utils/probationLeavePolicy");

test("rejoin probation uses the recorded date and duration without changing earlier dates", async () => {
  const db = { query: async (_sql, [, reference]) => [reference >= "2026-12-07" ? [{ start_date: "2026-12-07", months: 3 }] : []] };
  assert.deepEqual(await getProbationStart(db, 1, "2026-11-01", "2020-01-01"), { start: "2020-01-01", months: null, rejoin: false });
  const period = await getProbationStart(db, 1, "2026-12-07", "2020-01-01");
  assert.deepEqual(period, { start: "2026-12-07", months: 3, rejoin: true });
  assert.equal(probationEnd(period.start, period.months), "2027-03-07");
});
