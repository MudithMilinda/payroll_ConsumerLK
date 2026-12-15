// Frontend - components/LateAbsent.jsx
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
import { Eye, Check, X, Search, Edit2, Trash2, Plus, Upload, Download, Calendar as CalendarIcon } from "lucide-react";
import { toast } from "react-toastify";
import axios from "api/axios";
import EmployeeSelect from "components/EmployeeSelect";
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
      if (log.type === "late") {
        acc.totalLateMins += value;
        acc.totalLateAmount += amount;
      } else if (log.type === "absent") {
        acc.totalAbsents += value;
        acc.totalAbsentAmount += amount;
      }
      acc.totalAmount += amount;
      return acc;
    },
    { totalLateMins: 0, totalLateAmount: 0, totalAbsents: 0, totalAbsentAmount: 0, totalAmount: 0 }
  );
const getLateTierLabel = (minutes, tiers) => {
  minutes = Number(minutes);
  if (minutes <= 0) return '';
  for (const tier of tiers) {
    const start = Number(tier.start_minutes || tier.start_time);
    const end = tier.end_minutes !== null ? Number(tier.end_minutes) : Infinity;
    if (minutes >= start && minutes <= end) {
      return tier.end_minutes !== null ? `${start}–${end} mins` : `${start} mins and above`;
    }
  }
  return 'Unknown tier';
};
const LateAbsent = ({ mode = "late" }) => {
  const isLate = mode === "late";
  const deductionLabel = isLate ? "Late" : "Absent";
  const metricLabel = isLate ? "Late Minutes" : "Absent Days";
  const { canCreate, canEdit, canDelete, canApprove, canReject } = usePermissions();
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm] = useDebounce(searchTerm, 300);
  const [selectedDepartment, setSelectedDepartment] = useState("all");
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [activeView, setActiveView] = useState("overview");
  const [employees, setEmployees] = useState([]);
  const [employeeDetails, setEmployeeDetails] = useState(null);
  const [deductionTypes, setDeductionTypes] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [lateTiers, setLateTiers] = useState([]);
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
  const [editValue, setEditValue] = useState("");
  const [deductionDetailsModalOpen, setDeductionDetailsModalOpen] = useState(false);
  const [deductionDetails, setDeductionDetails] = useState([]);
  const [deductionDetailsLoading, setDeductionDetailsLoading] = useState(false);
  const [selectedDeductionType, setSelectedDeductionType] = useState("");
  const [viewingRecord, setViewingRecord] = useState(null);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [salaryPeriod, setSalaryPeriod] = useState(null);
  const [selectedPeriod, setSelectedPeriod] = useState(null);
  const [companySettings, setCompanySettings] = useState(null);
  const [manualEntries, setManualEntries] = useState([]);
  const [manualDialogOpen, setManualDialogOpen] = useState(false);
  const [manualSaving, setManualSaving] = useState(false);
  const [manualEmployees, setManualEmployees] = useState([]);
  const [manualForm, setManualForm] = useState({ employeeId: "", date: "", value: "" });
  const [manualImportDialogOpen, setManualImportDialogOpen] = useState(false);
  const [manualImportFile, setManualImportFile] = useState(null);
  const [manualImportRows, setManualImportRows] = useState([]);
  const [manualImporting, setManualImporting] = useState(false);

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

  // Fetch company settings (includes grace period, salary cycle config)
  useEffect(() => {
    const fetchCompanySettings = async () => {
      try {
        const res = await axios.get("/company-settings");
        setCompanySettings(res.data);
      } catch (err) {
        console.error("Failed to fetch company settings:", err);
      }
    };
    fetchCompanySettings();
  }, []);

  useEffect(() => {
    axios.get("/lateabsent/employees", { params: { type: mode } })
      .then((res) => setManualEmployees(res.data || []))
      .catch(() => toast.error("Failed to load employees for manual entry"));
  }, [mode]);

  // Fetch salary period for selected month/year (ALWAYS, not just current)
  useEffect(() => {
    if (!selectedMonth || !selectedYear) return;
    let active = true;

    const fetchPeriodForMonth = async () => {
      try {
        const res = await axios.get(`/company/${isLate ? "salary-period" : "absent-period"}/${selectedMonth}/${selectedYear}`);
        const periodData = res.data.data;
        if (active) setSelectedPeriod(periodData);
      } catch (err) {
        console.error("Failed to fetch salary period for selected month:", err);
      }
    };
    setSelectedPeriod(null);
    fetchPeriodForMonth();
    return () => { active = false; };
  }, [selectedMonth, selectedYear, isLate]);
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
  const totals = useMemo(() => calculateTotals(employeeDetails?.attendanceLog), [employeeDetails]);
  const filteredEmployees = useMemo(() => {
    const search = debouncedSearchTerm.trim().toLowerCase();

    return employees.filter(
      (emp) => {
        const searchableValues = [emp.name, emp.employeeId]
          .filter((value) => value !== null && value !== undefined)
          .map((value) => String(value).toLowerCase());

        return (
          searchableValues.some((value) => value.includes(search)) &&
          (selectedDepartment === "all" || emp.department === selectedDepartment)
        );
      }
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
    const fetchLateTiers = async () => {
      try {
        const token = localStorage.getItem("authToken");
        if (!token) return;
        const res = await axios.get("/late-deductions", {
          headers: { Authorization: `Bearer ${token}` },
        });
        setLateTiers(res.data || []);
      } catch (error) {
        console.error("Fetch Late Tiers Error:", error.message);
        toast.error("Failed to fetch late deduction tiers");
      }
    };
    fetchLateTiers();
  }, []);

  // Fetch data automatically (no need for manual initialization every time)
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

        // Use exact salary cycle period dates
        const params = { month: selectedMonth, year: selectedYear, type: mode };
        if (selectedPeriod) {
          params.dateFrom = selectedPeriod.period_start;
          params.dateTo = selectedPeriod.period_end;
        } else if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
          params.dateFrom = salaryPeriod.period_start;
          params.dateTo = salaryPeriod.period_end;
        }

        const [overviewRes, reportsRes] = await Promise.all([
          axios.get("/lateabsent/overview", {
            params,
            headers: { Authorization: `Bearer ${token}` },
          }),
          axios.get("/lateabsent/reports", {
            params,
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);
        setEmployees(overviewRes.data || []);
        setDeductionTypes(reportsRes.data || []);
      } catch (error) {
        console.error("Fetch Data Error:", error.message);
        if (error.response?.status === 403 && error.response?.data?.error) {
          toast.error(error.response.data.error);
        } else {
          toast.error("Failed to fetch late & absent data");
        }
      } finally {
        setLoading(false);
      }
    };

    // Only fetch if we have selectedMonth and selectedYear
    if (selectedMonth && selectedYear && (isLate || selectedPeriod)) {
      fetchData();
    }
  }, [selectedMonth, selectedYear, selectedPeriod, salaryPeriod, mode]);

  const getPeriodParams = () => {
    const params = { month: selectedMonth, year: selectedYear, type: mode };
    const period = selectedPeriod || (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString() ? salaryPeriod : null);
    if (period) {
      params.dateFrom = period.period_start;
      params.dateTo = period.period_end;
    }
    return params;
  };

  const fetchManualEntries = async () => {
    try {
      const res = await axios.get("/lateabsent/manual", { params: getPeriodParams() });
      setManualEntries(res.data || []);
    } catch (error) {
      toast.error(error.response?.data?.error || "Failed to load manual entries");
    }
  };

  useEffect(() => {
    if (selectedMonth && selectedYear) fetchManualEntries();
  // fetchManualEntries is recreated with filter state; these are its explicit inputs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMonth, selectedYear, selectedPeriod, salaryPeriod, mode]);

  const openManualEntry = () => {
    const defaultDate = selectedPeriod?.period_start || new Date().toISOString().slice(0, 10);
    setManualForm({ employeeId: "", date: defaultDate, value: "" });
    setManualDialogOpen(true);
  };

  const saveManualEntry = async () => {
    if (!manualForm.employeeId || !manualForm.date || !Number(manualForm.value)) {
      toast.error("Select an employee, date, and a valid value");
      return;
    }
    setManualSaving(true);
    try {
      await axios.post("/lateabsent/manual", {
        employeeId: manualForm.employeeId,
        date: manualForm.date,
        type: mode,
        value: Number(manualForm.value),
      });
      toast.success(`Manual ${deductionLabel.toLowerCase()} entry added`);
      setManualDialogOpen(false);
      await fetchManualEntries();
    } catch (error) {
      toast.error(error.response?.data?.error || "Failed to add manual entry");
    } finally {
      setManualSaving(false);
    }
  };

  const deleteManualEntry = async (id) => {
    if (!window.confirm("Delete this manual entry?")) return;
    try {
      await axios.delete(`/lateabsent/${id}`, { params: { type: mode } });
      toast.success("Manual entry deleted");
      await fetchManualEntries();
    } catch (error) {
      toast.error(error.response?.data?.error || "Failed to delete manual entry");
    }
  };

  const exportManualEntries = () => {
    const rows = manualEntries.map((entry) => ({
      Date: entry.date,
      "Employee Code": entry.employeeId,
      "Employee Name": entry.employeeName,
      Department: entry.department || "",
      [isLate ? "Late Minutes" : "Absent Days"]: Number(entry.deduction_value),
      Amount: Number(entry.amount),
      "Entry Type": "Manual",
    }));
    const sheet = XLSX.utils.json_to_sheet(rows.length ? rows : [{
      Date: "YYYY-MM-DD",
      "Employee Code": "EMP001",
      [isLate ? "Late Minutes" : "Absent Days"]: isLate ? 30 : 1,
    }]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, `Manual ${deductionLabel}`);
    XLSX.writeFile(book, `Manual_${deductionLabel}_${selectedYear}_${String(selectedMonth).padStart(2, "0")}.xlsx`);
  };

  const downloadManualTemplate = () => {
    const valueColumn = isLate ? "Late Minutes" : "Absent Days";
    const sheet = XLSX.utils.json_to_sheet([
      { "Employee Code": "EMP001", Date: "2026-10-01", [valueColumn]: isLate ? 30 : 1 },
      { "Employee Code": "EMP002", Date: "2026-10-02", [valueColumn]: isLate ? 15 : 0.5 },
    ]);
    sheet["!cols"] = [{ wch: 18 }, { wch: 16 }, { wch: 18 }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, `Manual ${deductionLabel}`);
    XLSX.writeFile(book, `Manual_${deductionLabel}_Import_Template.xlsx`);
  };

  const previewManualImport = async () => {
    const file = manualImportFile;
    if (!file) return;
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
      const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: "" });
      const valueColumn = isLate ? "Late Minutes" : "Absent Days";
      if (!rows.length) throw new Error("The selected file has no rows.");

      const prepared = rows.map((row, index) => {
        const employeeCode = String(row["Employee Code"] || row.EmployeeCode || "").trim();
        const value = Number(row[valueColumn] || row.Value || "");
        const date = row.Date instanceof Date ? row.Date.toISOString().slice(0, 10) : String(row.Date || "").slice(0, 10);
        return { rowNumber: index + 2, employeeCode, date, value: Number.isFinite(value) ? value : "" };
      });
      setManualImportRows(prepared);
    } catch (error) {
      toast.error(error.message || "Failed to read the Excel file");
    }
  };

  const confirmManualImport = async () => {
    const valueColumn = isLate ? "Late Minutes" : "Absent Days";
    const employeesByCode = new Map(manualEmployees.map((employee) => [String(employee.employeeId).trim().toLowerCase(), employee]));
    const invalid = manualImportRows.find((row) => !employeesByCode.get(String(row.employeeCode).trim().toLowerCase()) || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !Number(row.value) || Number(row.value) <= 0);
    if (invalid) {
      toast.error(`Fix row ${invalid.rowNumber}: Employee Code, Date, and ${valueColumn} are required.`);
      return;
    }
    setManualImporting(true);
    try {
      const results = await Promise.allSettled(manualImportRows.map((row) => axios.post("/lateabsent/manual", {
        employeeId: employeesByCode.get(String(row.employeeCode).trim().toLowerCase()).id,
        date: row.date,
        type: mode,
        value: Number(row.value),
      })));
      const failed = results.filter((result) => result.status === "rejected");
      await fetchManualEntries();
      if (failed.length) {
        toast.error(`${manualImportRows.length - failed.length} imported; ${failed.length} entries could not be added.`);
      } else {
        toast.success(`${manualImportRows.length} manual ${deductionLabel.toLowerCase()} entries imported and approved.`);
      }
      setManualImportFile(null);
      setManualImportRows([]);
      setManualImportDialogOpen(false);
    } catch (error) {
      toast.error(error.message || "Failed to import entries");
    } finally {
      setManualImporting(false);
    }
  };
  const handleInitializeMonthly = async () => {
    if (!isLate && !selectedPeriod) {
      toast.error("Absent deduction period is still loading.");
      return;
    }
    setInitializing(true);
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        toast.error("No authentication token. Please log in.");
        window.location.href = "/login";
        return;
      }

      // Use exact salary cycle period dates
      const payload = { month: selectedMonth, year: selectedYear, type: mode };
      if (selectedPeriod) {
        payload.dateFrom = selectedPeriod.period_start;
        payload.dateTo = selectedPeriod.period_end;
      } else if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        payload.dateFrom = salaryPeriod.period_start;
        payload.dateTo = salaryPeriod.period_end;
      }

      await axios.post(
        "/lateabsent/initialize-monthly",
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success(`${deductionLabel} deduction records initialized/updated from attendance`);

      const fetchParams = { month: selectedMonth, year: selectedYear, type: mode };
      if (payload.dateFrom) {
        fetchParams.dateFrom = payload.dateFrom;
        fetchParams.dateTo = payload.dateTo;
      }

      const res = await axios.get("/lateabsent/overview", {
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
  const handleViewDetails = async (employee) => {
    if (!isLate && !selectedPeriod) return;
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
      const params = { month: selectedMonth, year: selectedYear, type: mode };
      if (!isLate && selectedPeriod) {
        params.dateFrom = selectedPeriod.period_start;
        params.dateTo = selectedPeriod.period_end;
      } else if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        params.dateFrom = salaryPeriod.period_start;
        params.dateTo = salaryPeriod.period_end;
      }

      const res = await axios.get(`/lateabsent/employee/${employee.id}`, {
        params,
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployeeDetails(res.data || null);
    } catch (error) {
      console.error("Fetch Employee Details Error:", error.message);
      if (error.response?.status === 403 && error.response?.data?.error) {
        toast.error(error.response.data.error);
      } else {
        toast.error("Failed to fetch employee deduction details");
      }
    } finally {
      setLoading(false);
    }
  };
  const handleApprove = async (employeeId) => {
    if (!isLate && !selectedPeriod) return;
    if (!canApprove(mode)) {
      toast.error("You do not have permission to approve deductions");
      return;
    }
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        toast.error("No authentication token. Please log in.");
        window.location.href = "/login";
        return;
      }
      const payload = { month: selectedMonth, year: selectedYear, type: mode };
      if (!isLate && selectedPeriod) {
        payload.dateFrom = selectedPeriod.period_start;
        payload.dateTo = selectedPeriod.period_end;
      } else if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        payload.dateFrom = salaryPeriod.period_start;
        payload.dateTo = salaryPeriod.period_end;
      }

      await axios.post(
        `/lateabsent/approve/${employeeId}`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success("Deductions approved successfully");

      const fetchParams = { month: selectedMonth, year: selectedYear, type: mode };
      if (payload.dateFrom) {
        fetchParams.dateFrom = payload.dateFrom;
        fetchParams.dateTo = payload.dateTo;
      }

      const res = await axios.get("/lateabsent/overview", {
        params: fetchParams,
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployees(res.data || []);
      if (selectedEmployee?.id === employeeId) {
        handleViewDetails(selectedEmployee);
      }
    } catch (error) {
      console.error("Approve Deductions Error:", error.message);
      toast.error(error.response?.data?.message || error.response?.data?.error || "Failed to approve deductions");
    }
  };
  const handleReject = async (employeeId) => {
    if (!isLate && !selectedPeriod) return;
    if (!canReject(mode)) {
      toast.error("You do not have permission to reject deductions");
      return;
    }
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        toast.error("No authentication token. Please log in.");
        window.location.href = "/login";
        return;
      }
      const payload = { month: selectedMonth, year: selectedYear, type: mode };
      if (!isLate && selectedPeriod) {
        payload.dateFrom = selectedPeriod.period_start;
        payload.dateTo = selectedPeriod.period_end;
      } else if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        payload.dateFrom = salaryPeriod.period_start;
        payload.dateTo = salaryPeriod.period_end;
      }

      await axios.post(
        `/lateabsent/reject/${employeeId}`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success("Deductions rejected successfully");

      const fetchParams = { month: selectedMonth, year: selectedYear, type: mode };
      if (payload.dateFrom) {
        fetchParams.dateFrom = payload.dateFrom;
        fetchParams.dateTo = payload.dateTo;
      }

      const res = await axios.get("/lateabsent/overview", {
        params: fetchParams,
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployees(res.data || []);
      if (selectedEmployee?.id === employeeId) {
        handleViewDetails(selectedEmployee);
      }
    } catch (error) {
      console.error("Reject Deductions Error:", error.message);
      toast.error(error.response?.data?.message || error.response?.data?.error || "Failed to reject deductions");
    }
  };
  const handleApproveRecord = async (recordId) => {
    if (!canApprove(mode)) {
      toast.error("You do not have permission to approve deductions");
      return;
    }
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        toast.error("No authentication token. Please log in.");
        return;
      }
      await axios.post(
        `/lateabsent/approve-record/${recordId}`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success("Record approved successfully");
      if (employeeDetails) handleViewDetails(employeeDetails);
    } catch (error) {
      console.error("Approve Record Error:", error.message);
      toast.error(error.response?.data?.message || error.response?.data?.error || "Failed to approve record");
    }
  };

  const handleRejectRecord = async (recordId) => {
    if (!canReject(mode)) {
      toast.error("You do not have permission to reject deductions");
      return;
    }
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        toast.error("No authentication token. Please log in.");
        return;
      }
      await axios.post(
        `/lateabsent/reject-record/${recordId}`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success("Record rejected successfully");
      if (employeeDetails) handleViewDetails(employeeDetails);
    } catch (error) {
      console.error("Reject Record Error:", error.message);
      toast.error(error.response?.data?.message || error.response?.data?.error || "Failed to reject record");
    }
  };

  const handleEditRecord = (record) => {
    setEditingRecord(record);
    setEditValue(record.deductionValue.toString());
    setEditModalOpen(true);
  };
  const handleSaveEdit = async () => {
    if (!editingRecord || !editValue || isNaN(editValue) || Number(editValue) < 0) {
      toast.error("Invalid deduction value");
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
        `/lateabsent/update/${employeeDetails.id}`,
        { date: editingRecord.date, type: editingRecord.type, value: Number(editValue) },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success("Deduction record updated successfully");
      setEditModalOpen(false);
      handleViewDetails(employeeDetails);
    } catch (error) {
      console.error("Update Deduction Record Error:", error.message);
      if (error.response?.status === 403 && error.response?.data?.error) {
        toast.error(error.response.data.error);
      } else {
        toast.error(error.response?.data?.error || "Failed to update deduction record");
      }
    }
  };
  const handleDeleteRecord = (recordId) => {
    if (!recordId) {
      toast.error("Cannot delete pending record");
      return;
    }
    const ToastConfirm = ({ closeToast }) => (
      <div className="flex flex-col gap-2">
        <p>Are you sure you want to delete this deduction record?</p>
        <div className="flex justify-end gap-2">
          <button
            className="px-3 py-1 bg-gray-200 rounded"
            onClick={closeToast}
          >
            Cancel
          </button>
          <button
            className="px-3 py-1 text-white bg-red-600 rounded"
            onClick={async () => {
              try {
                const token = localStorage.getItem("authToken");
                await axios.delete(`/lateabsent/${recordId}`, {
                  headers: { Authorization: `Bearer ${token}` },
                });
                toast.success("Deduction record deleted");
                handleViewDetails(employeeDetails);
              } catch (err) {
                if (err.response?.status === 403 && err.response?.data?.error) {
                  toast.error(err.response.data.error);
                } else {
                  toast.error("Failed to delete deduction record");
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
  const handleViewDeductionTypeDetails = async (type) => {
    setSelectedDeductionType(type);
    setDeductionDetailsLoading(true);
    setDeductionDetailsModalOpen(true);

    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        toast.error("No authentication token. Please log in.");
        window.location.href = "/login";
        return;
      }

      const params = { month: selectedMonth, year: selectedYear, type };
      if (!isLate && selectedPeriod) {
        params.dateFrom = selectedPeriod.period_start;
        params.dateTo = selectedPeriod.period_end;
      } else if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        params.dateFrom = salaryPeriod.period_start;
        params.dateTo = salaryPeriod.period_end;
      }

      const res = await axios.get("/lateabsent/reports/details", {
        params,
        headers: { Authorization: `Bearer ${token}` },
      });

      setDeductionDetails(res.data || []);
    } catch (error) {
      console.error("Fetch Deduction Type Details Error:", error.message);

      if (error.response?.status === 403 && error.response?.data?.error) {
        toast.error(error.response.data.error);
      } else {
        toast.error("Failed to fetch deduction type details");
      }
    } finally {
      setDeductionDetailsLoading(false);
    }
  };

  const canInitMode = canCreate(mode);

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
          {canInitMode && (
            <button
              type="button"
              onClick={handleInitializeMonthly}
              disabled={initializing || loading}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm transition-all active:scale-[0.98] disabled:opacity-50"
            >
              <span className="whitespace-nowrap">
                {initializing ? "Initializing..." : `Initialize ${deductionLabel} from Attendance`}
              </span>
            </button>
          )}
        </div>
      ),
    },
    [canInitMode, initializing, loading, deductionLabel, selectedMonth, selectedYear, selectedPeriod, salaryPeriod, isLate]
  );

  return (
    <div className="min-h-screen">
      <div className="w-full space-y-4 overflow-x-hidden">
        {isLate && salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString() && (
          <Badge variant="secondary" className="flex items-center gap-1 font-medium bg-blue-50 text-blue-700 border-blue-100 w-fit">
            <CalendarIcon className="h-3 w-3" />
            {salaryPeriod.display_text}
          </Badge>
        )}
        {!isLate && selectedPeriod && <Badge variant="secondary" className="bg-blue-50 text-blue-700 border-blue-100">Absent cycle: {selectedPeriod.period_start} to {selectedPeriod.period_end}</Badge>}

        {/* Info Banner */}
        {!loading && employees.length === 0 && (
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
                  Click &quot;Initialize {deductionLabel} from Attendance&quot; to load {deductionLabel.toLowerCase()} records from attendance data.
                  Records will be saved automatically and persist after refresh.
                </p>
              </div>
            </div>
          </motion.div>
        )}

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <Tabs value={activeView} onValueChange={setActiveView} className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="overview" className="text-xs sm:text-sm">Overview</TabsTrigger>
              <TabsTrigger value="details" className="text-xs sm:text-sm">Employee Details</TabsTrigger>
              <TabsTrigger value="manual" className="text-xs sm:text-sm">Manual Enter</TabsTrigger>
            </TabsList>
            <TabsContent value="overview" className="space-y-6">
              <Card>
                <CardHeader className="px-3 sm:px-6">
                  <CardTitle className="text-lg sm:text-xl">
                    {deductionLabel} Overview — {months.find((m) => m.value === selectedMonth)?.label} {selectedYear}
                  </CardTitle>
                  <CardDescription>
                    Employees with {deductionLabel.toLowerCase()} records in the selected period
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
                        <span className="text-sm text-muted-foreground whitespace-nowrap">
                          entries
                        </span>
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
                    <Table className="min-w-[860px]">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Employee Name</TableHead>
                          <TableHead>Department</TableHead>
                          <TableHead>Total {metricLabel}</TableHead>
                          <TableHead>Total {deductionLabel} Amount</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {loading ? (
                          <TableRow>
                            <TableCell colSpan={6} className="py-8 text-center">Loading...</TableCell>
                          </TableRow>
                        ) : pagedEmployees.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={6}
                              className="py-8 text-center text-muted-foreground"
                            >
                              No deduction records found.
                            </TableCell>
                          </TableRow>
                        ) : (
                          pagedEmployees.map((employee, index) => (
                            <TableRow key={employee.id}>
                              <TableCell className="font-medium">
                                {employee.name}
                              </TableCell>
                              <TableCell>{employee.department || "—"}</TableCell>
                              <TableCell>{isLate ? `${formatNumber(employee.totalLateMins)} mins` : `${formatNumber(employee.totalAbsents)} days`}</TableCell>
                              <TableCell>{formatNumber(isLate ? employee.totalLateAmount : employee.totalAbsentAmount)}</TableCell>
                              <TableCell><StatusBadge status={employee.status} /></TableCell>
                              <TableCell>
                                <div className="flex gap-2">
                                  <Button size="sm" variant="outline" onClick={() => handleViewDetails(employee)}>
                                    <Eye className="w-4 h-4" />
                                  </Button>
                                  {(employee.status === "pending" || employee.status === "mixed") && (
                                    <>
                                      {canApprove(mode) && (
                                        <Button size="sm" variant="outline" onClick={() => handleApprove(employee.id)}>
                                          <Check className="w-4 h-4" />
                                        </Button>
                                      )}
                                      {canReject(mode) && (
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
                  <CardTitle className="text-lg sm:text-xl">Employee-Wise Deduction Details</CardTitle>
                  <CardDescription>
                    Detailed deduction breakdown for {employeeDetails?.name || "selected employee"}.
                  </CardDescription>
                </CardHeader>
                <CardContent className="px-3 sm:px-6">
                  {loading ? (
                    <div className="py-12 text-center">Loading details...</div>
                  ) : !employeeDetails ? (
                    <div className="py-12 text-center">
                      <p className="text-muted-foreground">
                        Select an employee from the Overview tab to view details
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      <div className="p-4 rounded-lg bg-muted/50">
                        <div className="flex flex-col sm:flex-row items-start justify-between gap-3">
                          <div>
                            <h3 className="text-lg font-semibold">{employeeDetails.name}</h3>
                            <p className="text-sm text-muted-foreground">
                              ID: {employeeDetails.employeeId} | {employeeDetails.department || "—"}
                            </p>
                          </div>
                          <div className="flex gap-2 w-full sm:w-auto">
                            {canApprove(mode) && (
                              <Button size="sm" variant="outline" onClick={() => handleApprove(employeeDetails.id)} className="flex-1 sm:flex-none">
                                <Check className="w-4 h-4 mr-1" /> Approve All
                              </Button>
                            )}
                            {canReject(mode) && (
                              <Button size="sm" variant="outline" onClick={() => handleReject(employeeDetails.id)} className="flex-1 sm:flex-none">
                                <X className="w-4 h-4 mr-1" /> Reject All
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                      <div>
                        <h4 className="mb-4 font-semibold text-md">Deduction Breakdown by Date</h4>
                        <div className="overflow-x-auto border rounded-lg -mx-3 sm:mx-0 px-3 sm:px-0">
                          <Table className="min-w-[760px]">
                            <TableHeader>
                              <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead>Deduction Value</TableHead>
                                <TableHead>Tier/Rate</TableHead>
                                <TableHead>Amount</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Actions</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {(employeeDetails.attendanceLog || []).length === 0 ? (
                                <TableRow>
                                  <TableCell colSpan={7} className="py-8 text-center">No deduction entries</TableCell>
                                </TableRow>
                              ) : (
                                employeeDetails.attendanceLog.map((log) => (
                                  <TableRow key={log.id || `${log.date}-${log.type}`}>
                                    <TableCell>{log.date}</TableCell>
                                    <TableCell>
                                      <Badge variant="secondary">{log.type}</Badge>
                                    </TableCell>
                                    <TableCell>
                                      {log.type === "late"
                                        ? `${formatNumber(log.deductionValue)} mins ${log.rate === 0 ? `(${getLateTierLabel(log.deductionValue, lateTiers)})` : ''}`
                                        : log.deductionValue}
                                    </TableCell>
                                    <TableCell>{(log.type === "late" && log.rate === 0) ? "Tiered" : formatNumber(log.rate)}</TableCell>
                                    <TableCell>{formatNumber(log.amount)}</TableCell>
                                    <TableCell><StatusBadge status={log.status} /></TableCell>
                                    <TableCell>
                                      <div className="flex gap-2">
                                        {canEdit(mode) && (
                                          <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => handleViewRecord(log)}
                                          >
                                            <Eye className="w-4 h-4 text-blue-500" />
                                          </Button>
                                        )}
                                        {(log.status === "pending" || log.status === "mixed") && (
                                          <>
                                            {canApprove(mode) && (
                                              <Button
                                                size="sm"
                                                variant="ghost"
                                                onClick={() => handleApproveRecord(log.id)}
                                              >
                                                <Check className="w-4 h-4 text-emerald-600" />
                                              </Button>
                                            )}
                                            {canReject(mode) && (
                                              <Button
                                                size="sm"
                                                variant="ghost"
                                                onClick={() => handleRejectRecord(log.id)}
                                              >
                                                <X className="w-4 h-4 text-red-600" />
                                              </Button>
                                            )}
                                          </>
                                        )}
                                        {canDelete(mode) && (
                                          <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => handleDeleteRecord(log.id)}
                                          >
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
                      </div>
                      <div className="p-4 rounded-lg bg-primary/5">
                        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                          {isLate && <div>
                            <p className="text-sm text-muted-foreground">Total Late Mins</p>
                            <p className="text-lg font-semibold">{formatNumber(totals.totalLateMins)} mins</p>
                          </div>}
                          {isLate && <div>
                            <p className="text-sm text-muted-foreground">Total Late Amount</p>
                            <p className="text-lg font-semibold">{formatNumber(totals.totalLateAmount)}</p>
                          </div>}
                          {!isLate && <div>
                            <p className="text-sm text-muted-foreground">Total Absents</p>
                            <p className="text-lg font-semibold">{totals.totalAbsents} days</p>
                          </div>}
                          {!isLate && <div>
                            <p className="text-sm text-muted-foreground">Total Absent Amount</p>
                            <p className="text-lg font-semibold">{formatNumber(totals.totalAbsentAmount)}</p>
                          </div>}
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="manual" className="space-y-6">
              <Card>
                <CardHeader className="px-3 sm:px-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <CardTitle className="text-lg sm:text-xl">Manual {deductionLabel} Entries</CardTitle>
                      <CardDescription>Direct manual {deductionLabel.toLowerCase()} deduction entries for specific dates.</CardDescription>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {canCreate(mode) && <Button className="bg-slate-900 hover:bg-slate-800 text-white" onClick={() => { setManualImportFile(null); setManualImportRows([]); setManualImportDialogOpen(true); }}><Upload className="w-4 h-4 mr-1.5" /> Import</Button>}
                      <Button className="bg-slate-900 hover:bg-slate-800 text-white" onClick={exportManualEntries}><Download className="w-4 h-4 mr-1.5" /> Export</Button>
                      {canCreate(mode) && (
                        <Button onClick={openManualEntry} className="w-full sm:w-auto bg-slate-900 hover:bg-slate-800 text-white">
                          <Plus className="w-4 h-4 mr-1.5" /> Add Manual Entry
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="px-3 sm:px-6">
                  <div className="overflow-x-auto border rounded-lg">
                    <Table className="min-w-[760px]">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Date</TableHead>
                          <TableHead>Employee Code</TableHead>
                          <TableHead>Employee Name</TableHead>
                          <TableHead>Department</TableHead>
                          <TableHead>{isLate ? "Late Minutes" : "Absent Days"}</TableHead>
                          <TableHead>Amount</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {manualEntries.length === 0 ? (
                          <TableRow><TableCell colSpan={7} className="py-10 text-center text-muted-foreground">No manual {deductionLabel.toLowerCase()} entries created.</TableCell></TableRow>
                        ) : manualEntries.map((entry) => (
                          <TableRow key={entry.id}>
                            <TableCell>{entry.date}</TableCell>
                            <TableCell>{entry.employeeId}</TableCell>
                            <TableCell className="font-medium">{entry.employeeName}</TableCell>
                            <TableCell>{entry.department || "—"}</TableCell>
                            <TableCell>{isLate ? `${formatNumber(entry.deduction_value)} mins` : `${formatNumber(entry.deduction_value)} days`}</TableCell>
                            <TableCell>{formatNumber(entry.amount)}</TableCell>
                            <TableCell>{canDelete(mode) && <Button size="sm" variant="ghost" onClick={() => deleteManualEntry(entry.id)}><Trash2 className="w-4 h-4 text-red-600" /></Button>}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
              <div className="hidden">
              <Card>
                <CardHeader className="px-3 sm:px-6">
                  <CardTitle className="text-lg sm:text-xl">Deduction-Type Wise Reports</CardTitle>
                  <CardDescription>Analysis grouped by deduction types and rates</CardDescription>
                </CardHeader>
                <CardContent className="px-3 sm:px-6">
                  <div className="overflow-x-auto border rounded-lg -mx-3 sm:mx-0 px-3 sm:px-0">
                    <Table className="min-w-[640px]">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Deduction Type</TableHead>
                          <TableHead>Total Value</TableHead>
                          <TableHead>Employees Involved</TableHead>
                          <TableHead>Total Amount</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {loading ? (
                          <TableRow>
                            <TableCell colSpan={5} className="py-8 text-center">Loading...</TableCell>
                          </TableRow>
                        ) : (deductionTypes || []).length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={5} className="py-8 text-center">No report data</TableCell>
                          </TableRow>
                        ) : (
                          deductionTypes.map((type) => (
                            <TableRow key={type.type}>
                              <TableCell>
                                <Badge variant="outline" className="font-medium">
                                  {type.type}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                {type.type === "late"
                                  ? `${formatNumber(type.totalValue)} mins`
                                  : `${type.totalValue} days`}
                              </TableCell>
                              <TableCell>{type.employeesInvolved}</TableCell>
                              <TableCell>{formatNumber(type.totalAmount)}</TableCell>
                              <TableCell>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleViewDeductionTypeDetails(type.type)}
                                >
                                  <Eye className="w-4 h-4 mr-2" />
                                  View Details
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                  <div className="grid grid-cols-1 gap-4 mt-6 sm:grid-cols-3">
                    {isLate && <Card>
                      <CardContent className="p-4">
                        <div className="text-center">
                          <p className="text-2xl font-bold text-primary">
                            {formatNumber(
                              deductionTypes.find((t) => t.type === "late")?.totalValue || 0
                            )}{" "}
                            mins
                          </p>
                          <p className="text-sm text-muted-foreground">Total Late Minutes</p>
                        </div>
                      </CardContent>
                    </Card>}
                    {!isLate && <Card>
                      <CardContent className="p-4">
                        <div className="text-center">
                          <p className="text-2xl font-bold text-orange-600">
                            {
                              deductionTypes.find((t) => t.type === "absent")?.totalValue || 0
                            }{" "}
                            days
                          </p>
                          <p className="text-sm text-muted-foreground">Total Absent Days</p>
                        </div>
                      </CardContent>
                    </Card>}
                    <Card>
                      <CardContent className="p-4">
                        <div className="text-center">
                          <p className="text-2xl font-bold text-red-600">
                            {formatNumber(
                              deductionTypes.reduce((sum, t) => sum + Number(t.totalAmount || 0), 0)
                            )}
                          </p>
                          <p className="text-sm text-muted-foreground">Total Deduction Cost</p>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </CardContent>
              </Card>
              </div>
            </TabsContent>
          </Tabs>
        </motion.div>
        <Dialog open={manualImportDialogOpen} onOpenChange={setManualImportDialogOpen}>
          <DialogContent className="w-[95vw] max-w-2xl rounded-lg">
            <DialogHeader>
              <DialogTitle>Import Manual {deductionLabel} Deductions</DialogTitle>
              <DialogDescription>Upload a .csv, .xls, or .xlsx file to bulk import manual {deductionLabel.toLowerCase()} records.</DialogDescription>
            </DialogHeader>
            <div className="space-y-5">
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
                <p className="mb-2 font-semibold">Important Notice</p>
                <ul className="list-disc space-y-1 pl-5">
                  <li><strong>Date:</strong> use YYYY-MM-DD format, e.g. 2026-10-01.</li>
                  <li><strong>Employee Code:</strong> must match an active employee code in the system.</li>
                  <li><strong>{isLate ? "Late Minutes" : "Absent Days"}:</strong> enter a positive numeric value only.</li>
                </ul>
              </div>
              {manualImportRows.length === 0 ? <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <span className="font-medium text-slate-600">Step 1: Download Format</span>
                  <Button variant="outline" onClick={downloadManualTemplate}><Download className="mr-2 h-4 w-4" /> Template</Button>
                </div>
                <div className="mt-4">
                  <label className="mb-2 block font-medium text-slate-600">Step 2: Upload File</label>
                  <Input type="file" accept=".xlsx,.xls,.csv" onChange={(event) => { setManualImportFile(event.target.files?.[0] || null); setManualImportRows([]); }} />
                  {manualImportFile && <p className="mt-2 text-sm text-slate-500">Selected: {manualImportFile.name}</p>}
                </div>
              </div> : <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="font-medium">Preview — edit rows before confirming</p>
                  <Button variant="outline" size="sm" onClick={() => setManualImportRows([])}>Choose another file</Button>
                </div>
                <div className="max-h-72 overflow-auto rounded-lg border">
                  <Table className="min-w-[620px]">
                    <TableHeader><TableRow><TableHead>Row</TableHead><TableHead>Employee Code</TableHead><TableHead>Date</TableHead><TableHead>{isLate ? "Late Minutes" : "Absent Days"}</TableHead></TableRow></TableHeader>
                    <TableBody>{manualImportRows.map((row, index) => (
                      <TableRow key={row.rowNumber}>
                        <TableCell>{row.rowNumber}</TableCell>
                        <TableCell><Input value={row.employeeCode} onChange={(event) => setManualImportRows((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, employeeCode: event.target.value } : item))} /></TableCell>
                        <TableCell><Input type="date" value={row.date} onChange={(event) => setManualImportRows((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, date: event.target.value } : item))} /></TableCell>
                        <TableCell><Input type="number" min="0.01" step={isLate ? "1" : "0.5"} value={row.value} onChange={(event) => setManualImportRows((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, value: event.target.value } : item))} /></TableCell>
                      </TableRow>
                    ))}</TableBody>
                  </Table>
                </div>
              </div>}
            </div>
            <DialogFooter className="flex-col gap-2 sm:flex-row">
              <Button variant="outline" onClick={() => { setManualImportFile(null); setManualImportRows([]); setManualImportDialogOpen(false); }} className="w-full sm:w-auto">Cancel</Button>
              {manualImportRows.length === 0 ? <Button onClick={previewManualImport} disabled={!manualImportFile} className="w-full sm:w-auto">Preview</Button> : <Button onClick={confirmManualImport} disabled={manualImporting} className="w-full sm:w-auto">{manualImporting ? "Importing..." : "Confirm & Import"}</Button>}
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog open={manualDialogOpen} onOpenChange={setManualDialogOpen}>
          <DialogContent className="w-[95vw] max-w-md rounded-lg">
            <DialogHeader>
              <DialogTitle>Add Manual {deductionLabel} Entry</DialogTitle>
              <DialogDescription>
                Enter a {isLate ? "late-minute" : "absent-day"} deduction for one employee. It will be created with Approved status.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium">Employee</label>
                <EmployeeSelect employees={manualEmployees} value={manualForm.employeeId} onChange={(employeeId) => setManualForm((form) => ({ ...form, employeeId }))} />
              </div>
              <div>
                <label className="text-sm font-medium">Date</label>
                <Input type="date" value={manualForm.date} onChange={(event) => setManualForm((form) => ({ ...form, date: event.target.value }))} />
              </div>
              <div>
                <label className="text-sm font-medium">{isLate ? "Late Minutes" : "Absent Days"}</label>
                <Input type="number" min="0.01" step={isLate ? "1" : "0.5"} placeholder={isLate ? "e.g. 30" : "e.g. 1 or 0.5"} value={manualForm.value} onChange={(event) => setManualForm((form) => ({ ...form, value: event.target.value }))} />
              </div>
            </div>
            <DialogFooter className="flex-col gap-2 sm:flex-row">
              <Button variant="outline" onClick={() => setManualDialogOpen(false)} className="w-full sm:w-auto">Cancel</Button>
              <Button onClick={saveManualEntry} disabled={manualSaving} className="w-full sm:w-auto">{manualSaving ? "Saving..." : "Save Entry"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
          <DialogContent className="w-[95vw] max-w-md rounded-lg">
            <DialogHeader>
              <DialogTitle>Edit Deduction Record</DialogTitle>
              <DialogDescription>
                Modify the {editingRecord?.type === "late" ? "late minutes" : "absent days"} for the selected date. Changes will set the record status to pending.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium">Date</label>
                <Input value={editingRecord?.date || ""} disabled />
              </div>
              <div>
                <label className="text-sm font-medium">
                  Deduction Value ({editingRecord?.type === "late" ? "minutes" : "days"})
                </label>
                <Input
                  type="number"
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  placeholder="Enter deduction value"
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
              <DialogTitle>Deduction Record Details</DialogTitle>
            </DialogHeader>
            {viewingRecord && (
              <div className="space-y-4">
                <div className="p-4 rounded-lg bg-gray-50">
                  <p className="font-semibold">Date</p>
                  <p>{viewingRecord.date}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm sm:text-base">
                  <p className="font-semibold">Deduction Value</p>
                  <p>
                    {formatNumber(viewingRecord.deductionValue)}{" "}
                    {viewingRecord.type === "late" ? `mins (${getLateTierLabel(viewingRecord.deductionValue, lateTiers)})` : "day(s)"}
                  </p>
                  <p className="font-semibold">Type</p>
                  <p>{viewingRecord.type}</p>
                  <p className="font-semibold">Tier/Rate</p>
                  <p>{viewingRecord.type === "late" ? "Tiered" : formatNumber(viewingRecord.rate)}</p>
                  <p className="font-semibold">Amount</p>
                  <p>{formatNumber(viewingRecord.amount)}</p>
                  <p className="font-semibold">Status</p>
                  <p><StatusBadge status={viewingRecord.status} /></p>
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
        <Dialog open={deductionDetailsModalOpen} onOpenChange={setDeductionDetailsModalOpen}>
          <DialogContent className="w-[95vw] max-w-4xl rounded-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{selectedDeductionType} Details</DialogTitle>
              <DialogDescription>
                Detailed breakdown of {selectedDeductionType} deduction records for{" "}
                {months.find((m) => m.value === selectedMonth)?.label} {selectedYear}.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-4">
              {deductionDetailsLoading ? (
                <div className="py-8 text-center">Loading details...</div>
              ) : deductionDetails.length === 0 ? (
                <div className="py-8 text-center">No records found for {selectedDeductionType} deductions.</div>
              ) : (
                <div className="overflow-x-auto border rounded-lg">
                  <Table className="min-w-[720px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee Name</TableHead>
                        <TableHead>Department</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>{selectedDeductionType === "late" ? "Late Minutes" : "Absent Days"}</TableHead>
                        <TableHead>Tier/Rate</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {deductionDetails.map((record) => (
                        <TableRow key={record.id}>
                          <TableCell>{record.employeeName}</TableCell>
                          <TableCell>{record.department || "N/A"}</TableCell>
                          <TableCell>{record.date}</TableCell>
                          <TableCell>
                            {selectedDeductionType === "late"
                              ? `${formatNumber(record.deduction_value)} mins (${getLateTierLabel(record.deduction_value, lateTiers)})`
                              : record.deduction_value}
                          </TableCell>
                          <TableCell>{selectedDeductionType === "late" ? "Tiered" : formatNumber(record.rate)}</TableCell>
                          <TableCell>{formatNumber(record.amount)}</TableCell>
                          <TableCell><StatusBadge status={record.status} /></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeductionDetailsModalOpen(false)} className="w-full sm:w-auto">
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
export default LateAbsent;
