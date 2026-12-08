import { useState, useEffect, useMemo } from "react";
import { usePageHeader } from "components/AppPageHeader";
import * as XLSX from "xlsx";
import { motion } from "framer-motion";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "components/ui/Tabs";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "components/ui/Card";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import { Badge } from "components/ui/Badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/Select";
import usePermissions from "hooks/usePermissions";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/Table";
import { Eye, Check, X, Search, Edit2, Trash2, Plus, Download, Calendar, RotateCcw } from "lucide-react";
import { toast } from "react-toastify";
import axios from "api/axios";
import EmployeeSelect from "components/EmployeeSelect";
import ManualEntryExcelImport from "components/ManualEntryExcelImport";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "components/ui/Dialog";
import { useDebounce } from "use-debounce";
import { confirmAlert } from "react-confirm-alert";
import "react-confirm-alert/src/react-confirm-alert.css";

const formatNumber = (value, decimals = 2) => {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(decimals) : (0).toFixed(decimals);
};

const StatusBadge = ({ status }) => {
  const map = {
    approved: { variant: "default", className: "bg-emerald-100 text-emerald-800" },
    rejected: { variant: "destructive", className: "bg-red-100 text-red-800" },
    mixed: { variant: "secondary", className: "bg-purple-100 text-purple-800" },
    pending: { variant: "outline", className: "bg-orange-100 text-orange-800" },
  };
  const picked = map[status] || map.pending;
  return (
    <Badge variant={picked.variant} className={picked.className}>
      {status || "pending"}
    </Badge>
  );
};

const calculateTotals = (attendanceLog = []) =>
  attendanceLog.reduce(
    (acc, log) => {
      const hours = Number(log.otHours) || 0;
      const rate = Number(log.rate) || 0;
      acc.totalHours += hours;
      acc.totalAmount += hours * rate;
      if (log.isHoliday) acc.holidayHours += hours;
      return acc;
    },
    { totalHours: 0, totalAmount: 0, holidayHours: 0 }
  );

