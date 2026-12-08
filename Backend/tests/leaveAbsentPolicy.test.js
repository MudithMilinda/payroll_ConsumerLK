const test = require("node:test");
const assert = require("node:assert/strict");
const { classifyApprovedLeave, absentRecordStatus } = require("../utils/leaveAbsentPolicy");

test("approved no-pay leave carries approval into absent deductions", () => {
  assert.equal(classifyApprovedLeave({ leave_type_name: "No Pay Leave" }), "no_pay");
  assert.equal(classifyApprovedLeave({ leave_type_name: "Annual Leave" }), "paid");
  assert.equal(classifyApprovedLeave(null), "none");
  assert.equal(absentRecordStatus(true), "approved");
  assert.equal(absentRecordStatus(true, "pending", true), "approved");
  assert.equal(absentRecordStatus(true, "rejected", false), "approved");
  assert.equal(absentRecordStatus(false), "pending");
  assert.equal(absentRecordStatus(false, "approved", true), "pending");
  assert.equal(absentRecordStatus(false, "approved", false), "approved");
});
