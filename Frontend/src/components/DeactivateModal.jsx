// components/DeactivateModal.jsx
import React, { useState } from "react";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";

import { X } from "lucide-react";

const DeactivateModal = ({ employee, onClose, onConfirm, mode = "deactivate" }) => {
  const isDateEdit = mode === "edit-date";
  const [reason, setReason] = useState(""); //
  const [date, setDate] = useState(() => {
    if (isDateEdit && employee.deactivation_date) {
      return String(employee.deactivation_date).slice(0, 10);
    }
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  });
  const [note, setNote] = useState(""); //

  const handleSubmit = () => {
    onConfirm(employee.id, isDateEdit ? { date } : { reason, date, note });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white rounded-xl shadow-2xl overflow-hidden border border-gray-100">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b bg-slate-50">
          <h2 className="text-lg font-bold text-slate-800">
            {isDateEdit ? "Edit Deactivation Date" : "Deactivate Employee"}
          </h2>
          <button
            onClick={onClose}
            className="p-1 hover:bg-slate-200 rounded-full transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Employee Info */}
          <div className="p-3 bg-blue-50 border border-blue-100 rounded-lg">
            <p className="text-sm text-blue-800">
              {isDateEdit ? <>Update the deactivation date for <strong>{employee.name}</strong>.</> : <>You are deactivating <strong>{employee.name}</strong>.</>}
            </p>
          </div>

          {/* Reason Input (ටයිප් කිරීමට) */}
          {!isDateEdit && <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700">
              Reason for Deactivation
            </label>
            <Input
              placeholder="e.g. Resigned for better opportunity"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full"
            />
          </div>}

          {/* Date Picker */}
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700">
              Effective Date
            </label>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          {/* Note Area */}
          {!isDateEdit && <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700">
              Additional Note (Optional)
            </label>
            <textarea
              className="w-full min-h-[100px] p-3 text-sm border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none border-gray-200"
              placeholder="Type any other details here..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>}
        </div>

        {/* Footer Actions */}
        <div className="flex justify-end gap-3 p-4 bg-slate-50 border-t">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="bg-red-600 hover:bg-red-700 text-white"
            onClick={handleSubmit}
            disabled={isDateEdit ? !date : !reason.trim()}
          >
            {isDateEdit ? "Save Date" : "Confirm Deactivation"}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default DeactivateModal;
