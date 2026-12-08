import React, { useState, useEffect, useMemo, useCallback } from "react";
import { usePageHeader } from "components/AppPageHeader";
import EmployeeSelect from "components/EmployeeSelect";
import axios from "api/axios";
import { toast, ToastContainer } from "react-toastify";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { format } from "date-fns";
import { formatCompanyDate } from "utils/dateFormat";
import {
  Plus,
  Search,
  History,
  Edit3,
  Trash2,
  Calendar as CalendarIcon,
  TrendingUp,
  Upload,
  Download,
  ChevronDown,
} from "lucide-react";
import * as XLSX from "xlsx";
import usePermissions from "hooks/usePermissions";

import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/Table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "components/ui/Dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "components/ui/Form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/Select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "components/ui/Card";
import { Calendar } from "components/ui/Calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "components/ui/Popover";
import { Badge } from "components/ui/Badge";
import { Textarea } from "components/ui/Textarea";
import { cn } from "lib/utils";

const salarySchema = z
  .object({
    employee_id: z.string().min(1, "Employee is required"),
    salary_type: z.enum(["Monthly", "Daily", "Shift", "Hourly", "Hybrid"]),
    base_amount: z.coerce
      .number()
      .min(0, "Base amount must be non-negative")
      .optional(),
    daily_rate: z.coerce
      .number()
      .min(0, "Daily rate must be non-negative")
      .optional(),
    shift_rate: z.coerce
      .number()
      .min(0, "Shift rate must be non-negative")
      .optional(),
    hourly_rate: z.coerce
      .number()
      .min(0, "Hourly rate must be non-negative")
      .optional(),
    base_days: z.coerce
      .number()
      .int()
      .min(0, "Included days must be non-negative")
      .optional(),
    extra_day_rate: z.coerce
      .number()
      .min(0, "Extra day rate must be non-negative")
      .optional(),
    effective_from: z.date({
      required_error: "Effective date is required",
    }),
    effective_to: z.date().optional(),
    notes: z.string().optional(),
    // Kept permissive here on purpose — incomplete rows (empty type / 0 amount)
    // are filtered out in onSubmit before the payload is built, with a toast
    // warning, instead of blocking the whole form with an array validation error.
    incentives: z
      .array(
        z.object({
          incentive_type_id: z.string().optional(),
          amount: z.coerce.number().optional(),
        })
      )
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.salary_type === "Monthly") {
      if (data.base_amount == null || Number(data.base_amount) <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["base_amount"],
          message: "Monthly amount is required",
        });
      }
    }

    if (data.salary_type === "Daily") {
      if (data.daily_rate == null || Number(data.daily_rate) <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["daily_rate"],
          message: "Daily rate is required",
        });
      }
    }

    if (data.salary_type === "Shift") {
      if (data.shift_rate == null || Number(data.shift_rate) <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["shift_rate"],
          message: "Shift rate is required",
        });
      }
    }

    if (data.salary_type === "Hourly") {
      if (data.hourly_rate == null || Number(data.hourly_rate) <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["hourly_rate"],
          message: "Hourly rate is required",
        });
      }
    }

    if (data.salary_type === "Hybrid") {
      if (data.base_amount == null || Number(data.base_amount) <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["base_amount"],
          message: "Base amount is required",
        });
      }

      if (data.base_days == null || Number(data.base_days) < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["base_days"],
          message: "Included days is required",
        });
      }

      if (data.extra_day_rate == null || Number(data.extra_day_rate) < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["extra_day_rate"],
          message: "Extra day rate is required",
        });
      }
    }
  });

const createSalaryDefaultValues = () => ({
  employee_id: "",
  salary_type: "Monthly",
  base_amount: 0,
  daily_rate: 0,
  shift_rate: 0,
  hourly_rate: 0,
  base_days: 0,
  extra_day_rate: 0,
  effective_from: new Date(),
  effective_to: undefined,
  notes: "",
  incentives: [],
});

