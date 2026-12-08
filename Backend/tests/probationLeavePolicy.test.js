const test = require("node:test");
const assert = require("node:assert/strict");
const { DEFAULT_POLICY, normalizeProbationLeavePolicy, allowancePeriod, allowanceDays, availableAllowance, carryForwardFits, probationEnd } = require("../utils/probationLeavePolicy");

test("probation leave is disabled by default", () => {
  assert.equal(DEFAULT_POLICY.enabled, false);
});

test("carry forward reserves later requests so earlier leave cannot overdraw them", () => {
  const policy = { period: "monthly", carryForward: true, unit: "days", allowance: 1 };
  assert.equal(carryForwardFits(policy, "2026-03-10", [{ date: "2026-04-06", days: 2 }, { date: "2026-03-16", days: 1 }]), false);
  assert.equal(carryForwardFits(policy, "2026-03-10", [{ date: "2026-04-06", days: 1.5 }, { date: "2026-03-16", days: 0.5 }]), true);
});

test("monthly and probation-period allowances use actual probation dates", () => {
  assert.deepEqual(allowancePeriod("2026-03-17", "2026-04-02", "monthly"), { start: "2026-04-01", end: "2026-04-30" });
  assert.deepEqual(allowancePeriod("2026-03-17", "2026-05-02", "probation", 3), { start: "2026-03-17", end: "2026-06-16" });
  assert.deepEqual(allowancePeriod("2026-03-17", "2026-05-02", "probation", 6), { start: "2026-03-17", end: "2026-09-16" });
  assert.deepEqual(allowancePeriod("2026-03-17", "2026-05-02", "monthly", 6, true), { start: "2026-03-17", end: "2026-05-31" });
  assert.equal(probationEnd("2026-01-31", 1), "2026-02-28");
  assert.equal(allowanceDays({ unit: "half_days", allowance: 3 }), 1.5);
  assert.equal(availableAllowance({ period: "monthly", carryForward: true, unit: "days", allowance: 1.5 }, "2026-03-17", "2026-05-02"), 4.5);
  assert.equal(availableAllowance({ period: "monthly", carryForward: false, unit: "days", allowance: 1.5 }, "2026-03-17", "2026-05-02"), 1.5);
});

test("days accept half-day increments and half-day sessions require whole numbers", () => {
  assert.equal(normalizeProbationLeavePolicy({ enabled: true, period: "monthly", unit: "days", allowance: 1.5 }).allowance, 1.5);
  assert.equal(normalizeProbationLeavePolicy({ enabled: true, period: "probation", unit: "half_days", allowance: 3 }).allowance, 3);
  assert.throws(() => normalizeProbationLeavePolicy({ enabled: true, period: "monthly", unit: "days", allowance: 1.25 }));
  assert.throws(() => normalizeProbationLeavePolicy({ enabled: true, period: "monthly", unit: "half_days", allowance: 1.5 }));
  assert.throws(() => normalizeProbationLeavePolicy({ enabled: true, period: "monthly", unit: "days", allowance: 0 }));
});
