import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/Select";
import { Card, CardContent } from "components/ui/Card";
import { usePageHeader } from "components/AppPageHeader";
import { Avatar, AvatarFallback, AvatarImage } from "components/ui/Avatar";
import {
  Plus,
  Upload,
  Download,
  Search,
  Edit,
  Trash2,
  Eye,
  UserMinus,
  UserCheck,
  LayoutGrid,
  List,
  Mail,
  Phone,
  Star,
  X,
  AlertTriangle,
  Compass,
  CalendarDays
} from "lucide-react";
import { motion } from "framer-motion";
import CreateEmployeeForm from "./create-employee";
import ViewEmployee from "./view_employee";
import { toast, ToastContainer } from "react-toastify";
import { ExcelImportEmployee } from "components/ExcelImportEmployee";
import axios from "api/axios";
import DeactivateModal from "components/DeactivateModal";
import RejoinModal from "components/RejoinModal";
import usePermissions from "hooks/usePermissions";
import { formatCompanyDate } from "utils/dateFormat";

const Employee = () => {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("25");
  const [currentPage, setCurrentPage] = useState(1);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editEmployeeId, setEditEmployeeId] = useState(null);
  const [viewEmployeeId, setViewEmployeeId] = useState(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [deactivateEmployee, setDeactivateEmployee] = useState(null);
  const [editDeactivationDateEmployee, setEditDeactivationDateEmployee] = useState(null);
  const [rejoinEmployee, setRejoinEmployee] = useState(null);
  const [showInactive, setShowInactive] = useState(false);
  const [viewMode, setViewMode] = useState("card");
  const [employeeLimitInfo, setEmployeeLimitInfo] = useState(null);

  const { canCreate, canEdit, canDelete, canView } = usePermissions();

  useEffect(() => {
    fetchEmployees();
    fetchEmployeeLimit();
  }, []);

  const fetchEmployees = async () => {
    try {
      const res = await axios.get("/employee");
      setEmployees(res.data);
    } catch (error) {
      console.error("Error fetching employees:", error);
      toast.error("Failed to fetch employees: " + error.message);
    }
  };
  const fetchEmployeeLimit = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/company/employee-count-limit", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployeeLimitInfo(res.data);
    } catch (err) {
      console.log("Could not fetch employee limit:", err.message);
    }
  };
  const filteredEmployees = employees.filter((employee) => {

    const statusMatch = showInactive
      ? (employee.status === "inactive" || employee.status === "pending_rejoin")
      : employee.status === "active";


    const searchMatch =
      (employee.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (employee.employeeId || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (employee.email || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (employee.department || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (employee.position || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (employee.phone || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (employee.salary_type || "").toLowerCase().includes(searchTerm.toLowerCase());


    return statusMatch && searchMatch;
  });

  const entriesNum = parseInt(entriesPerPage);
  const totalPages = Math.ceil(filteredEmployees.length / entriesNum);
  const startIndex = (currentPage - 1) * entriesNum;
  const endIndex = startIndex + entriesNum;
  const currentEmployees = filteredEmployees.slice(startIndex, endIndex);

  const handleCreateEmployee = () => {
    if (employeeLimitInfo?.limitReached) {
      toast.error(
        `Employee limit of ${employeeLimitInfo.limit} reached. To increase your employee limit, please contact Softvision IT Group (Pvt) Ltd - 011 2670833.`
      );
      return;
    }
    setShowCreateForm(true);
    setEditEmployeeId(null);
  };

  const handleImportCSV = () => {
    if (employeeLimitInfo?.limitReached) {
      toast.error(
        `Employee limit of ${employeeLimitInfo.limit} reached. To increase your employee limit, please contact Softvision IT Group (Pvt) Ltd - 011 2670833.`
      );
      return;
    }
    setShowImportModal(true);
  };

  const handleExportCSV = async () => {
    try {
      const response = await axios.get("/employee/export", {
        responseType: "blob",
      });
      const blob = new Blob([response.data], { type: "text/csv" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "employees.csv");
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success("CSV exported successfully!");
    } catch (error) {
      console.error("Error exporting CSV:", error);
      toast.error("Failed to export CSV: " + error.message);
    }
  };

  const handleEntriesPerPageChange = (value) => {
    setEntriesPerPage(value);
    setCurrentPage(1);
  };

  const handleEditEmployee = (id) => {
    setEditEmployeeId(id);
    setShowCreateForm(true);
  };

  const handleViewEmployee = (id) => {
    setViewEmployeeId(id);
  };

  const handleDeleteEmployee = async (id) => {
    if (window.confirm("Are you sure you want to delete this employee?")) {
      try {
        await axios.delete(`/employee/${id}`);
        setEmployees(employees.filter((emp) => emp.id !== id));
        toast.success("Employee deleted successfully!");
      } catch (error) {
        console.error("Error deleting employee:", error);
        toast.error("Failed to delete employee: " + error.message);
      }
    }
  };
  //
  const handleDeactiveEmployee = () => {
    setShowInactive(!showInactive);
    setCurrentPage(1);
  };

const handleDeactivateClick = async (employee) => {
  let hasBlockingIssue = false;

  // 1. Check active loan
  try {
    const loanRes = await axios.get(`/payroll/loan/check/${employee.id}`);
    if (loanRes.data && loanRes.data.length > 0) {
      const loan = loanRes.data[0];
      const remaining = Number(loan.remainingBalance);
      if (remaining > 0) {
        toast.error(
          `❌ Cannot deactivate ${employee.name}. Active loan (${loan.loanID}) still has Rs. ${remaining.toLocaleString()} remaining balance.`,
          { autoClose: 7000 }
        );
        hasBlockingIssue = true;
      }
    }
  } catch (err) {
    console.error("Error checking employee loans:", err);
    toast.error("Could not verify loan status. Please try again.");
    hasBlockingIssue = true;
  }

  // 2. Check assigned (not returned) assets
  try {
    const assetRes = await axios.get(`/assets/check/${employee.id}`);
    if (assetRes.data && assetRes.data.length > 0) {
      const assetNames = assetRes.data
        .map((a) => `${a.item_name} (${a.asset_code}) x${a.qty}`)
        .join(", ");
      toast.warning(
        `📦 ${employee.name} still has assets assigned: ${assetNames}. Please return these assets before deactivating.`,
        { autoClose: 7000 }
      );
      hasBlockingIssue = true;
    }
  } catch (err) {
    console.error("Error checking employee assets:", err);
    toast.error("Could not verify assigned assets. Please try again.");
    hasBlockingIssue = true;
  }

  if (hasBlockingIssue) return; // don't open the deactivate modal

  setDeactivateEmployee(employee);
};


  const handleEmployeeCreated = () => {
    fetchEmployees();
    fetchEmployeeLimit();
    setShowCreateForm(false);
    setEditEmployeeId(null);
  };

  // Helper function for Avatar Fallback
  const getInitials = (name) => {
    return name
      ? name
        .split(" ")
        .map((n) => n[0])
        .join("")
      : "??";
  };

  const handleConfirmDeactivate = async (id, data) => {
  const targetEmployee = employees.find((emp) => emp.id === id);

  if (targetEmployee?.status === "inactive" || targetEmployee?.status === "pending_rejoin") {
    toast.warning("This employee is already deactivated.");
    setDeactivateEmployee(null);
    return;
  }
  try {
    await axios.put(`employee/deactivate/${id}`, data);
    setEmployees(
      employees.map((emp) =>
        emp.id === id ? { ...emp, status: "inactive" } : emp,
      ),
    );
    toast.success("Employee deactivated successfully!");
    setDeactivateEmployee(null);
  } catch (error) {
    console.error(error);
    toast.error(error.response?.data?.message || error.response?.data?.error || "Error: " + error.message);
  }
};

  const handleUpdateDeactivationDate = async (id, { date }) => {
    try {
      const response = await axios.put(`employee/deactivate/${id}/date`, { date });
      setEmployees((items) => items.map((employee) =>
        employee.id === id ? { ...employee, deactivation_date: response.data.deactivation_date } : employee,
      ));
      toast.success("Deactivation date updated successfully!");
      setEditDeactivationDateEmployee(null);
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || "Failed to update deactivation date");
    }
  };

  const isAdmin = ["admin", "superadmin"].includes((localStorage.getItem("userRole") || "").toLowerCase());

  const handleConfirmRejoin = async (id, data) => {
    try {
      await axios.put(`employee/rejoin/${id}`, data);
      setEmployees(
        employees.map((emp) =>
          emp.id === id ? { ...emp, status: "pending_rejoin" } : emp,
        ),
      );
      toast.success("Employee rejoin request submitted for admin approval!");
      setRejoinEmployee(null);
    } catch (error) {
      console.error(error);
      toast.error("Error: " + error.message);
    }
  };

  const handleApproveRejoin = async (id, name) => {
    try {
      const res = await axios.post(`/employee/rejoin/approve/${id}`);
      toast.success(res.data.message || `Rejoin request for ${name} approved!`);
      fetchEmployees();
    } catch (error) {
      console.error("Error approving rejoin request:", error);
      toast.error(error.response?.data?.error || "Failed to approve rejoin request.");
    }
  };

  const handleRejectRejoin = async (id, name) => {
    if (window.confirm(`Are you sure you want to reject the rejoin request for ${name}?`)) {
      try {
        const res = await axios.post(`/employee/rejoin/reject/${id}`);
        toast.success(res.data.message || `Rejoin request for ${name} rejected.`);
        fetchEmployees();
      } catch (error) {
        console.error("Error rejecting rejoin request:", error);
        toast.error(error.response?.data?.error || "Failed to reject rejoin request.");
      }
    }
  };

  const canCreateEmployee = canCreate("employee");
  const canViewActivation = canView("employee_activation");
  const isLimitReached = employeeLimitInfo?.limitReached === true;

  usePageHeader(
    {
      actions: (
        <div className="flex flex-wrap items-center gap-2">
          {canCreateEmployee && (
            <>
              <button
                type="button"
                onClick={handleCreateEmployee}
                disabled={isLimitReached}
                title={
                  isLimitReached
                    ? `Employee limit of ${employeeLimitInfo.limit} reached. Contact Softvision IT Group (Pvt) Ltd - 011 2670833.`
                    : "Create new employee"
                }
                className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium shadow-sm transition-all active:scale-[0.98] ${
                  isLimitReached
                    ? "bg-slate-400 text-white cursor-not-allowed opacity-70"
                    : "bg-slate-900 hover:bg-slate-800 text-white"
                }`}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">Create Employee</span>
              </button>

              <button
                type="button"
                onClick={handleImportCSV}
                disabled={isLimitReached}
                className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium shadow-sm transition-all active:scale-[0.98] ${
                  isLimitReached
                    ? "bg-slate-400 text-white cursor-not-allowed opacity-70"
                    : "bg-slate-900 hover:bg-slate-800 text-white"
                }`}
              >
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">Import CSV</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm transition-all active:scale-[0.98]"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">Export CSV</span>
          </button>

          {canViewActivation && (
            <button
              type="button"
              onClick={handleDeactiveEmployee}
              className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium shadow-sm transition-all active:scale-[0.98] ${
                showInactive
                  ? "bg-blue-600 hover:bg-blue-700 text-white"
                  : "bg-slate-900 hover:bg-slate-800 text-white"
              }`}
            >
              <UserMinus className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">
                {showInactive ? "Back to Active List" : "Deactivated Employees"}
              </span>
            </button>
          )}
        </div>
      ),
    },
    [canCreateEmployee, canViewActivation, isLimitReached, showInactive, employeeLimitInfo?.limit]
  );

  return (
    <>
      <div className="space-y-3">
        <Card>
          <CardContent className="space-y-4 pt-5">
            <div className="flex flex-col flex-wrap justify-between w-full gap-3 sm:flex-row sm:items-center">
              {/* Entries/Search Controls: Stacked on mobile, inline on larger screens */}
              <div className="flex flex-col w-full gap-3 sm:flex-row sm:items-center sm:justify-between">
                {/* Entries Per Page Select */}
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">Show:</span>
                  <Select
                    value={entriesPerPage}
                    onValueChange={handleEntriesPerPageChange}
                  >
                    <SelectTrigger className="w-20">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1</SelectItem>
                      <SelectItem value="16">16</SelectItem>
                      <SelectItem value="25">25</SelectItem>
                      <SelectItem value="32">32</SelectItem>
                    </SelectContent>
                  </Select>
                  <span className="text-sm text-muted-foreground">entries</span>
                </div>

                {/* Right: Search + View Toggle grouped cleanly */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
                  {/* Search Input */}
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute w-4 h-4 transform -translate-y-1/2 left-3 top-1/2 text-blue-500" />
                    <Input
                      placeholder="Search employees..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-9"
                    />
                  </div>

                  {/* View Mode Toggle */}
                  <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200/80 self-start sm:self-auto shrink-0">
                    <button
                      type="button"
                      className={`inline-flex items-center justify-center h-7 w-8 rounded-md transition-all ${
                        viewMode === "card"
                          ? "bg-blue-600 text-white shadow-sm"
                          : "text-slate-500 hover:text-slate-900 hover:bg-white/70"
                      }`}
                      onClick={() => setViewMode("card")}
                      title="Card View"
                    >
                      <LayoutGrid className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      className={`inline-flex items-center justify-center h-7 w-8 rounded-md transition-all ${
                        viewMode === "table"
                          ? "bg-blue-600 text-white shadow-sm"
                          : "text-slate-500 hover:text-slate-900 hover:bg-white/70"
                      }`}
                      onClick={() => setViewMode("table")}
                      title="Table View"
                    >
                      <List className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Employee Limit Warning Banner */}
            {employeeLimitInfo?.limitReached && (
              <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl">
                <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-amber-800">
                    Employee limit reached ({employeeLimitInfo.current}/{employeeLimitInfo.limit})
                  </p>
                  <p className="text-xs text-amber-700 mt-0.5">
                       To increase your employee limit, please contact
                    <span className="font-bold"> Softvision IT Group (Pvt) Ltd</span> contact us :
                    <span className="font-bold"> 011 2670833</span>.
                  </p>
                </div>
                {employeeLimitInfo.limitSet && (
                  <span className="shrink-0 text-[10px] font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 border border-amber-200">
                    {employeeLimitInfo.current} / {employeeLimitInfo.limit}
                  </span>
                )}
              </div>
            )}
            {/* Employee Views */}
            {viewMode === "table" ? (
              <div className="overflow-x-auto rounded-md border border-border/50">
                <table className="w-full text-sm text-left whitespace-nowrap">
                  <thead className="bg-muted/70 text-muted-foreground uppercase text-xs">
                    <tr>
                      <th className="px-4 py-3 font-medium">Employee</th>
                      <th className="px-4 py-3 font-medium">ID </th>
                      <th className="px-4 py-3 font-medium">Salary Type</th>
                      <th className="px-4 py-3 font-medium">Department & Position</th>
                      <th className="px-4 py-3 font-medium">Contact</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-300">
                    {currentEmployees.length > 0 ? (
                      currentEmployees.map((employee) => (
                        <tr key={employee.id} className={`border-t last:border-0 hover:bg-muted/10 transition-colors ${employee.status === "inactive" ? "bg-slate-50/50 opacity-70" : ""}`}>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <Avatar className="h-10 w-10 border border-border/50 shadow-sm">
                                <AvatarImage src={employee.imageUrl || "/api/placeholder/128/128"} alt={employee.name} className="object-cover" />
                                <AvatarFallback className="bg-primary/10 text-primary font-semibold text-xs">{getInitials(employee.name)}</AvatarFallback>
                              </Avatar>
                              <div>
                                <div className="font-semibold text-foreground">{employee.name}</div>
                                <div className="flex items-center gap-0.5 mt-0.5">
                                  {[1, 2, 3, 4, 5].map((star) => (
                                    <Star
                                      key={star}
                                      className={`w-3 h-3 ${(employee.rating || 3) >= star
                                        ? "fill-amber-400 text-amber-400"
                                        : "text-slate-200"
                                        }`}
                                    />
                                  ))}
                                </div>
                                <div className="text-[10px] text-muted-foreground mt-1 flex flex-col gap-0.5">
                                  <span>Joined: {employee.joinDate ? new Date(employee.joinDate).toLocaleDateString() : "-"}</span>
                                  {employee.earlierJoinedDate && (
                                    <span className="text-purple-600 font-bold">
                                      Prev Join: {formatCompanyDate(employee.earlierJoinedDate)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium">{employee.employeeId}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium">
                              {employee.salary_type && (
                                <span className={`text-[13px] mt-1 px-1.5 py-0.5 rounded-sm font-medium inline-block ${employee.salary_type === 'Monthly' ? 'bg-green-100 text-green-700' :
                                  employee.salary_type === 'Daily' ? 'bg-amber-100 text-amber-700' :
                                    employee.salary_type === 'Shift' ? 'bg-purple-100 text-purple-700' :
                                      employee.salary_type === 'Hybrid' ? 'bg-pink-100 text-pink-700' :
                                        'bg-gray-100 text-gray-700'
                                  }`}>
                                  {employee.salary_type}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-foreground">{employee.department}</div>
                            <div className="text-xs text-muted-foreground">{employee.position}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-xs text-foreground">{employee.phone}</div>
                            <div className="text-xs text-muted-foreground">{employee.email}</div>
                          </td>
                          <td className="px-4 py-3">
                            {employee.status === "inactive" ? (
                              <span className="bg-red-100 text-red-700 px-2 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase border border-red-200">Deactivated</span>
                            ) : employee.status === "pending_rejoin" ? (
                              <span className="bg-amber-100 text-amber-700 px-2 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase border border-amber-200">Pending Rejoin</span>
                            ) : (
                              <span className="bg-green-100 text-green-700 px-2 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase border border-green-200">Active</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex justify-end gap-2">
                              {canView('employee') && (
                                <>
                                  <Button size="icon" variant="ghost" onClick={() => navigate(`/employee/360/${employee.id}`)} className="h-8 w-8 text-indigo-600 hover:bg-indigo-50" title="Open 360° Profile">
                                    <Compass className="w-4 h-4" />
                                  </Button>
                                  <Button size="icon" variant="ghost" onClick={() => handleViewEmployee(employee.id)} className="h-8 w-8 text-blue-600 hover:bg-blue-50" title="Quick View">
                                    <Eye className="w-4 h-4" />
                                  </Button>
                                </>
                              )}
                              {canEdit('employee') && (
                                <Button size="icon" variant="ghost" onClick={() => handleEditEmployee(employee.id)} className="h-8 w-8 text-yellow-600 hover:bg-yellow-50" title="Edit">
                                  <Edit className="w-4 h-4" />
                                </Button>
                              )}
                              {canDelete('employee') && (
                                <Button size="icon" variant="ghost" onClick={() => handleDeleteEmployee(employee.id)} className="h-8 w-8 text-red-600 hover:bg-red-50" title="Delete">
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              )}
                              {employee.status === "inactive" && canEdit('employee_activation') && (
                                <Button size="icon" variant="ghost" onClick={() => setEditDeactivationDateEmployee(employee)} className="h-8 w-8 text-amber-600 hover:bg-amber-50" title="Edit Deactivation Date">
                                  <CalendarDays className="w-4 h-4" />
                                </Button>
                              )}
                              {employee.status === "pending_rejoin" ? (
                                (isAdmin || canEdit('employee_activation')) ? (
                                  <div className="flex items-center gap-1">
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      onClick={() => handleApproveRejoin(employee.id, employee.name)}
                                      className="h-8 w-8 text-emerald-600 hover:bg-emerald-50"
                                      title="Approve Rejoin"
                                    >
                                      <UserCheck className="w-4 h-4" />
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      onClick={() => handleRejectRejoin(employee.id, employee.name)}
                                      className="h-8 w-8 text-red-600 hover:bg-red-50"
                                      title="Reject Rejoin"
                                    >
                                      <X className="w-4 h-4" />
                                    </Button>
                                  </div>
                                ) : (
                                  <span className="text-xs text-amber-500 font-semibold px-2">Pending Approval</span>
                                )
                              ) : employee.status === "inactive" ? (
                                canEdit('employee_activation') && (
                                  <Button size="icon" variant="ghost" onClick={() => setRejoinEmployee(employee)} className="h-8 w-8 text-emerald-600 hover:bg-emerald-50" title="Rejoin Employee">
                                    <UserCheck className="w-4 h-4" />
                                  </Button>
                                )
                              ) : (

                                canEdit('employee_activation') && (
                                  <Button size="icon" variant="ghost" onClick={() => setDeactivateEmployee(employee)} className="h-8 w-8 text-orange-600 hover:bg-orange-50" title="Deactivate">
                                    <UserMinus className="w-4 h-4" />
                                  </Button>
                                )

                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="6" className="px-4 py-12 text-center">
                          <div className="text-muted-foreground flex flex-col items-center justify-center">
                            <Search className="w-8 h-8 mb-2 opacity-50" />
                            <p>No employees match your search criteria.</p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <motion.div
                  className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.3 }}
                >
                  {currentEmployees.length > 0 ? (
                    currentEmployees.map((employee, index) => (
                      <motion.div
                        key={employee.id}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25, delay: Math.min(index * 0.03, 0.4) }}
                        whileHover={{ y: -4 }}
                        className="group"
                      >
                        <Card
                          className={`relative overflow-hidden h-full border border-slate-100 bg-white transition-all duration-300 shadow-sm hover:shadow-md flex flex-col justify-between p-3.5 ${employee.status === "inactive" ? "opacity-75 grayscale-[0.2]" : ""
                            }`}
                        >
                          {/* Accent status border */}
                          <div className={`absolute top-0 left-0 right-0 h-1 ${employee.status === "inactive"
                            ? "bg-slate-300"
                            : employee.salary_type === "Monthly"
                              ? "bg-blue-500"
                              : employee.salary_type === "Daily"
                                ? "bg-amber-500"
                                : employee.salary_type === "Shift"
                                  ? "bg-purple-500"
                                  : "bg-emerald-500"
                            }`} />

                          <div className="flex flex-col gap-3 pt-1">
                            {/* Avatar & Key Info Section */}
                            <div className="flex items-center gap-3">
                              <Avatar className="h-12 w-12 rounded-full border border-slate-100 shadow-sm shrink-0">
                                <AvatarImage
                                  src={employee.imageUrl || "/api/placeholder/128/128"}
                                  alt={employee.name}
                                  className="object-cover"
                                  onError={(e) => {
                                    e.target.src = "/api/placeholder/128/128";
                                  }}
                                />
                                <AvatarFallback className="bg-blue-50 text-blue-600 font-bold text-sm">
                                  {getInitials(employee.name)}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0 flex-1">
                                <h3 className="text-xs font-bold text-slate-800 leading-tight group-hover:text-blue-600 transition-colors break-words whitespace-normal" title={employee.name}>
                                  {employee.name}
                                </h3>
                                <div className="flex items-center gap-0.5 mt-0.5">
                                  {[1, 2, 3, 4, 5].map((star) => (
                                    <Star
                                      key={star}
                                      className={`w-3 h-3 ${(employee.rating || 3) >= star
                                        ? "fill-amber-400 text-amber-400"
                                        : "text-slate-200"
                                        }`}
                                    />
                                  ))}
                                </div>
                                <p className="text-[10px] text-slate-500 font-medium truncate mt-1" title={employee.position}>
                                  {employee.position}
                                </p>
                                <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider truncate" title={employee.department}>
                                  {employee.department || "No Dept"}
                                </p>
                              </div>
                            </div>

                            {/* Info Rows */}
                            <div className="space-y-1 text-[11px] text-slate-500 pt-2 border-t border-slate-50">
                              <div className="flex items-center gap-1.5 truncate hover:text-slate-700 transition-colors" title={employee.email}>
                                <Mail className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                                <span className="truncate">{employee.email || "-"}</span>
                              </div>

                              <div className="flex items-center gap-1.5 hover:text-slate-700 transition-colors">
                                <Phone className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                                <span className="truncate">{employee.phone || "-"}</span>
                              </div>
                            </div>

                            {/* ID & Salary Badges */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              <span className="text-xs font-bold text-slate-500 bg-slate-50 border border-slate-100 rounded px-1.5 py-0.5">
                                ID: {employee.employeeId}
                              </span>
                              {employee.salary_type && (
                                <span
                                  className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider border ${employee.salary_type === "Monthly"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                                    : employee.salary_type === "Daily"
                                      ? "bg-amber-50 text-amber-700 border-amber-100"
                                      : employee.salary_type === "Shift"
                                        ? "bg-purple-50 text-purple-700 border-purple-100"
                                        : employee.salary_type === "Hybrid"
                                          ? "bg-pink-50 text-pink-700 border-pink-100"
                                          : "bg-slate-50 text-slate-700 border-slate-100"
                                    }`}
                                >
                                  {employee.salary_type}
                                </span>
                              )}
                              {Number(employee.epf_active) === 1 && employee.epfNo && (
                                <span className="text-[11px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider border bg-blue-50 text-blue-700 border-blue-100">
                                  EPF No: {employee.epfNo}
                                </span>
                              )}

                              {Number(employee.epf_active) === 0 && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider border bg-red-50 text-red-700 border-red-100">
                                  nonepf
                                </span>
                              )}
                              {employee.earlierJoinedDate && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider border bg-purple-50 text-purple-700 border-purple-100" title={`Earlier Joined Date: ${formatCompanyDate(employee.earlierJoinedDate)}`}>
                                  Prev Join: {formatCompanyDate(employee.earlierJoinedDate)}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Action Footer */}
                          <div className="border-t border-slate-50 mt-3 pt-2.5 flex justify-end items-center">
                            <div className="flex gap-0.5">
                              {canView('employee') && (
                                <>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    onClick={() => navigate(`/employee/360/${employee.id}`)}
                                    className="h-7 w-7 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-full transition-all duration-150"
                                    title="Open 360° Profile"
                                  >
                                    <Compass className="w-3.5 h-3.5" />
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    onClick={() => handleViewEmployee(employee.id)}
                                    className="h-7 w-7 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-full transition-all duration-150"
                                    title="View Profile"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </Button>
                                </>
                              )}
                              {canEdit('employee') && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => handleEditEmployee(employee.id)}
                                  className="h-7 w-7 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-full transition-all duration-150"
                                  title="Edit"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </Button>
                              )}
                              {canDelete('employee') && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => handleDeleteEmployee(employee.id)}
                                  className="h-7 w-7 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-all duration-150"
                                  title="Delete"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              )}
                              {employee.status === "inactive" && canEdit('employee_activation') && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => setEditDeactivationDateEmployee(employee)}
                                  className="h-7 w-7 text-amber-600 hover:bg-amber-50 rounded-full transition-all duration-150"
                                  title="Edit Deactivation Date"
                                >
                                  <CalendarDays className="w-3.5 h-3.5" />
                                </Button>
                              )}
                              {employee.status === "pending_rejoin" ? (
                                (isAdmin || canEdit('employee_activation')) ? (
                                  <div className="flex gap-0.5">
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      onClick={() => handleApproveRejoin(employee.id, employee.name)}
                                      className="h-7 w-7 text-emerald-600 hover:bg-emerald-50 rounded-full transition-all duration-150"
                                      title="Approve Rejoin"
                                    >
                                      <UserCheck className="w-3.5 h-3.5" />
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      onClick={() => handleRejectRejoin(employee.id, employee.name)}
                                      className="h-7 w-7 text-red-600 hover:bg-red-50 rounded-full transition-all duration-150"
                                      title="Reject Rejoin"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </Button>
                                  </div>
                                ) : (
                                  <span className="text-[10px] text-amber-500 font-semibold px-1">Pending Approval</span>
                                )
                              ) : employee.status === "inactive" ? (
                                canEdit('employee_activation') && (
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    onClick={() => setRejoinEmployee(employee)}
                                    className="h-7 w-7 text-emerald-600 hover:bg-emerald-50 rounded-full transition-all duration-150"
                                    title="Rejoin Employee"
                                  >
                                    <UserCheck className="w-3.5 h-3.5" />
                                  </Button>
                                )
                              ) : (
                                canEdit('employee_activation') && (
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    onClick={() => setDeactivateEmployee(employee)}
                                    className="h-7 w-7 text-slate-400 hover:text-orange-600 hover:bg-orange-50 rounded-full transition-all duration-150"
                                    title="Deactivate"
                                  >
                                    <UserMinus className="w-3.5 h-3.5" />
                                  </Button>
                                )

                              )}
                            </div>
                          </div>
                        </Card>
                      </motion.div>
                    ))
                  ) : (
                    <div className="py-16 text-center col-span-full">
                      <div className="text-muted-foreground">
                        <Search className="w-12 h-12 mx-auto mb-4 opacity-50" />
                        <h3 className="mb-2 text-lg font-medium">
                          No employees found
                        </h3>
                        <p className="text-sm">
                          No employees match your search criteria.
                        </p>
                      </div>
                    </div>
                  )}
                </motion.div>
              </div>
            )}


            {/* Pagination Controls */}
            {filteredEmployees.length > 0 && (
              <div className="flex flex-col justify-between gap-4 text-sm sm:flex-row sm:items-center text-muted-foreground">
                <div>
                  Showing {startIndex + 1} to{" "}
                  {Math.min(endIndex, filteredEmployees.length)} of{" "}
                  {filteredEmployees.length} entries
                </div>
                {totalPages > 1 && (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setCurrentPage(Math.max(1, currentPage - 1))
                      }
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
                      onClick={() =>
                        setCurrentPage(Math.min(totalPages, currentPage + 1))
                      }
                      disabled={currentPage === totalPages}
                    >
                      Next
                    </Button>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ToastContainer position="top-right" autoClose={1500} />

      {showCreateForm && (
        <CreateEmployeeForm
          onClose={() => {
            setShowCreateForm(false);
            setEditEmployeeId(null);
          }}
          onEmployeeCreated={handleEmployeeCreated}
          editEmployeeId={editEmployeeId}
        />
      )}

      {viewEmployeeId && (
        <ViewEmployee
          employeeId={viewEmployeeId}
          onClose={() => setViewEmployeeId(null)}
        />
      )}

      {showImportModal && (
        <ExcelImportEmployee
          onClose={() => setShowImportModal(false)}
          onSuccess={() => {
            fetchEmployees();
            fetchEmployeeLimit();
            setShowImportModal(false);
          }}
        />
      )}
      {deactivateEmployee && (
        <DeactivateModal
          employee={deactivateEmployee}
          onClose={() => setDeactivateEmployee(null)}
          onConfirm={handleConfirmDeactivate}
        />
      )}
      {editDeactivationDateEmployee && (
        <DeactivateModal
          employee={editDeactivationDateEmployee}
          mode="edit-date"
          onClose={() => setEditDeactivationDateEmployee(null)}
          onConfirm={handleUpdateDeactivationDate}
        />
      )}
      {rejoinEmployee && (
        <RejoinModal
          employee={rejoinEmployee}
          onClose={() => setRejoinEmployee(null)}
          onConfirm={handleConfirmRejoin}
        />
      )}
    </>
  );
};

export default Employee;
