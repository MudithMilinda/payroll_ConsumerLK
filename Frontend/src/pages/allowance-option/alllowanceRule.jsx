import React, { useState, useEffect } from "react";
import { usePageHeader } from "components/AppPageHeader";
import axios from "../../api/axios";
import { utils, read, writeFile } from "xlsx";
import EmployeeSelect from "components/EmployeeSelect";
import { Card, CardContent, CardHeader, CardTitle } from "components/ui/Card";
import { Button } from "components/ui/Button";
import usePermissions from "hooks/usePermissions";
import { Input } from "components/ui/Input";
import { Label } from "components/ui/Label";
import { Badge } from "components/ui/Badge";
import { Switch } from "components/ui/Switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/Select";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/Table";
import Breadcrumb from "components/ui/Breadcrumb";
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  X,
  AlertTriangle,
  CheckCircle2,
  Layers,
  Users,
  TrendingUp,
  Clock,
} from "lucide-react";
import {
  IconCurrencyDollar,
  IconUserCheck,
  IconChartBar,
  IconAdjustments,
} from "@tabler/icons-react";

// ─── Helpers ─────────────────────────────────────────────────────────────────

const typeBadge = {
  Fixed: "bg-slate-100 text-slate-700 border-slate-200",
  "Attendance Based": "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Tier Based": "bg-purple-50 text-purple-700 border-purple-200",
  Conditional: "bg-orange-50 text-orange-700 border-orange-200",
};

const typeIcon = {
  Fixed: <IconCurrencyDollar className="h-3 w-3" />,
  "Attendance Based": <IconUserCheck className="h-3 w-3" />,
  "Tier Based": <IconChartBar className="h-3 w-3" />,
  Conditional: <IconAdjustments className="h-3 w-3" />,
};

function conditionLabel(rule) {
  const parts = [];
  if (rule.minDays > 0) parts.push(`≥ ${rule.minDays} days`);
  if (rule.requireFullAttendance) parts.push("No Leave");
  if (rule.tiers.length > 0) parts.push(`${rule.tiers.length} tiers`);
  return parts.join(" · ") || "—";
}

// First day of the current month as YYYY-MM-DD (local time)
const currentMonthStart = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
};

const emptyForm = () => ({
  name: "",
  type: "",
  appliesTo: "",
  employeeType: "",
  minDays: 0,
  requireFullAttendance: false,
  fixedAmount: 0,
  effectiveFrom: "",
  effectiveTo: "",
  tiers: [],
  selectedEmployees: [],
  employeeAmounts: {},
  // Per-employee "Effective From" (YYYY-MM-DD). Only editable while EDITING a rule.
  // Empty = use the rule's own Effective From.
  employeeEffectiveFrom: {},
  active: true,
  include_in_ot: false,
  include_in_late: false,
  include_in_early_out: false,
  include_in_absent: false,
  // When true, this rule's calculated amount is mirrored into deductions at
  // salary generation time (net-zero on net pay) — shows on both sides of
  // the breakdown.
  alsoDeduct: false,
});

// ─── Component ───────────────────────────────────────────────────────────────

