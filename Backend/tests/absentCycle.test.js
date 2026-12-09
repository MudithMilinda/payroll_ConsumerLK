const test = require('node:test');
const assert = require('node:assert/strict');
const { absentCycle } = require('../utils/absentCycle');

test('absence cycle ends in the payroll month and does not overlap', () => {
  assert.deepEqual(absentCycle(12, 2026, 20), { startDate: '2026-11-21', endDate: '2026-12-20' });
  assert.deepEqual(absentCycle(1, 2027, 20), { startDate: '2026-12-21', endDate: '2027-01-20' });
});

test('cutoff is clamped to the last day in short and leap-year months', () => {
  assert.deepEqual(absentCycle(2, 2028, 31), { startDate: '2028-02-01', endDate: '2028-02-29' });
  assert.deepEqual(absentCycle(3, 2028, 31), { startDate: '2028-03-01', endDate: '2028-03-31' });
  assert.equal(absentCycle(3, 2028, null), null);
});
