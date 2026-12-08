import React, { useState } from "react";
import { Button } from "components/ui/Button";
import { Textarea } from "components/ui/Textarea";
import { CheckCircle, XCircle, Clock } from "lucide-react";

const LoanApprovalForm = ({ loan, onSubmit, onClose }) => {
  const [status, setStatus] = useState(loan.status || "pending");
  const [note, setNote] = useState(loan.note || "");
  const [approvedAt, setApprovedAt] = useState(loan.approvedAt || "");
  const [approvedBy, setApprovedBy] = useState(loan.approvedBy || "");
  const [errors, setErrors] = useState({});

  const validate = (action) => {
    let newErrors = {};

    // Trigger error if status is pending
    if (action === "pending") {
      newErrors.status = "Cannot keep status as Pending.";
    } else {
      // Validate approved/rejected fields
      if (!approvedAt) newErrors.approvedAt = "Please select a date.";
      if (!approvedBy.trim())
        newErrors.approvedBy = "Approver name is required.";
      if (!status) newErrors.status = "Please select a status.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };


  const handleAction = (newStatus) => {
    if (!validate(newStatus)) return;
    setStatus(newStatus);
    onSubmit({
      id: loan.id,
      status: newStatus,
      note,
      approvedBy,
      approvedAt,
    });
  };

  const getStatusBadge = (status) => {
    const styles = {
      approved: "bg-green-100 text-green-700",
      rejected: "bg-red-100 text-red-700",
      pending: "bg-yellow-100 text-yellow-700",
    };
    const labels = {
      approved: "Approved",
      rejected: "Rejected",
      pending: "Pending",
    };
    return (
      <span
        className={`px-3 py-1 rounded-full text-xs font-semibold ${styles[status]}`}
      >
        {labels[status]}
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-fade-in">
      <div className="w-full max-w-5xl max-h-[95vh] flex flex-col overflow-hidden bg-white rounded-xl shadow-lg">
        {/* Header */}
        <div className="border-b p-5 bg-gradient-to-r from-blue-100 to-white">
          <h2 className="text-xl sm:text-2xl font-bold text-gray-800 text-center">
            Loan Approval / Rejection
          </h2>
        </div>

        <div className="overflow-y-auto p-6 space-y-6 text-sm">
          {/* --- Employee, Loan, Bank Details --- */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Employee Card */}
            <div className="p-5 rounded-xl border border-blue-200 shadow-lg bg-gradient-to-br from-white to-blue-50 hover:shadow-2xl transition-shadow duration-300">
              <h4 className="font-bold text-gray-800 mb-3 text-lg flex items-center gap-2">
                Employee
              </h4>
              <p>
                <strong>Borrower(Employee):</strong> {loan.employeeId} -{" "}
                {loan.employeeFirstName} {loan.employeeLastName}
              </p>
              <p>
                <strong>Mobile No:</strong> {loan.phone || "-"}
              </p>
              <p>
                <strong>NIC:</strong> {loan.nic || "-"}
              </p>
              <p>
                <strong>Department:</strong> {loan.departmentName}
              </p>
              <p>
                <strong>Designation:</strong> {loan.designationName}
              </p>
              <p>
                <strong>Staff Type:</strong> {loan.staffTypeName}
              </p>
            </div>

            {/* Loan Card */}
            <div className="p-5 rounded-xl border border-yellow-200 shadow-lg bg-gradient-to-br from-white to-yellow-50 hover:shadow-2xl transition-shadow duration-300">
              <h4 className="font-bold text-gray-800 mb-3 text-lg flex items-center gap-2">
                Loan
              </h4>
              <p>
                <strong>Type:</strong> {loan.loanOptionName}
              </p>
              <p>
                <strong>Amount:</strong> Rs.
                {Number(loan.loanAmount).toLocaleString("en-LK")}
              </p>
              <p>
                <strong>Installments:</strong> {loan.installments}
              </p>
              <p>
                <strong>Interest Applicable:</strong> {loan.interestApplicable}
              </p>
              <p>
                <strong>Rate Type:</strong> {loan.interestRateType || "-"}
              </p>
              <p>
                <strong>Per Month:</strong> Rs.
                {Number(loan.monthlyPayment).toLocaleString("en-LK")}
              </p>
              <p>
                <strong>Purpose:</strong> {loan.purpose}
              </p>
              <p>
                <strong>Requested:</strong>{" "}
                {new Date(loan.requestDate).toLocaleDateString("en-CA")}
              </p>
              <p>
                <strong>Applicable From:</strong>{" "}
                {new Date(loan.applicableFrom).toLocaleDateString("en-CA")}
              </p>
              <div className="mt-2">{getStatusBadge(loan.status)}</div>
            </div>

            {/* Bank Details */}
            <div className="p-5 rounded-xl border border-green-200 shadow-lg bg-gradient-to-br from-white to-green-50 hover:shadow-2xl transition-shadow duration-300">
              <h4 className="font-bold text-gray-800 mb-3 text-lg flex items-center gap-2">
                Financial
              </h4>
              <p>
                <strong>Basic Salary:</strong> Rs.
                {Number(loan.basicSalary).toLocaleString("en-LK")}
              </p>
              <p>
                <strong>Bank:</strong> {loan.bankName}
              </p>
              <p>
                <strong>Branch:</strong> {loan.bankLocation}
              </p>
              <p>
                <strong>Account Holder Name:</strong> {loan.accountHolderName}
              </p>
              <p>
                <strong>Account No:</strong> {loan.accountNumber}
              </p>
            </div>
          </div>

          {/* Approval Form */}
          <form className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Approved At */}
              <div>
                <label className="text-sm font-semibold mb-1 block">
                  Approved / Rejected At
                </label>
                <input
                  type="date"
                  value={approvedAt}
                  onChange={(e) => setApprovedAt(e.target.value)}
                  className={`w-full border rounded px-3 py-2 focus:ring-2 focus:ring-blue-400 ${
                    errors.approvedAt ? "border-red-500" : ""
                  }`}
                />
                {errors.approvedAt && (
                  <p className="text-red-500 text-xs mt-1">
                    {errors.approvedAt}
                  </p>
                )}
              </div>

              {/* Approved By */}
              <div>
                <label className="text-sm font-semibold mb-1 block">
                  Approved / Rejected By
                </label>
                <input
                  type="text"
                  value={approvedBy}
                  onChange={(e) => setApprovedBy(e.target.value)}
                  placeholder="Enter approver name"
                  className={`w-full border rounded px-3 py-2 focus:ring-2 focus:ring-blue-400 ${
                    errors.approvedBy ? "border-red-500" : ""
                  }`}
                />
                {errors.approvedBy && (
                  <p className="text-red-500 text-xs mt-1">
                    {errors.approvedBy}
                  </p>
                )}
              </div>

              {/* Status */}
              <div>
                <label className="text-sm font-semibold mb-1 block">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className={`w-full bg-white border rounded px-3 py-2 focus:ring-2 focus:ring-blue-400 ${
                    errors.status ? "border-red-500" : ""
                  }`}
                >
                  <option value="">-- Select Status --</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
                {errors.status && (
                  <p className="text-red-500 text-xs mt-1">{errors.status}</p>
                )}
              </div>
            </div>

            {/* Comments */}
            <div>
              <label className="text-sm font-semibold mb-1 block">
                Approval / Rejection Comments
              </label>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional comments..."
                className="w-full border rounded-lg focus:ring-2 focus:ring-blue-400"
              />
            </div>
          </form>
        </div>

        {/* Sticky Footer Buttons */}
        <div className="border-t p-4 bg-gray-50 flex flex-col sm:flex-row justify-end gap-3 sticky bottom-0">
          <Button
            type="button"
            onClick={() => handleAction("approved")}
            className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-5 py-2 rounded-lg shadow"
          >
            <CheckCircle className="w-4 h-4" /> Approve
          </Button>
          <Button
            type="button"
            onClick={() => handleAction("rejected")}
            className="flex items-center gap-2 bg-red-500 hover:bg-red-600 text-white px-5 py-2 rounded-lg shadow"
          >
            <XCircle className="w-4 h-4" /> Reject
          </Button>
          <Button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 bg-gray-200 hover:bg-gray-300 text-gray-800 px-5 py-2 rounded-lg"
          >
            <Clock className="w-4 h-4" /> Cancel
          </Button>
        </div>
      </div>
    </div>
  );
};

export default LoanApprovalForm;