export default function Allowances() {
  const { canCreate, canEdit, canDelete } = usePermissions();
  const [rules, setRules] = useState([]);
  const [employeeTypes, setEmployeeTypes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [employees, setEmployees] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [nextTierId, setNextTierId] = useState(100);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState("All");
  const [filterStatus, setFilterStatus] = useState("All");
  const [overlapWarning, setOverlapWarning] = useState(false);
  const [requiresAllowanceBranchAccess, setRequiresAllowanceBranchAccess] = useState(false);

  const isEditing = editId !== null;

  // CREATE mode: only the rule-level "Effective From" is shown (per-employee date hidden).
  // EDIT mode (Selected Employees): the rule-level "Effective From" is hidden and the
  // per-employee "Effective From" column is shown instead.
  const showEmployeeDates = isEditing;
  const showRuleEffectiveFrom = !(isEditing && form.appliesTo === "Selected Employees");

  // When editing an existing rule, newly added employees start from the current
  // month (so they don't get allowance for earlier months). When creating a new
  // rule this stays empty, which means "use the rule's Effective From".
  const newEmployeeDefaultDate = isEditing ? currentMonthStart() : "";

  // Fetch data on mount
  useEffect(() => {
    fetchRules();
    fetchEmployeeTypes();
    fetchEmployees();
  }, []);

  useEffect(() => {
    axios.get("/my-branch-feature-access?feature=allowance_rule")
      .then(({ data }) => {
        setRequiresAllowanceBranchAccess(Boolean(data?.scoped && !(data?.branchIds || []).length));
      })
      .catch(() => { });
  }, []);

  const fetchRules = async () => {
    try {
      setLoading(true);
      const res = await axios.get("/allowance-rules");
      setRules(res.data);
    } catch (error) {
      console.error("Error fetching rules:", error);
      alert("Error loading allowance rules");
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployeeTypes = async () => {
    try {
      const res = await axios.get("/employee-type");
      setEmployeeTypes(res.data);
    } catch (error) {
      console.error("Error fetching employee types:", error);
    }
  };

  const fetchEmployees = async () => {
    try {
      const res = await axios.get("/allowance-rules/employees");
      setEmployees(res.data);
    } catch (error) {
      console.error("Error fetching employees:", error);
    }
  };

  const filtered = rules.filter((r) => {
    const matchSearch = r.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchType = filterType === "All" || r.type === filterType;
    const matchStatus =
      filterStatus === "All" ||
      (filterStatus === "Active" ? r.active : !r.active);
    return matchSearch && matchType && matchStatus;
  });

  const totalActive = rules.filter((r) => r.active).length;
  const attendanceCount = rules.filter(
    (r) => r.type === "Attendance Based" && r.active
  ).length;
  const tierCount = rules.filter((r) => r.type === "Tier Based" && r.active).length;
  const recent = [...rules].sort((a, b) => b.id - a.id).slice(0, 3);

  const checkOverlap = (f) => {
    const overlapping = rules.filter(
      (r) =>
        r.id !== editId &&
        r.active &&
        f.active &&
        r.appliesTo === f.appliesTo &&
        (r.appliesTo !== "Employee Type" || r.employeeType === f.employeeType) &&
        r.type === f.type
    );
    setOverlapWarning(overlapping.length > 0);
  };

  const handleFormChange = (field, value) => {
    const updated = { ...form, [field]: value };
    setForm(updated);
    checkOverlap(updated);
  };

  const addTier = () => {
    setForm((prev) => ({
      ...prev,
      tiers: [...prev.tiers, { id: nextTierId, minDays: 0, amount: 0 }],
    }));
    setNextTierId((n) => n + 1);
  };

  const updateTier = (id, field, val) => {
    setForm((prev) => ({
      ...prev,
      tiers: prev.tiers.map((t) => (t.id === id ? { ...t, [field]: val } : t)),
    }));
  };

  const removeTier = (id) => {
    setForm((prev) => ({
      ...prev,
      tiers: prev.tiers.filter((t) => t.id !== id),
    }));
  };

  const openCreate = () => {
    setEditId(null);
    setForm(emptyForm());
    setOverlapWarning(false);
    setShowForm(true);
  };

  const openEdit = (rule) => {
    setEditId(rule.id);
    // A selected employee may now be inactive and therefore be absent from
    // the active picker. Preserve the saved display information for that row.
    setEmployees(prev => {
      const byId = new Map(prev.map(employee => [employee.id, employee]));
      (rule.selectedEmployees || []).forEach(employee => {
        if (employee.name || employee.employeeId) {
          byId.set(employee.employee_id, {
            id: employee.employee_id,
            employeeId: employee.employeeId,
            name: employee.name,
            firstname: employee.firstname,
            lastname: employee.lastname,
            department: employee.department,
          });
        }
      });
      return Array.from(byId.values());
    });
    setForm({
      name: rule.name,
      type: rule.type,
      appliesTo: rule.appliesTo,
      employeeType: rule.employeeType || "",
      minDays: rule.minDays,
      requireFullAttendance: rule.requireFullAttendance,
      fixedAmount: rule.fixedAmount,
      effectiveFrom: rule.effectiveFrom ? rule.effectiveFrom.split('T')[0] : "",
      effectiveTo: rule.effectiveTo ? rule.effectiveTo.split('T')[0] : "",
      tiers: rule.tiers,
      selectedEmployees: (rule.selectedEmployees || []).map(se => se.employee_id),
      employeeAmounts: (rule.selectedEmployees || []).reduce((acc, se) => ({
        ...acc,
        [se.employee_id]: se.amount !== null ? String(se.amount) : ""
      }), {}),
      // Saved per-employee Effective From dates. If an employee has none saved
      // (e.g. rule was created with the rule-level date), show the rule's own
      // Effective From so the original month is visible here.
      employeeEffectiveFrom: (rule.selectedEmployees || []).reduce((acc, se) => ({
        ...acc,
        [se.employee_id]: se.effective_from
          ? String(se.effective_from).split('T')[0]
          : (rule.effectiveFrom ? String(rule.effectiveFrom).split('T')[0] : "")
      }), {}),
      active: rule.active,
      include_in_ot: !!rule.include_in_ot,
      include_in_late: !!rule.include_in_late,
      include_in_early_out: !!rule.include_in_early_out,
      include_in_absent: !!rule.include_in_absent,
      alsoDeduct: !!rule.alsoDeduct,
    });
    setOverlapWarning(false);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSave = async () => {
    if (!form.name || !form.type || !form.appliesTo) {
      alert("Please fill all required fields");
      return;
    }

    if (form.appliesTo === "Employee Type" && !form.employeeType) {
      alert("Please select an employee type");
      return;
    }

    if (form.appliesTo === "Selected Employees" && form.selectedEmployees.length === 0) {
      alert("Please select at least one employee");
      return;
    }

    setLoading(true);
    try {
      // Find employee type ID if employee type is selected
      let employeeTypeId = null;
      if (form.appliesTo === "Employee Type" && form.employeeType) {
        const selectedType = employeeTypes.find(et => et.name === form.employeeType);
        employeeTypeId = selectedType ? selectedType.id : null;
      }

      const payload = {
        name: form.name,
        type: form.type,
        applies_to: form.appliesTo,
        employee_type_id: employeeTypeId,
        min_days: form.minDays,
        require_full_attendance: form.requireFullAttendance,
        fixed_amount: form.fixedAmount,
        effective_from: form.effectiveFrom || null,
        effective_to: form.effectiveTo || null,
        tiers: form.tiers.map(t => ({ minDays: t.minDays, amount: t.amount })),
        active: form.active,
        selected_employees: (form.selectedEmployees || []).map(empId => ({
          employee_id: empId,
          amount: form.employeeAmounts[empId] !== undefined && form.employeeAmounts[empId] !== ""
            ? parseFloat(form.employeeAmounts[empId])
            : null,
          // Create mode: always null (rule-level Effective From is used).
          // Edit mode: the per-employee date (saved value or the new one picked).
          effective_from: isEditing ? ((form.employeeEffectiveFrom || {})[empId] || null) : null
        })),
        include_in_ot: form.include_in_ot ? 1 : 0,
        include_in_late: form.include_in_late ? 1 : 0,
        include_in_early_out: form.include_in_early_out ? 1 : 0,
        include_in_absent: form.include_in_absent ? 1 : 0,
        also_deduct: form.alsoDeduct ? 1 : 0
      };

      if (editId !== null) {
        await axios.put(`/allowance-rules/${editId}`, payload);
        alert("Rule updated successfully!");
      } else {
        await axios.post("/allowance-rules", payload);
        alert("Rule created successfully!");
      }

      fetchRules();
      setShowForm(false);
      setEditId(null);
      setForm(emptyForm());
      setOverlapWarning(false);
    } catch (error) {
      console.error("Error saving rule:", error);
      alert("Error saving rule: " + (error.response?.data?.error || error.message));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this rule?")) return;

    setLoading(true);
    try {
      await axios.delete(`/allowance-rules/${id}`);
      alert("Rule deleted successfully!");
      fetchRules();
    } catch (error) {
      console.error("Error deleting rule:", error);
      alert("Error deleting rule: " + (error.response?.data?.error || error.message));
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditId(null);
    setForm(emptyForm());
    setOverlapWarning(false);
  };
  const canAddAllowance = !requiresAllowanceBranchAccess && canCreate("allowance_rule");

  usePageHeader(
    {
      actions: canAddAllowance ? (
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm transition-all active:scale-[0.98]"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span className="whitespace-nowrap">Add Allowance</span>
        </button>
      ) : null,
    },
    [canAddAllowance]
  );

  if (requiresAllowanceBranchAccess) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-7 text-center shadow-sm">
          <h1 className="text-xl font-bold text-amber-900">Allowance branch access is required</h1>
          <p className="mt-2 text-sm leading-6 text-amber-800">
            No branch has been assigned for Allowance Rules. Ask an administrator to select the permitted branches in Branch Permission.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 min-h-full overflow-x-hidden">
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
        {/* ── Left Column (form + table) ── */}
        <div className="xl:col-span-3 space-y-6 min-w-0">

          {/* ── Creation / Edit Form ── */}
          {showForm && (
            <Card className="border shadow-md">
              <CardHeader className="pb-4 border-b bg-blue-50/50 rounded-t-lg">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm sm:text-base font-semibold text-blue-800 flex items-center gap-2 min-w-0">
                    <IconAdjustments className="h-5 w-5 text-blue-600 shrink-0" />
                    <span className="truncate">
                      {editId !== null ? "Edit Allowance Rule" : "Create New Allowance Rule"}
                    </span>
                  </CardTitle>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={handleCancel}
                    className="h-7 w-7 text-muted-foreground shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="pt-5 space-y-5">
                {/* Overlap warning */}
                {overlapWarning && (
                  <div className="flex items-start gap-2 rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-700">
                    <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                    <span>
                      <strong>Warning:</strong> An overlapping rule with the same type and target already exists and is active.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Allowance Name */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      Allowance Name *
                    </Label>
                    <Input
                      placeholder="e.g. Attendance Allowance"
                      value={form.name}
                      onChange={(e) => handleFormChange("name", e.target.value)}
                    />
                  </div>

                  {/* Allowance Type */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      Allowance Type *
                    </Label>
                    <Select
                      value={form.type}
                      onValueChange={(v) => handleFormChange("type", v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Fixed">Fixed</SelectItem>
                        <SelectItem value="Attendance Based">Attendance Based</SelectItem>
                        <SelectItem value="Tier Based">Tier Based</SelectItem>
                        <SelectItem value="Conditional">Conditional</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Applies To */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      Applies To *
                    </Label>
                    <Select
                      value={form.appliesTo}
                      onValueChange={(v) => handleFormChange("appliesTo", v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select target" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="All Employees">All Employees</SelectItem>
                        <SelectItem value="Employee Type">Employee Type</SelectItem>
                        <SelectItem value="Selected Employees">Selected Employees</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Employee Type (conditional) */}
                  {form.appliesTo === "Employee Type" && (
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        Employee Type *
                      </Label>
                      <Select
                        value={form.employeeType}
                        onValueChange={(v) => handleFormChange("employeeType", v)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select employee type" />
                        </SelectTrigger>
                        <SelectContent>
                          {employeeTypes.map((type) => (
                            <SelectItem key={type.id} value={type.name}>
                              {type.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {/* Selected Employees (conditional) */}
                  {form.appliesTo === "Selected Employees" && (
                    <div className="md:col-span-2 space-y-3">
                      <div className="flex flex-col gap-3 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                        <div>
                          <Label className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                            Assigned Employees & Custom Monthly Amounts
                          </Label>
                          <p className="text-[11px] text-slate-500">
                            {form.selectedEmployees.length} employee(s) assigned. Set individual amounts below or upload via Excel.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs gap-1.5 border-blue-200 bg-white text-blue-700 hover:bg-blue-50 whitespace-nowrap"
                            onClick={() => {
                              // Export active employees to Excel
                              const activeEmps = employees.filter(e => e.status !== 'inactive');
                              const exportData = activeEmps.map(emp => ({
                                "Employee ID": emp.employeeId || "",
                                "Name": emp.name || `${emp.firstname || ''} ${emp.lastname || ''}`.trim(),
                                "Department": emp.department || emp.departmentName || "-",
                                "Amount (LKR)": form.employeeAmounts[emp.id] || form.fixedAmount || 0
                              }));

                              try {
                                const ws = utils.json_to_sheet(exportData);
                                const wb = utils.book_new();
                                utils.book_append_sheet(wb, ws, "Allowance_Amounts");
                                writeFile(wb, `${form.name || "Allowance"}_Monthly_Amounts.xlsx`);
                              } catch (err) {
                                console.error("Excel export error:", err);
                                alert("Failed to export Excel file: " + err.message);
                              }
                            }}
                          >
                            📥 Export Excel Template
                          </Button>

                          <Label
                            htmlFor="excel-upload-input"
                            className="h-8 px-3 text-xs flex items-center gap-1.5 cursor-pointer rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-sm transition-colors whitespace-nowrap"
                          >
                            📤 Upload Excel
                          </Label>
                          <input
                            id="excel-upload-input"
                            type="file"
                            accept=".xlsx, .xls, .csv"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files[0];
                              if (!file) return;

                              const reader = new FileReader();
                              reader.onload = (evt) => {
                                try {
                                  const data = new Uint8Array(evt.target.result);
                                  const workbook = read(data, { type: 'array' });
                                  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
                                  const rows = utils.sheet_to_json(firstSheet);

                                  const newSelected = [...form.selectedEmployees];
                                  const newAmounts = { ...form.employeeAmounts };
                                  const newDates = { ...form.employeeEffectiveFrom };
                                  let matchedCount = 0;

                                  rows.forEach(row => {
                                    const empIdVal = String(row["Employee ID"] || row["employee_id"] || row["ID"] || "").trim();
                                    const amountVal = row["Amount (LKR)"] || row["Amount"] || row["amount"];

                                    if (empIdVal) {
                                      const matchedEmp = employees.find(e =>
                                        e.employeeId != null && String(e.employeeId).trim() === empIdVal
                                      );
                                      if (matchedEmp) {
                                        if (!newSelected.includes(matchedEmp.id)) {
                                          newSelected.push(matchedEmp.id);
                                          // Only brand-new employees get the default Effective From
                                          newDates[matchedEmp.id] = newEmployeeDefaultDate;
                                        }
                                        if (amountVal !== undefined && amountVal !== null && amountVal !== "") {
                                          newAmounts[matchedEmp.id] = String(amountVal);
                                        }
                                        matchedCount++;
                                      }
                                    }
                                  });

                                  setForm(prev => ({
                                    ...prev,
                                    selectedEmployees: newSelected,
                                    employeeAmounts: newAmounts,
                                    employeeEffectiveFrom: newDates
                                  }));
                                  alert(`Successfully imported ${matchedCount} employee amounts from Excel!`);
                                } catch (err) {
                                  console.error("Excel import error:", err);
                                  alert("Failed to parse Excel file. Please make sure it follows the format.");
                                }
                              };
                              reader.readAsArrayBuffer(file);
                              e.target.value = "";
                            }}
                          />

                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 text-xs text-slate-600 hover:bg-slate-200 whitespace-nowrap"
                            onClick={() => {
                              // Assign all active employees
                              const allIds = employees.map(e => e.id);
                              const defaultAmts = { ...form.employeeAmounts };
                              const defaultDates = { ...form.employeeEffectiveFrom };
                              allIds.forEach(id => {
                                if (!defaultAmts[id]) defaultAmts[id] = form.fixedAmount ? String(form.fixedAmount) : "";
                                // Only employees that were not already assigned get the default date
                                if (!form.selectedEmployees.includes(id)) {
                                  defaultDates[id] = newEmployeeDefaultDate;
                                }
                              });
                              setForm(prev => ({
                                ...prev,
                                selectedEmployees: allIds,
                                employeeAmounts: defaultAmts,
                                employeeEffectiveFrom: defaultDates
                              }));
                            }}
                          >
                            + Select All ({employees.length})
                          </Button>
                        </div>
                      </div>

                      {/* Search and add employee selection */}
                      <div className="w-full">
                        <EmployeeSelect
                          employees={employees.filter(emp => !form.selectedEmployees.includes(emp.id))}
                          value=""
                          onChange={(val) => {
                            if (!val) return;
                            const empId = Number(val);
                            if (!form.selectedEmployees.includes(empId)) {
                              setForm(prev => ({
                                ...prev,
                                selectedEmployees: [...prev.selectedEmployees, empId],
                                employeeAmounts: {
                                  ...prev.employeeAmounts,
                                  [empId]: prev.fixedAmount ? String(prev.fixedAmount) : ""
                                },
                                employeeEffectiveFrom: {
                                  ...prev.employeeEffectiveFrom,
                                  [empId]: newEmployeeDefaultDate
                                }
                              }));
                            }
                          }}
                        />
                      </div>

                      {/* Table of currently assigned employees */}
                      {form.selectedEmployees.length > 0 ? (
                        <div className="rounded-lg border border-slate-200 overflow-hidden bg-white max-h-72 overflow-y-auto shadow-sm">
                          <div className="overflow-x-auto">
                            <Table className={showEmployeeDates ? "min-w-[560px]" : "min-w-[400px]"}>
                              <TableHeader className="bg-slate-50 sticky top-0 z-10">
                                <TableRow>
                                  <TableHead className="py-2 text-[10px] font-bold text-slate-500 uppercase">Employee</TableHead>
                                  <TableHead className="py-2 text-[10px] font-bold text-slate-500 uppercase w-48">Amount (LKR)</TableHead>
                                  {showEmployeeDates && (
                                    <TableHead className="py-2 text-[10px] font-bold text-slate-500 uppercase w-44">Effective From</TableHead>
                                  )}
                                  <TableHead className="py-2 w-12 text-center">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="xs"
                                      className="text-[10px] text-rose-600 hover:bg-rose-50"
                                      onClick={() => setForm(prev => ({ ...prev, selectedEmployees: [], employeeAmounts: {}, employeeEffectiveFrom: {} }))}
                                    >
                                      Clear
                                    </Button>
                                  </TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {form.selectedEmployees.map((empId) => {
                                  const emp = employees.find(e => e.id === empId) || {};
                                  return (
                                    <TableRow key={empId} className="hover:bg-slate-50/50">
                                      <TableCell className="py-2 text-sm font-medium">
                                        <div className="font-semibold text-slate-900">{emp.name || `${emp.firstname || ''} ${emp.lastname || ''}`.trim()}</div>
                                        <div className="text-xs text-muted-foreground">ID: {emp.employeeId || empId} • {emp.department || "-"}</div>
                                      </TableCell>
                                      <TableCell className="py-2">
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-xs text-muted-foreground font-semibold">LKR</span>
                                          <Input
                                            type="number"
                                            min={0}
                                            placeholder={form.fixedAmount ? `${form.fixedAmount} (Default)` : "Amount"}
                                            value={form.employeeAmounts[empId] || ""}
                                            onChange={(e) => {
                                              const val = e.target.value;
                                              setForm(prev => ({
                                                ...prev,
                                                employeeAmounts: {
                                                  ...prev.employeeAmounts,
                                                  [empId]: val
                                                }
                                              }));
                                            }}
                                            className="h-8 text-xs font-mono font-semibold bg-white"
                                          />
                                        </div>
                                      </TableCell>
                                      {showEmployeeDates && (
                                        <TableCell className="py-2">
                                          <Input
                                            type="date"
                                            title="Allowance applies to this employee from this date onward (empty = rule's Effective From)"
                                            value={(form.employeeEffectiveFrom || {})[empId] || ""}
                                            onChange={(e) => {
                                              const val = e.target.value;
                                              setForm(prev => ({
                                                ...prev,
                                                employeeEffectiveFrom: {
                                                  ...prev.employeeEffectiveFrom,
                                                  [empId]: val
                                                }
                                              }));
                                            }}
                                            className="h-8 text-xs bg-white"
                                          />
                                        </TableCell>
                                      )}
                                      <TableCell className="py-2 text-center">
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="icon"
                                          className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                          onClick={() => {
                                            setForm(prev => {
                                              const nextAmounts = { ...prev.employeeAmounts };
                                              delete nextAmounts[empId];
                                              const nextDates = { ...prev.employeeEffectiveFrom };
                                              delete nextDates[empId];
                                              return {
                                                ...prev,
                                                selectedEmployees: prev.selectedEmployees.filter(id => id !== empId),
                                                employeeAmounts: nextAmounts,
                                                employeeEffectiveFrom: nextDates
                                              };
                                            });
                                          }}
                                        >
                                          <X className="h-4 w-4" />
                                        </Button>
                                      </TableCell>
                                    </TableRow>
                                  );
                                })}
                              </TableBody>
                            </Table>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center py-6 bg-slate-50 rounded-lg border border-dashed border-slate-200">
                          <p className="text-xs text-muted-foreground font-medium px-2">No employees assigned to this rule yet. Use Export/Upload Excel or the dropdown above to assign employees.</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Minimum Working Days */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      Minimum Working Days
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      placeholder="0"
                      value={form.minDays}
                      onChange={(e) =>
                        handleFormChange("minDays", Number(e.target.value))
                      }
                    />
                  </div>

                  {/* Effective From (rule level).
                      Hidden while editing a "Selected Employees" rule, because each
                      employee has their own Effective From in the table above. */}
                  {showRuleEffectiveFrom && (
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        Effective From
                      </Label>
                      <Input
                        type="date"
                        value={form.effectiveFrom}
                        onChange={(e) => handleFormChange("effectiveFrom", e.target.value)}
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      Effective To
                    </Label>
                    <Input
                      type="date"
                      value={form.effectiveTo}
                      onChange={(e) => handleFormChange("effectiveTo", e.target.value)}
                    />
                  </div>

                  {/* Fixed Amount (hide for Tier Based) */}
                  {form.type !== "Tier Based" && (
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        Fixed Amount (LKR)
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        placeholder="0.00"
                        value={form.fixedAmount}
                        onChange={(e) =>
                          handleFormChange("fixedAmount", Number(e.target.value))
                        }
                      />
                    </div>
                  )}
                </div>

                {/* Toggles row */}
                <div className="flex flex-col gap-4 pt-1 border-t border-slate-100 mt-2">
                  <div className="flex flex-col sm:flex-row flex-wrap gap-4 sm:gap-6">
                    <div className="flex items-center gap-3">
                      <Switch
                        checked={form.requireFullAttendance}
                        onCheckedChange={(v) =>
                          handleFormChange("requireFullAttendance", v)
                        }
                      />
                      <div>
                        <p className="text-sm font-medium">Require Full Attendance</p>
                        <p className="text-xs text-muted-foreground">Only if no leave taken</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Switch
                        checked={form.active}
                        onCheckedChange={(v) => handleFormChange("active", v)}
                      />
                      <div>
                        <p className="text-sm font-medium">Active Status</p>
                        <p className="text-xs text-muted-foreground">
                          {form.active ? "Rule is enabled" : "Rule is disabled"}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 rounded-lg border border-purple-100 bg-purple-50/50">
                    <Switch
                      checked={form.alsoDeduct}
                      onCheckedChange={(v) => handleFormChange("alsoDeduct", v)}
                      className="shrink-0"
                    />
                    <div>
                      <p className="text-sm font-medium text-slate-800">
                        Also deduct this amount (net-zero on net pay)
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Adds this amount to the allowance side AND deducts the same
                        amount from the deduction side during salary generation — net
                        pay stays unchanged, but it shows on both sides of the breakdown.
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-dashed border-slate-200 my-1"></div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 bg-slate-50/50 p-3 rounded-lg border border-slate-100">
                    <div className="flex items-center gap-3">
                      <Switch
                        checked={form.include_in_ot}
                        onCheckedChange={(v) => handleFormChange("include_in_ot", v)}
                        className="shrink-0"
                      />
                      <div>
                        <p className="text-xs font-semibold text-slate-800">Include in OT</p>
                        <p className="text-[10px] text-muted-foreground">Add to OT base salary</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <Switch
                        checked={form.include_in_late}
                        onCheckedChange={(v) => handleFormChange("include_in_late", v)}
                        className="shrink-0"
                      />
                      <div>
                        <p className="text-xs font-semibold text-slate-800">Include in Late</p>
                        <p className="text-[10px] text-muted-foreground">Add to Late rate calculation</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <Switch
                        checked={form.include_in_early_out}
                        onCheckedChange={(v) => handleFormChange("include_in_early_out", v)}
                        className="shrink-0"
                      />
                      <div>
                        <p className="text-xs font-semibold text-slate-800">Include in Early Out</p>
                        <p className="text-[10px] text-muted-foreground">Add to Early Out rate</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <Switch
                        checked={form.include_in_absent}
                        onCheckedChange={(v) => handleFormChange("include_in_absent", v)}
                        className="shrink-0"
                      />
                      <div>
                        <p className="text-xs font-semibold text-slate-800">Include in Absent</p>
                        <p className="text-[10px] text-muted-foreground">Add to Absent rate</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Tier Configuration */}
                {form.type === "Tier Based" && (
                  <div className="rounded-lg border border-purple-100 bg-purple-50/40 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-purple-800 flex items-center gap-1.5">
                        <Layers className="h-4 w-4" />
                        Tier Configuration
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={addTier}
                        className="h-7 text-xs border-purple-300 text-purple-700 hover:bg-purple-100 gap-1"
                      >
                        <Plus className="h-3 w-3" />
                        Add Tier
                      </Button>
                    </div>

                    {form.tiers.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-4">
                        No tiers added. Click "Add Tier" to begin.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm min-w-[320px]">
                          <thead>
                            <tr className="border-b border-purple-200">
                              <th className="text-left py-2 px-3 text-xs font-medium text-purple-700">
                                Minimum Days
                              </th>
                              <th className="text-left py-2 px-3 text-xs font-medium text-purple-700">
                                Amount (LKR)
                              </th>
                              <th className="w-10" />
                            </tr>
                          </thead>
                          <tbody>
                            {form.tiers.map((tier) => (
                              <tr key={tier.id} className="border-b border-purple-100 last:border-0">
                                <td className="py-2 px-3">
                                  <Input
                                    type="number"
                                    min={0}
                                    value={tier.minDays}
                                    onChange={(e) =>
                                      updateTier(tier.id, "minDays", Number(e.target.value))
                                    }
                                    className="h-8 text-xs"
                                  />
                                </td>
                                <td className="py-2 px-3">
                                  <Input
                                    type="number"
                                    min={0}
                                    value={tier.amount}
                                    onChange={(e) =>
                                      updateTier(tier.id, "amount", Number(e.target.value))
                                    }
                                    className="h-8 text-xs"
                                  />
                                </td>
                                <td className="py-2 px-3">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-destructive hover:bg-destructive/10"
                                    onClick={() => removeTier(tier.id)}
                                  >
                                    <X className="h-3 w-3" />
                                  </Button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* Form Actions */}
                <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t">
                  <Button
                    onClick={handleSave}
                    disabled={!form.name || !form.type || !form.appliesTo || loading}
                    className="bg-blue-600 hover:bg-blue-700 text-white gap-2 w-full sm:w-auto"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {loading ? "Saving..." : editId !== null ? "Update Rule" : "Save Rule"}
                  </Button>
                  <Button variant="outline" onClick={handleCancel} disabled={loading} className="w-full sm:w-auto">
                    Cancel
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* ── Rules Table ── */}
          <Card className="border shadow-sm">
            <CardHeader className="pb-3 border-b">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <CardTitle className="text-base font-semibold flex items-center gap-2 flex-wrap">
                  <IconCurrencyDollar className="h-5 w-5 text-blue-600 shrink-0" />
                  Allowance Rules
                  <span className="ml-1 rounded-full bg-blue-100 text-blue-700 text-xs px-2 py-0.5 font-medium">
                    {filtered.length}
                  </span>
                </CardTitle>

                <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
                  {/* Search */}
                  <div className="relative w-full sm:w-52">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-blue-500" />
                    <Input
                      className="pl-9 h-9 w-full"
                      placeholder="Search rules..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>

                  <div className="flex gap-2">
                    {/* Filter Type */}
                    <Select value={filterType} onValueChange={setFilterType}>
                      <SelectTrigger className="h-9 w-1/2 sm:w-40">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="All">All Types</SelectItem>
                        <SelectItem value="Fixed">Fixed</SelectItem>
                        <SelectItem value="Attendance Based">Attendance Based</SelectItem>
                        <SelectItem value="Tier Based">Tier Based</SelectItem>
                        <SelectItem value="Conditional">Conditional</SelectItem>
                      </SelectContent>
                    </Select>

                    {/* Filter Status */}
                    <Select value={filterStatus} onValueChange={setFilterStatus}>
                      <SelectTrigger className="h-9 w-1/2 sm:w-32">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="All">All Status</SelectItem>
                        <SelectItem value="Active">Active</SelectItem>
                        <SelectItem value="Inactive">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table className="min-w-[800px]">
                  <TableHeader>
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableHead className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Allowance Name
                      </TableHead>
                      <TableHead className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Type
                      </TableHead>
                      <TableHead className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Applies To
                      </TableHead>
                      <TableHead className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Conditions
                      </TableHead>
                      <TableHead className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Status
                      </TableHead>
                      <TableHead className="text-xs font-semibold uppercase tracking-wide text-muted-foreground text-right">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-10 text-muted-foreground text-sm">
                          Loading allowance rules...
                        </TableCell>
                      </TableRow>
                    ) : filtered.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-10 text-muted-foreground text-sm">
                          No allowance rules found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filtered.map((rule) => (
                        <TableRow
                          key={rule.id}
                          className={`hover:bg-muted/20 transition-colors ${rule.active ? "" : "opacity-60"
                            }`}
                        >
                          {/* Name */}
                          <TableCell className="font-medium text-sm">
                            <div className="flex flex-col gap-1.5">
                              <div className="flex items-center gap-2">
                                {rule.active && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                                )}
                                <span>{rule.name}</span>
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {rule.include_in_ot === 1 && (
                                  <span className="inline-flex items-center rounded bg-blue-50 px-1 py-0.5 text-[9px] font-medium text-blue-600 ring-1 ring-inset ring-blue-700/10">OT</span>
                                )}
                                {rule.include_in_late === 1 && (
                                  <span className="inline-flex items-center rounded bg-amber-50 px-1 py-0.5 text-[9px] font-medium text-amber-600 ring-1 ring-inset ring-amber-700/10">Late</span>
                                )}
                                {rule.include_in_early_out === 1 && (
                                  <span className="inline-flex items-center rounded bg-indigo-50 px-1 py-0.5 text-[9px] font-medium text-indigo-600 ring-1 ring-inset ring-indigo-700/10">Early Out</span>
                                )}
                                {rule.include_in_absent === 1 && (
                                  <span className="inline-flex items-center rounded bg-rose-50 px-1 py-0.5 text-[9px] font-medium text-rose-600 ring-1 ring-inset ring-rose-700/10">Absent</span>
                                )}
                                {Number(rule.alsoDeduct) === 1 && (
                                  <span className="inline-flex items-center rounded bg-purple-50 px-1 py-0.5 text-[9px] font-medium text-purple-600 ring-1 ring-inset ring-purple-700/10">Net-Zero</span>
                                )}
                              </div>
                            </div>
                          </TableCell>

                          {/* Type */}
                          <TableCell>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${typeBadge[rule.type]}`}
                            >
                              {typeIcon[rule.type]}
                              {rule.type}
                            </span>
                          </TableCell>

                          {/* Applies To */}
                          <TableCell className="text-sm text-muted-foreground">
                            {rule.appliesTo}
                            {rule.employeeType && (
                              <span className="ml-1 text-xs text-blue-600">
                                ({rule.employeeType})
                              </span>
                            )}
                          </TableCell>

                          {/* Conditions */}
                          <TableCell className="text-xs text-muted-foreground">
                            {conditionLabel(rule)}
                          </TableCell>

                          {/* Status */}
                          <TableCell>
                            {rule.active ? (
                              <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-50 text-xs">
                                Active
                              </Badge>
                            ) : (
                              <Badge variant="secondary" className="text-xs">
                                Inactive
                              </Badge>
                            )}
                          </TableCell>

                          {/* Actions */}
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              {canCreate("allowance_rule") && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  title="Clone Rule for New Month"
                                  className="h-7 w-7 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                                  onClick={async () => {
                                    const newName = prompt(`Clone "${rule.name}" for new month. Enter new rule name:`, `${rule.name} (${new Date().toLocaleDateString('default', { month: 'short', year: 'numeric' })})`);
                                    if (!newName) return;
                                    try {
                                      setLoading(true);
                                      await axios.post(`/allowance-rules/${rule.id}/clone`, { new_name: newName });
                                      alert("Rule cloned successfully!");
                                      fetchRules();
                                    } catch (err) {
                                      console.error("Error cloning rule:", err);
                                      alert("Failed to clone rule: " + (err.response?.data?.error || err.message));
                                    } finally {
                                      setLoading(false);
                                    }
                                  }}
                                >
                                  <Layers className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {canEdit("allowance_rule") && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                                  onClick={() => openEdit(rule)}
                                  title="Edit Rule"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {canDelete("allowance_rule") && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-red-600 hover:text-red-700 hover:bg-red-50"
                                  onClick={() => handleDelete(rule.id)}
                                  title="Delete Rule"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* ── Right Summary Panel ── */}
        <div className="xl:col-span-1 space-y-4">

          {/* Stats */}
          <Card>
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-2.5">
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200/80 border-l-[3px] border-l-blue-600 bg-slate-50/50 hover:bg-blue-50/40 transition-colors">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Total Active</p>
                  <p className="mt-0.5 text-xl font-extrabold text-slate-950 tabular-nums">{totalActive}</p>
                </div>
                <div className="h-9 w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200/80 border-l-[3px] border-l-emerald-500 bg-slate-50/50 hover:bg-emerald-50/40 transition-colors">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Attendance Based</p>
                  <p className="mt-0.5 text-xl font-extrabold text-slate-950 tabular-nums">{attendanceCount}</p>
                </div>
                <div className="h-9 w-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <Users className="h-4 w-4" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200/80 border-l-[3px] border-l-violet-600 bg-slate-50/50 hover:bg-violet-50/40 transition-colors">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Tier Based</p>
                  <p className="mt-0.5 text-xl font-extrabold text-slate-950 tabular-nums">{tierCount}</p>
                </div>
                <div className="h-9 w-9 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200/80 border-l-[3px] border-l-slate-800 bg-slate-50/50 hover:bg-slate-100/70 transition-colors">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Total Rules</p>
                  <p className="mt-0.5 text-xl font-extrabold text-slate-950 tabular-nums">{rules.length}</p>
                </div>
                <div className="h-9 w-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <Layers className="h-4 w-4" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Type Legend */}
          <Card>
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Type Legend
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-2.5">
              {["Fixed", "Attendance Based", "Tier Based", "Conditional"].map(
                (t) => (
                  <div key={t} className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${typeBadge[t]}`}
                    >
                      {typeIcon[t]}
                      {t}
                    </span>
                    <span className="text-xs font-semibold text-slate-600 tabular-nums shrink-0">
                      {rules.filter((r) => r.type === t).length}
                    </span>
                  </div>
                )
              )}
            </CardContent>
          </Card>

          {/* Recently Added */}
          <Card>
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-blue-600" />
                Recently Added
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-3 space-y-2">
              {recent.map((r) => (
                <div
                  key={r.id}
                  className="flex items-start gap-2.5 py-2 border-b border-slate-100 last:border-0"
                >
                  <div
                    className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${r.active ? "bg-emerald-500" : "bg-slate-300"
                      }`}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800 truncate">{r.name}</p>
                    <p className="text-[11px] text-slate-500">{r.createdAt}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
