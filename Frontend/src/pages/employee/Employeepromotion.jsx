import React, { useState, useEffect, useMemo } from "react";
import { usePageHeader } from "components/AppPageHeader";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/Select";
import { Card, CardContent, CardHeader, CardTitle1 } from "components/ui/Card";
import Breadcrumb from "components/ui/Breadcrumb";
import { Avatar, AvatarFallback, AvatarImage } from "components/ui/Avatar";
import {
  Plus,
  Search,
  Edit,
  Trash2,
  ArrowRight,
  TrendingUp,
  X,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { toast, ToastContainer } from "react-toastify";
import axios from "api/axios";

const todayStr = () => new Date().toISOString().slice(0, 10);

const emptyForm = {
  employee_id: "",
  branchId: "",
  departmentId: "",
  designationId: "",
  reason: "",
  effective_date: "",
};

const formatDuration = (days) => {
  if (days === null || days === undefined) return "-";

  if (days < 0) {
    const future = Math.abs(days);
    if (future < 30) return `Starts in ${future}d`;
    const fYears = Math.floor(future / 365);
    const fMonths = Math.floor((future % 365) / 30);
    const parts = [];
    if (fYears > 0) parts.push(`${fYears}y`);
    if (fMonths > 0) parts.push(`${fMonths}m`);
    if (parts.length === 0) parts.push(`${future}d`);
    return `Starts in ${parts.join(" ")}`;
  }

  const years = Math.floor(days / 365);
  const remAfterYears = days % 365;
  const months = Math.floor(remAfterYears / 30);
  const remDays = remAfterYears % 30;

  const parts = [];
  if (years > 0) parts.push(`${years}y`);
  if (months > 0) parts.push(`${months}m`);
  if (years === 0 && months === 0) parts.push(`${remDays}d`);
  if (parts.length === 0) parts.push("0d");
  return parts.join(" ");
};

const EmployeePromotionPage = () => {
  const [employees, setEmployees] = useState([]);
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [promotions, setPromotions] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [expandedIds, setExpandedIds] = useState(() => new Set());

  // ── Permissions ──
  const [permissions, setPermissions] = useState([]);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  useEffect(() => {
    fetchEmployees();
    fetchOptions();
    fetchPromotions();
    fetchPermissions();
  }, []);

  const authHeaders = () => ({
    headers: { Authorization: `Bearer ${localStorage.getItem("authToken")}` },
  });

  const fetchPermissions = async () => {
    const role = localStorage.getItem("userRole");
    setIsSuperAdmin(role === "superadmin");
    try {
      const res = await axios.get("/my-permissions", authHeaders());
      setPermissions(res.data.permissions || []);
    } catch (error) {
      console.error("Failed to fetch permissions:", error);
    }
  };

  const canCreate = isSuperAdmin || permissions.includes("employee_promotion.create");
  const canEdit = isSuperAdmin || permissions.includes("employee_promotion.edit");
  const canDelete = isSuperAdmin || permissions.includes("employee_promotion.delete");

  const fetchEmployees = async () => {
    try {
      const res = await axios.get("/employee-promotions/employees", authHeaders());
      setEmployees(res.data);
    } catch (error) {
      console.error("Error fetching employees:", error);
      toast.error("Failed to fetch employees: " + error.message);
    }
  };

  const fetchOptions = async () => {
    try {
      const res = await axios.get("/employee/options", authHeaders());
      setBranches(res.data.branches || []);
      setDepartments(res.data.departments || []);
      setDesignations(res.data.designations || []);
    } catch (error) {
      console.error("Error fetching options:", error);
      toast.error("Failed to fetch branch/department/designation options: " + error.message);
    }
  };

  const fetchPromotions = async () => {
    setIsLoading(true);
    try {
      const res = await axios.get("/employee-promotions", authHeaders());
      setPromotions(res.data || []);
    } catch (error) {
      console.error("Error fetching promotions:", error);
      toast.error("Failed to fetch promotions: " + error.message);
    } finally {
      setIsLoading(false);
    }
  };

  const getInitials = (name) =>
    name
      ? name
          .split(" ")
          .map((n) => n[0])
          .join("")
      : "??";

  const getEmployeeStatusLabel = (status) => {
    if (status === "inactive") return "Deactivate";
    if (status === "pending_rejoin") return "Pending Rejoin";
    return null;
  };

  const employeeGroups = useMemo(() => {
    const byEmployee = new Map();

    for (const p of promotions) {
      const key = p.employee_id;
      if (!byEmployee.has(key)) byEmployee.set(key, []);
      byEmployee.get(key).push(p);
    }

    const groups = [];
    for (const [employeeId, records] of byEmployee.entries()) {
      const sorted = [...records].sort((a, b) => {
        const dateDiff = new Date(b.effective_date) - new Date(a.effective_date);
        if (dateDiff !== 0) return dateDiff;
        return Number(b.id) - Number(a.id);
      });
      const [current, ...history] = sorted;
      groups.push({
        employeeId,
        employeeName: current.employee_name,
        employeeStatus: current.employee_status,
        image: current.image,
        current,
        history,
        recordCount: sorted.length,
      });
    }

    groups.sort((a, b) => {
      const dateDiff = new Date(b.current.effective_date) - new Date(a.current.effective_date);
      if (dateDiff !== 0) return dateDiff;
      return Number(b.current.id) - Number(a.current.id);
    });
    return groups;
  }, [promotions]);

  const hasAnyHistory = useMemo(() => {
    return employeeGroups.some((g) => g.history.length > 0);
  }, [employeeGroups]);

  const filteredGroups = employeeGroups.filter((g) => {
    const term = searchTerm.toLowerCase();
    if (!term) return true;
    const haystacks = [g.current, ...g.history];
    return haystacks.some(
      (p) =>
        (p.employee_name || "").toLowerCase().includes(term) ||
        (getEmployeeStatusLabel(p.employee_status) || "").toLowerCase().includes(term) ||
        (p.designation_name || "").toLowerCase().includes(term) ||
        (p.department_name || "").toLowerCase().includes(term) ||
        (p.previous_designation || "").toLowerCase().includes(term)
    );
  });

  const selectedEmployeeCurrentSalary = useMemo(() => {
    if (!form.employee_id) return null;
    const group = employeeGroups.find((g) => String(g.employeeId) === String(form.employee_id));
    return group?.current?.basic_salary ?? null;
  }, [form.employee_id, employeeGroups]);

  const toggleExpanded = (employeeId) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(employeeId)) {
        next.delete(employeeId);
      } else {
        next.add(employeeId);
      }
      return next;
    });
  };

  const openCreateForm = () => {
    if (!canCreate) return;
    setEditId(null);
    setForm({ ...emptyForm, effective_date: todayStr() });
    setShowForm(true);
  };

  const openEditForm = (promotion) => {
    const allowed = promotion.is_virtual ? canCreate : canEdit;
    if (!allowed) return;
    setEditId(promotion.is_virtual ? null : promotion.id);
    setForm({
      employee_id: String(promotion.employee_id || ""),
      branchId: promotion.branchId ? String(promotion.branchId) : "",
      departmentId: promotion.departmentId ? String(promotion.departmentId) : "",
      designationId: promotion.designationId ? String(promotion.designationId) : "",
      reason: promotion.reason || "",
      effective_date: promotion.is_virtual
        ? todayStr()
        : promotion.effective_date
        ? new Date(promotion.effective_date).toISOString().slice(0, 10)
        : todayStr(),
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditId(null);
    setForm(emptyForm);
  };

  const handleFieldChange = (field, value) => {
    const actualValue = value === "__KEEP_CURRENT__" ? "" : value;
    setForm((prev) => ({ ...prev, [field]: actualValue }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.employee_id || (!form.designationId && !form.departmentId && !form.branchId)) {
      toast.error("Employee and at least one changed field (branch/department/designation) are required.");
      return;
    }
    if (!form.effective_date) {
      toast.error("Promotion date is required.");
      return;
    }

    if (editId && !canEdit) {
      toast.error("You don't have permission to edit promotions.");
      return;
    }
    if (!editId && !canCreate) {
      toast.error("You don't have permission to create promotions.");
      return;
    }

    const payload = {
      branchId: form.branchId || null,
      departmentId: form.departmentId || null,
      designationId: form.designationId || null,
      reason: form.reason || null,
      effective_date: form.effective_date,
    };

    setSaving(true);
    try {
      if (editId) {
        await axios.put(`/employee-promotions/${editId}`, payload, authHeaders());
        toast.success("Promotion record updated successfully!");
      } else {
        await axios.post(`/employee-promotions/employee/${form.employee_id}`, payload, authHeaders());
        toast.success("Promotion recorded successfully!");
      }
      await fetchPromotions();
      closeForm();
    } catch (error) {
      console.error("Error saving promotion:", error);
      toast.error(error.response?.data?.error || "Failed to save promotion: " + error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!canDelete) return;
    if (!window.confirm("Are you sure you want to delete this promotion record?")) return;
    try {
      await axios.delete(`/employee-promotions/${id}`, authHeaders());
      await fetchPromotions();
      toast.success("Promotion record deleted successfully!");
    } catch (error) {
      console.error("Error deleting promotion:", error);
      toast.error(error.response?.data?.error || "Failed to delete promotion: " + error.message);
    }
  };

  const renderChangePair = (previousValue, currentValue, currentClassName) => {
    if (!currentValue) {
      return <span className="text-xs text-muted-foreground">-</span>;
    }
    if (!previousValue || previousValue === currentValue) {
      return <span className={`text-xs ${currentClassName}`}>{currentValue}</span>;
    }
    return (
      <div className="flex items-center gap-1.5 text-xs">
        <span className="text-muted-foreground">{previousValue}</span>
        <ArrowRight className="w-3 h-3 text-emerald-500 shrink-0" />
        <span className={currentClassName}>{currentValue}</span>
      </div>
    );
  };

  const renderChangeCells = (promotion) => (
    <>
      <td className="px-4 py-3">
        {renderChangePair(
          promotion.previous_designation,
          promotion.designation_name,
          "font-semibold text-emerald-700"
        )}
      </td>
      <td className="px-4 py-3">
        {renderChangePair(
          promotion.previous_department,
          promotion.department_name,
          "font-medium text-foreground"
        )}
      </td>
      <td className="px-4 py-3">
        {renderChangePair(
          promotion.previous_salary ? Number(promotion.previous_salary).toLocaleString() : "",
          promotion.basic_salary ? Number(promotion.basic_salary).toLocaleString() : "",
          "font-medium text-foreground"
        )}
      </td>
      <td className="px-4 py-3">
        {promotion.promotion_date ? new Date(promotion.promotion_date).toLocaleDateString() : "-"}
      </td>
      <td className="px-4 py-3">
        {formatDuration(promotion.durationDays)}
      </td>
      <td className="px-4 py-3 max-w-[200px] truncate" title={promotion.reason}>
        {promotion.reason || "-"}
      </td>
    </>
  );

  // Whether the actions column should render at all for a given row
  const rowHasAnyAction = (record) => {
    const editAllowed = record.is_virtual ? canCreate : canEdit;
    const deleteAllowed = !record.is_virtual && canDelete;
    return editAllowed || deleteAllowed;
  };

  usePageHeader(
    {
      actions: canCreate ? (
        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm transition-all active:scale-[0.98]"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span className="whitespace-nowrap">New Promotion</span>
        </button>
      ) : null,
    },
    [canCreate]
  );

  return (
    <>
      <div className="space-y-2">
        <Card>
          <CardContent className="space-y-4 pt-6">
            <div className="flex flex-col flex-wrap justify-end w-full gap-4 sm:flex-row sm:items-center">
              <div className="relative w-full sm:w-64">
                <Search className="absolute w-4 h-4 transform -translate-y-1/2 left-3 top-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search promotions..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10"
                />
              </div>
            </div>

            <div className="overflow-x-auto rounded-md border border-border/50">
              <table className="w-full text-sm text-left whitespace-nowrap">
                <thead className="bg-muted/70 text-muted-foreground uppercase text-xs">
                  <tr>
                    {hasAnyHistory && <th className="px-4 py-3 font-medium w-8"></th>}
                    <th className="px-4 py-3 font-medium">Employee</th>
                    <th className="px-4 py-3 font-medium">
                      Designation Change
                      <div className="mt-0.5 text-[10px] normal-case font-normal opacity-70">Previous → New</div>
                    </th>
                    <th className="px-4 py-3 font-medium">
                      Department Change
                      <div className="mt-0.5 text-[10px] normal-case font-normal opacity-70">Previous → New</div>
                    </th>
                    <th className="px-4 py-3 font-medium">
                      Salary Change
                      <div className="mt-0.5 text-[10px] normal-case font-normal opacity-70">Previous → New</div>
                    </th>
                    <th className="px-4 py-3 font-medium">Promotion Date</th>
                    <th className="px-4 py-3 font-medium">Duration</th>
                    <th className="px-4 py-3 font-medium">Reason</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-300">
                  {isLoading ? (
                    <tr>
                      <td colSpan={hasAnyHistory ? 9 : 8} className="px-4 py-12 text-center text-muted-foreground">
                        Loading promotions...
                      </td>
                    </tr>
                  ) : filteredGroups.length > 0 ? (
                    filteredGroups.map((group) => {
                      const isExpanded = expandedIds.has(group.employeeId);
                      const hasHistory = group.history.length > 0;
                      return (
                        <React.Fragment key={group.employeeId}>
                          <tr
                            className={`border-t last:border-0 hover:bg-muted/10 transition-colors ${hasHistory ? "cursor-pointer" : ""}`}
                            onClick={() => {
                              if (hasHistory) {
                                toggleExpanded(group.employeeId);
                              }
                            }}
                          >
                            {hasAnyHistory && (
                              <td className="px-4 py-3">
                                {hasHistory ? (
                                  <span className="text-slate-400 hover:text-slate-700 transition-colors inline-block">
                                    {isExpanded ? (
                                      <ChevronDown className="w-4 h-4" />
                                    ) : (
                                      <ChevronRight className="w-4 h-4" />
                                    )}
                                  </span>
                                ) : null}
                              </td>
                            )}
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <Avatar className="h-9 w-9 border border-border/50 shadow-sm">
                                  <AvatarImage
                                    src={group.image || "/api/placeholder/128/128"}
                                    alt={group.employeeName}
                                    className="object-cover"
                                  />
                                  <AvatarFallback className="bg-primary/10 text-primary font-semibold text-xs">
                                    {getInitials(group.employeeName)}
                                  </AvatarFallback>
                                </Avatar>
                                <div>
                                  <div className="font-semibold text-foreground">{group.employeeName}</div>
                                  {getEmployeeStatusLabel(group.employeeStatus) && (
                                    <span className="mt-1 inline-flex rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-red-700">
                                      {getEmployeeStatusLabel(group.employeeStatus)}
                                    </span>
                                  )}
                                  {hasHistory && (
                                    <div className="text-[11px] text-muted-foreground">
                                      {group.recordCount} changes on record
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            {renderChangeCells(group.current)}
                            <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                              {rowHasAnyAction(group.current) ? (
                                <div className="flex justify-end gap-2">
                                  {(group.current.is_virtual ? canCreate : canEdit) && (
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      onClick={() => openEditForm(group.current)}
                                      className="h-8 w-8 text-yellow-600 hover:bg-yellow-50"
                                      title={group.current.is_virtual ? "Create promotion" : "Edit"}
                                    >
                                      <Edit className="w-4 h-4" />
                                    </Button>
                                  )}
                                  {!group.current.is_virtual && canDelete && (
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      onClick={() => handleDelete(group.current.id)}
                                      className="h-8 w-8 text-red-600 hover:bg-red-50"
                                      title="Delete"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </Button>
                                  )}
                                </div>
                              ) : (
                                <span className="text-xs text-muted-foreground">—</span>
                              )}
                            </td>
                          </tr>

                          {hasHistory && isExpanded &&
                            group.history.map((record) => (
                              <tr
                                key={record.id}
                                className="bg-slate-50/60 border-t border-dashed border-slate-200"
                              >
                                {hasAnyHistory && <td className="px-4 py-2.5"></td>}
                                <td className="px-4 py-2.5 pl-10 text-[11px] text-muted-foreground italic">
                                  earlier change
                                </td>
                                {renderChangeCells(record)}
                                <td className="px-4 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                                  {rowHasAnyAction(record) ? (
                                    <div className="flex justify-end gap-2">
                                      {(record.is_virtual ? canCreate : canEdit) && (
                                        <Button
                                          size="icon"
                                          variant="ghost"
                                          onClick={() => openEditForm(record)}
                                          className="h-7 w-7 text-yellow-600 hover:bg-yellow-50"
                                          title={record.is_virtual ? "Create promotion" : "Edit"}
                                        >
                                          <Edit className="w-3.5 h-3.5" />
                                        </Button>
                                      )}
                                      {!record.is_virtual && canDelete && (
                                        <Button
                                          size="icon"
                                          variant="ghost"
                                          onClick={() => handleDelete(record.id)}
                                          className="h-7 w-7 text-red-600 hover:bg-red-50"
                                          title="Delete"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </Button>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-xs text-muted-foreground">—</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                        </React.Fragment>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={hasAnyHistory ? 9 : 8} className="px-4 py-12 text-center">
                        <div className="text-muted-foreground flex flex-col items-center justify-center">
                          <TrendingUp className="w-8 h-8 mb-2 opacity-50" />
                          <p>No promotion records found.</p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>

          {showForm && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                  <h3 className="text-sm font-bold text-slate-800">
                    {editId ? "Edit Promotion" : "New Promotion"}
                  </h3>
                  <button onClick={closeForm} className="text-slate-400 hover:text-slate-600" title="Close">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-600">Employee</label>
                    <Select
                      value={form.employee_id}
                      onValueChange={(value) => handleFieldChange("employee_id", value)}
                      disabled={!!editId}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select employee" />
                      </SelectTrigger>
                      <SelectContent>
                        {employees.map((emp) => (
                          <SelectItem key={emp.id} value={String(emp.id)}>
                            {emp.name} — {emp.position || "No position"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {form.employee_id && (
                      <div className="rounded-md bg-slate-50 border border-slate-100 px-3 py-2 text-xs text-slate-600">
                        Current Salary:{" "}
                        <span className="font-semibold text-slate-800">
                          {selectedEmployeeCurrentSalary != null
                            ? Number(selectedEmployeeCurrentSalary).toLocaleString()
                            : "-"}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-600">New Designation</label>
                      <Select
                        value={form.designationId || ""}
                        onValueChange={(value) => handleFieldChange("designationId", value)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Keep current" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__KEEP_CURRENT__">-- Keep current --</SelectItem>
                          {designations.map((d) => (
                            <SelectItem key={d.id} value={String(d.id)}>{d.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-600">New Department</label>
                      <Select
                        value={form.departmentId || ""}
                        onValueChange={(value) => handleFieldChange("departmentId", value)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Keep current" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__KEEP_CURRENT__">-- Keep current --</SelectItem>
                          {departments.map((d) => (
                            <SelectItem key={d.id} value={String(d.id)}>{d.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-600">New Branch</label>
                      <Select
                        value={form.branchId || ""}
                        onValueChange={(value) => handleFieldChange("branchId", value)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Keep current" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__KEEP_CURRENT__">-- Keep current --</SelectItem>
                          {branches.map((b) => (
                            <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-600">Promotion Date</label>
                      <Input
                        type="date"
                        value={form.effective_date}
                        onChange={(e) => handleFieldChange("effective_date", e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-600">Reason / Notes</label>
                    <Input
                      value={form.reason}
                      onChange={(e) => handleFieldChange("reason", e.target.value)}
                      placeholder="Optional note about this promotion"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="outline" onClick={closeForm}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={saving} className="bg-blue-600 hover:bg-blue-700 text-white">
                      {saving ? "Saving..." : editId ? "Update" : "Save"}
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </Card>
      </div>

      <ToastContainer position="top-right" autoClose={1500} />
    </>
  );
};

export default EmployeePromotionPage;
