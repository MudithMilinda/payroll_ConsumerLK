import React from "react";

export default function FinancialInfo({ form, selectedEmployee }) {
  return (
    <div className="bg-white border rounded p-6 shadow-sm max-w-4xl mx-auto">
      <h4 className="font-semibold mb-6 text-xl">Financial Info</h4>

      <div className="grid grid-cols-1 mb-3">
        {/* Loan Amount or Basic Salary */}
        <div className="flex flex-col">
          <label className="text-medium font-semibold mb-2">Basic Salary</label>
          <input
            type="text"
            value={`Rs. ${Number(
              selectedEmployee?.basicSalary || 0
            ).toLocaleString("en-LK")}`}
            readOnly
            className="w-full border rounded px-3 py-2 bg-gray-100"
          />
        </div>
      </div>

      {selectedEmployee && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
          <div className="flex flex-col">
            <label className="text-medium font-semibold mb-2">
              {" "}
              <span className="text-red-500 mr-1">*</span>Bank Name
            </label>
            <input
              type="text"
              value={selectedEmployee.bankName || ""}
              readOnly
              className="w-full border rounded px-3 py-2 bg-gray-100"
            />
          </div>
          <div className="flex flex-col">
            <label className="text-medium font-semibold mb-2">
              {" "}
              <span className="text-red-500 mr-1">*</span>Branch
            </label>
            <input
              type="text"
              value={selectedEmployee.bankLocation || ""}
              readOnly
              className="w-full border rounded px-3 py-2 bg-gray-100"
            />
          </div>
          <div className="flex flex-col">
            <label className="text-medium font-semibold mb-2">
              {" "}
              <span className="text-red-500 mr-1">*</span>
              Account Holder Name
            </label>
            <input
              type="text"
              value={selectedEmployee.accountHolderName || ""}
              readOnly
              className="w-full border rounded px-3 py-2 bg-gray-100"
            />
          </div>
          <div className="flex flex-col">
            <label className="text-medium font-semibold mb-2">
              {" "}
              <span className="text-red-500 mr-1">*</span>
              Account Number
            </label>
            <input
              type="text"
              value={selectedEmployee.accountNumber || ""}
              readOnly
              className="w-full border rounded px-3 py-2 bg-gray-100"
            />
          </div>
        </div>
      )}
    </div>
  );
}
