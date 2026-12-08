// Frontend - components/EarlyIn.jsx
// Manages employees clocking IN early (before their scheduled shift start).
// Mirrors components/EarlyOut.jsx, wired to /earlyin/* endpoints.
import { useState, useEffect, useMemo } from "react";
import { usePageHeader } from "components/AppPageHeader";
import * as XLSX from "xlsx";
import { motion } from "framer-motion";
import { format } from "date-fns";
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
import { Eye, Check, X, Search, Edit2, Trash2, Plus, Download } from "lucide-react";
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
      const value = Number(log.deductionValue) || 0;
      const amount = Number(log.amount) || 0;
      acc.totalEarlyInMins += value;
      acc.totalEarlyInAmount += amount;
      acc.totalAmount += amount;
      return acc;
    },
    { totalEarlyInMins: 0, totalEarlyInAmount: 0, totalAmount: 0 }
  );

function EarlyIn() {
  const { canCreate, canEdit, canDelete, canApprove } = usePermissions();
  // Approve / Reject is a single permission switch for this module.
  const canApproveOrReject = canApprove("early_in");
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm] = useDebounce(searchTerm, 300);
  const [selectedDepartment, setSelectedDepartment] = useState("all");
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [activeView, setActiveView] = useState("overview");
  const [employees, setEmployees] = useState([]);
  const [employeeDetails, setEmployeeDetails] = useState(null);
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
  const [manualEntries, setManualEntries] = useState([]);
  const [manualEmployees, setManualEmployees] = useState([]);
  const [manualDialogOpen, setManualDialogOpen] = useState(false);
  const [manualForm, setManualForm] = useState({ employeeId: "", date: "", value: "" });
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [editValue, setEditValue] = useState("");
  const [salaryPeriod, setSalaryPeriod] = useState(null);
  const [selectedPeriod, setSelectedPeriod] = useState(null);

  // Fetch current salary period
  useEffect(() => {
    const fetchSalaryPeriod = async () => {
      try {
        const res = await axios.get("/company/salary-period-current");
        const periodData = res.data.data;
        setSalaryPeriod(periodData);
        if (periodData) {
          setSelectedMonth(periodData.month.toString());
          setSelectedYear(periodData.year.toString());
        }
      } catch (err) {
        console.error("Failed to fetch salary period:", err);
      }
    };
    fetchSalaryPeriod();
  }, []);

  // Fetch salary period for selected month/year
  useEffect(() => {
    if (!selectedMonth || !selectedYear) return;

    const fetchPeriodForMonth = async () => {
      try {
        const res = await axios.get(`/company/salary-period/${selectedMonth}/${selectedYear}`);
        const periodData = res.data.data;
        setSelectedPeriod(periodData);
      } catch (err) {
        console.error("Failed to fetch salary period for selected month:", err);
      }
    };
    fetchPeriodForMonth();
  }, [selectedMonth, selectedYear]);

  // Fetch departments
  useEffect(() => {
    const fetchDepartments = async () => {
      try {
        const res = await axios.get("/departments");
        setDepartments(res.data || []);
      } catch (err) {
        console.error("Failed to fetch departments:", err);
      }
    };
    fetchDepartments();
  }, []);

  // Generate years for dropdown (e.g., last 10 years from current year)
  const years = Array.from({ length: 10 }, (_, i) => currentYear - i);

  // Months for dropdown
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

  const totals = useMemo(() => calculateTotals(employeeDetails?.attendanceLog), [employeeDetails]);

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

  // Fetch early in data
  useEffect(() => {
    const fetchData = async () => {
      if (!selectedMonth || !selectedYear) return;
      setLoading(true);
      try {
        const token = localStorage.getItem("authToken");
        if (!token) {
          toast.error("No authentication token. Please log in.");
          window.location.href = "/login";
          return;
        }

        // Use exact salary cycle period dates
        const params = { month: selectedMonth, year: selectedYear };
        if (selectedPeriod) {
          params.dateFrom = selectedPeriod.period_start;
          params.dateTo = selectedPeriod.period_end;
        } else if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
          params.dateFrom = salaryPeriod.period_start;
          params.dateTo = salaryPeriod.period_end;
        }

        const overviewRes = await axios.get("/earlyin/overview", {
          params,
          headers: { Authorization: `Bearer ${token}` },
        });
        setEmployees(overviewRes.data || []);
      } catch (error) {
        console.error("Fetch Data Error:", error.message);
        if (error.response?.status === 403 && error.response?.data?.error) {
          toast.error(error.response.data.error);
        } else {
          toast.error("Failed to fetch early in data");
        }
      } finally {
        setLoading(false);
      }
    };

    // Only fetch if we have selectedMonth and selectedYear
    if (selectedMonth && selectedYear) {
      fetchData();
    }
  }, [selectedMonth, selectedYear, selectedPeriod, salaryPeriod]);

  const handleInitializeMonthly = async () => {
    setInitializing(true);
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        toast.error("No authentication token. Please log in.");
        window.location.href = "/login";
        return;
      }

      // Use exact salary cycle period dates
      const payload = { month: selectedMonth, year: selectedYear };
      if (selectedPeriod) {
        payload.dateFrom = selectedPeriod.period_start;
        payload.dateTo = selectedPeriod.period_end;
      } else if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        payload.dateFrom = salaryPeriod.period_start;
        payload.dateTo = salaryPeriod.period_end;
      }

      await axios.post(
        "/earlyin/initialize-monthly",
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success("Early in deduction records initialized/updated from attendance");

      const fetchParams = { month: selectedMonth, year: selectedYear };
      if (payload.dateFrom) {
        fetchParams.dateFrom = payload.dateFrom;
        fetchParams.dateTo = payload.dateTo;
      }

      const res = await axios.get("/earlyin/overview", {
        params: fetchParams,
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployees(res.data || []);
    } catch (error) {
      console.error("Initialize Monthly Error:", error.message);
      if (error.response?.status === 403 && error.response?.data?.error) {
        toast.error(error.response.data.error);
      } else {
        toast.error(error.response?.data?.error || "Failed to initialize deduction records");
      }
    } finally {
      setInitializing(false);
    }
  };

  const refreshEmployeeDetails = async (employeeId) => {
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
      const res = await axios.get(`/earlyin/employee/${employeeId}`, {
        params,
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployeeDetails(res.data || null);
    } catch (error) {
      console.error("Refresh Employee Details Error:", error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleViewDetails = async (employee) => {
    if (selectedEmployee?.id === employee.id) return;
    setSelectedEmployee(employee);
    setActiveView("details");
    await refreshEmployeeDetails(employee.id);
  };

  const handleApprove = async (employeeId) => {
    if (!canApprove("early_in")) {
      toast.error("You do not have permission to approve early in deductions");
      return;
    }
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
        `/earlyin/approve/${employeeId}`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success("Deductions approved successfully");

      const fetchParams = { month: selectedMonth, year: selectedYear };
      if (payload.dateFrom) {
        fetchParams.dateFrom = payload.dateFrom;
        fetchParams.dateTo = payload.dateTo;
      }

      const res = await axios.get("/earlyin/overview", {
        params: fetchParams,
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployees(res.data || []);
      if (employeeDetails?.id === employeeId) {
        await refreshEmployeeDetails(employeeId);
      }
    } catch (error) {
      console.error("Approve Error:", error.message);
      const errMsg = error.response?.data?.message || error.response?.data?.error || "Failed to approve deductions";
      toast.error(errMsg);
    }
  };

  const handleReject = async (employeeId) => {
    if (!canApproveOrReject) {
      toast.error("You do not have permission to reject early in deductions");
      return;
    }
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
        `/earlyin/reject/${employeeId}`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success("Deductions rejected successfully");

      const fetchParams = { month: selectedMonth, year: selectedYear };
      if (payload.dateFrom) {
        fetchParams.dateFrom = payload.dateFrom;
        fetchParams.dateTo = payload.dateTo;
      }

      const res = await axios.get("/earlyin/overview", {
        params: fetchParams,
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployees(res.data || []);
      if (employeeDetails?.id === employeeId) {
        await refreshEmployeeDetails(employeeId);
      }
    } catch (error) {
      console.error("Reject Error:", error.message);
      const errMsg = error.response?.data?.message || error.response?.data?.error || "Failed to reject deductions";
      toast.error(errMsg);
    }
  };

  const handleEditRecord = (record) => {
    setEditingRecord(record);
    setEditValue(record.deductionValue.toString());
    setEditModalOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editingRecord) return;

    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        toast.error("No authentication token. Please log in.");
        window.location.href = "/login";
        return;
      }

      await axios.put(
        `/earlyin/update/${employeeDetails.id}`,
        {
          date: editingRecord.date,
          value: editValue,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      toast.success("Record updated successfully");
      setEditModalOpen(false);
      setEditingRecord(null);
      setEditValue("");

      // Refresh employee details
      const params = { month: selectedMonth, year: selectedYear };
      if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        params.dateFrom = salaryPeriod.period_start;
        params.dateTo = salaryPeriod.period_end;
      }

      const res = await axios.get(`/earlyin/employee/${employeeDetails.id}`, {
        params,
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployeeDetails(res.data || null);
    } catch (error) {
      console.error("Save Edit Error:", error.message);
      toast.error("Failed to update record");
    }
  };

  const handleDeleteRecord = async (recordId) => {
    if (!window.confirm("Are you sure you want to delete this record?")) return;

    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        toast.error("No authentication token. Please log in.");
        window.location.href = "/login";
        return;
      }

      await axios.delete(`/earlyin/${recordId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      toast.success("Record deleted successfully");

      // Refresh employee details
      const params = { month: selectedMonth, year: selectedYear };
      if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        params.dateFrom = salaryPeriod.period_start;
        params.dateTo = salaryPeriod.period_end;
      }

      const res = await axios.get(`/earlyin/employee/${employeeDetails.id}`, {
        params,
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployeeDetails(res.data || null);
    } catch (error) {
      console.error("Delete Error:", error.message);
      toast.error("Failed to delete record");
    }
  };

  const fetchManualEntries = async () => {
    try {
      const res = await axios.get("/earlyin/manual", {
        params: { month: selectedMonth, year: selectedYear },
      });
      setManualEntries(res.data || []);
    } catch {
      toast.error("Failed to load manual early-in entries");
    }
  };

  useEffect(() => {
    axios
      .get("/earlyin/employees")
      .then((res) => setManualEmployees(res.data || []))
      .catch(() => toast.error("Failed to load employees for manual entry"));
  }, []);

  useEffect(() => {
    if (selectedMonth && selectedYear) fetchManualEntries();
  }, [selectedMonth, selectedYear]);

  const saveManualEntry = async () => {
    if (!manualForm.employeeId || !manualForm.date || !Number(manualForm.value)) {
      return toast.error("Select employee, date, and early-in minutes");
    }

    try {
      await axios.post("/earlyin/manual", {
        employeeId: manualForm.employeeId,
        date: manualForm.date,
        value: Number(manualForm.value),
      });
      toast.success("Manual early-in entry added and approved");
      setManualDialogOpen(false);
      fetchManualEntries();
    } catch (error) {
      toast.error(error.response?.data?.error || "Failed to add manual early-in entry");
    }
  };

  const exportManualEntries = () => {
    const sheet = XLSX.utils.json_to_sheet(
      manualEntries.map((entry) => ({
        Date: entry.date,
        "Employee Code": entry.employeeId,
        "Employee Name": entry.employeeName,
        Department: entry.department || "",
        "Early In Minutes": Number(entry.deduction_value),
        Amount: Number(entry.amount),
        Status: entry.status,
      }))
    );
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Manual Early In");
    XLSX.writeFile(book, `Manual_Early_In_${selectedYear}_${selectedMonth}.xlsx`);
  };

  const canInitEarlyIn = canCreate("early_in");

  usePageHeader(
    {
      actions: (
        <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedMonth} onValueChange={setSelectedMonth}>
            <SelectTrigger className="h-9 w-36 border-[1.5px] border-blue-300 bg-blue-50 text-slate-900 font-semibold hover:bg-blue-100/70 hover:border-blue-400">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {months.map((m) => (
                <SelectItem key={m.value} value={m.value}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={selectedYear} onValueChange={setSelectedYear}>
            <SelectTrigger className="h-9 w-24 border-[1.5px] border-blue-300 bg-blue-50 text-slate-900 font-semibold hover:bg-blue-100/70 hover:border-blue-400">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {years.map((y) => (
                <SelectItem key={y} value={y.toString()}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {canInitEarlyIn && (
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
    [canInitEarlyIn, initializing, loading, selectedMonth, selectedYear]
  );

  return (
    <div className="space-y-4 sm:space-y-5 min-h-screen max-w-full overflow-x-hidden">

      {employees.length === 0 && !loading && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="bg-blue-50 border border-blue-200 rounded-lg p-4"
        >
          <div className="flex items-start gap-3">
            <div className="flex-shrink-0">
              <svg className="w-5 h-5 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
              </svg>
            </div>
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-blue-800">No Records Found</h3>
              <p className="text-xs text-blue-700 mt-1">
                Click "Initialize/Sync with Attendance" to load early in records from attendance data.
                Records will be saved automatically and persist after refresh.
              </p>
            </div>
          </div>
        </motion.div>
      )}

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
        <Tabs value={activeView} onValueChange={setActiveView} className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="details">Employee Details</TabsTrigger>
            <TabsTrigger value="manual">Manual Enter</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <Card>
              <CardHeader className="px-3 sm:px-6">
                <CardTitle className="text-lg sm:text-xl">
                  Early In Overview — {months.find((m) => m.value === selectedMonth)?.label} {selectedYear}
                </CardTitle>
                <CardDescription>
                  Employees with early clock-in records in the selected period
                </CardDescription>
              </CardHeader>
              <CardContent className="px-3 sm:px-6">
                <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 sm:gap-4 mb-4">
                  <div className="flex gap-4">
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
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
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
                      <span className="text-sm text-muted-foreground whitespace-nowrap">entries</span>
                    </div>
                    <div className="relative w-full sm:w-64">
                      <Search className="absolute w-4 h-4 transform -translate-y-1/2 left-3 top-1/2 text-muted-foreground" />
                      <Input
                        placeholder="Search employees..."
                        value={searchTerm}
                        onChange={(e) => {
                          setSearchTerm(e.target.value);
                          setCurrentPage(1);
                        }}
                        className="w-full pl-10 focus:ring-2 focus:ring-blue-400"
                      />
                    </div>
                  </div>
                </div>
                <div className="overflow-x-auto border rounded-lg -mx-3 sm:mx-0 px-3 sm:px-0">
                  <Table className="min-w-[820px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead>#</TableHead>
                        <TableHead>Employee Name</TableHead>
                        <TableHead>Department</TableHead>
                        <TableHead>Total Early In Mins</TableHead>
                        <TableHead>Total Early In Amount</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {loading ? (
                        <TableRow>
                          <TableCell colSpan={7} className="py-8 text-center">Loading...</TableCell>
                        </TableRow>
                      ) : pagedEmployees.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={7}
                            className="py-8 text-center text-muted-foreground"
                          >
                            No deduction records found.
                          </TableCell>
                        </TableRow>
                      ) : (
                        pagedEmployees.map((employee, index) => (
                          <TableRow key={employee.id}>
                            <TableCell>{start + index + 1}</TableCell>
                            <TableCell className="font-medium">{employee.name}</TableCell>
                            <TableCell>{employee.department || "N/A"}</TableCell>
                            <TableCell>{formatNumber(employee.totalEarlyInMins || 0)} mins</TableCell>
                            <TableCell>{formatNumber(employee.totalEarlyInAmount || 0)}</TableCell>
                            <TableCell><StatusBadge status={employee.status} /></TableCell>
                            <TableCell>
                              <div className="flex gap-2">
                                <Button size="sm" variant="outline" onClick={() => handleViewDetails(employee)}>
                                  <Eye className="w-4 h-4" />
                                </Button>
                                {(employee.status === "pending" || employee.status === "mixed") && (
                                  <>
                                    {canApproveOrReject && (
                                      <Button size="sm" variant="outline" onClick={() => handleApprove(employee.id)}>
                                        <Check className="w-4 h-4" />
                                      </Button>
                                    )}
                                    {canApproveOrReject && (
                                      <Button size="sm" variant="outline" onClick={() => handleReject(employee.id)}>
                                        <X className="w-4 h-4" />
                                      </Button>
                                    )}
                                  </>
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
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mt-4 text-sm text-muted-foreground">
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
                          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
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
                          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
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
                <CardTitle className="text-lg sm:text-xl">Employee-Wise Deduction Details</CardTitle>
                <CardDescription>
                  Detailed deduction breakdown for {employeeDetails?.name || "selected employee"}.
                </CardDescription>
              </CardHeader>
              <CardContent className="px-3 sm:px-6">
                {!employeeDetails ? (
                  <div className="py-8 text-center text-muted-foreground">
                    Select an employee from the overview to view details
                  </div>
                ) : (
                  <>
                    <div className="mb-6 p-4 bg-blue-50 rounded-lg">
                      <h3 className="font-semibold text-lg text-blue-900">{employeeDetails.name}</h3>
                      <p className="text-sm text-blue-700">
                        Employee ID: {employeeDetails.employeeId} | Department: {employeeDetails.department || "N/A"}
                      </p>
                      <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="p-3 bg-white rounded border border-blue-200">
                          <p className="text-xs text-gray-600">Total Early In Minutes</p>
                          <p className="text-xl font-bold text-blue-900">{formatNumber(totals.totalEarlyInMins)} mins</p>
                        </div>
                        <div className="p-3 bg-white rounded border border-blue-200">
                          <p className="text-xs text-gray-600">Total Early In Amount</p>
                          <p className="text-xl font-bold text-blue-900">{formatNumber(totals.totalEarlyInAmount)}</p>
                        </div>
                        <div className="p-3 bg-white rounded border border-blue-200">
                          <p className="text-xs text-gray-600">Total Amount</p>
                          <p className="text-xl font-bold text-blue-900">{formatNumber(totals.totalAmount)}</p>
                        </div>
                      </div>
                    </div>

                    <div className="overflow-x-auto border rounded-lg -mx-3 sm:mx-0 px-3 sm:px-0">
                      <Table className="min-w-[680px]">
                        <TableHeader>
                          <TableRow>
                            <TableHead>Date</TableHead>
                            <TableHead>Early In Minutes</TableHead>
                            <TableHead>Rate</TableHead>
                            <TableHead>Amount</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {employeeDetails.attendanceLog?.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                                No deduction records found for this employee
                              </TableCell>
                            </TableRow>
                          ) : (
                            employeeDetails.attendanceLog?.map((log) => (
                              <TableRow key={log.id}>
                                <TableCell>{log.date}</TableCell>
                                <TableCell>{formatNumber(log.deductionValue)} mins</TableCell>
                                <TableCell>{formatNumber(log.rate)}</TableCell>
                                <TableCell>{formatNumber(log.amount)}</TableCell>
                                <TableCell><StatusBadge status={log.status} /></TableCell>
                                <TableCell>
                                  <div className="flex gap-2">
                                    {canEdit("early_in") && (
                                      <Button size="sm" variant="outline" onClick={() => handleEditRecord(log)}>
                                        <Edit2 className="w-4 h-4 text-blue-600" />
                                      </Button>
                                    )}
                                    {canDelete("early_in") && (
                                      <Button size="sm" variant="outline" onClick={() => handleDeleteRecord(log.id)}>
                                        <Trash2 className="w-4 h-4 text-red-600" />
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
                    <div className="flex flex-col sm:flex-row justify-end gap-2 mt-4">
                      {canApproveOrReject && (
                        <Button 
                          onClick={() => handleReject(employeeDetails.id)} 
                          variant="outline"
                          className="border-red-500 text-red-600 hover:bg-red-50 disabled:border-gray-300 disabled:text-gray-400 w-full sm:w-auto"
                          disabled={(employeeDetails.attendanceLog || []).every((log) => log.status !== "pending")}
                        >
                          <X className="w-4 h-4 mr-2" /> Reject All
                        </Button>
                      )}
                      {canApproveOrReject && (
                        <Button 
                          onClick={() => handleApprove(employeeDetails.id)} 
                          className="bg-emerald-600 hover:bg-emerald-700 text-white disabled:bg-gray-300 disabled:text-gray-500 w-full sm:w-auto"
                          disabled={(employeeDetails.attendanceLog || []).every((log) => log.status !== "pending")}
                        >
                          <Check className="w-4 h-4 mr-2" /> Approve All
                        </Button>
                      )}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="manual">
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle>Manual Early In Entries</CardTitle>
                  <CardDescription>Direct early-in deduction entries are approved automatically.</CardDescription>
                </div>
                <div className="flex gap-2">
                  <ManualEntryExcelImport
                    title="Early In"
                    valueColumn="Early In Minutes"
                    valueKey="value"
                    endpoint="/earlyin/manual"
                    employees={manualEmployees}
                    onComplete={fetchManualEntries}
                  />
                  <Button className="bg-slate-900 hover:bg-slate-800 text-white" onClick={exportManualEntries}>
                    <Download className="w-4 h-4 mr-1.5" /> Export
                  </Button>
                  {canCreate("early_in") && (
                    <Button className="bg-slate-900 hover:bg-slate-800 text-white" onClick={() => { setManualForm({ employeeId: "", date: "", value: "" }); setManualDialogOpen(true); }}>
                      <Plus className="w-4 h-4 mr-1.5" /> Add Manual Entry
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Employee</TableHead><TableHead>Early Minutes</TableHead><TableHead>Amount</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {manualEntries.length ? manualEntries.map((entry) => (
                      <TableRow key={entry.id}>
                        <TableCell>{entry.date}</TableCell>
                        <TableCell>{entry.employeeName} ({entry.employeeId})</TableCell>
                        <TableCell>{formatNumber(entry.deduction_value)}</TableCell>
                        <TableCell>{formatNumber(entry.amount)}</TableCell>
                        <TableCell><StatusBadge status={entry.status} /></TableCell>
                      </TableRow>
                    )) : <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No manual early-in entries created.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </motion.div>

      <Dialog open={manualDialogOpen} onOpenChange={setManualDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Manual Early In</DialogTitle>
            <DialogDescription>This entry will be saved as approved.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div><label className="text-sm font-medium">Employee</label><EmployeeSelect employees={manualEmployees} value={manualForm.employeeId} onChange={(employeeId) => setManualForm((form) => ({ ...form, employeeId }))} /></div>
            <div><label className="text-sm font-medium">Date</label><Input type="date" value={manualForm.date} onChange={(event) => setManualForm((form) => ({ ...form, date: event.target.value }))} /></div>
            <div><label className="text-sm font-medium">Early In Minutes</label><Input type="number" min="1" step="1" value={manualForm.value} onChange={(event) => setManualForm((form) => ({ ...form, value: event.target.value }))} /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setManualDialogOpen(false)}>Cancel</Button><Button onClick={saveManualEntry}>Save Entry</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Modal */}
      <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
        <DialogContent className="w-[95vw] max-w-md rounded-lg">
          <DialogHeader>
            <DialogTitle>Edit Early In Minutes</DialogTitle>
            <DialogDescription>
              Update the early in minutes for {editingRecord?.date}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Early In Minutes
            </label>
            <Input
              type="number"
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              placeholder="Enter early in minutes"
            />
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={() => setEditModalOpen(false)} className="w-full sm:w-auto">
              Cancel
            </Button>
            <Button onClick={handleSaveEdit} className="bg-blue-600 hover:bg-blue-700 w-full sm:w-auto">
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default EarlyIn;