function Overtime() {
  const { canCreate, canEdit, canDelete, canApprove, canReject } = usePermissions();
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm] = useDebounce(searchTerm, 300);
  const [selectedDepartment, setSelectedDepartment] = useState("all");
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [activeView, setActiveView] = useState("overview");
  const [employees, setEmployees] = useState([]);
  const [employeeDetails, setEmployeeDetails] = useState(null);
  const [otTypes, setOtTypes] = useState([]);
  const [departments, setDepartments] = useState([]);
  // Set default to current month and year
  const currentMonth = (new Date().getMonth() + 1).toString();
  const currentYear = new Date().getFullYear().toString();
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [entriesPerPage, setEntriesPerPage] = useState("10");
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [editOtHours, setEditOtHours] = useState("");
  const [otDetailsModalOpen, setOtDetailsModalOpen] = useState(false);
  const [otDetails, setOtDetails] = useState([]);
  const [otDetailsLoading, setOtDetailsLoading] = useState(false);
  const [selectedOtType, setSelectedOtType] = useState("");
  const [viewingRecord, setViewingRecord] = useState(null);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [salaryPeriod, setSalaryPeriod] = useState(null);
  const [manualEntries, setManualEntries] = useState([]);
  const [manualEmployees, setManualEmployees] = useState([]);
  const [manualDialogOpen, setManualDialogOpen] = useState(false);
  const [manualForm, setManualForm] = useState({ employeeId: "", date: "", value: "" });

  // --- Detail Tab Filters ---
  const [detailSearchTerm, setDetailSearchTerm] = useState("");
  const [detailDateFrom, setDetailDateFrom] = useState("");
  const [detailDateTo, setDetailDateTo] = useState("");
  const [detailOtType, setDetailOtType] = useState("all");
  const [detailDayType, setDetailDayType] = useState("all");

  // Fetch salary period for selected month/year
  useEffect(() => {
    const fetchSalaryPeriod = async () => {
      try {
        const res = await axios.get(`/company/salary-period/${selectedMonth}/${selectedYear}`);
        const periodData = res.data.data;
        setSalaryPeriod(periodData);
      } catch (err) {
        console.error("Failed to fetch salary period:", err);
      }
    };
    fetchSalaryPeriod();
  }, [selectedMonth, selectedYear]);

  // ---- Generate years for dropdown (e.g., last 10 years from current year) ----
  const years = Array.from({ length: 10 }, (_, i) => currentYear - i);

  // ---- Months for dropdown ----
  const months = [
    { value: "1", label: "January" },
    { value: "2", label: "February" },
    { value: "3", label: "March" },
    { value: "4", label: "April" },
    { value: "5", label: "May" },
    { value: "6", label: "June" },
    { value: "7", label: "July" },
    { value: "8", label: "August" },
    { value: "9", label: "September" },
    { value: "10", label: "October" },
    { value: "11", label: "November" },
    { value: "12", label: "December" },
  ];

  const filteredDetailLog = useMemo(() => {
    if (!employeeDetails?.attendanceLog) return [];
    return employeeDetails.attendanceLog.filter((log) => {
      const matchSearch = detailSearchTerm === "" ||
        log.date.includes(detailSearchTerm) ||
        (log.type || "").toLowerCase().includes(detailSearchTerm.toLowerCase()) ||
        (log.dayType || "").toLowerCase().includes(detailSearchTerm.toLowerCase());

      const matchDateFrom = detailDateFrom === "" || log.date >= detailDateFrom;
      const matchDateTo = detailDateTo === "" || log.date <= detailDateTo;
      const matchOtType = detailOtType === "all" || log.type === detailOtType;
      const matchDayType = detailDayType === "all" || log.dayType === detailDayType;

      return matchSearch && matchDateFrom && matchDateTo && matchOtType && matchDayType;
    });
  }, [employeeDetails, detailSearchTerm, detailDateFrom, detailDateTo, detailOtType, detailDayType]);

  const totals = useMemo(() => calculateTotals(filteredDetailLog), [filteredDetailLog]);

  const filteredEmployees = useMemo(() => {
    return employees.filter(
      (emp) =>
        (emp.name || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) &&
        (selectedDepartment === "all" || emp.department === selectedDepartment)
    );
  }, [employees, debouncedSearchTerm, selectedDepartment]);

  const entries = parseInt(entriesPerPage, 10);
  const totalPages = Math.ceil(filteredEmployees.length / entries) || 1;
  const start = (currentPage - 1) * entries;
  const pagedEmployees = filteredEmployees.slice(start, start + entries);

  // Reset page on search, entriesPerPage, month, or year change
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchTerm, entriesPerPage, selectedMonth, selectedYear]);

  useEffect(() => {
    const fetchDepartments = async () => {
      try {
        const token = localStorage.getItem("authToken");
        if (!token) {
          toast.error("No authentication token. Please log in.");
          window.location.href = "/login";
          return;
        }
        const res = await axios.get("/departments", {
          headers: { Authorization: `Bearer ${token}` },
        });
        setDepartments(res.data || []);
      } catch (error) {
        console.error("Fetch Departments Error:", error.message);
        toast.error("Failed to fetch departments");
      }
    };

    fetchDepartments();
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const token = localStorage.getItem("authToken");
        if (!token) {
          toast.error("No authentication token. Please log in.");
          window.location.href = "/login";
          return;
        }

        const params = { month: selectedMonth, year: selectedYear };
        if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
          params.dateFrom = salaryPeriod.period_start;
          params.dateTo = salaryPeriod.period_end;
        }

        const [overviewRes, reportsRes] = await Promise.all([
          axios.get("/overtime/overview", {
            params,
            headers: { Authorization: `Bearer ${token}` },
          }),
          axios.get("/overtime/reports", {
            params,
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

        setEmployees(overviewRes.data || []);
        setOtTypes(reportsRes.data || []);
      } catch (error) {
        console.error("Fetch Data Error:", error.message);
        if (error.response?.status === 403 && error.response?.data?.error) {
          toast.error(error.response.data.error);
        } else {
          toast.error("Failed to fetch overtime data");
        }
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [selectedMonth, selectedYear, salaryPeriod]);

  const handleInitializeMonthly = async () => {
    setInitializing(true);
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        toast.error("No authentication token. Please log in.");
        window.location.href = "/login";
        return;
      }
      const payload = { month: selectedMonth, year: selectedYear };
      if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        payload.dateFrom = salaryPeriod.period_start;
        payload.dateTo = salaryPeriod.period_end;
      }

      await axios.post(
        "/overtime/initialize-monthly",
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success("Overtime records initialized/updated from attendance");

      const fetchParams = { month: selectedMonth, year: selectedYear };
      if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        fetchParams.dateFrom = salaryPeriod.period_start;
        fetchParams.dateTo = salaryPeriod.period_end;
      }

      const res = await axios.get("/overtime/overview", {
        params: fetchParams,
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployees(res.data || []);
    } catch (error) {
      console.error("Initialize Monthly Error:", error.message);
      if (error.response?.status === 403 && error.response?.data?.error) {
        toast.error(error.response.data.error);
      } else {
        toast.error(error.response?.data?.error || "Failed to initialize overtime records");
      }
    } finally {
      setInitializing(false);
    }
  };

  const handleViewDetails = async (employee) => {
    // Allow re-fetch even for the same employee (period may have changed)
    setSelectedEmployee(employee);
    setActiveView("details");
    setLoading(true);
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        toast.error("No authentication token. Please log in.");
        window.location.href = "/login";
        return;
      }
      const params = { month: selectedMonth, year: selectedYear };
      if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        params.dateFrom = salaryPeriod.period_start;
        params.dateTo = salaryPeriod.period_end;
      }

      const res = await axios.get(`/overtime/employee/${employee.id}`, {
        params,
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployeeDetails(res.data || null);
    } catch (error) {
      console.error("Fetch Employee Details Error:", error.message);
      if (error.response?.status === 403 && error.response?.data?.error) {
        toast.error(error.response.data.error);
      } else {
        toast.error("Failed to fetch employee details");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (employeeId) => {
    if (!canApprove("overtime")) {
      toast.error("You do not have permission to approve overtime");
      return;
    }
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        toast.error("No authentication token. Please log in.");
        window.location.href = "/login";
        return;
      }
      console.log(`Approving for employee ${employeeId}, month: ${selectedMonth}, year: ${selectedYear}`);
      const payload = { month: selectedMonth, year: selectedYear };
      if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        payload.dateFrom = salaryPeriod.period_start;
        payload.dateTo = salaryPeriod.period_end;
      }

      await axios.post(
        `/overtime/approve/${employeeId}`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success("Overtime approved successfully");

      const fetchParams = { month: selectedMonth, year: selectedYear };
      if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        fetchParams.dateFrom = salaryPeriod.period_start;
        fetchParams.dateTo = salaryPeriod.period_end;
      }

      const res = await axios.get("/overtime/overview", {
        params: fetchParams,
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployees(res.data || []);
      if (employeeDetails?.id === employeeId) await handleViewDetails(employeeDetails);
    } catch (error) {
      console.error("Approve Overtime Error:", error.response?.status, error.message);
      toast.error(error.response?.data?.message || error.response?.data?.error || "Failed to approve overtime");
    }
  };

  const handleReject = async (employeeId) => {
    if (!canReject("overtime")) {
      toast.error("You do not have permission to reject overtime");
      return;
    }
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        toast.error("No authentication token. Please log in.");
        window.location.href = "/login";
        return;
      }
      console.log(`Rejecting for employee ${employeeId}, month: ${selectedMonth}, year: ${selectedYear}`);
      const payload = { month: selectedMonth, year: selectedYear };
      if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        payload.dateFrom = salaryPeriod.period_start;
        payload.dateTo = salaryPeriod.period_end;
      }

      await axios.post(
        `/overtime/reject/${employeeId}`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.error("Overtime request rejected");

      const fetchParams = { month: selectedMonth, year: selectedYear };
      if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        fetchParams.dateFrom = salaryPeriod.period_start;
        fetchParams.dateTo = salaryPeriod.period_end;
      }

      const res = await axios.get("/overtime/overview", {
        params: fetchParams,
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployees(res.data || []);
      if (employeeDetails?.id === employeeId) await handleViewDetails(employeeDetails);
    } catch (error) {
      console.error("Reject Overtime Error:", error.response?.status, error.message);
      toast.error(error.response?.data?.message || error.response?.data?.error || "Failed to reject overtime");
    }
  };

  const handleReverseApproval = async (employeeId, record = null) => {
    if (!canApprove("overtime")) {
      toast.error("You do not have permission to reverse overtime approval");
      return;
    }

    const scope = record ? `the overtime entry for ${record.date}` : "all approved overtime entries in this period";
    if (!window.confirm(`Reverse approval for ${scope}? The records will return to pending.`)) return;

    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        toast.error("No authentication token. Please log in.");
        window.location.href = "/login";
        return;
      }

      const payload = record
        ? { date: record.date, shiftId: record.shift_id }
        : { month: selectedMonth, year: selectedYear };
      if (!record && salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        payload.dateFrom = salaryPeriod.period_start;
        payload.dateTo = salaryPeriod.period_end;
      }

      await axios.post(`/overtime/reverse-approval/${employeeId}`, payload, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Overtime approval reversed; the record is pending again");

      const fetchParams = { month: selectedMonth, year: selectedYear };
      if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        fetchParams.dateFrom = salaryPeriod.period_start;
        fetchParams.dateTo = salaryPeriod.period_end;
      }
      const res = await axios.get("/overtime/overview", {
        params: fetchParams,
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployees(res.data || []);
      if (employeeDetails?.id === employeeId) await handleViewDetails(employeeDetails);
    } catch (error) {
      console.error("Reverse Overtime Approval Error:", error.response?.status, error.message);
      toast.error(error.response?.data?.message || error.response?.data?.error || "Failed to reverse overtime approval");
    }
  };

  const handleEditRecord = (record) => {
    setEditingRecord(record);
    setEditOtHours(record.otHours.toString());
    setEditModalOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editingRecord || !editOtHours || isNaN(editOtHours) || Number(editOtHours) < 0) {
      toast.error("Invalid overtime hours");
      return;
    }

    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        toast.error("No authentication token. Please log in.");
        window.location.href = "/login";
        return;
      }
      await axios.put(
        `/overtime/update/${employeeDetails.id}`,
        { date: editingRecord.date, otHours: Number(editOtHours) },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success("Overtime record updated successfully");
      setEditModalOpen(false);
      await handleViewDetails(employeeDetails);
    } catch (error) {
      console.error("Update Overtime Record Error:", error.message);
      if (error.response?.status === 403 && error.response?.data?.error) {
        toast.error(error.response.data.error);
      } else {
        toast.error(error.response?.data?.error || "Failed to update overtime record");
      }
    }
  };

  const handleDeleteRecord = (id) => {
    const ToastConfirm = ({ closeToast }) => (
      <div className="flex flex-col gap-2">
        <p>Are you sure you want to delete this overtime record?</p>
        <div className="flex justify-end gap-2">
          <button
            className="px-3 py-1 bg-gray-200 rounded"
            onClick={closeToast}
          >
            Cancel
          </button>
          <button
            className="px-3 py-1 bg-red-600 text-white rounded"
            onClick={async () => {
              try {
                const token = localStorage.getItem("authToken");
                await axios.delete(`/overtime/${id}`, {
                  headers: { Authorization: `Bearer ${token}` },
                });
                toast.success("Overtime record deleted");
                await handleViewDetails(employeeDetails);
              } catch (err) {
                if (err.response?.status === 403 && err.response?.data?.error) {
                  toast.error(err.response.data.error);
                } else {
                  toast.error("Failed to delete overtime record");
                }
              }
              closeToast();
            }}
          >
            Delete
          </button>
        </div>
      </div>
    );

    toast.info(<ToastConfirm />, {
      position: "top-center",
      autoClose: false,
      closeOnClick: false,
      closeButton: false,
      className: "bg-white border border-red-400 rounded-lg p-4 shadow",
    });
  };

  const handleViewRecord = (record) => {
    setViewingRecord(record);
    setViewModalOpen(true);
  };

  const handleViewOtTypeDetails = async (type) => {
    setSelectedOtType(type);
    setOtDetailsLoading(true);
    setOtDetailsModalOpen(true);
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        toast.error("No authentication token. Please log in.");
        window.location.href = "/login";
        return;
      }
      const params = { month: selectedMonth, year: selectedYear, type };
      if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        params.dateFrom = salaryPeriod.period_start;
        params.dateTo = salaryPeriod.period_end;
      }

      const res = await axios.get("/overtime/reports/details", {
        params,
        headers: { Authorization: `Bearer ${token}` },
      });
      setOtDetails(res.data || []);
    } catch (error) {
      console.error(`Fetch OT Type Details Error (${type}):`, error.message);
      if (error.response?.status === 403 && error.response?.data?.error) {
        toast.error(error.response.data.error);
      } else {
        toast.error(`Failed to fetch details for ${type} overtime`);
      }
    } finally {
      setOtDetailsLoading(false);
    }
  };

  const fetchManualEntries = async () => {
    try { const res = await axios.get("/overtime/manual", { params: { month: selectedMonth, year: selectedYear } }); setManualEntries(res.data || []); }
    catch { toast.error("Failed to load manual overtime entries"); }
  };
  useEffect(() => { axios.get("/overtime/employees").then((res) => setManualEmployees(res.data || [])); }, []);
  useEffect(() => { if (selectedMonth && selectedYear) fetchManualEntries(); }, [selectedMonth, selectedYear]);
  const saveManualEntry = async () => {
    if (!manualForm.employeeId || !manualForm.date || !Number(manualForm.value)) return toast.error("Select employee, date, and overtime hours");
    try { await axios.post("/overtime/manual", { employeeId: manualForm.employeeId, date: manualForm.date, otHours: Number(manualForm.value) }); toast.success("Manual overtime entry added and approved"); setManualDialogOpen(false); fetchManualEntries(); }
    catch (error) { toast.error(error.response?.data?.error || "Failed to add manual overtime entry"); }
  };
  const exportManualEntries = () => {
    const sheet = XLSX.utils.json_to_sheet(manualEntries.map((entry) => ({ Date: String(entry.date).slice(0, 10), "Employee Code": entry.employeeId, "Employee Name": entry.employeeName, Department: entry.department || "", "Overtime Hours": Number(entry.ot_hours), Amount: Number(entry.amount), Status: entry.status })));
    const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, sheet, "Manual Overtime"); XLSX.writeFile(book, `Manual_Overtime_${selectedYear}_${selectedMonth}.xlsx`);
  };

  const canInitOvertime = canCreate("overtime");

  usePageHeader(
    {
      actions: (
        <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedMonth} onValueChange={setSelectedMonth}>
            <SelectTrigger className="h-9 w-36 border-[1.5px] border-blue-300 bg-blue-50 text-slate-900 font-semibold hover:bg-blue-100/70 hover:border-blue-400">
              <SelectValue placeholder="Select month" />
            </SelectTrigger>
            <SelectContent>
              {months.map((month) => (
                <SelectItem key={month.value} value={month.value}>
                  {month.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={selectedYear} onValueChange={setSelectedYear}>
            <SelectTrigger className="h-9 w-24 border-[1.5px] border-blue-300 bg-blue-50 text-slate-900 font-semibold hover:bg-blue-100/70 hover:border-blue-400">
              <SelectValue placeholder="Year" />
            </SelectTrigger>
            <SelectContent>
              {years.map((year) => (
                <SelectItem key={year} value={year.toString()}>
                  {year}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {canInitOvertime && (
            <button
              type="button"
              onClick={handleInitializeMonthly}
              disabled={initializing || loading}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm transition-all active:scale-[0.98] disabled:opacity-50"
            >
              <span className="whitespace-nowrap">
                {initializing ? "Initializing..." : "Initialize/Sync with Attendance"}
              </span>
            </button>
          )}
        </div>
      ),
    },
    [canInitOvertime, initializing, loading, selectedMonth, selectedYear]
  );

  return (
    <div className="min-h-screen">
      <div className="w-full space-y-4 overflow-x-hidden">
        {salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString() && (
          <Badge variant="secondary" className="flex items-center gap-1 font-medium bg-blue-50 text-blue-700 border-blue-100 w-fit">
            <Calendar className="h-3 w-3" />
            {salaryPeriod.display_text}
          </Badge>
        )}

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <Tabs value={activeView} onValueChange={setActiveView} className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="details">Employee Details</TabsTrigger>
              <TabsTrigger value="manual">Manual Enter</TabsTrigger>
              {/* <TabsTrigger value="reports">OT-Type Reports</TabsTrigger> */}
            </TabsList>

            <TabsContent value="overview" className="space-y-6">
              <Card>
                <CardHeader className="px-3 sm:px-6">
                  <CardTitle className="text-lg sm:text-xl">
                    Overtime Overview —{" "}
                    {months.find((m) => m.value === selectedMonth)?.label} {selectedYear}
                  </CardTitle>
                  <CardDescription>Employees with overtime hours in the selected period</CardDescription>
                </CardHeader>
                <CardContent className="px-3 sm:px-6">
                  <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between mb-4 gap-3 sm:gap-4">
                    <div className="flex gap-4 w-full lg:w-auto">
                      <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                        <SelectTrigger className="w-full lg:w-56">
                          <SelectValue placeholder="Select department" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Departments</SelectItem>
                          {departments.map((dept) => (
                            <SelectItem key={dept.id} value={dept.name}>
                              {dept.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 sm:items-center w-full lg:w-auto">
                      <div className="flex items-center gap-2">
                        <Select
                          value={entriesPerPage}
                          onValueChange={(v) => {
                            setEntriesPerPage(v);
                            setCurrentPage(1);
                          }}
                        >
                          <SelectTrigger className="w-[70px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {["5", "10", "25", "50"].map((v) => (
                              <SelectItem key={v} value={v}>
                                {v}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <span className="text-sm text-muted-foreground whitespace-nowrap">
                          entries
                        </span>
                      </div>
                      <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          placeholder="Search employees..."
                          value={searchTerm}
                          onChange={(e) => {
                            setSearchTerm(e.target.value);
                            setCurrentPage(1);
                          }}
                          className="pl-10 w-full focus:ring-2 focus:ring-blue-400"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border overflow-x-auto -mx-3 sm:mx-0 px-3 sm:px-0">
                    <Table className="min-w-[640px]">
                      <TableHeader>
                        <TableRow>
                          <TableHead>#</TableHead>
                          <TableHead>Employee Name</TableHead>
                          <TableHead>Total OT Hours</TableHead>
                          <TableHead>Total OT Amount</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {loading ? (
                          <TableRow>
                            <TableCell colSpan={6} className="text-center py-8">Loading...</TableCell>
                          </TableRow>
                        ) : pagedEmployees.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={6}
                              className="text-center py-8 text-muted-foreground"
                            >
                              No overtime records found.
                            </TableCell>
                          </TableRow>
                        ) : (
                          pagedEmployees.map((employee, index) => (
                            <TableRow key={employee.id}>
                              <TableCell>{start + index + 1}</TableCell>
                              <TableCell className="font-medium">
                                <div className="flex items-center gap-2 flex-wrap">
                                  {employee.name}
                                  {!employee.eligibility && (
                                    <Badge variant="destructive" className="text-xs">Not Eligible</Badge>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell>{formatNumber(employee.totalOTHours, 2)}h</TableCell>
                              <TableCell>{formatNumber(employee.totalOTAmount)}</TableCell>
                              <TableCell><StatusBadge status={employee.status} /></TableCell>
                              <TableCell>
                                <div className="flex gap-2">
                                  <Button size="sm" variant="outline" onClick={() => handleViewDetails(employee)}>
                                    <Eye className="h-4 w-4" />
                                  </Button>
                                  {employee.status === "pending" && (
                                    <>
                                      {canApprove("overtime") && (
                                        <Button size="sm" variant="outline" onClick={() => handleApprove(employee.id)} title="Approve">
                                          <Check className="h-4 w-4 text-emerald-600" />
                                        </Button>
                                      )}
                                      {canReject("overtime") && (
                                        <Button size="sm" variant="outline" onClick={() => handleReject(employee.id)} title="Reject">
                                          <X className="h-4 w-4 text-red-600" />
                                        </Button>
                                      )}
                                    </>
                                  )}
                                  {(employee.status === "approved" || employee.status === "mixed") && canApprove("overtime") && (
                                    <Button size="sm" variant="outline" onClick={() => handleReverseApproval(employee.id)} title="Reverse approval">
                                      <RotateCcw className="h-4 w-4 text-amber-600" />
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

                  {filteredEmployees.length > 0 && (
                    <div className="flex flex-col gap-2 sm:flex-row sm:justify-between sm:items-center text-sm text-muted-foreground mt-4">
                      <div>
                        Showing {start + 1} to{" "}
                        {Math.min(start + entries, filteredEmployees.length)} of{" "}
                        {filteredEmployees.length} entries
                      </div>
                      {totalPages > 1 && (
                        <div className="flex items-center justify-between sm:justify-start gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setCurrentPage((p) => Math.max(1, p - 1))
                            }
                            disabled={currentPage === 1}
                          >
                            Previous
                          </Button>
                          <span className="whitespace-nowrap">
                            Page {currentPage} of {totalPages}
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setCurrentPage((p) => Math.min(totalPages, p + 1))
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
            </TabsContent>

            <TabsContent value="details" className="space-y-6">
              <Card>
                <CardHeader className="px-3 sm:px-6">
                  <CardTitle className="text-lg sm:text-xl">Employee-Wise OT Details</CardTitle>
                  <CardDescription>
                    Detailed overtime breakdown for {employeeDetails?.name || "selected employee"}.
                  </CardDescription>
                </CardHeader>
                <CardContent className="px-3 sm:px-6">
                  {loading ? (
                    <div className="text-center py-12">Loading details...</div>
                  ) : !employeeDetails ? (
                    <div className="text-center py-12">
                      <p className="text-muted-foreground">
                        Select an employee from the Overview tab to view details
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      <div className="bg-muted/50 rounded-lg p-4">
                        <div className="flex flex-col sm:flex-row justify-between items-start gap-2">
                          <div>
                            <h3 className="text-lg font-semibold">{employeeDetails.name}</h3>
                            <p className="text-sm text-muted-foreground">
                              ID: {employeeDetails.employeeId} | {employeeDetails.department}
                            </p>
                          </div>
                          <Badge variant={employeeDetails.eligibility ? "default" : "destructive"}>
                            {employeeDetails.eligibility ? "Eligible" : "Not Eligible"}
                          </Badge>
                        </div>
                      </div>

                      <div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 mb-6 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-100 shadow-sm items-end">
                          <div className="space-y-1.5 sm:col-span-2 lg:col-span-2">
                            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Date Range</label>
                            <div className="flex items-center gap-2">
                              <div className="relative flex-1">
                                <Calendar className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
                                <Input
                                  type="date"
                                  className="h-9 pl-7 text-[11px] font-medium border-slate-200 focus:ring-primary/20 transition-all"
                                  value={detailDateFrom}
                                  onChange={(e) => setDetailDateFrom(e.target.value)}
                                />
                              </div>
                              <span className="text-slate-300 font-bold">-</span>
                              <div className="relative flex-1">
                                <Calendar className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
                                <Input
                                  type="date"
                                  className="h-9 pl-7 text-[11px] font-medium border-slate-200 focus:ring-primary/20 transition-all"
                                  value={detailDateTo}
                                  onChange={(e) => setDetailDateTo(e.target.value)}
                                />
                              </div>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">OT Type</label>
                            <Select value={detailOtType} onValueChange={setDetailOtType}>
                              <SelectTrigger className="h-9 text-xs font-medium border-slate-200">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="all">All Types</SelectItem>
                                {Array.from(new Set((employeeDetails.attendanceLog || []).map(l => l.type).filter(Boolean))).map(t => (
                                  <SelectItem key={t} value={t}>{t}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Day Type</label>
                            <Select value={detailDayType} onValueChange={setDetailDayType}>
                              <SelectTrigger className="h-9 text-xs font-medium border-slate-200">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="all">All Days</SelectItem>
                                <SelectItem value="normal">Normal Day</SelectItem>
                                <SelectItem value="sunday">Sunday</SelectItem>
                                <SelectItem value="holiday">Holiday</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Search</label>
                            <div className="relative">
                              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                              <Input
                                placeholder="Search entries..."
                                className="h-9 pl-8 text-xs font-medium border-slate-200"
                                value={detailSearchTerm}
                                onChange={(e) => setDetailSearchTerm(e.target.value)}
                              />
                            </div>
                          </div>

                          <div>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-9 w-full text-xs font-bold text-slate-500 border-dashed border-slate-200 hover:bg-slate-50 transition-colors"
                              onClick={() => {
                                setDetailSearchTerm("");
                                setDetailDateFrom("");
                                setDetailDateTo("");
                                setDetailOtType("all");
                                setDetailDayType("all");
                              }}
                            >
                              Reset
                            </Button>
                          </div>
                        </div>

                        <h4 className="text-md font-semibold mb-4">OT Breakdown by Date</h4>
                        <div className="rounded-lg border overflow-x-auto -mx-3 sm:mx-0 px-3 sm:px-0">
                          <Table className="min-w-[900px]">
                            <TableHeader>
                              <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>OT Hours</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead>Rate</TableHead>
                                <TableHead>Day Type</TableHead>
                                <TableHead>Amount</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Created By</TableHead>
                                <TableHead>Updated By</TableHead>
                                <TableHead>Actions</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {filteredDetailLog.length === 0 ? (
                                <TableRow>
                                  <TableCell colSpan={10} className="text-center py-8 text-slate-400 font-medium italic">
                                    No overtime entries matching filters
                                  </TableCell>
                                </TableRow>
                              ) : (
                                filteredDetailLog.map((log, index) => {
                                  const hours = Number(log.otHours) || 0;
                                  const amount = hours * (Number(log.rate) || 0);

                                  return (
                                    <TableRow key={`${log.date}-${index}`}>
                                      <TableCell>{log.date}</TableCell>
                                      <TableCell>{formatNumber(hours)}h</TableCell>
                                      <TableCell>
                                        {log.type === "ineligible" ? (
                                          <Badge variant="destructive">Not Eligible</Badge>
                                        ) : (
                                          <Badge variant="secondary">{log.type || "N/A"}</Badge>
                                        )}
                                      </TableCell>
                                      <TableCell>{formatNumber(log.rate, 2)}</TableCell>
                                      <TableCell>
                                        {log.dayType === 'holiday' ? (
                                          <Badge variant="outline" className="bg-red-50 text-red-700 border-red-100 uppercase text-[10px]">
                                            Holiday: {log.holidayTypeName || "Public"}
                                          </Badge>
                                        ) : log.dayType === 'sunday' ? (
                                          <Badge variant="outline" className="bg-orange-50 text-orange-700 border-orange-100 uppercase text-[10px]">
                                            Sunday
                                          </Badge>
                                        ) : (
                                          <Badge variant="outline" className="bg-gray-50 text-gray-600 border-gray-100 uppercase text-[10px]">
                                            Normal Day
                                          </Badge>
                                        )}
                                      </TableCell>
                                      <TableCell>{formatNumber(amount)}</TableCell>
                                      <TableCell><StatusBadge status={log.status} /></TableCell>
                                      <TableCell>{log.created_by || "N/A"}</TableCell>
                                      <TableCell>{log.updated_by || "N/A"}</TableCell>
                                      <TableCell>
                                        <div className="flex gap-2">
                                          <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => handleViewRecord(log)}
                                          >
                                            <Eye className="h-4 w-4 text-blue-500" />
                                          </Button>
                                          {canEdit("overtime") && (
                                            <Button
                                              size="sm"
                                              variant="ghost"
                                              onClick={() => handleEditRecord(log)}
                                            >
                                              <Edit2 className="w-4 h-4 text-blue-600" />
                                            </Button>
                                          )}
                                          {canDelete("overtime") && (
                                            <Button
                                              size="sm"
                                              variant="ghost"
                                              onClick={() => handleDeleteRecord(log.id)}
                                            >
                                              <Trash2 className="w-4 h-4 text-red-600" />
                                            </Button>
                                          )}
                                          {log.status === "approved" && canApprove("overtime") && (
                                            <Button
                                              size="sm"
                                              variant="ghost"
                                              onClick={() => handleReverseApproval(employeeDetails.id, log)}
                                              title="Reverse approval"
                                            >
                                              <RotateCcw className="w-4 h-4 text-amber-600" />
                                            </Button>
                                          )}
                                        </div>
                                      </TableCell>
                                    </TableRow>
                                  );
                                })
                              )}
                            </TableBody>
                          </Table>
                        </div>
                      </div>

                      <div className="bg-primary/5 rounded-lg p-4">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                          <div>
                            <p className="text-sm text-muted-foreground">Total Hours</p>
                            <p className="text-lg font-semibold">{formatNumber(totals.totalHours)}h</p>
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground">Total Amount</p>
                            <p className="text-lg font-semibold">{formatNumber(totals.totalAmount)}</p>
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground">Holiday Hours</p>
                            <p className="text-lg font-semibold">{formatNumber(totals.holidayHours)}h</p>
                          </div>
                          <div className="col-span-2 md:col-span-1 flex flex-col sm:flex-row justify-end gap-2 mt-2 md:mt-4">
                            {canReject("overtime") && (
                              <Button
                                onClick={() => handleReject(employeeDetails.id)}
                                variant="outline"
                                className="border-red-500 text-red-600 hover:bg-red-50 disabled:border-gray-300 disabled:text-gray-400 w-full sm:w-auto"
                                disabled={(employeeDetails.overtimeLog || []).every((log) => log.status !== "pending")}
                              >
                                <X className="w-4 h-4 mr-2" /> Reject All
                              </Button>
                            )}
                            {canApprove("overtime") && (
                              <Button
                                onClick={() => handleApprove(employeeDetails.id)}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white disabled:bg-gray-300 disabled:text-gray-500 w-full sm:w-auto"
                                disabled={(employeeDetails.overtimeLog || []).every((log) => log.status !== "pending")}
                              >
                                <Check className="w-4 h-4 mr-2" /> Approve All
                              </Button>
                            )}
                            {canApprove("overtime") && (
                              <Button
                                onClick={() => handleReverseApproval(employeeDetails.id)}
                                variant="outline"
                                className="border-amber-500 text-amber-700 hover:bg-amber-50 disabled:border-gray-300 disabled:text-gray-400 w-full sm:w-auto"
                                disabled={(employeeDetails.overtimeLog || []).every((log) => log.status !== "approved")}
                              >
                                <RotateCcw className="w-4 h-4 mr-2" /> Reverse Approved
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* <TabsContent value="reports" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>OT-Type Wise Reports</CardTitle>
                  <CardDescription>Analysis grouped by overtime types and rates</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="rounded-lg border overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>OT Type</TableHead>
                          <TableHead>Total Hours</TableHead>
                          <TableHead>Employees Involved</TableHead>
                          <TableHead>Total Amount</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {loading ? (
                          <TableRow>
                            <TableCell colSpan={5} className="text-center py-8">Loading...</TableCell>
                          </TableRow>
                        ) : (otTypes || []).length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={5} className="text-center py-8">No report data</TableCell>
                          </TableRow>
                        ) : (
                          otTypes.map((type, idx) => (
                            <TableRow key={`${type.type}-${idx}`}>
                              <TableCell>
                                <Badge variant="outline" className="font-medium">
                                  {type.type}
                                </Badge>
                              </TableCell>
                              <TableCell>{formatNumber(type.totalHours)}h</TableCell>
                              <TableCell>{type.employeesInvolved}</TableCell>
                              <TableCell>{formatNumber(type.totalAmount)}</TableCell>
                              <TableCell>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleViewOtTypeDetails(type.type)}
                                >
                                  <Eye className="h-4 w-4 mr-2" />
                                  View Details
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Card>
                      <CardContent className="p-4">
                        <div className="text-center">
                          <p className="text-2xl font-bold text-primary">
                            {formatNumber(
                              (otTypes || []).reduce((sum, t) => sum + (Number(t.totalHours) || 0), 0)
                            )}
                            h
                          </p>
                          <p className="text-sm text-muted-foreground">Total OT Hours</p>
                        </div>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-4">
                        <div className="text-center">
                          <p className="text-2xl font-bold text-emerald-600">
                            {formatNumber(
                              (otTypes || []).reduce((sum, t) => sum + (Number(t.totalAmount) || 0), 0)
                            )}
                          </p>
                          <p className="text-sm text-muted-foreground">Total Cost</p>
                        </div>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-4">
                        <div className="text-center">
                          <p className="text-2xl font-bold text-blue-600">
                            {(otTypes || []).length > 0
                              ? Math.max(...otTypes.map((t) => Number(t.employeesInvolved) || 0))
                              : 0}
                          </p>
                          <p className="text-sm text-muted-foreground">Max Employees/Type</p>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </CardContent>
              </Card>
            </TabsContent> */}
            <TabsContent value="manual">
              <Card><CardHeader className="flex-row items-center justify-between"><div><CardTitle>Manual Overtime Entries</CardTitle><CardDescription>Direct overtime entries are approved automatically.</CardDescription></div><div className="flex gap-2"><ManualEntryExcelImport title="Overtime" valueColumn="Overtime Hours" valueKey="otHours" endpoint="/overtime/manual" employees={manualEmployees} onComplete={fetchManualEntries} /><Button className="bg-slate-900 hover:bg-slate-800 text-white" onClick={exportManualEntries}><Download className="w-4 h-4 mr-1.5" /> Export</Button>{canCreate("overtime") && <Button className="bg-slate-900 hover:bg-slate-800 text-white" onClick={() => { setManualForm({ employeeId: "", date: "", value: "" }); setManualDialogOpen(true); }}><Plus className="w-4 h-4 mr-1.5" /> Add Manual Entry</Button>}</div></CardHeader><CardContent><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Employee</TableHead><TableHead>Hours</TableHead><TableHead>Amount</TableHead><TableHead>Status</TableHead></TableRow></TableHeader><TableBody>{manualEntries.length ? manualEntries.map((entry) => <TableRow key={entry.id}><TableCell>{String(entry.date).slice(0,10)}</TableCell><TableCell>{entry.employeeName} ({entry.employeeId})</TableCell><TableCell>{formatNumber(entry.ot_hours)}</TableCell><TableCell>{formatNumber(entry.amount)}</TableCell><TableCell><StatusBadge status={entry.status} /></TableCell></TableRow>) : <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No manual overtime entries created.</TableCell></TableRow>}</TableBody></Table></CardContent></Card>
            </TabsContent>
          </Tabs>
        </motion.div>

        <Dialog open={manualDialogOpen} onOpenChange={setManualDialogOpen}><DialogContent className="max-w-md"><DialogHeader><DialogTitle>Add Manual Overtime</DialogTitle><DialogDescription>This entry will be saved as approved.</DialogDescription></DialogHeader><div className="space-y-4"><div><label className="text-sm font-medium">Employee</label><EmployeeSelect employees={manualEmployees} value={manualForm.employeeId} onChange={(employeeId) => setManualForm((form) => ({ ...form, employeeId }))} /></div><div><label className="text-sm font-medium">Date</label><Input type="date" value={manualForm.date} onChange={(event) => setManualForm((form) => ({ ...form, date: event.target.value }))} /></div><div><label className="text-sm font-medium">Overtime Hours</label><Input type="number" min="0.01" step="0.25" value={manualForm.value} onChange={(event) => setManualForm((form) => ({ ...form, value: event.target.value }))} /></div></div><DialogFooter><Button variant="outline" onClick={() => setManualDialogOpen(false)}>Cancel</Button><Button onClick={saveManualEntry}>Save Entry</Button></DialogFooter></DialogContent></Dialog>

        <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
          <DialogContent className="w-[95vw] max-w-md rounded-lg">
            <DialogHeader>
              <DialogTitle>Edit Overtime Record</DialogTitle>
              <DialogDescription>
                Modify the overtime hours for the selected date. Changes will set the record status to pending.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium">Date</label>
                <Input value={editingRecord?.date || ""} disabled />
              </div>
              <div>
                <label className="text-sm font-medium">Overtime Hours</label>
                <Input
                  type="number"
                  value={editOtHours}
                  onChange={(e) => setEditOtHours(e.target.value)}
                  placeholder="Enter overtime hours"
                  min="0"
                  step="0.01"
                />
              </div>
            </div>
            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button variant="outline" onClick={() => setEditModalOpen(false)} className="w-full sm:w-auto">
                Cancel
              </Button>
              <Button onClick={handleSaveEdit} className="w-full sm:w-auto">Save</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={viewModalOpen} onOpenChange={setViewModalOpen}>
          <DialogContent className="w-[95vw] max-w-md rounded-lg">
            <DialogHeader>
              <DialogTitle>Overtime Record Details</DialogTitle>
            </DialogHeader>
            {viewingRecord && (
              <div className="space-y-4">
                <div className="bg-gray-50 p-4 rounded-lg">
                  <p className="font-semibold">Date</p>
                  <p>{viewingRecord.date}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm sm:text-base">
                  <p className="font-semibold">OT Hours</p>
                  <p>{formatNumber(viewingRecord.otHours)}h</p>
                  <p className="font-semibold">Type</p>
                  <p>{viewingRecord.type}</p>
                  <p className="font-semibold">Rate</p>
                  <p>{formatNumber(viewingRecord.rate)}</p>
                  <p className="font-semibold">Holiday</p>
                  <p>{viewingRecord.isHoliday ? "Yes" : "No"}</p>
                  <p className="font-semibold">Amount</p>
                  <p>{formatNumber(viewingRecord.amount)}</p>
                  <p className="font-semibold">Status</p>
                  <p><StatusBadge status={viewingRecord.status} /></p>
                  <p className="font-semibold">Created By</p>
                  <p>{viewingRecord.created_by || "N/A"}</p>
                  <p className="font-semibold">Updated By</p>
                  <p>{viewingRecord.updated_by || "N/A"}</p>
                </div>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setViewModalOpen(false)} className="w-full sm:w-auto">
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={otDetailsModalOpen} onOpenChange={setOtDetailsModalOpen}>
          <DialogContent className="w-[95vw] max-w-4xl rounded-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{selectedOtType} Overtime Details</DialogTitle>
              <DialogDescription>
                Detailed breakdown of {selectedOtType} overtime records for{" "}
                {months.find((m) => m.value === selectedMonth)?.label} {selectedYear}.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-4">
              {otDetailsLoading ? (
                <div className="text-center py-8">Loading details...</div>
              ) : otDetails.length === 0 ? (
                <div className="text-center py-8">No records found for {selectedOtType} overtime.</div>
              ) : (
                <div className="rounded-lg border overflow-x-auto">
                  <Table className="min-w-[820px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee Name</TableHead>
                        <TableHead>Department</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>OT Hours</TableHead>
                        <TableHead>Rate</TableHead>
                        <TableHead>Holiday?</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Created By</TableHead>
                        <TableHead>Updated By</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {otDetails.map((record, index) => (
                        <TableRow key={`${record.employee_id}-${record.date}-${index}`}>
                          <TableCell>{record.employeeName}</TableCell>
                          <TableCell>{record.department || "N/A"}</TableCell>
                          <TableCell>{record.date}</TableCell>
                          <TableCell>{formatNumber(record.otHours)}h</TableCell>
                          <TableCell>{formatNumber(record.rate)}</TableCell>
                          <TableCell>
                            {record.isHoliday ? (
                              <Badge variant="outline" className="bg-red-50 text-red-700">
                                Yes
                              </Badge>
                            ) : (
                              <Badge variant="outline">No</Badge>
                            )}
                          </TableCell>
                          <TableCell>{formatNumber(record.amount)}</TableCell>
                          <TableCell><StatusBadge status={record.status} /></TableCell>
                          <TableCell>{record.created_by || "N/A"}</TableCell>
                          <TableCell>{record.updated_by || "N/A"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOtDetailsModalOpen(false)} className="w-full sm:w-auto">
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}

export default Overtime;
