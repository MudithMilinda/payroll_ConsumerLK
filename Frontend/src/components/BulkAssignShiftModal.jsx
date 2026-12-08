import React, { useState, useEffect, useMemo } from "react";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import { Label } from "components/ui/Label";
import api from "api/axios";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/Select";
import {
  IconUsers,
  IconX,
  IconSearch,
  IconCheck,
  IconLoader2,
  IconCircleCheck,
  IconCircleX,
} from "@tabler/icons-react";
import { getShiftColorClass, getShiftIcon, getTodayString } from "./scheduleUtils";

// Small self-contained checkbox square — avoids depending on a ui/Checkbox
// component that may not exist in every project.
const CheckSquare = ({ checked }) => (
  <span
    className={`flex items-center justify-center h-5 w-5 rounded-md border shrink-0 transition-colors ${
      checked
        ? "bg-blue-900 border-blue-900"
        : "bg-white border-slate-300"
    }`}
  >
    {checked && <IconCheck className="h-3.5 w-3.5 text-white" strokeWidth={3} />}
  </span>
);

/**
 * Bulk-assign a single shift + date range to many employees in one go.
 *
 * Props:
 *  - isOpen: boolean
 *  - onClose: () => void
 *  - employees: array of { id, name, employeeId, department? }
 *  - shifts: array of { id, name, start_time, end_time }
 *  - canCreateSchedule: whether the current user may create employee schedules
 *  - employeeStatusMap: { [employeeId]: { status: "Active", shiftName } }
 *      built via buildEmployeeStatusMap() in the parent — only employees
 *      present here (with status "Active") count as "assigned".
 *  - onDone: () => void   called after the user closes the results screen,
 *      so the parent can refresh its schedule/summary data.
 */