const BasicSalary = () => {
  const { canCreate, canEdit, canDelete } = usePermissions();
  const [employees, setEmployees] = useState([]);
  const [salaryData, setSalaryData] = useState([]);
  const [salaryHistory, setSalaryHistory] = useState([]);
  const [salaryChangeHistory, setSalaryChangeHistory] = useState([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [departments, setDepartments] = useState([]);
  const [incentiveTypes, setIncentiveTypes] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDepartment, setSelectedDepartment] = useState("all");
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [isIncrementModalOpen, setIsIncrementModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingSalary, setEditingSalary] = useState(null);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [activeTab, setActiveTab] = useState("salaries"); // 'salaries' | 'incentives'
  const [selectedIncentiveMonth, setSelectedIncentiveMonth] = useState("all");
  const [incentiveBreakdownData, setIncentiveBreakdownData] = useState([]);
  const [incentiveChangesByEmployee, setIncentiveChangesByEmployee] = useState({});
  const [isIncentiveBreakdownLoading, setIsIncentiveBreakdownLoading] = useState(false);
  const [expandedIncentiveEmployeeId, setExpandedIncentiveEmployeeId] = useState(null);

  const form = useForm({
    resolver: zodResolver(salarySchema),
    defaultValues: createSalaryDefaultValues(),
  });

  const salaryType = form.watch("salary_type");
  const watchEmployeeId = form.watch("employee_id");

  useEffect(() => {
    if (watchEmployeeId && !editingSalary) {
      const emp = employees.find(
        (e) => e.id.toString() === watchEmployeeId.toString()
      );
      if (emp && emp.salary_type) {
        form.setValue("salary_type", emp.salary_type);
        if (emp.salary_type === "Monthly") {
          form.setValue("daily_rate", 0);
          form.setValue("shift_rate", 0);
          form.setValue("hourly_rate", 0);
          form.setValue("base_days", 0);
          form.setValue("extra_day_rate", 0);
        } else if (emp.salary_type === "Daily") {
          form.setValue("base_amount", 0);
          form.setValue("shift_rate", 0);
          form.setValue("hourly_rate", 0);
          form.setValue("base_days", 0);
          form.setValue("extra_day_rate", 0);
        } else if (emp.salary_type === "Shift") {
          form.setValue("base_amount", 0);
          form.setValue("daily_rate", 0);
          form.setValue("hourly_rate", 0);
          form.setValue("base_days", 0);
          form.setValue("extra_day_rate", 0);
        } else if (emp.salary_type === "Hourly") {
          form.setValue("base_amount", 0);
          form.setValue("daily_rate", 0);
          form.setValue("shift_rate", 0);
          form.setValue("base_days", 0);
          form.setValue("extra_day_rate", 0);
        } else if (emp.salary_type === "Hybrid") {
          form.setValue("daily_rate", 0);
          form.setValue("shift_rate", 0);
          form.setValue("hourly_rate", 0);
        }
      }
    }
  }, [watchEmployeeId, employees, editingSalary, form]);

  const incrementForm = useForm({
    defaultValues: {
      employee_id: "",
      basic_salary: 0,
      increment_amount: "",
      increment_percentage: "",
      increment_targets: ["BASIC"],
      effective_from: new Date(),
      effective_to: undefined,
      notes: "",
    },
  });

  useEffect(() => {
    fetchData();
    fetchDepartments();
  }, []);

  const fetchData = async () => {
    try {
      const incTypesPromise = axios.get("/incentive-types").catch((e) => {
        console.warn("Could not fetch incentive types", e);
        return { data: [] };
      });
      const [empRes, salRes, histRes, incTypesRes] = await Promise.all([
        axios.get("/basicsalary/employees"),
        axios.get("/basicsalary/current"),
        axios.get("/basicsalary/all"),
        incTypesPromise,
      ]);
      setEmployees(empRes.data);
      setSalaryData(salRes.data);
      setSalaryHistory(histRes.data);
      setIncentiveTypes(incTypesRes.data);
    } catch (error) {
      console.error("Error fetching data:", error);
      toast.error("Failed to load data");
    }
  };

  const fetchDepartments = async () => {
    try {
      const response = await axios.get("/basicsalary/departments");
      setDepartments(response.data);
    } catch (error) {
      console.error("Error fetching departments:", error);
    }
  };

  const fetchIncentiveBreakdown = useCallback(async () => {
    setIsIncentiveBreakdownLoading(true);
    try {
      const response = await axios.get("/basicsalary/incentive-breakdown", {
        params: {
          month: selectedIncentiveMonth,
          year: new Date().getFullYear(),
          search: searchTerm || undefined,
          department: selectedDepartment,
        },
      });
      setIncentiveBreakdownData(response.data.rows || []);
      setIncentiveChangesByEmployee(response.data.changes_by_employee || {});
    } catch (error) {
      console.error("Error loading incentive breakdown:", error);
      toast.error(error.response?.data?.error || "Failed to load incentive breakdown");
      setIncentiveBreakdownData([]);
      setIncentiveChangesByEmployee({});
    } finally {
      setIsIncentiveBreakdownLoading(false);
    }
  }, [searchTerm, selectedDepartment, selectedIncentiveMonth]);

  useEffect(() => {
    if (activeTab !== "incentives") return;
    setExpandedIncentiveEmployeeId(null);
    fetchIncentiveBreakdown();
  }, [activeTab, fetchIncentiveBreakdown]);

  // Only shown as addable options in the incentive dropdown. Inactive types
  // that are already attached to the record being edited are still shown
  // for that specific row (see the per-row filtering in the form below).
  const activeIncentiveTypes = useMemo(
    () => incentiveTypes.filter((t) => t.is_active),
    [incentiveTypes]
  );

  const incentiveMonths = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];

  const onSubmit = async (data) => {
    try {
      let basicSalary = 0;

      switch (data.salary_type) {
        case "Monthly":
          basicSalary = Number(data.base_amount) || 0;
          break;
        case "Daily":
          basicSalary = Number(data.daily_rate) || 0;
          break;
        case "Shift":
          basicSalary = Number(data.shift_rate) || 0;
          break;
        case "Hourly":
          basicSalary = Number(data.hourly_rate) || 0;
          break;
        case "Hybrid":
          basicSalary = Number(data.base_amount) || 0;
          break;
        default:
          basicSalary = 0;
      }

      // Drop incomplete rows (no type selected, or amount <= 0) and dedupe by
      // type before sending — prevents a partially-filled row from either
      // being silently swallowed after "success" or bouncing off backend
      // validation with a confusing error.
      const rawIncentives = data.incentives || [];
      const seenTypes = new Set();
      const validIncentives = [];
      let skippedCount = 0;

      for (const inc of rawIncentives) {
        const typeId = inc.incentive_type_id;
        const amt = Number(inc.amount) || 0;
        if (!typeId || amt <= 0 || seenTypes.has(String(typeId))) {
          skippedCount++;
          continue;
        }
        seenTypes.add(String(typeId));
        validIncentives.push({ incentive_type_id: typeId, amount: amt });
      }

      if (skippedCount > 0) {
        toast.warning(
          `${skippedCount} incomplete incentive row(s) were skipped (type and amount are both required).`
        );
      }

      const payload = {
        ...data,
        incentives: validIncentives,
        basic_salary: basicSalary,
        effective_from: format(data.effective_from, "yyyy-MM-dd"),
        effective_to: data.effective_to
          ? format(data.effective_to, "yyyy-MM-dd")
          : null,
      };

      if (editingSalary) {
        await axios.put(`/basicsalary/${editingSalary.id}`, payload);
        toast.success("Salary record updated successfully");
      } else {
        await axios.post("/basicsalary", payload);
        toast.success("Salary record created successfully");
      }

      setIsCreateModalOpen(false);
      setEditingSalary(null);
      form.reset(createSalaryDefaultValues());
      fetchData();
    } catch (error) {
      console.error("Error saving salary:", error);
      toast.error(error.response?.data?.error || "Failed to save salary record");
    }
  };

  const handleEdit = (salary) => {
    setEditingSalary(salary);
    form.reset({
      employee_id: salary.employee_id,
      salary_type: salary.salary_type || "Monthly",
      // basic_salary column eka thamai authoritative/updated value eka —
      // (promotion eken update wenne mekai). base_amount kiyana wenama
      // column eka stale/default wenna puluwan nisa, Monthly/Hybrid walata
      // eka trust karanne naa.
      base_amount:
        salary.salary_type === "Monthly" || salary.salary_type === "Hybrid"
          ? Number(salary.basic_salary) || 0
          : Number(salary.base_amount) || 0,
      daily_rate:
        salary.salary_type === "Daily"
          ? Number(salary.basic_salary) || 0
          : Number(salary.daily_rate) || 0,
      shift_rate:
        salary.salary_type === "Shift"
          ? Number(salary.basic_salary) || 0
          : Number(salary.shift_rate) || 0,
      hourly_rate:
        salary.salary_type === "Hourly"
          ? Number(salary.basic_salary) || 0
          : Number(salary.hourly_rate) || 0,
      base_days: salary.base_days ?? 0,
      extra_day_rate: salary.extra_day_rate ?? 0,
      incentives: salary.incentives
        ? salary.incentives.map((inc) => ({
          incentive_type_id: String(inc.incentive_type_id),
          amount: Number(inc.amount) || 0,
        }))
        : [],
      effective_from: new Date(salary.effective_from),
      effective_to: salary.effective_to ? new Date(salary.effective_to) : undefined,
      notes: salary.notes || "",
    });
    setIsCreateModalOpen(true);
  };

  const handleViewHistory = async (employeeId) => {
    setSelectedEmployee(employeeId);
    setIsHistoryModalOpen(true);
    setIsHistoryLoading(true);
    setSalaryChangeHistory([]);
    try {
      const response = await axios.get(`/basicsalary/history/${employeeId}/changes`);
      setSalaryChangeHistory(response.data.changes || []);
    } catch (error) {
      console.error("Error loading salary change history:", error);
      toast.error(error.response?.data?.error || "Failed to load salary history");
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this salary record?")) return;
    try {
      await axios.delete(`/basicsalary/${id}`);
      toast.success("Salary record deleted successfully");
      fetchData();
    } catch (error) {
      console.error("Error deleting salary:", error);
      toast.error(error.response?.data?.error || "Failed to delete salary");
    }
  };

  const closeModal = () => {
    setIsCreateModalOpen(false);
    setIsIncrementModalOpen(false);
    setEditingSalary(null);
    form.reset(createSalaryDefaultValues());
    incrementForm.reset({
      employee_id: "",
      basic_salary: 0,
      increment_amount: "",
      increment_percentage: "",
      increment_targets: ["BASIC"],
      effective_from: new Date(),
      effective_to: undefined,
      notes: "",
    });
  };

  const handleCreateModalOpenChange = (open) => {
    setIsCreateModalOpen(open);

    if (!open) {
      setEditingSalary(null);
      form.reset(createSalaryDefaultValues());
      return;
    }

    if (!editingSalary) {
      form.reset(createSalaryDefaultValues());
    }
  };

  const handleOpenIncrement = (salary) => {
    setEditingSalary(salary);
    incrementForm.reset({
      employee_id: salary.employee_id,
      basic_salary: salary.basic_salary,
      increment_amount: "",
      increment_percentage: "",
      increment_targets: ["BASIC"],
      effective_from: salary.effective_to ? new Date(salary.effective_to) : new Date(),
      effective_to: undefined,
      notes: "",
    });
    setIsIncrementModalOpen(true);
  };

  const onIncrementSubmit = async (data) => {
    try {
      const payload = {
        employee_id: data.employee_id,
        increment_amount: Number(data.increment_amount) || 0,
        increment_percentage: Number(data.increment_percentage) || 0,
        increment_targets: data.increment_targets || ["BASIC"],
        notes: data.notes || "",
        effective_from: format(data.effective_from, "yyyy-MM-dd"),
        effective_to: data.effective_to ? format(data.effective_to, "yyyy-MM-dd") : null,
      };

      let newSalary = Number(data.basic_salary) || 0;
      if (payload.increment_targets.includes("BASIC")) {
        if (payload.increment_amount > 0) {
          newSalary += payload.increment_amount;
        } else if (payload.increment_percentage > 0) {
          newSalary += newSalary * (payload.increment_percentage / 100);
        }
      }
      payload.basic_salary = newSalary;

      let updatedIncentives = [];
      if (editingSalary && editingSalary.incentives) {
        updatedIncentives = editingSalary.incentives.map((inc) => {
          let newIncAmt = Number(inc.amount) || 0;
          if (payload.increment_targets.includes(`INC_${inc.incentive_type_id}`)) {
            if (payload.increment_amount > 0) {
              newIncAmt += payload.increment_amount;
            } else if (payload.increment_percentage > 0) {
              newIncAmt += newIncAmt * (payload.increment_percentage / 100);
            }
          }
          return {
            incentive_type_id: inc.incentive_type_id,
            amount: newIncAmt,
          };
        });
      }
      payload.incentives = updatedIncentives;

      await axios.post("/basicsalary/increment", payload);
      toast.success("Salary increment applied successfully");

      closeModal();
      fetchData();
    } catch (error) {
      console.error("Error creating increment:", error);
      toast.error(error.response?.data?.error || "Failed to create increment");
    }
  };

  const fileInputRef = React.useRef(null);

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = evt.target.result;
        const workbook = XLSX.read(data, { type: "binary" });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        const jsonData = XLSX.utils.sheet_to_json(worksheet, { raw: false, dateNF: "yyyy-mm-dd" });

        const salariesToImport = jsonData.map(row => {
          let effDate = new Date().toISOString().split("T")[0];
          let rawDate = row["Effective From"] || row["effective_from"];

          if (rawDate && typeof rawDate === "string") {
            rawDate = rawDate.trim();
            if (rawDate.match(/^\d{4}-\d{2}-\d{2}$/)) {
              effDate = rawDate;
            } else if (rawDate.includes("/")) {
              const parts = rawDate.split("/");
              if (parts.length === 3) {
                const m = parts[0].padStart(2, '0');
                const d = parts[1].padStart(2, '0');
                let y = parts[2];
                if (y.length === 2) y = "20" + y;
                effDate = `${y}-${m}-${d}`;
              }
            } else {
              const d = new Date(rawDate);
              if (!isNaN(d.getTime())) {
                effDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
              }
            }
          }

          return {
            employee_id: String(row["Employee ID"] || row["employee_id"] || row["EmployeeID"] || ""),
            basic_salary: Number(row["Basic Salary"] || row["basic_salary"] || row["Salary"] || 0),
            salary_type: row["Salary Type"] || row["salary_type"] || "Monthly",
            effective_from: effDate
          };
        }).filter(s => s.employee_id);

        if (salariesToImport.length === 0) {
          toast.error("No valid data found in the Excel file.");
          return;
        }

        const res = await axios.post("/basicsalary/bulk-import", salariesToImport);
        toast.success(res.data.message || "Imported successfully");
        if (res.data.errors && res.data.errors.length > 0) {
          console.warn("Import errors:", res.data.errors);
          toast.warning(`Imported with some errors. Check console.`);
        }
        fetchData();
      } catch (err) {
        console.error(err);
        toast.error(err.response?.data?.error || "Error parsing or importing Excel file");
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = null;
  };

  const handleDownloadTemplate = () => {
    const ws = XLSX.utils.json_to_sheet([
      {
        "Employee ID": "EMP001",
        "Basic Salary": 50000,
        "Salary Type": "Monthly",
        "Effective From": new Date().toISOString().split("T")[0]
      }
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    XLSX.writeFile(wb, "Basic_Salary_Template.xlsx");
  };

  const filteredSalaryData = useMemo(() => {
    return salaryData.filter((salary) => {
      const matchesSearch =
        salary.employee_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        salary.employee_id?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        salary.salary_type?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (salary.epfNo && salary.epfNo.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchesDept =
        selectedDepartment === "all" || String(salary.department_id) === String(selectedDepartment);

      return matchesSearch && matchesDept;
    });
  }, [salaryData, searchTerm, selectedDepartment]);

  const totalMonthlyCost = useMemo(() => {
    return filteredSalaryData.reduce(
      (sum, salary) => sum + (Number(salary.basic_salary) || 0),
      0
    );
  }, [filteredSalaryData]);

  const employeeOptions = useMemo(() => {
    if (!editingSalary) return employees;

    const exists = employees.some(
      (emp) =>
        emp?.id != null &&
        editingSalary?.employee_id != null &&
        emp.id.toString() === editingSalary.employee_id.toString()
    );

    if (exists) return employees;

    return [
      ...employees,
      {
        id: editingSalary.employee_id,
        name: editingSalary.employee_name || editingSalary.employee_id,
        epfNo: editingSalary.epfNo || null,
      },
    ];
  }, [employees, editingSalary]);

  // The `employees` list only ever contains employees who DON'T yet have a
  // current salary record (see GET /basicsalary/employees). So when viewing
  // history/increment for an employee who already has a salary — which is
  // the common case, since that's why there's history to view — a lookup
  // in `employees` comes back empty and name/EPF show as blank.
  // salaryData / salaryHistory already carry employee_name and epfNo on
  // every row, so pull the display info from there instead.
  const selectedEmployeeInfo = useMemo(() => {
    if (!selectedEmployee) return null;
    return (
      salaryData.find((s) => s.employee_id === selectedEmployee) ||
      salaryHistory.find((s) => s.employee_id === selectedEmployee) ||
      null
    );
  }, [selectedEmployee, salaryData, salaryHistory]);

  const formatMoney = (amount) => {
    if (amount == null) return "—";
    return `Rs ${Number(amount).toLocaleString("en-LK", {
      maximumFractionDigits: 2,
    })}`;
  };

  const canCreateSalary = canCreate("basicsalary");

  usePageHeader(
    {
      actions: canCreateSalary ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm transition-all active:scale-[0.98]"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">Import Excel</span>
          </button>
          <button
            type="button"
            onClick={() => handleCreateModalOpenChange(true)}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm transition-all active:scale-[0.98]"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">Add New Salary</span>
          </button>
        </div>
      ) : null,
    },
    [canCreateSalary]
  );

  return (
    <div className="min-h-screen">
      <ToastContainer position="top-right" autoClose={1500} />

      <div className="flex-1 space-y-5 animate-fade-in">
        <div>
          <div>
          <Dialog open={isImportModalOpen} onOpenChange={setIsImportModalOpen}>
            <DialogContent className="w-[95vw] sm:max-w-md rounded-lg">
              <DialogHeader>
                <DialogTitle>Import Basic Salaries</DialogTitle>
                <DialogDescription>
                  Upload an Excel file to bulk import basic salary records.
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-4 py-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 border rounded-lg bg-muted/50">
                  <div className="space-y-1">
                    <p className="text-sm font-medium leading-none">Need a template?</p>
                    <p className="text-sm text-muted-foreground">Download our standard Excel template.</p>
                  </div>
                  <Button variant="secondary" size="sm" className="w-full sm:w-auto" onClick={handleDownloadTemplate}>
                    <Download className="w-4 h-4 mr-2" />
                    Download
                  </Button>
                </div>

                <div className="flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-lg bg-muted/20 hover:bg-muted/50 transition-colors">
                  <input
                    type="file"
                    accept=".xlsx, .xls, .csv"
                    style={{ display: "none" }}
                    id="excel-upload"
                    ref={fileInputRef}
                    onChange={(e) => {
                      handleFileUpload(e);
                      setIsImportModalOpen(false);
                    }}
                  />
                  <label htmlFor="excel-upload" className="flex flex-col items-center cursor-pointer text-center">
                    <div className="p-3 mb-2 rounded-full bg-primary/10 text-primary">
                      <Upload className="w-6 h-6" />
                    </div>
                    <span className="text-sm font-medium">Click to browse or drag and drop</span>
                    <span className="text-xs text-muted-foreground mt-1">XLSX, XLS, or CSV</span>
                  </label>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          <Dialog open={isCreateModalOpen} onOpenChange={handleCreateModalOpenChange}>

            <DialogContent className="w-[95vw] sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg">
              <DialogHeader>
                <DialogTitle>
                  {editingSalary ? "Edit Salary Record" : "Create New Salary Record"}
                </DialogTitle>
                <DialogDescription>
                  {editingSalary
                    ? "Update the salary details for this employee"
                    : "Enter the salary details for the new record"}
                </DialogDescription>
              </DialogHeader>

              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                  <FormField
                    control={form.control}
                    name="employee_id"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Employee</FormLabel>
                        <FormControl>
                          <EmployeeSelect
                            employees={employeeOptions}
                            value={field.value}
                            onChange={field.onChange}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="salary_type"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Salary Type</FormLabel>
                        <Select
                          value={field.value}
                          onValueChange={(value) => {
                            field.onChange(value);

                            if (value === "Monthly") {
                              form.setValue("daily_rate", 0);
                              form.setValue("shift_rate", 0);
                              form.setValue("hourly_rate", 0);
                              form.setValue("base_days", 0);
                              form.setValue("extra_day_rate", 0);
                            }

                            if (value === "Daily") {
                              form.setValue("base_amount", 0);
                              form.setValue("shift_rate", 0);
                              form.setValue("hourly_rate", 0);
                              form.setValue("base_days", 0);
                              form.setValue("extra_day_rate", 0);
                            }

                            if (value === "Shift") {
                              form.setValue("base_amount", 0);
                              form.setValue("daily_rate", 0);
                              form.setValue("hourly_rate", 0);
                              form.setValue("base_days", 0);
                              form.setValue("extra_day_rate", 0);
                            }

                            if (value === "Hourly") {
                              form.setValue("base_amount", 0);
                              form.setValue("daily_rate", 0);
                              form.setValue("shift_rate", 0);
                              form.setValue("base_days", 0);
                              form.setValue("extra_day_rate", 0);
                            }

                            if (value === "Hybrid") {
                              form.setValue("daily_rate", 0);
                              form.setValue("shift_rate", 0);
                              form.setValue("hourly_rate", 0);
                            }
                          }}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select salary type" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Monthly">Monthly</SelectItem>
                            <SelectItem value="Daily">Daily</SelectItem>
                            <SelectItem value="Shift">Shift</SelectItem>
                            <SelectItem value="Hourly">Hourly</SelectItem>
                            <SelectItem value="Hybrid">Hybrid</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {salaryType === "Monthly" && (
                    <FormField
                      control={form.control}
                      name="base_amount"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Monthly Amount (LKR)</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              placeholder="Enter monthly amount"
                              {...field}
                              value={field.value ?? ""}
                              onChange={(e) =>
                                field.onChange(
                                  e.target.value === "" ? "" : Number(e.target.value)
                                )
                              }
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}

                  {salaryType === "Daily" && (
                    <FormField
                      control={form.control}
                      name="daily_rate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Daily Rate (LKR)</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              placeholder="Enter daily rate"
                              {...field}
                              value={field.value ?? ""}
                              onChange={(e) =>
                                field.onChange(
                                  e.target.value === "" ? "" : Number(e.target.value)
                                )
                              }
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}

                  {salaryType === "Shift" && (
                    <FormField
                      control={form.control}
                      name="shift_rate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Shift Rate (LKR)</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              placeholder="Enter shift rate"
                              {...field}
                              value={field.value ?? ""}
                              onChange={(e) =>
                                field.onChange(
                                  e.target.value === "" ? "" : Number(e.target.value)
                                )
                              }
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}

                  {salaryType === "Hourly" && (
                    <FormField
                      control={form.control}
                      name="hourly_rate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Hourly Rate (LKR)</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              placeholder="Enter hourly rate"
                              {...field}
                              value={field.value ?? ""}
                              onChange={(e) => field.onChange(e.target.value === "" ? "" : Number(e.target.value))}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}

                  {salaryType === "Hybrid" && (
                    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3">
                      <FormField
                        control={form.control}
                        name="base_amount"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Base Amount (LKR)</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                placeholder="Enter base amount"
                                {...field}
                                value={field.value ?? ""}
                                onChange={(e) =>
                                  field.onChange(
                                    e.target.value === "" ? "" : Number(e.target.value)
                                  )
                                }
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="base_days"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Included Days</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                placeholder="Enter included days"
                                {...field}
                                value={field.value ?? ""}
                                onChange={(e) =>
                                  field.onChange(
                                    e.target.value === "" ? "" : Number(e.target.value)
                                  )
                                }
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="extra_day_rate"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Extra Day Rate (LKR)</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                placeholder="Enter extra day rate"
                                {...field}
                                value={field.value ?? ""}
                                onChange={(e) =>
                                  field.onChange(
                                    e.target.value === "" ? "" : Number(e.target.value)
                                  )
                                }
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  )}

                  <div className="border rounded-lg p-4 bg-muted/20 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <FormLabel className="text-base font-semibold">Additional Incentives Breakdown</FormLabel>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-full sm:w-auto"
                        onClick={() => {
                          const currentIncentives = form.getValues("incentives") || [];
                          form.setValue("incentives", [...currentIncentives, { incentive_type_id: "", amount: 0 }]);
                        }}
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" /> Add Incentive Component
                      </Button>
                    </div>

                    {(form.watch("incentives") || []).length === 0 && (
                      <p className="text-sm text-muted-foreground">No additional incentives added.</p>
                    )}

                    {(form.watch("incentives") || []).map((inc, index) => {
                      const currentIncentives = form.watch("incentives") || [];
                      const selectedIncentiveIdsOther = currentIncentives
                        .map((item, i) => (i !== index ? String(item.incentive_type_id) : null))
                        .filter(Boolean);

                      // Show active types as addable options, but always keep this
                      // row's already-selected type visible even if it has since
                      // been deactivated — otherwise editing an old record shows a
                      // blank dropdown for a value that's still saved correctly.
                      const rowOptions = incentiveTypes.filter((type) => {
                        const idStr = String(type.id);
                        if (idStr === String(inc.incentive_type_id)) return true;
                        if (!type.is_active) return false;
                        return !selectedIncentiveIdsOther.includes(idStr);
                      });

                      return (
                        <div key={index} className="flex flex-col sm:flex-row sm:items-center gap-3">
                          <Select
                            value={String(inc.incentive_type_id || "")}
                            onValueChange={(val) => {
                              const current = [...(form.getValues("incentives") || [])];
                              current[index].incentive_type_id = val;
                              form.setValue("incentives", current);
                            }}
                          >
                            <SelectTrigger className="flex-1 bg-background">
                              <SelectValue placeholder="Select Incentive Type" />
                            </SelectTrigger>
                            <SelectContent>
                              {rowOptions.map((type) => {
                                const isAlreadySelected = selectedIncentiveIdsOther.includes(String(type.id));
                                return (
                                  <SelectItem
                                    key={type.id}
                                    value={String(type.id)}
                                    disabled={isAlreadySelected}
                                  >
                                    {type.name}
                                    {!type.is_active ? " (Inactive)" : ""}
                                    {isAlreadySelected ? " (Already Selected)" : ""}
                                  </SelectItem>
                                );
                              })}
                            </SelectContent>
                          </Select>

                          <div className="flex items-center gap-2 sm:contents">
                            <Input
                              type="number"
                              placeholder="Amount (LKR)"
                              value={inc.amount || ""}
                              onChange={(e) => {
                                const current = [...(form.getValues("incentives") || [])];
                                current[index].amount = Number(e.target.value) || 0;
                                form.setValue("incentives", current);
                              }}
                              className="w-full sm:w-36 bg-background"
                            />

                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="shrink-0"
                              onClick={() => {
                                const current = [...(form.getValues("incentives") || [])];
                                current.splice(index, 1);
                                form.setValue("incentives", current);
                              }}
                            >
                              <Trash2 className="w-4 h-4 text-red-500" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                    <FormField
                      control={form.control}
                      name="effective_from"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Effective From *</FormLabel>
                          <Popover>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  variant="outline"
                                  className={cn(
                                    "w-full justify-start text-left font-normal",
                                    !field.value && "text-muted-foreground"
                                  )}
                                >
                                  {field.value ? format(field.value, "PPP") : "Pick a date"}
                                  <CalendarIcon className="w-4 h-4 ml-auto opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                              <Calendar
                                mode="single"
                                selected={field.value}
                                onSelect={field.onChange}
                                initialFocus
                              />
                            </PopoverContent>
                          </Popover>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="effective_to"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Effective To (optional)</FormLabel>
                          <Popover>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  variant="outline"
                                  className={cn(
                                    "w-full justify-start text-left font-normal",
                                    !field.value && "text-muted-foreground"
                                  )}
                                >
                                  {field.value ? format(field.value, "PPP") : "No end date"}
                                  <CalendarIcon className="w-4 h-4 ml-auto opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                              <Calendar
                                mode="single"
                                selected={field.value}
                                onSelect={field.onChange}
                                initialFocus
                              />
                            </PopoverContent>
                          </Popover>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="notes"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Notes</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Any special remarks or conditions..."
                            {...field}
                            value={field.value ?? ""}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="flex flex-col sm:flex-row justify-end gap-3 pt-4">
                    <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={closeModal}>
                      Cancel
                    </Button>
                    <Button type="submit" className="w-full sm:w-auto">
                      {editingSalary ? "Update Salary" : "Save Salary"}
                    </Button>
                  </div>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
          </div>
        </div>

        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:gap-6">
              <div className="relative flex-1">
                <Search className="absolute w-4 h-4 -translate-y-1/2 left-3 top-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search by name, employee ID or EPF number..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>

              <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                <SelectTrigger className="w-full md:w-60">
                  <SelectValue placeholder="All Departments" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Departments</SelectItem>
                  {departments.map((dept) => (
                    <SelectItem key={dept.id} value={String(dept.id)}>
                      {dept.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-slate-200/90 bg-white shadow-sm">
          <CardHeader className="flex flex-col gap-4 space-y-0 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-2xl font-bold tracking-tight text-slate-950">
                {activeTab === "salaries" ? "Current Salary Records" : "Incentive Breakdown View"}
              </CardTitle>
              <CardDescription className="mt-1 text-base text-slate-500">
                {activeTab === "salaries"
                  ? "Latest active salary details for all employees"
                  : "Incentive amount changes for the selected month"}
              </CardDescription>
            </div>

            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            <div className="bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 shadow-sm flex overflow-x-auto hide-scrollbar sm:inline-flex w-full sm:w-auto">
              <button
                onClick={() => setActiveTab("salaries")}
                className={cn(
                  "shrink-0 sm:flex-none py-1.5 px-4 text-xs font-semibold rounded-lg transition-all duration-200 whitespace-nowrap",
                  activeTab === "salaries"
                    ? "bg-white text-slate-900 shadow-sm border border-slate-200/80"
                    : "text-slate-500 hover:text-slate-900 hover:bg-slate-200/40"
                )}
              >
                Basic Salary Records
              </button>
              <button
                onClick={() => setActiveTab("incentives")}
                className={cn(
                  "shrink-0 sm:flex-none py-1.5 px-4 text-xs font-semibold rounded-lg transition-all duration-200 whitespace-nowrap",
                  activeTab === "incentives"
                    ? "bg-white text-slate-900 shadow-sm border border-slate-200/80"
                    : "text-slate-500 hover:text-slate-900 hover:bg-slate-200/40"
                )}
              >
                Incentive Breakdown View
              </button>
            </div>
            {activeTab === "incentives" && (
              <Select value={selectedIncentiveMonth} onValueChange={setSelectedIncentiveMonth}>
                <SelectTrigger className="h-11 w-full border-slate-200 bg-white font-semibold text-slate-800 sm:w-44">
                  <CalendarIcon className="mr-2 h-4 w-4 text-slate-500" />
                  <SelectValue placeholder="Select month" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  {incentiveMonths.map((month, index) => (
                    <SelectItem key={month} value={String(index + 1)}>{month}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            </div>
          </CardHeader>

          {activeTab === "salaries" ? (
            <CardContent>
              <div className="overflow-x-auto border rounded-md">
                <Table className="min-w-[720px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Emp ID</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>EPF No</TableHead>
                      <TableHead>Salary Type</TableHead>
                      <TableHead className="text-right">Basic Salary</TableHead>
                      <TableHead>Effective From</TableHead>
                      <TableHead className="text-center">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredSalaryData.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                          No salary records found
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredSalaryData.map((salary) => (
                        <TableRow
                          key={salary.id}
                          className="transition-colors hover:bg-muted/50"
                        >
                          <TableCell className="font-medium">{salary.employee_id}</TableCell>
                          <TableCell>{salary.employee_name}</TableCell>
                          <TableCell>{salary.epfNo || "—"}</TableCell>
                          <TableCell>{salary.salary_type || "Monthly"}</TableCell>
                          <TableCell className="font-medium text-right">
                            Rs {Number(salary.basic_salary).toLocaleString()}
                          </TableCell>
                          <TableCell>
                            {formatCompanyDate(salary.effective_from)}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center justify-center gap-1">
                              {canEdit('basicsalary') && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleEdit(salary)}
                                  title="Edit Salary"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </Button>
                              )}
                              {canEdit('basicsalary') && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                                  onClick={() => handleOpenIncrement(salary)}
                                  title="Add Increment"
                                >
                                  <TrendingUp className="w-4 h-4" />
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleViewHistory(salary.employee_id)}
                                title="View History"
                              >
                                <History className="w-4 h-4" />
                              </Button>
                              {canDelete('basicsalary') && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="text-destructive hover:text-destructive/90"
                                  onClick={() => handleDelete(salary.id)}
                                  title="Delete Salary"
                                >
                                  <Trash2 className="w-4 h-4" />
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
          ) : (
            <CardContent className="pt-5">
              <div className="mb-4 text-sm text-slate-500">
                  {selectedIncentiveMonth === "all"
                    ? "Select an employee to view their incentive-only change history."
                    : `Showing incentive changes made in ${incentiveMonths[Number(selectedIncentiveMonth) - 1]}.`}
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <Table className="min-w-[900px]">
                  <TableHeader>
                    <TableRow className="border-slate-200 bg-slate-50/80 hover:bg-slate-50/80">
                      <TableHead className="h-10 pl-5 text-xs font-semibold text-slate-500">Emp ID</TableHead>
                      <TableHead className="h-10 text-xs font-semibold text-slate-500">Name</TableHead>
                      <TableHead className="h-10 text-xs font-semibold text-slate-500">EPF No</TableHead>
                      <TableHead className="h-10 text-right text-xs font-semibold text-slate-500">Pure Basic Salary</TableHead>
                      {activeIncentiveTypes.map((type) => (
                        <TableHead key={type.id} className="h-10 text-right text-xs font-semibold text-blue-700 whitespace-nowrap">
                          {type.name}
                        </TableHead>
                      ))}
                      <TableHead className="h-10 bg-slate-50 text-right text-xs font-bold text-slate-900 whitespace-nowrap">Total Gross Base</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isIncentiveBreakdownLoading ? (
                      <TableRow>
                        <TableCell colSpan={5 + activeIncentiveTypes.length} className="h-32 text-center text-muted-foreground">
                          Loading incentive breakdown…
                        </TableCell>
                      </TableRow>
                    ) : incentiveBreakdownData.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={5 + activeIncentiveTypes.length}
                          className="h-32 text-center text-muted-foreground"
                        >
                          {selectedIncentiveMonth === "all"
                            ? "No incentive records found"
                            : "No incentive changes found for this month"}
                        </TableCell>
                      </TableRow>
                    ) : (
                      incentiveBreakdownData.map((salary) => {
                        const basicAmt = Number(salary.basic_salary) || 0;
                        const incMap = {};
                        (salary.incentives || []).forEach((inc) => {
                          incMap[inc.incentive_type_id] = Number(inc.amount) || 0;
                        });
                        const totalIncentives = activeIncentiveTypes.reduce(
                          (total, type) => total + (incMap[type.id] || 0),
                          0,
                        );
                        const totalGross = basicAmt + totalIncentives;
                        const isExpanded = expandedIncentiveEmployeeId === salary.employee_id;
                        const incentiveChanges = incentiveChangesByEmployee[salary.employee_id] || [];

                        return (
                          <React.Fragment key={salary.id}>
                            <TableRow
                              className={cn(
                                "h-14 cursor-pointer border-slate-200 transition-colors hover:bg-blue-50/70",
                                isExpanded && "bg-blue-50/90 shadow-[inset_3px_0_0_#2563eb]",
                              )}
                              onClick={() => setExpandedIncentiveEmployeeId(isExpanded ? null : salary.employee_id)}
                            >
                              <TableCell className="pl-5 font-medium text-sm text-slate-900">
                                <span className="flex items-center gap-2">
                                  <span className={cn("flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-colors", isExpanded && "bg-blue-600 text-white")}>
                                    <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", isExpanded && "rotate-180")} />
                                  </span>
                                  {salary.employee_id}
                                </span>
                              </TableCell>
                              <TableCell className="text-sm font-semibold text-slate-800">{salary.employee_name}</TableCell>
                              <TableCell className="text-sm font-medium text-slate-900">{salary.epfNo || "—"}</TableCell>
                              <TableCell className="font-mono text-sm font-medium text-right text-slate-950">{formatMoney(basicAmt)}</TableCell>
                              {activeIncentiveTypes.map((type) => (
                                <TableCell key={type.id} className="text-right font-mono text-sm font-medium text-slate-950">
                                  {incMap[type.id] ? formatMoney(incMap[type.id]) : "—"}
                                </TableCell>
                              ))}
                              <TableCell className="bg-slate-50/80 text-right font-mono text-sm font-bold text-blue-800">
                                {formatMoney(totalGross)}
                              </TableCell>
                            </TableRow>
                            {isExpanded && (
                              <TableRow className="border-blue-100 bg-blue-50/90 hover:bg-blue-50/90">
                                <TableCell colSpan={5 + activeIncentiveTypes.length} className="p-3">
                                  <div className="mx-auto max-w-[1500px]">
                                    <div className="mb-2 flex items-center gap-2">
                                      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-xs font-bold text-white shadow-sm">
                                        {(salary.employee_name || "E").trim().charAt(0).toUpperCase()}
                                      </span>
                                      <div>
                                        <p className="text-base font-bold text-slate-900">Incentive Change History</p>
                                        <p className="text-xs text-slate-500">
                                          {salary.employee_name} · {incentiveChanges.length} {incentiveChanges.length === 1 ? "change" : "changes"} on record
                                        </p>
                                      </div>
                                    </div>
                                    {incentiveChanges.length === 0 ? (
                                      <p className="rounded-xl border border-dashed border-blue-200 bg-white py-5 text-center text-sm text-slate-500">No incentive changes recorded.</p>
                                    ) : (
                                      <div className="relative ml-3 grid gap-2 border-l-2 border-blue-200 pl-4">
                                        {incentiveChanges.map((change, index) => (
                                          <div key={`${change.record_id}-${change.incentive_type_id}-${index}`} className="relative grid gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm md:grid-cols-[120px_minmax(150px,1fr)_auto_auto_minmax(80px,0.75fr)] md:items-center">
                                            <span className="absolute -left-[1.4rem] top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border-2 border-blue-300 bg-white" />
                                            <span className="text-xs font-semibold text-slate-700">{formatCompanyDate(change.change_date)}</span>
                                            <Badge variant="outline" className="w-fit border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">{change.changed_item}</Badge>
                                            <span className="font-mono text-xs font-medium text-slate-500">{formatMoney(change.previous_amount)}</span>
                                            <span className="font-mono text-xs font-bold text-emerald-600">→ {formatMoney(change.new_amount)}</span>
                                            <span className="text-xs text-slate-500">{change.notes || "—"}</span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </TableCell>
                              </TableRow>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          )}
        </Card>

        <Dialog open={isIncrementModalOpen} onOpenChange={setIsIncrementModalOpen}>
          <DialogContent className="w-[95vw] sm:max-w-md max-h-[90vh] overflow-y-auto rounded-lg">
            <DialogHeader>
              <DialogTitle>Add Salary Increment</DialogTitle>
              <DialogDescription>
                Apply a salary increment for{" "}
                {editingSalary?.employee_name}
              </DialogDescription>
            </DialogHeader>

            <Form {...incrementForm}>
              <form
                onSubmit={incrementForm.handleSubmit(onIncrementSubmit)}
                className="space-y-4"
              >
                <FormItem>
                  <FormLabel>Current Basic Salary (LKR)</FormLabel>
                  <FormControl>
                    <Input
                      type="text"
                      readOnly
                      value={`Rs ${Number(
                        incrementForm.getValues("basic_salary")
                      ).toLocaleString()}`}
                      className="bg-muted"
                    />
                  </FormControl>
                </FormItem>

                <div className="border rounded-lg p-3 bg-muted/20 space-y-2">
                  <label className="text-sm font-semibold text-gray-700 block">Select Components to Increment:</label>
                  <div className="flex flex-wrap gap-3 sm:gap-4">
                    <label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
                      <input
                        type="checkbox"
                        checked={(incrementForm.watch("increment_targets") || []).includes("BASIC")}
                        onChange={(e) => {
                          const current = incrementForm.getValues("increment_targets") || [];
                          if (e.target.checked) {
                            incrementForm.setValue("increment_targets", [...current, "BASIC"]);
                          } else {
                            incrementForm.setValue("increment_targets", current.filter((t) => t !== "BASIC"));
                          }
                        }}
                        className="rounded text-blue-600 focus:ring-blue-500"
                      />
                      Basic Salary
                    </label>

                    {editingSalary?.incentives?.map((inc) => (
                      <label key={inc.id} className="flex items-center gap-2 cursor-pointer text-sm font-medium">
                        <input
                          type="checkbox"
                          checked={(incrementForm.watch("increment_targets") || []).includes(`INC_${inc.incentive_type_id}`)}
                          onChange={(e) => {
                            const targetId = `INC_${inc.incentive_type_id}`;
                            const current = incrementForm.getValues("increment_targets") || [];
                            if (e.target.checked) {
                              incrementForm.setValue("increment_targets", [...current, targetId]);
                            } else {
                              incrementForm.setValue("increment_targets", current.filter((t) => t !== targetId));
                            }
                          }}
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                        {inc.incentive_name} (Rs {Number(inc.amount).toLocaleString()})
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    control={incrementForm.control}
                    name="increment_amount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Increment Amount</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            placeholder="e.g. 5000"
                            {...field}
                            onChange={(e) => {
                              field.onChange(e);
                              incrementForm.setValue("increment_percentage", "");
                            }}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={incrementForm.control}
                    name="increment_percentage"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Or Percentage (%)</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            placeholder="e.g. 10"
                            {...field}
                            onChange={(e) => {
                              field.onChange(e);
                              incrementForm.setValue("increment_amount", "");
                            }}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    control={incrementForm.control}
                    name="effective_from"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Effective From *</FormLabel>
                        <Popover>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                className={cn(
                                  "w-full justify-start text-left font-normal",
                                  !field.value && "text-muted-foreground"
                                )}
                              >
                                {field.value ? format(field.value, "PPP") : "Pick a date"}
                                <CalendarIcon className="w-4 h-4 ml-auto opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={field.value}
                              onSelect={field.onChange}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={incrementForm.control}
                    name="effective_to"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Effective To (Optional)</FormLabel>
                        <Popover>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                className={cn(
                                  "w-full justify-start text-left font-normal",
                                  !field.value && "text-muted-foreground"
                                )}
                              >
                                {field.value ? format(field.value, "PPP") : "No end date"}
                                <CalendarIcon className="w-4 h-4 ml-auto opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={field.value}
                              onSelect={field.onChange}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={incrementForm.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Notes (Optional)</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Reason for increment..." {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="flex flex-col sm:flex-row justify-end gap-3 pt-4">
                  <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={closeModal}>
                    Cancel
                  </Button>
                  <Button type="submit" className="w-full sm:w-auto">Apply Increment</Button>
                </div>
              </form>
            </Form>
          </DialogContent>
        </Dialog>

        <Dialog open={isHistoryModalOpen} onOpenChange={setIsHistoryModalOpen}>
          <DialogContent className="w-[95vw] sm:max-w-4xl max-h-[90vh] overflow-y-auto rounded-lg">
            <DialogHeader>
              <DialogTitle>Salary History</DialogTitle>
              <DialogDescription>
                Complete record of salary changes for this employee
              </DialogDescription>
            </DialogHeader>

            {selectedEmployee && (
              <>
                <Card className="bg-muted/30">
                  <CardContent className="pt-6">
                    <div className="grid grid-cols-1 gap-6 text-sm sm:grid-cols-3">
                      <div>
                        <span className="block text-muted-foreground">Employee ID</span>
                        <p className="font-medium">{selectedEmployee}</p>
                      </div>
                      <div>
                        <span className="block text-muted-foreground">Name</span>
                        <p className="font-medium">
                          {selectedEmployeeInfo?.employee_name || "—"}
                        </p>
                      </div>
                      <div>
                        <span className="block text-muted-foreground">EPF Number</span>
                        <p className="font-medium">
                          {selectedEmployeeInfo?.epfNo || "—"}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Salary Changes History</CardTitle>
                    <CardDescription>
                      Each item is compared with the immediately preceding salary record.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {/* Desktop Table View */}
                    <div className="hidden lg:block overflow-x-auto border rounded-md">
                      <Table className="min-w-[760px]">
                        <TableHeader>
                          <TableRow>
                            <TableHead>Change Date</TableHead>
                            <TableHead>Changed Item</TableHead>
                            <TableHead className="text-right">Previous Amount</TableHead>
                            <TableHead className="text-right">New Amount</TableHead>
                            <TableHead>Notes</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {isHistoryLoading ? (
                            <TableRow>
                              <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                                Loading salary history…
                              </TableCell>
                            </TableRow>
                          ) : salaryChangeHistory.length === 0 ? (
                            <TableRow>
                              <TableCell
                                colSpan={5}
                                className="py-8 text-center text-muted-foreground"
                              >
                                No previous salary records found
                              </TableCell>
                            </TableRow>
                          ) : (
                            salaryChangeHistory.map((change, index) => (
                                <TableRow key={`${change.record_id}-${change.item_type}-${change.incentive_type_id || "basic"}-${index}`}>
                                  <TableCell>
                                    {formatCompanyDate(change.change_date)}
                                  </TableCell>
                                  <TableCell className="whitespace-nowrap">
                                    <Badge
                                      variant="outline"
                                      className={change.item_type === "basic_salary" ? "border-blue-200 bg-blue-50 text-blue-700" : "border-violet-200 bg-violet-50 text-violet-700"}
                                    >
                                      {change.changed_item}
                                    </Badge>
                                    {change.is_initial && (
                                      <span className="ml-2 text-xs text-muted-foreground">Initial setup</span>
                                    )}
                                  </TableCell>
                                  <TableCell className="font-medium text-right">
                                    {formatMoney(change.previous_amount)}
                                  </TableCell>
                                  <TableCell className="font-medium text-right">
                                    {formatMoney(change.new_amount)}
                                  </TableCell>
                                  <TableCell className="max-w-xs truncate">
                                    {change.notes || "—"}
                                  </TableCell>
                                </TableRow>
                              ))
                          )}
                        </TableBody>
                      </Table>
                    </div>

                    {/* Mobile Card View */}
                    <div className="lg:hidden flex flex-col gap-4">
                      {isHistoryLoading ? (
                        <div className="py-8 text-center text-muted-foreground border rounded-md border-dashed">
                          Loading salary history…
                        </div>
                      ) : salaryChangeHistory.length === 0 ? (
                        <div className="py-8 text-center text-muted-foreground border rounded-md border-dashed">
                          No previous salary records found
                        </div>
                      ) : (
                        salaryChangeHistory.map((change, index) => (
                            <div key={`${change.record_id}-${change.item_type}-${change.incentive_type_id || "basic"}-${index}`} className="border rounded-md p-4 space-y-3 bg-white shadow-sm">
                              <div className="flex justify-between items-start">
                                <div>
                                  <p className="text-xs text-muted-foreground mb-1">Change Date</p>
                                  <p className="font-medium text-sm">{formatCompanyDate(change.change_date)}</p>
                                </div>
                                <div className="text-right">
                                  {change.is_initial && <Badge variant="outline">Initial setup</Badge>}
                                </div>
                              </div>
                              <div className="pt-2 border-t">
                                <p className="text-xs text-muted-foreground mb-1">Changed Item</p>
                                <Badge variant="outline" className={change.item_type === "basic_salary" ? "border-blue-200 bg-blue-50 text-blue-700" : "border-violet-200 bg-violet-50 text-violet-700"}>
                                  {change.changed_item}
                                </Badge>
                              </div>
                              <div className="grid grid-cols-2 gap-3 pt-2 border-t">
                                <div>
                                  <p className="text-xs text-muted-foreground mb-1">Previous Amount</p>
                                  <p className="font-medium">{formatMoney(change.previous_amount)}</p>
                                </div>
                                <div>
                                  <p className="text-xs text-muted-foreground mb-1">New Amount</p>
                                  <p className="font-semibold text-blue-600">{formatMoney(change.new_amount)}</p>
                                </div>
                              </div>
                              <div className="pt-2 border-t">
                                <p className="text-xs text-muted-foreground mb-1">Notes</p>
                                <p className="text-sm text-slate-700">{change.notes || "—"}</p>
                              </div>
                            </div>
                          ))
                      )}
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
};

export default BasicSalary;
