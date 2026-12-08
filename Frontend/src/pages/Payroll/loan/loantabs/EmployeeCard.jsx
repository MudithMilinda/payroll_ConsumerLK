import React from "react";

export default function EmployeeCard({ selectedEmployee }) {
  if (!selectedEmployee) {
    return (
      <div className="bg-white border border-green-400 rounded-lg p-5 shadow-sm mb-4 text-gray-500 italic">
        No employee selected
      </div>
    );
  }

  return (
    <div className="bg-white border border-green rounded p-4 shadow-sm mb-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="font-semibold text-green-500 italic">Loan Applicant</h4>
        <span className="text-xs text-gray-500">Details</span>
      </div>

      <ul className="space-y-3">
        <InfoRow
          label="Applicant Name & ID"
          value={`${selectedEmployee.employeeId || ""} - ${
            selectedEmployee.name || ""
          }`}
        />
        <InfoRow label="EmployeeID" value={selectedEmployee.employeeId || ""} />
        <InfoRow label="NIC" value={selectedEmployee.nic || ""} />
        <InfoRow label="Mobile No" value={selectedEmployee.phone || ""} />
        <InfoRow label="Department" value={selectedEmployee.department || ""} />
        <InfoRow label="Position" value={selectedEmployee.position || ""} />
        <InfoRow
          label="Staff Type"
          value={selectedEmployee.staffTypeId || ""}
        />
        <InfoRow
          label="Date of Joined"
          value={new Date(selectedEmployee.joinDate).toLocaleDateString(
            "en-CA"
          )}
        />
      </ul>
    </div>
  );
}

function InfoRow({ label, value }) {
  return (
    <li className="flex items-center justify-between">
      <div className="text-sm font-bold">
        {label}:<span className="ml-2 font-medium">{value}</span>
      </div>
    </li>
  );
}