export default function BulkAssignShiftModal({
  isOpen,
  onClose,
  employees,
  shifts,
  employeeStatusMap,
  canCreateSchedule,
  onDone,
}) {
  const [activeTab, setActiveTab] = useState("unassigned"); // unassigned | all | assigned
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [selectedShift, setSelectedShift] = useState("");
  const [startDate, setStartDate] = useState(getTodayString());
  const [endDate, setEndDate] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [phase, setPhase] = useState("select"); // select | results
  const [results, setResults] = useState({ success: [], errors: [] });

  const unassignedEmployees = useMemo(
    () => employees.filter((e) => !employeeStatusMap[String(e.id)]),
    [employees, employeeStatusMap]
  );
  const assignedEmployees = useMemo(
    () => employees.filter((e) => employeeStatusMap[String(e.id)]),
    [employees, employeeStatusMap]
  );

  // Reset everything each time the modal is opened
  useEffect(() => {
    if (isOpen) {
      setActiveTab("unassigned");
      setSearch("");
      setSelectedShift("");
      setStartDate(getTodayString());
      setEndDate("");
      setPhase("select");
      setResults({ success: [], errors: [] });
      // Pre-select all currently unassigned employees, matching the
      // default "Unassigned" tab.
      setSelectedIds(new Set(unassignedEmployees.map((e) => String(e.id))));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen || !canCreateSchedule) return null;

  const tabEmployees =
    activeTab === "unassigned"
      ? unassignedEmployees
      : activeTab === "assigned"
      ? assignedEmployees
      : employees;

  const searchTerm = search.trim().toLowerCase();
  const filteredEmployees = tabEmployees.filter((emp) => {
    if (!searchTerm) return true;
    const name = String(emp.name || "").toLowerCase();
    const empId = String(emp.employeeId || "").toLowerCase();
    return name.includes(searchTerm) || empId.includes(searchTerm);
  });

  const toggleEmployee = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const key = String(id);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectAllInView = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredEmployees.forEach((e) => next.add(String(e.id)));
      return next;
    });
  };

  const clearInView = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredEmployees.forEach((e) => next.delete(String(e.id)));
      return next;
    });
  };

  const selectAllUnassigned = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      unassignedEmployees.forEach((e) => next.add(String(e.id)));
      return next;
    });
  };

  const allUnassignedSelected =
    unassignedEmployees.length > 0 &&
    unassignedEmployees.every((e) => selectedIds.has(String(e.id)));

  const canSubmit =
    selectedIds.size > 0 && Boolean(selectedShift) && Boolean(startDate) && !isSubmitting;

  const handleSubmit = async () => {
    if (!canCreateSchedule || !canSubmit) return;
    setIsSubmitting(true);

    const targets = employees.filter((e) => selectedIds.has(String(e.id)));
    const successRows = [];
    const errorRows = [];

    for (const emp of targets) {
      try {
        await api.post("/employee-schedules", {
          employee_id: emp.id,
          shift_id: selectedShift,
          start_date: startDate,
          end_date: endDate || null,
          is_active: true,
        });
        successRows.push({ empId: emp.employeeId, empName: emp.name });
      } catch (err) {
        const msg = err?.response?.data?.message || "Server error while saving.";
        errorRows.push({ empId: emp.employeeId, empName: emp.name, reason: msg });
      }
    }

    setResults({ success: successRows, errors: errorRows });
    setPhase("results");
    setIsSubmitting(false);
  };

  const handleCloseResults = () => {
    setPhase("select");
    onClose();
    onDone && onDone();
  };

  const selectedShiftLabel = shifts.find((s) => String(s.id) === String(selectedShift))?.name;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[90vh]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
              <IconUsers className="h-5 w-5 text-blue-600" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <h2 className="font-semibold text-base text-slate-800">
                Bulk Assign Shift to Employees
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Select multiple employees or choose all unassigned employees to assign them to a shift in one click.
              </p>
            </div>
          </div>
          <button
            onClick={() => !isSubmitting && onClose()}
            className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 transition-colors shrink-0"
          >
            <IconX className="h-4 w-4" />
          </button>
        </div>

        {phase === "select" ? (
          <>
            {/* Body */}
            <div className="px-4 sm:px-6 py-4 space-y-4 overflow-y-auto">
              {/* Target shift / dates */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 rounded-lg bg-slate-50 border">
                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                    Target Shift
                  </Label>
                  <Select value={selectedShift} onValueChange={setSelectedShift}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select shift…" />
                    </SelectTrigger>
                    <SelectContent>
                      {shifts.length === 0 && (
                        <SelectItem value="no-shifts" disabled>No shifts available</SelectItem>
                      )}
                      {shifts.map((shift) => (
                        <SelectItem key={shift.id} value={String(shift.id)}>
                          {shift.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                    Start Date
                  </Label>
                  <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                </div>
                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                    End Date (Optional)
                  </Label>
                  <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </div>
              </div>

              {/* Tabs + view actions */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 overflow-x-auto max-w-full">
                  {[
                    { key: "unassigned", label: `Unassigned (${unassignedEmployees.length})` },
                    { key: "all", label: `All Employees (${employees.length})` },
                    { key: "assigned", label: `Assigned (${assignedEmployees.length})` },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      onClick={() => setActiveTab(tab.key)}
                      className={`shrink-0 whitespace-nowrap px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                        activeTab === tab.key
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-500 hover:text-slate-700"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3 text-xs shrink-0">
                  <button onClick={selectAllInView} className="text-blue-600 hover:underline font-medium">
                    Select All in View
                  </button>
                  <button onClick={clearInView} className="text-slate-500 hover:underline font-medium">
                    Clear in View
                  </button>
                </div>
              </div>

              {/* Search */}
              <div className="relative">
                <IconSearch className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search employee by name or ID…"
                  className="pl-9 border-blue-200 focus-visible:ring-blue-300"
                />
              </div>

              {/* Employee list */}
              <div className="border rounded-lg overflow-hidden">
                <div className="max-h-72 overflow-y-auto divide-y">
                  {filteredEmployees.length === 0 ? (
                    <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                      No employees match.
                    </div>
                  ) : (
                    filteredEmployees.map((emp) => {
                      const checked = selectedIds.has(String(emp.id));
                      const status = employeeStatusMap[String(emp.id)];
                      return (
                        <button
                          type="button"
                          key={emp.id}
                          onClick={() => toggleEmployee(emp.id)}
                          className={`w-full flex items-center gap-3 px-3 sm:px-4 py-2.5 text-left transition-colors ${
                            checked ? "bg-blue-50/60" : "hover:bg-slate-50"
                          }`}
                        >
                          <CheckSquare checked={checked} />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-800 truncate">{emp.name}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              ID: {emp.employeeId}
                              {emp.department ? ` · ${emp.department}` : ""}
                            </p>
                          </div>
                          {status ? (
                            <span
                              className={`inline-flex items-center gap-1 shrink-0 px-2 py-0.5 rounded-full text-xs font-medium border max-w-[40%] sm:max-w-none ${getShiftColorClass(status.shiftName)}`}
                            >
                              {getShiftIcon(status.shiftName)}
                              <span className="truncate">{status.shiftName}</span>
                            </span>
                          ) : (
                            <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border bg-amber-50 text-amber-700 border-amber-200">
                              No Active Shift
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="border-t bg-slate-50">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 px-4 sm:px-6 py-2.5 text-xs text-muted-foreground">
                <span>
                  Selected: <strong className="text-slate-700">{selectedIds.size}</strong> of {employees.length} employees
                </span>
                {!allUnassignedSelected && unassignedEmployees.length > 0 && (
                  <button onClick={selectAllUnassigned} className="text-blue-600 hover:underline font-medium text-left">
                    Select all {unassignedEmployees.length} unassigned
                  </button>
                )}
              </div>
              <div className="flex flex-col sm:flex-row gap-3 px-4 sm:px-6 pb-4">
                <Button
                  variant="outline"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="w-full sm:flex-1"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSubmit}
                  disabled={!canSubmit}
                  className="w-full sm:flex-1 min-w-0 gap-2 bg-blue-600 hover:bg-blue-700 text-white whitespace-normal text-center leading-snug py-2.5"
                >
                  {isSubmitting ? (
                    <>
                      <IconLoader2 className="h-4 w-4 animate-spin shrink-0" />
                      Assigning…
                    </>
                  ) : (
                    <>
                      <IconCheck className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                      <span>
                        Assign {selectedShiftLabel ? `"${selectedShiftLabel}" ` : "Shift "}to {selectedIds.size} Employee{selectedIds.size === 1 ? "" : "s"}
                      </span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Results */}
            <div className="px-4 sm:px-6 py-4 space-y-3 overflow-y-auto">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700 border border-emerald-200">
                  <IconCircleCheck className="h-3.5 w-3.5" />
                  {results.success.length} succeeded
                </span>
                {results.errors.length > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700 border border-red-200">
                    <IconCircleX className="h-3.5 w-3.5" />
                    {results.errors.length} failed
                  </span>
                )}
              </div>

              {results.success.length > 0 && (
                <div className="space-y-1">
                  {results.success.map((r, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-emerald-800 bg-emerald-50 rounded px-3 py-1.5 border border-emerald-100">
                      <IconCircleCheck className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span className="break-words min-w-0"><strong>{r.empId}</strong> ({r.empName}) — assigned</span>
                    </div>
                  ))}
                </div>
              )}

              {results.errors.length > 0 && (
                <div className="space-y-1">
                  {results.errors.map((r, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-red-800 bg-red-50 rounded px-3 py-1.5 border border-red-100">
                      <IconCircleX className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span className="break-words min-w-0"><strong>{r.empId}</strong> ({r.empName}): {r.reason}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="flex items-center justify-end px-4 sm:px-6 py-4 border-t bg-slate-50">
              <Button onClick={handleCloseResults} className="w-full sm:w-auto gap-2 bg-blue-600 hover:bg-blue-700 text-white">
                Done
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}