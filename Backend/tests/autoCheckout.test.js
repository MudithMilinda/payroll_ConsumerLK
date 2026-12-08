const test = require("node:test");
const assert = require("node:assert/strict");
const { getAutoCheckoutTime } = require("../utils/autoCheckout");

test("an incomplete shift becomes eligible after the configured days", () => {
  const args = { enabled: true, days: 3, shiftEnd: new Date("2026-12-04T11:30:00Z"), lastCheckIn: new Date("2026-12-04T03:30:00Z") };
  assert.equal(getAutoCheckoutTime({ ...args, now: new Date("2026-12-07T11:29:59Z") }), null);
  assert.equal(getAutoCheckoutTime({ ...args, now: new Date("2026-12-07T11:30:00Z") }).toISOString(), args.shiftEnd.toISOString());
});

test("disabled, invalid, and post-shift check-ins never produce a checkout", () => {
  const args = { enabled: true, days: 1, shiftEnd: new Date("2026-12-04T11:30:00Z"), lastCheckIn: new Date("2026-12-04T03:30:00Z"), now: new Date("2026-12-06T11:30:00Z") };
  assert.equal(getAutoCheckoutTime({ ...args, enabled: false }), null);
  assert.equal(getAutoCheckoutTime({ ...args, days: 0 }), null);
  assert.equal(getAutoCheckoutTime({ ...args, lastCheckIn: new Date("2026-12-04T12:00:00Z") }), null);
});
