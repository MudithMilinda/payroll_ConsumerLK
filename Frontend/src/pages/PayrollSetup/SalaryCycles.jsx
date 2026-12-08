import React, { useEffect, useMemo, useState } from "react";
import axios from "api/axios";
import { CalendarDays, Plus, UsersRound, X, Pencil, Trash2, Search } from "lucide-react";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import CustomButton from "components/ui/CustomButton";
import { CardTitle } from "components/ui/Card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "components/ui/Table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "components/ui/Select";
import SetupPageHeader from "pages/PayrollSetup/SetupPageHeader";

export default function SalaryCycles() {
  const [activeTab, setActiveTab] = useState("cycles");
  const [cycles, setCycles] = useState([]);
  const [editingCycle, setEditingCycle] = useState(null);

  const loadCycles = async () => {
    try {
      const { data } = await axios.get("/salary-cycles");
      setCycles(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Failed to load salary cycles", error);
    }
  };

  useEffect(() => {
    loadCycles();
  }, []);

  const handleDelete = async (cycle) => {
    if (!window.confirm(`Delete ${cycle.name}?`)) return;
    try {
      await axios.delete(`/salary-cycles/${cycle.id}`);
      if (editingCycle?.id === cycle.id) setEditingCycle(null);
      loadCycles();
    } catch (error) {
      alert(error.response?.data?.error || "Failed to delete salary cycle");
    }
  };

  return (
    <div className="p-0 m-0 space-y-4">
      <SetupPageHeader
        title="Salary Cycles"
        description="Configure monthly or multi-period payroll cycles and assign them to employees."
      />

      {/* Unified Tab Bar (matching ShiftManagementTabs) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
        <nav aria-label="Salary cycle sections" className="flex gap-1 overflow-x-auto">
          <button
            onClick={() => setActiveTab("cycles")}
            className={`flex min-w-max items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
              activeTab === "cycles"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <CalendarDays className="h-4 w-4" /> Salary Cycles
          </button>
          <button
            onClick={() => setActiveTab("assign")}
            className={`flex min-w-max items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
              activeTab === "assign"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <UsersRound className="h-4 w-4" /> Assign Employee
          </button>
        </nav>
      </div>

      {activeTab === "cycles" ? (
        <CyclesSplitWorkspace
          cycles={cycles}
          editingCycle={editingCycle}
          onEdit={(cycle) => setEditingCycle(cycle)}
          onCancelEdit={() => setEditingCycle(null)}
          onDelete={handleDelete}
          onSaved={async () => {
            setEditingCycle(null);
            await loadCycles();
          }}
        />
      ) : (
        <AssignTab cycles={cycles} />
      )}
    </div>
  );
}

function CyclesSplitWorkspace({ cycles, editingCycle, onEdit, onCancelEdit, onDelete, onSaved }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("25");
  const [currentPage, setCurrentPage] = useState(1);

  // Inline Create/Edit Form State
  const [name, setName] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [isDefault, setIsDefault] = useState(false);
  const [periods, setPeriods] = useState([{ start_day: "1", end_day: "EOM" }]);

  const hasDefault = cycles.some((c) => Number(c.is_default) === 1);

  useEffect(() => {
    if (editingCycle) {
      setName(editingCycle.name || "");
      setIsActive(!!editingCycle.is_active);
      setIsDefault(!!editingCycle.is_default);
      setPeriods(
        (editingCycle.periods || []).length > 0
          ? editingCycle.periods.map((p) => ({
              start_day: String(p.start_day),
              end_day: p.end_of_month ? "EOM" : String(p.end_day),
            }))
          : [{ start_day: "1", end_day: "EOM" }]
      );
    } else {
      setName("");
      setIsActive(true);
      setIsDefault(false);
      setPeriods([{ start_day: "1", end_day: "EOM" }]);
    }
  }, [editingCycle]);

  const updatePeriod = (index, field, value) =>
    setPeriods((current) => current.map((period, i) => (i === index ? { ...period, [field]: value } : period)));

  const handleSave = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!name.trim()) {
      alert("Salary cycle name is required");
      return;
    }
    try {
      await axios[editingCycle ? "put" : "post"](
        editingCycle ? `/salary-cycles/${editingCycle.id}` : "/salary-cycles",
        { name: name.trim(), is_active: isActive, is_default: isDefault, periods }
      );
      await onSaved();
    } catch (error) {
      alert(error.response?.data?.error || "Failed to save salary cycle");
    }
  };

  const filteredCycles = cycles.filter((c) =>
    String(c.name || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
    String(c.cycle_type || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const entriesNum = parseInt(entriesPerPage, 10) || 25;
  const totalPages = Math.ceil(filteredCycles.length / entriesNum);
  const startIndex = (currentPage - 1) * entriesNum;
  const endIndex = startIndex + entriesNum;
  const currentCycles = filteredCycles.slice(startIndex, endIndex);

  return (
    <div className="overflow-hidden grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
      {/* Left (7 cols): Salary Cycle List (matching Shift List & Designation List) */}
      <div className="md:col-span-7 bg-white p-6 rounded-xl shadow">
        <CardTitle>Salary Cycle List</CardTitle>

        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center my-4">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Show:</span>
            <Select
              value={entriesPerPage}
              onValueChange={(value) => {
                setEntriesPerPage(value);
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="w-20">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="5">5</SelectItem>
                <SelectItem value="25">25</SelectItem>
                <SelectItem value="50">50</SelectItem>
              </SelectContent>
            </Select>
            <span className="text-sm text-muted-foreground">entries</span>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
            <Input
              placeholder="Search salary cycles..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="pl-10"
            />
          </div>
        </div>

        <div className="max-h-[420px] overflow-y-auto overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cycle Name</TableHead>
                <TableHead>Cycle Type</TableHead>
                <TableHead>Salary Periods</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {currentCycles.length > 0 ? (
                currentCycles.map((cycle) => (
                  <TableRow key={cycle.id}>
                    <TableCell className="font-medium text-gray-900">
                      <div className="flex items-center gap-1.5">
                        <span>{cycle.name}</span>
                        {Number(cycle.is_default) === 1 && (
                          <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 border border-blue-100">
                            Default
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="capitalize text-slate-600 text-sm">
                      {String(cycle.cycle_type || "monthly").replace("_", " ")}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {(cycle.periods || []).map((period) => (
                          <span
                            key={period.id || period.period_order}
                            className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 border border-blue-100 whitespace-nowrap"
                          >
                            {period.start_day} – {period.end_of_month ? "EOM" : period.end_day}
                          </span>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          cycle.is_active
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-100"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {cycle.is_active ? "Active" : "Inactive"}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => onEdit(cycle)} title="Edit">
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={Number(cycle.assignment_count) > 0}
                          title={Number(cycle.assignment_count) > 0 ? "Assigned to employees" : "Delete"}
                          className="h-8 w-8 text-red-600 hover:text-red-700 disabled:text-slate-300"
                          onClick={() => onDelete(cycle)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                    {searchQuery
                      ? "No salary cycles found matching your search."
                      : "No salary cycles configured yet."}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {filteredCycles.length > 0 && (
          <div className="flex items-center justify-between text-sm text-muted-foreground mt-4">
            <div>
              Showing {startIndex + 1} to {Math.min(endIndex, filteredCycles.length)} of{" "}
              {filteredCycles.length} entries
            </div>
            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                  disabled={currentPage === 1}
                >
                  Previous
                </Button>
                <span>
                  Page {currentPage} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                  disabled={currentPage === totalPages}
                >
                  Next
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right (5 cols): Inline Create / Edit Salary Cycle Form (matching Create Shift & Create Designation) */}
      <div className="md:col-span-5 bg-white p-6 rounded-xl shadow">
        <CardTitle>{editingCycle ? "Edit Salary Cycle" : "Create Salary Cycle"}</CardTitle>

        <form className="space-y-4 mt-5" onSubmit={handleSave}>
          <div className="flex flex-col gap-1">
            <label className="text-sm text-gray-700 font-bold">
              Salary Cycle Name <span className="text-red-500">*</span>
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Monthly / Semi Monthly"
              required
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
              Active
            </label>
            {(!hasDefault || Number(editingCycle?.is_default) === 1) && (
              <label className="flex h-9 items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="h-4 w-4 accent-blue-600"
                />
                Set as default
              </label>
            )}
          </div>

          {/* Salary Periods */}
          <div className="pt-3 border-t border-gray-100 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Salary Periods</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => setPeriods((items) => [...items, { start_day: "", end_day: "EOM" }])}
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                Add Period
              </Button>
            </div>

            <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <div className="grid grid-cols-[28px_1fr_1fr_24px] gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                <span />
                <span>Start Day</span>
                <span>End Day (EOM)</span>
                <span />
              </div>
              {periods.map((period, index) => (
                <div key={index} className="grid grid-cols-[28px_1fr_1fr_24px] items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-700">
                    {index + 1}
                  </span>
                  <Input
                    type="number"
                    min="1"
                    max="31"
                    value={period.start_day}
                    onChange={(e) => updatePeriod(index, "start_day", e.target.value)}
                    placeholder="1"
                    className="h-9 bg-white"
                  />
                  <Input
                    value={period.end_day}
                    onChange={(e) => updatePeriod(index, "end_day", e.target.value.toUpperCase())}
                    placeholder="EOM"
                    className="h-9 bg-white"
                  />
                  <button
                    type="button"
                    disabled={periods.length === 1}
                    onClick={() => setPeriods((items) => items.filter((_, i) => i !== index))}
                    className="text-slate-400 hover:text-red-600 disabled:opacity-30"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs text-blue-800">
              <CalendarDays className="h-4 w-4 shrink-0" />
              <span>
                <b>Preview:</b> {periods.map((p) => `${p.start_day || "?"} → ${p.end_day || "?"}`).join("  |  ")}
              </span>
            </div>
          </div>

          <div className="flex justify-center gap-2 pt-2">
            {editingCycle && (
              <Button type="button" variant="outline" onClick={onCancelEdit}>
                Cancel
              </Button>
            )}
            <CustomButton
              label={editingCycle ? "Update" : "Submit"}
              onClick={handleSave}
              color="blue"
              className="!px-5 !py-1.5"
            />
          </div>
        </form>
      </div>
    </div>
  );
}

function AssignTab({ cycles }) {
  const [employees, setEmployees] = useState([]);
  const [selected, setSelected] = useState([]);
  const [cycleId, setCycleId] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10));
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("all");
  const [entriesPerPage, setEntriesPerPage] = useState("25");
  const [currentPage, setCurrentPage] = useState(1);

  const load = async () => {
    try {
      const { data } = await axios.get("/salary-cycles/assignments/employees");
      setEmployees(Array.isArray(data) ? data : []);
    } catch {
      setEmployees([]);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const assign = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!cycleId || !selected.length) return;
    try {
      await axios.post("/salary-cycles/assignments", {
        employee_ids: selected,
        salary_cycle_id: cycleId,
        effective_from: effectiveFrom,
      });
      alert(`Assigned ${selected.length} employee(s)`);
      setSelected([]);
      load();
    } catch (error) {
      alert(error.response?.data?.error || "Assignment failed");
    }
  };

  const activeCycles = cycles.filter((cycle) => cycle.is_active);
  const departments = useMemo(
    () => [...new Set(employees.map((employee) => employee.department_name).filter(Boolean))].sort(),
    [employees]
  );
  const filteredEmployees = useMemo(
    () =>
      employees.filter(
        (employee) =>
          (department === "all" || employee.department_name === department) &&
          `${employee.name} ${employee.employeeId}`.toLowerCase().includes(search.toLowerCase())
      ),
    [employees, department, search]
  );

  const entriesNum = parseInt(entriesPerPage, 10) || 25;
  const totalPages = Math.ceil(filteredEmployees.length / entriesNum);
  const startIndex = (currentPage - 1) * entriesNum;
  const endIndex = startIndex + entriesNum;
  const currentEmployees = filteredEmployees.slice(startIndex, endIndex);

  return (
    <div className="overflow-hidden grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
      {/* Left (7 cols): Employee List (matching Shift List & Salary Cycle List) */}
      <div className="md:col-span-7 bg-white p-6 rounded-xl shadow">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Employee List</CardTitle>
          {selected.length > 0 && (
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 border border-blue-100">
              {selected.length} selected
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap gap-3 items-start sm:items-center my-4">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Show:</span>
            <Select
              value={entriesPerPage}
              onValueChange={(value) => {
                setEntriesPerPage(value);
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="w-20">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="5">5</SelectItem>
                <SelectItem value="25">25</SelectItem>
                <SelectItem value="50">50</SelectItem>
              </SelectContent>
            </Select>
            <span className="text-sm text-muted-foreground">entries</span>
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search employee..."
              className="pl-10"
            />
          </div>

          <select
            value={department}
            onChange={(e) => {
              setDepartment(e.target.value);
              setCurrentPage(1);
            }}
            className="h-10 rounded-md border border-input bg-white px-3 text-sm"
          >
            <option value="all">All Departments</option>
            {departments.map((deptName) => (
              <option key={deptName} value={deptName}>
                {deptName}
              </option>
            ))}
          </select>
        </div>

        <div className="max-h-[420px] overflow-y-auto overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <input
                    type="checkbox"
                    checked={
                      filteredEmployees.length > 0 &&
                      filteredEmployees.every((employee) => selected.includes(employee.id))
                    }
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...new Set([...selected, ...filteredEmployees.map((employee) => employee.id)])]
                          : selected.filter((id) => !filteredEmployees.some((employee) => employee.id === id))
                      )
                    }
                  />
                </TableHead>
                <TableHead>Employee ID</TableHead>
                <TableHead>Employee Name</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Current Cycle</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {currentEmployees.length > 0 ? (
                currentEmployees.map((employee) => (
                  <TableRow key={employee.id}>
                    <TableCell>
                      <input
                        type="checkbox"
                        checked={selected.includes(employee.id)}
                        onChange={() =>
                          setSelected((ids) =>
                            ids.includes(employee.id)
                              ? ids.filter((id) => id !== employee.id)
                              : [...ids, employee.id]
                          )
                        }
                      />
                    </TableCell>
                    <TableCell className="font-mono text-xs">{employee.employeeId}</TableCell>
                    <TableCell className="font-medium text-gray-900">{employee.name}</TableCell>
                    <TableCell className="text-sm text-slate-600">{employee.department_name || "—"}</TableCell>
                    <TableCell>
                      {employee.salary_cycle_name ? (
                        <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 border border-blue-100 whitespace-nowrap">
                          {employee.salary_cycle_name}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">Not assigned</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                    No employees found matching your search.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {filteredEmployees.length > 0 && (
          <div className="flex items-center justify-between text-sm text-muted-foreground mt-4">
            <div>
              Showing {startIndex + 1} to {Math.min(endIndex, filteredEmployees.length)} of{" "}
              {filteredEmployees.length} entries
            </div>
            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                  disabled={currentPage === 1}
                >
                  Previous
                </Button>
                <span>
                  Page {currentPage} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                  disabled={currentPage === totalPages}
                >
                  Next
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right (5 cols): Assign Salary Cycle Form (matching Create Shift & Create Salary Cycle) */}
      <div className="md:col-span-5 bg-white p-6 rounded-xl shadow">
        <CardTitle>Assign Salary Cycle</CardTitle>

        <form className="space-y-4 mt-5" onSubmit={assign}>
          <div className="flex items-center justify-between rounded-lg border border-blue-100 bg-blue-50 px-3 py-2.5 text-xs text-blue-800">
            <span>
              <b>{selected.length}</b> employee{selected.length !== 1 ? "s" : ""} selected from list
            </span>
            {selected.length > 0 && (
              <button
                type="button"
                onClick={() => setSelected([])}
                className="font-semibold text-blue-700 hover:underline"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-sm text-gray-700 font-bold">
              Salary Cycle <span className="text-red-500">*</span>
            </label>
            <select
              value={cycleId}
              onChange={(e) => setCycleId(e.target.value)}
              className="h-10 rounded-md border border-input bg-white px-3 text-sm"
              required
            >
              <option value="">Select salary cycle</option>
              {activeCycles.map((cycle) => (
                <option key={cycle.id} value={cycle.id}>
                  {cycle.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-sm text-gray-700 font-bold">
              Effective From <span className="text-red-500">*</span>
            </label>
            <Input
              type="date"
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
              required
            />
          </div>

          <div className="flex justify-center pt-2">
            <CustomButton
              label={`Assign ${selected.length || ""} Employee${selected.length !== 1 ? "s" : ""}`.trim()}
              onClick={assign}
              color="blue"
              disabled={!cycleId || !selected.length}
              className="!px-5 !py-1.5"
            />
          </div>
        </form>
      </div>
    </div>
  );
}
