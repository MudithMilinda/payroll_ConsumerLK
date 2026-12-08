import React from "react";
import { X } from "lucide-react";

export default function LoanView({ loan, onClose }) {
  const formatDate = (dateStr) =>
    dateStr ? new Date(dateStr).toLocaleDateString("en-CA") : "-";

  // Calculate values
  const paidInstallments = loan.paidInstallments || 0;
  const totalPaid = paidInstallments * Number(loan.monthlyPayment || 0);
  const balanceAmount = Number(loan.finalAmount || 0) - totalPaid;
  const InterestAmount =
    Number(loan.finalAmount || 0) - Number(loan.loanAmount || 0);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-[800px] max-h-[90vh] overflow-y-auto relative p-6">
        {/* Close Button */}
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 text-gray-400 hover:text-gray-600"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Title */}
        <h2
          id="loan-details-title"
          className="text-xl font-semibold text-gray-800 mb-4 border-b pb-2"
        >
          Loan Details
        </h2>
        {loan.status === "finished" && (
          <div className="mb-4 w-full rounded-lg bg-gradient-to-r from-green-500 to-emerald-600 text-white text-center py-2 shadow-lg">
            <p className="text-sm font-semibold tracking-wide">
              🎉 This loan has been fully settled and marked as{" "}
              <span className="underline">Finished</span>.
            </p>
          </div>
        )}

        {/* Employee Info */}
        <div className="mb-4 space-y-1">
          <p className="text-sm text-gray-600">
            <span className="font-semibold">Employee:</span>{" "}
            {loan.employeeFirstName} {loan.employeeLastName} ({loan.employeeId})
          </p>
          <p className="text-sm text-gray-600">
            <span className="font-semibold">Loan ID:</span> {loan.loanID}
          </p>
        </div>

        {/* Loan Info Grid */}
        <div className="grid grid-cols-3 gap-3 text-sm mb-6">
          <Info label="Type" value={loan.loanOptionName} />
          <Info
            label="Loan Amount"
            value={`Rs. ${Number(loan.loanAmount).toLocaleString()}`}
          />
          <Info
            label="Total Amount"
            value={`Rs. ${Number(loan.finalAmount).toLocaleString()}`}
          />
          <Info label="Installments" value={loan.installments} />
          <Info
            label="Interest"
            value={loan.interestApplicable || "Not Applicable"}
          />
          <Info label="Interest Type" value={loan.interestRateType || "None"} />
          <Info label="Interest %" value={loan.interestRate || "0"} />
          <Info
            label="Applicable From"
            value={formatDate(loan.applicableFrom)}
          />
          <Info label="Request Date" value={formatDate(loan.requestDate)} />
          <Info label="Purpose" value={loan.purpose || "-"} />

          <Info
            label="Monthly Payment"
            value={`Rs. ${Number(loan.monthlyPayment).toLocaleString()}`}
            variant="success"
          />

          {/* Balance Amount */}
          <Info
            label="Balance Amount"
            value={`Rs. ${Number(loan.remainingBalance || 0).toLocaleString()}`}
            variant="danger"
          />

          <Info
            label="Paid So Far"
            value={`Rs. ${Number(loan.totalPaid || 0).toLocaleString()}`}
            variant="warning"
          />
        </div>



        {/* Status Section */}
        <div className="mt-6 bg-gray-50 rounded-lg p-3 space-y-1">
          <p className="text-sm">
            <span className="font-semibold">Status:</span>{" "}
            <span
              className={`px-3 py-1 rounded-full text-xs font-medium ${loan.status === "approved"
                  ? "bg-green-100 text-green-700"
                  : loan.status === "pending"
                    ? "bg-yellow-100 text-yellow-700"
                    : loan.status === "finished"
                      ? "bg-gray-400 text-gray-700"
                      : "bg-red-100 text-red-700"
                }`}
            >
              {loan.status || "-"}
            </span>
          </p>
          <p className="text-sm text-gray-600">
            <span className="font-semibold">Approved/Rejected By:</span>{" "}
            {loan.approvedBy || "-"}
          </p>
          <p className="text-sm text-gray-600">
            <span className="font-semibold">Approved/Rejected At:</span>{" "}
            {formatDate(loan.approvedAt)}
          </p>
          <p className="text-sm text-gray-600">
            <span className="font-semibold">Note:</span> {loan.note || "-"}
          </p>
        </div>
      </div>
    </div>
  );
}

/* Reusable Info Card with color variants */
const Info = ({ label, value, variant = "default" }) => {
  const styles = {
    default: "bg-gray-50 text-gray-800",
    success: "bg-green-50 text-green-700",
    warning: "bg-yellow-50 text-yellow-700",
    danger: "bg-red-50 text-red-700",
    primary: "bg-blue-50 text-blue-700",
  };

  return (
    <div className={`rounded-lg p-2 ${styles[variant]}`}>
      <p className="text-[11px] uppercase tracking-wide opacity-70">{label}</p>
      <p className="text-sm font-semibold">{value}</p>
    </div>
  );
};
