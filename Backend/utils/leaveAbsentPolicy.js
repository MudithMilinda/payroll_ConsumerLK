// Approved paid leave is not an absence deduction; approved no-pay leave
// already carries its approval from Leave Management.
function classifyApprovedLeave(leave) {
  if (!leave) return "none";
  return String(leave.leave_type_name || "").toLowerCase().replace(/\s/g, "").includes("nopay")
    ? "no_pay" : "paid";
}

function absentRecordStatus(approvedLeave, existingStatus = "pending", valueChanged = false) {
  if (approvedLeave) return "approved";
  return valueChanged ? "pending" : existingStatus;
}

module.exports = { classifyApprovedLeave, absentRecordStatus };
