import React from "react";

export default function ReviewStep({ form, selectedEmployee, loanOption, onSubmit }) {
  return (
    <div className="bg-white border rounded-xl p-8 shadow-lg max-w-5xl mx-auto">
      <h4 className="font-bold mb-8 text-2xl border-b pb-4 text-gray-800">
        Review Loan Application
      </h4>

      {/* Employee Details */}
      <ReviewSection title="Employee Details">
        <InfoRow label="Employee ID" value={selectedEmployee.employeeId} />
        <InfoRow label="Employee Name" value={selectedEmployee?.name} />
        <InfoRow label="NIC" value={selectedEmployee?.nic} />
        <InfoRow label="Mobile No. " value={selectedEmployee?.phone} />
        <InfoRow label="Department" value={selectedEmployee?.department} />
        <InfoRow label="Designation" value={selectedEmployee?.position} />
      </ReviewSection>

      {/* Loan Details */}
      <ReviewSection title="Loan Details">
        <InfoRow
          label="Loan Type"
          value={
            loanOption.find((loan) => loan.id.toString() === form.loanOptionId)
              ?.name || "-"
          }
        />
        <InfoRow label="Loan ID" value={form.loanID} />
        <InfoRow
          label="Loan Amount"
          value={`Rs. ${(parseFloat(form.loanAmount) || 0).toLocaleString(
            "en-LK",
            {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }
          )}`}
        />
        <InfoRow label="Installments" value={form.installments} />
        <InfoRow label="Interest Applicable" value={form.interestApplicable} />
        {form.interestApplicable === "yes" && (
          <>
            <InfoRow
              label="Interest Rate Type"
              value={(form.interestRateType || "").toUpperCase()}
            />
            <InfoRow label="Interest Rate (%)" value={form.interestRate} />
          </>
        )}
        <InfoRow
          label="Monthly Payment"
          value={`Rs. ${(parseFloat(form.monthlyPayment) || 0).toLocaleString(
            "en-LK",
            {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }
          )}`}
        />
        <InfoRow label="Request Date" value={form.requestDate} />
        <InfoRow label="Applicable From" value={form.applicableFrom} />
        <InfoRow label="Loan Purpose" value={form.purpose} />
      </ReviewSection>

      {/* Bank Details */}
      <ReviewSection title="Bank Details">
        <InfoRow label="Basic Salary" value={form.basicSalary} />
        <InfoRow label="Bank Name" value={selectedEmployee?.bankName} />
        <InfoRow label="Branch" value={selectedEmployee?.bankLocation} />
        <InfoRow
          label="Account Holder Name"
          value={selectedEmployee?.accountHolderName}
        />
        <InfoRow
          label="Account Number"
          value={selectedEmployee?.accountNumber}
        />
      </ReviewSection>

      {/* Submit Button */}
      <div className="mt-10 flex justify-end">
        <button
          onClick={onSubmit}
          className="px-6 py-2 bg-blue-600 text-white rounded-lg shadow hover:bg-blue-700 transition"
        >
          Submit Application
        </button>
      </div>
    </div>
  );
}

/* Section Wrapper */
function ReviewSection({ title, children }) {
  return (
    <section className="mb-8">
      <h5 className="font-semibold text-lg mb-4 text-blue-700 border-b border-gray-200 pb-2 italic">
        {title}
      </h5>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-3 gap-x-8">
        {children}
      </div>
    </section>
  );
}

/* Label-Value Pair */
function InfoRow({ label, value }) {
  return (
    <p className="text-sm flex">
      <span className="font-medium font-semibold text-gray-600 w-40">
        {label}:
      </span>
      <span className="bg-gray-100 text-gray-900 font-semibold font-medium px-2 py-0.5 rounded min-w-[120px]">
        {value || "-"}
      </span>
    </p>
  );
}
