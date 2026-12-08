import React, { useState } from "react";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import { X } from "lucide-react";

const RejoinModal = ({ employee, onClose, onConfirm }) => {
  const [dateJoined, setDateJoined] = useState(() => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  });

  const handleSubmit = () => {
    onConfirm(employee.id, { dateJoined });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white rounded-xl shadow-2xl overflow-hidden border border-gray-100">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b bg-emerald-50">
          <h2 className="text-lg font-bold text-slate-800">
            Reactivate Employee
          </h2>
          <button
            onClick={onClose}
            className="p-1 hover:bg-emerald-200 rounded-full transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Employee Info */}
          <div className="p-3 bg-blue-50 border border-blue-100 rounded-lg">
            <p className="text-sm text-blue-800">
              You are reactivating <strong>{employee.name}</strong>.
            </p>
            <p className="text-xs text-blue-600 mt-1">
              Previous join date: {employee.joinDate ? new Date(employee.joinDate).toLocaleDateString() : "N/A"}
            </p>
          </div>

          <div className="bg-amber-50 border border-amber-100 p-3 rounded-lg">
            <p className="text-sm text-amber-800">
              Select the <strong>Rejoin Date</strong>. Salary, attendance, and payroll items are allowed only from this date onward.
            </p>
          </div>

          {/* Date Picker */}
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700">
              Rejoin Date
            </label>
            <Input
              type="date"
              value={dateJoined}
              onChange={(e) => setDateJoined(e.target.value)}
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex justify-end gap-3 p-4 bg-slate-50 border-t">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
            onClick={handleSubmit}
          >
            Confirm Rejoin
          </Button>
        </div>
      </div>
    </div>
  );
};

export default RejoinModal;
