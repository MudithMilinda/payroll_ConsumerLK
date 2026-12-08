import React, { useState, useEffect } from "react";
import { usePageHeader } from "components/AppPageHeader";
import EmployeeSelect from "components/EmployeeSelect";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "components/ui/Card";
import { Button } from "components/ui/Button";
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
import { Input } from "components/ui/Input";
import { Badge } from "components/ui/Badge";
import { Textarea } from "components/ui/Textarea";
import { Calendar } from "components/ui/Calendar";
import { Popover, PopoverContent, PopoverTrigger } from "components/ui/Popover";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format } from "date-fns";
import { formatCompanyDate } from "utils/dateFormat";
import { Plus, Edit3, Eye, Trash2, CalendarIcon, Upload, Download } from "lucide-react";
import { toast, ToastContainer } from "react-toastify";
import axios from "api/axios";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
} from "components/ui/Command";
import { ExcelImportExportTemplate } from "components/ExcelImportExportTemplate";
import XLSX from "xlsx-js-style";
import { saveAs } from "file-saver";
import usePermissions from "hooks/usePermissions";

// ---- Zod validation schema ----
const deductionSchema = z
  .object({
    employee_id: z.string().nonempty("Employee is required"),
    deduction_option_id: z.string().nonempty("Deduction type is required"),
    amount: z.string().nonempty("Amount is required"),
    start_date: z.date({ required_error: "Start date is required" }),
    description: z.string().optional(),
    is_recurring: z.boolean().optional(),
    end_month: z.string().optional(), // format: YYYY-MM (optional)
    apply_to_following: z.boolean().optional(), // edit only
  })
  .superRefine((data, ctx) => {
    // End month is optional. Only validate it when recurring + a value is given.
    if (!data.is_recurring || !data.end_month) return;

    const [ey, em] = data.end_month.split("-").map(Number);
    const startIndex =
      data.start_date.getFullYear() * 12 + data.start_date.getMonth();
    const endIndex = ey * 12 + (em - 1);

    if (endIndex < startIndex) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["end_month"],
        message: "End month must be the same as or after the start month",
      });
    }
  });

function DeductionTypeSelect({ deductionTypes, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const filteredDeductionTypes = deductionTypes.filter((type) =>
    `${type.name} ${type.id}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const selectedType = deductionTypes.find((t) => t.id.toString() === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="justify-between w-full font-normal"
        >
          {selectedType
            ? `${selectedType.name}`
            : "Search deduction type by name..."}
          <span className="pl-2 ml-auto">▼</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-full p-0" align="start">
        <Command>
          <CommandInput
            placeholder="Search deduction type..."
            value={search}
            onValueChange={setSearch}
          />
          <CommandEmpty>No deduction type found.</CommandEmpty>
          <CommandGroup className="overflow-auto max-h-64">
            {filteredDeductionTypes.map((type) => (
              <CommandItem
                key={type.id}
                value={type.id.toString()}
                onSelect={(currentValue) => {
                  onChange(currentValue === value ? "" : currentValue);
                  setOpen(false);
                  setSearch("");
                }}
              >
                <span className="font-medium">{type.name}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function Deduction() {
  const { canCreate, canEdit, canDelete } = usePermissions();
  const canCreateDeduction = canCreate('deduction');
  const canEditDeduction = canEdit('deduction');
  const canDeleteDeduction = canDelete('deduction');

  const [deductions, setDeductions] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [deductionTypes, setDeductionTypes] = useState([]);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingDeduction, setEditingDeduction] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("10");
  const [currentPage, setCurrentPage] = useState(1);
  const [viewingDeduction, setViewingDeduction] = useState(null);
  const [salaryPeriod, setSalaryPeriod] = useState(null);
  const [selectedPeriod, setSelectedPeriod] = useState(null);

  // Set default to current month and year
  const currentMonth = (new Date().getMonth() + 1).toString();
  const currentYear = new Date().getFullYear().toString();
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [companySettings, setCompanySettings] = useState({ name: "COMPANY NAME", address: "123 Business St" });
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
    const fetchPeriodForMonth = async () => {
      try {
        const res = await axios.get(`/company/salary-period/${selectedMonth}/${selectedYear}`);
        setSelectedPeriod(res.data.data);
      } catch (err) {
        console.error("Failed to fetch period for selected month:", err);
        setSelectedPeriod(null);
      }
    };
    if (selectedMonth && selectedYear) {
      fetchPeriodForMonth();
    }
  }, [selectedMonth, selectedYear]);

  const form = useForm({
    resolver: zodResolver(deductionSchema),
    defaultValues: {
      employee_id: "",
      deduction_option_id: "",
      amount: "",
      start_date: new Date(currentYear, currentMonth - 1, 1), // First day of current month
      description: "",
      is_recurring: false,
      end_month: "",
      apply_to_following: false,
    },
  });

  const isRecurring = form.watch("is_recurring");
  const watchedStartDate = form.watch("start_date");
  const minEndMonth = watchedStartDate
    ? `${watchedStartDate.getFullYear()}-${String(watchedStartDate.getMonth() + 1).padStart(2, "0")}`
    : undefined;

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

  // ---- Fetch data ----
  useEffect(() => {
    fetchDeductions();
  }, [selectedMonth, selectedYear, selectedPeriod]);

  useEffect(() => {
    fetchEmployees();
    fetchDeductionTypes();
    fetchCompanySettings();
  }, []);

  const fetchCompanySettings = async () => {
    try {
      const res = await axios.get("/company-settings");
      if (res.data) setCompanySettings(res.data);
    } catch (err) {
      console.error("Failed to fetch company settings:", err);
    }
  };

  const fetchDeductions = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const params = { month: selectedMonth, year: selectedYear };
      if (selectedPeriod) {
        params.dateFrom = selectedPeriod.period_start;
        params.dateTo = selectedPeriod.period_end;
      }

      const res = await axios.get("/payroll/deduction", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        params,
      });
      setDeductions(res.data);
    } catch (err) {
      toast.error("Failed to fetch deductions");
    }
  };

  const fetchEmployees = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/employee?status=active", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setEmployees(res.data);
    } catch (err) {
      toast.error("Failed to fetch employees");
    }
  };

  const fetchDeductionTypes = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/deduction-option", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setDeductionTypes(res.data);
    } catch (err) {
      toast.error("Failed to fetch deduction types");
    }
  };

  // ---- Filtered & Paginated Data ----
  const filtered = deductions.filter((d) => {
    const kw = searchTerm.toLowerCase();
    return (
      d.employee_name?.toLowerCase().includes(kw) ||
      d.employeeId?.toString().toLowerCase().includes(kw) ||
      d.deduction_option?.toLowerCase().includes(kw) ||
      d.description?.toLowerCase().includes(kw)
    );
  });

  const entries = parseInt(entriesPerPage, 10);
  const totalPages = Math.ceil(filtered.length / entries) || 1;
  const start = (currentPage - 1) * entries;
  const paged = filtered.slice(start, start + entries);

  // Reset page on search, entriesPerPage, month, or year change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, entriesPerPage, selectedMonth, selectedYear]);

  // ---- Submit form ----
  const onSubmit = async (data) => {
    try {
      const token = localStorage.getItem("authToken");
      if (editingDeduction) {
        // Recurring options are only for creating
        const { is_recurring, end_month, ...editData } = data;
        const res = await axios.put(
          `/payroll/deduction/${editingDeduction.id}`,
          { ...editData, apply_to_following: !!editData.apply_to_following },
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );
        toast.success(res.data?.message || "Deduction updated");
      } else {
        // apply_to_following is only for editing
        const { apply_to_following, ...createData } = data;
        const payload = {
          ...createData,
          is_recurring: !!data.is_recurring,
          end_month: data.is_recurring && data.end_month ? data.end_month : null,
        };
        const res = await axios.post("/payroll/deduction/create", payload, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        toast.success(res.data?.message || "Deduction created");
      }
      setIsCreateModalOpen(false);
      setEditingDeduction(null);
      form.reset();
      fetchDeductions();
    } catch (err) {
      if (err.response?.status === 403 && err.response?.data?.error) {
        toast.error(err.response.data.error); // 🔒 show lock error message
      } else if (err.response?.data?.error) {
        toast.error(err.response.data.error);
      } else {
        toast.error("Failed to save deduction");
      }
    }
  };

  const handleExportExcel = () => {
    if (filtered.length === 0) {
      toast.info("No data available to export");
      return;
    }

    const monthLabel = months.find((m) => m.value === selectedMonth)?.label || "";
    const fileName = `Deduction_Report_${monthLabel}_${selectedYear}`;

    // 1. Prepare Data for Excel
    const excelData = filtered.map((d, index) => ({
      "No": index + 1,
      "Employee ID": d.employeeId || "—",
      "Employee Name": d.employee_name || employees.find(e => e.id === d.employee_id)?.name || "—",
      "Deduction Type": d.deduction_option || "—",
      "Amount": Number(d.amount),
      "Date": d.start_date ? new Date(d.start_date).toLocaleDateString("en-CA") : "—",
      "Description": d.description || "—"
    }));

    // 2. Create Workbook & Worksheet
    const wb = XLSX.utils.book_new();

    // 2. Setup Header Info (Rows 1-4)
    const companyName = companySettings.name?.toUpperCase() || "COMPANY NAME";
    const reportTitle = "DEDUCTION MASTER REPORT";
    const periodText = `Period: ${monthLabel} ${selectedYear}`;

    const headerInfo = [
      [companyName],
      [reportTitle],
      [periodText],
      [] // Spacer
    ];

    const ws = XLSX.utils.aoa_to_sheet(headerInfo);

    // 3. Add Data Table starting from row 5
    XLSX.utils.sheet_add_json(ws, excelData, { origin: "A5", skipHeader: false });

    // 4. Styling
    const companyStyle = { font: { bold: true, size: 16 }, alignment: { horizontal: "center" } };
    const titleStyle = { font: { bold: true, size: 12 }, alignment: { horizontal: "center" } };
    const periodStyle = { font: { italic: true }, alignment: { horizontal: "center" } };

    const headerStyle = {
      font: { bold: true, color: { rgb: "FFFFFF" } },
      fill: { fgColor: { rgb: "4F46E5" } }, // Indigo-600
      alignment: { horizontal: "center", vertical: "center" },
      border: {
        top: { style: "thin" },
        bottom: { style: "thin" },
        left: { style: "thin" },
        right: { style: "thin" }
      }
    };

    // Apply Styles
    ws["A1"].s = companyStyle;
    ws["A2"].s = titleStyle;
    ws["A3"].s = periodStyle;

    // Merge Cells for Header
    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 6 } }, // Company Name
      { s: { r: 1, c: 0 }, e: { r: 1, c: 6 } }, // Report Title
      { s: { r: 2, c: 0 }, e: { r: 2, c: 6 } }, // Period
    ];

    // Apply styles to table headers (Row 5)
    const range = XLSX.utils.decode_range(ws['!ref']);
    for (let C = range.s.c; C <= range.e.c; ++C) {
      const address = XLSX.utils.encode_col(C) + "5";
      if (!ws[address]) continue;
      ws[address].s = headerStyle;
    }

    // Set Column Widths
    ws['!cols'] = [
      { wch: 5 },  // No
      { wch: 15 }, // ID
      { wch: 30 }, // Name
      { wch: 25 }, // Type
      { wch: 15 }, // Amount
      { wch: 15 }, // Date
      { wch: 40 }  // Description
    ];

    // 5. Export
    XLSX.utils.book_append_sheet(wb, ws, "Deductions");
    const excelBuffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    const data = new Blob([excelBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    saveAs(data, `${fileName}.xlsx`);
    toast.success("Excel exported successfully");
  };

  const handleEdit = (deduction) => {
    setEditingDeduction(deduction);
    setIsCreateModalOpen(true);

    form.reset({
      employee_id: deduction.employee_id?.toString() || "",
      deduction_option_id: deduction.deduction_option_id?.toString() || "",
      amount: deduction.amount?.toString() || "",
      start_date: deduction.start_date
        ? new Date(deduction.start_date)
        : new Date(currentYear, currentMonth - 1, 1),
      description: deduction.description || "",
      is_recurring: false,
      end_month: "",
      apply_to_following: false,
    });
  };

  const handleDelete = (id) => {
    const ToastConfirm = ({ closeToast }) => (
      <div className="flex flex-col gap-2">
        <p>Are you sure you want to delete this deduction?</p>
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
                await axios.delete(`/payroll/deduction/${id}`, {
                  headers: {
                    Authorization: `Bearer ${token}`,
                  },
                });
                toast.success("Deduction deleted");
                fetchDeductions();
              } catch (err) {
                if (err.response?.status === 403 && err.response?.data?.error) {
                  toast.error(err.response.data.error); // 🔒 lock message
                } else {
                  toast.error("Failed to delete deduction");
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

  const deductionTemplate = [
    {
      employeeId: "EMP001",
      deductionType: "Meal Deduction",
      amount: "5000",
      date: "2026-04-01",
      description: "Monthly meal deduction"
    }
  ];
  usePageHeader(
    {
      actions: (
        <div className="flex flex-wrap items-center gap-2">
          {canCreateDeduction && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingDeduction(null);
                  form.reset({
                    employee_id: "",
                    deduction_option_id: "",
                    amount: "",
                    start_date: new Date(currentYear, currentMonth - 1, 1),
                    description: "",
                    is_recurring: false,
                    end_month: "",
                    apply_to_following: false,
                  });
                  setIsCreateModalOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm transition-all active:scale-[0.98]"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">Create Deduction</span>
              </button>
              <button
                type="button"
                onClick={() => setIsImportOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm transition-all active:scale-[0.98]"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">Import</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm transition-all active:scale-[0.98]"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">Export</span>
          </button>
        </div>
      ),
    },
    [canCreateDeduction, currentYear, currentMonth, selectedMonth, selectedYear, deductions]
  );

  return (
    <div className="min-h-screen overflow-x-hidden">
      <div className="flex-1 space-y-5 animate-fade-in">
        <ToastContainer position="top-right" autoClose={1500} />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            {salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString() && (
              <Badge variant="secondary" className="flex items-center gap-1 font-medium bg-blue-50 text-blue-700 border-blue-100 w-fit">
                <CalendarIcon className="h-3 w-3" />
                {salaryPeriod.display_text}
              </Badge>
            )}
          </div>
          <div>
            {/* Create/Edit Modal */}
            <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
              <DialogContent className="w-[95vw] sm:max-w-3xl max-h-[90vh] overflow-y-auto p-4 sm:p-8 bg-white shadow-xl rounded-xl">
                <DialogHeader>
                  <DialogTitle className="text-xl sm:text-2xl font-bold text-gray-900">
                    {editingDeduction ? "Edit Deduction" : "Create Deduction"}
                  </DialogTitle>
                  <DialogDescription className="mt-1 text-gray-500">
                    {editingDeduction
                      ? "Update the deduction details below"
                      : "Add a new deduction record"}
                  </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                  <form
                    onSubmit={form.handleSubmit(onSubmit)}
                    className="grid grid-cols-1 gap-6 mt-6 md:grid-cols-2"
                  >
                    <FormField
                      control={form.control}
                      name="employee_id"
                      render={({ field }) => (
                        <FormItem className="space-y-1">
                          <FormLabel>Employee</FormLabel>
                          <FormControl>
                            <EmployeeSelect
                              employees={employees.filter(
                                (emp) => emp.status === "active",
                              )}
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
                      name="deduction_option_id"
                      render={({ field }) => (
                        <FormItem className="space-y-1">
                          <FormLabel>Deduction Type</FormLabel>
                          <FormControl>
                            <DeductionTypeSelect
                              deductionTypes={deductionTypes}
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
                      name="amount"
                      render={({ field }) => (
                        <FormItem className="space-y-1">
                          <FormLabel>Amount</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              {...field}
                              placeholder="Enter amount"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="start_date"
                      render={({ field }) => (
                        <FormItem className="space-y-1">
                          <FormLabel>Date</FormLabel>
                          <Popover>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  variant="outline"
                                  className="flex justify-between w-full"
                                >
                                  {field.value
                                    ? format(field.value, "PPP")
                                    : "Pick a date"}
                                  <CalendarIcon className="w-4 h-4 ml-2 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent>
                              <Calendar
                                mode="single"
                                selected={field.value}
                                onSelect={field.onChange}
                              />
                            </PopoverContent>
                          </Popover>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {/* Recurring option (only when creating) */}
                    {!editingDeduction && (
                      <>
                        <FormField
                          control={form.control}
                          name="is_recurring"
                          render={({ field }) => (
                            <FormItem className="col-span-1 space-y-1 md:col-span-2">
                              <label className="flex items-center gap-2 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  className="w-4 h-4 rounded border-gray-300"
                                  checked={!!field.value}
                                  onChange={(e) => {
                                    field.onChange(e.target.checked);
                                    if (!e.target.checked) {
                                      form.setValue("end_month", "");
                                      form.clearErrors("end_month");
                                    }
                                  }}
                                />
                                <span className="text-sm font-medium text-gray-900">
                                  Recurring deduction (apply every month)
                                </span>
                              </label>
                            </FormItem>
                          )}
                        />

                        {isRecurring && (
                          <FormField
                            control={form.control}
                            name="end_month"
                            render={({ field }) => (
                              <FormItem className="col-span-1 space-y-1 md:col-span-2">
                                <FormLabel>End Month (optional)</FormLabel>
                                <FormControl>
                                  <Input
                                    type="month"
                                    min={minEndMonth}
                                    {...field}
                                    value={field.value || ""}
                                  />
                                </FormControl>
                                <p className="text-xs text-gray-500">
                                  If an end month is selected, the deduction is added every month from the selected date's month up to and including that month. If left empty, it is added for the next 12 months.
                                </p>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        )}
                      </>
                    )}

                    {/* Apply to following months (only when editing) */}
                    {editingDeduction && (
                      <FormField
                        control={form.control}
                        name="apply_to_following"
                        render={({ field }) => (
                          <FormItem className="col-span-1 space-y-1 md:col-span-2">
                            <label className="flex items-center gap-2 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                className="w-4 h-4 rounded border-gray-300"
                                checked={!!field.value}
                                onChange={(e) => field.onChange(e.target.checked)}
                              />
                              <span className="text-sm font-medium text-gray-900">
                                Apply this change to all following months
                              </span>
                            </label>
                            <p className="text-xs text-gray-500">
                              The new amount and description will also be applied to this employee's later months of the same deduction type (that still have the old amount), from this month onward.
                            </p>
                          </FormItem>
                        )}
                      />
                    )}

                    <FormField
                      control={form.control}
                      name="description"
                      render={({ field }) => (
                        <FormItem className="col-span-1 space-y-1 md:col-span-2">
                          <FormLabel>Description</FormLabel>
                          <FormControl>
                            <Textarea
                              {...field}
                              placeholder="Optional description"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="flex flex-col sm:flex-row justify-end col-span-1 gap-3 mt-4 md:col-span-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full sm:w-auto"
                        onClick={() => setIsCreateModalOpen(false)}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" className="w-full sm:w-auto">
                        {editingDeduction ? "Update" : "Save"}
                      </Button>
                    </div>
                  </form>
                </Form>
              </DialogContent>
            </Dialog>
          </div>
          {isImportOpen && (
            <ExcelImportExportTemplate
              title="Deductions"
              fileName="deduction_template"
              uploadEndpoint="/payroll/deduction/import"
              templateData={deductionTemplate}
              onClose={() => setIsImportOpen(false)}
              onSuccess={() => {
                fetchDeductions();
                setIsImportOpen(false); // Close on success too
              }}
            />
          )}

        </div>

        {/* Deduction Table */}
        <Card>
          <CardHeader>
            <CardTitle>Deduction Records</CardTitle>
            <CardDescription>
              List of all employee deductions for{" "}
              {months.find((m) => m.value === selectedMonth)?.label}{" "}
              {selectedYear}
            </CardDescription>
            {selectedPeriod && (
              <div className="mt-2 p-3 bg-blue-50 border border-blue-200 rounded-md">
                <div className="text-sm font-semibold text-blue-900">
                  📅 Salary Cycle Period: {formatCompanyDate(selectedPeriod.period_start)} → {formatCompanyDate(selectedPeriod.period_end)}
                </div>
                <div className="text-xs text-blue-700 mt-1">
                  ✓ {Math.round((new Date(selectedPeriod.period_end) - new Date(selectedPeriod.period_start)) / (1000 * 60 * 60 * 24)) + 1} days in salary cycle (not calendar month)
                </div>
              </div>
            )}
          </CardHeader>
          <CardContent>
            {/* Month, Year, Search & Entries */}
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 mb-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                  <SelectTrigger className="w-40 border-[1.5px] border-blue-300 bg-blue-50 text-slate-900 font-semibold hover:bg-blue-100/70 hover:border-blue-400">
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
                  <SelectTrigger className="w-28 border-[1.5px] border-blue-300 bg-blue-50 text-slate-900 font-semibold hover:bg-blue-100/70 hover:border-blue-400">
                    <SelectValue placeholder="Select year" />
                  </SelectTrigger>
                  <SelectContent>
                    {years.map((year) => (
                      <SelectItem key={year} value={year.toString()}>
                        {year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex gap-3">
                <select
                  className="w-20 shrink-0 p-1 text-sm bg-white border rounded text-muted-foreground"
                  value={entriesPerPage}
                  onChange={(e) => setEntriesPerPage(e.target.value)}
                >
                  <option value="5">5</option>
                  <option value="10">10</option>
                  <option value="25">25</option>
                </select>
                <Input
                  placeholder="Search..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="flex-1 lg:w-64"
                />
              </div>
            </div>

            <div className="overflow-x-auto border rounded-md">
              <Table className="min-w-[720px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paged.map((d, index) => (
                    <TableRow key={d.id}>
                      <TableCell>{start + index + 1}</TableCell>
                      <TableCell>
                        {employees.find((emp) => emp.id === d.employee_id)
                          ?.name || "—"}
                      </TableCell>
                      <TableCell>{d.deduction_option || "—"}</TableCell>
                      <TableCell>
                        Rs.{" "}
                        {Number(d.amount).toLocaleString("en-LK", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </TableCell>
                      <TableCell>
                        {d.start_date
                          ? new Date(d.start_date).toLocaleDateString("en-CA")
                          : "—"}
                      </TableCell>
                      <TableCell>{d.description || "—"}</TableCell>
                      <TableCell className="flex gap-2">
                        {canEditDeduction && (
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleEdit(d)}
                          >
                            <Edit3 className="w-4 h-4 text-green-600" />
                          </Button>
                        )}
                        {canDeleteDeduction && (
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleDelete(d.id)}
                          >
                            <Trash2 className="w-4 h-4 text-red-600" />
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => setViewingDeduction(d)}
                        >
                          <Eye className="w-4 h-4 text-blue-500" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filtered.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="py-4 text-center text-gray-500"
                      >
                        No deductions found for the selected period.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination Controls */}
            <div className="flex items-center justify-between gap-2 mt-4">
              <Button
                size="sm"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((prev) => prev - 1)}
              >
                Previous
              </Button>
              <span className="text-sm text-center">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                size="sm"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((prev) => prev + 1)}
              >
                Next
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Viewing Deduction Details */}
        <Dialog
          open={!!viewingDeduction}
          onOpenChange={() => setViewingDeduction(null)}
        >
          <DialogContent className="w-[95vw] sm:max-w-md max-h-[90vh] overflow-y-auto p-6 bg-white shadow-xl rounded-xl animate-fade-in">
            <DialogHeader>
              <DialogTitle className="text-xl sm:text-2xl font-bold text-gray-900">
                Deduction Details
              </DialogTitle>
              <DialogDescription className="mt-1 text-gray-500">
                Detailed information of the selected deduction record.
              </DialogDescription>
            </DialogHeader>
            {viewingDeduction && (
              <div className="mt-6 space-y-4">
                <div className="p-4 border border-gray-200 rounded-lg bg-gray-50">
                  <p className="font-semibold text-gray-700">Employee</p>
                  <p className="text-gray-900">
                    {viewingDeduction.employee_name || `${viewingDeduction.employee_firstname || ""} ${viewingDeduction.employee_lastname || ""}`.trim() || "—"}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 p-4 border border-gray-200 rounded-lg bg-gray-50">
                  <p className="font-semibold text-gray-700">Type</p>
                  <span className="font-medium text-blue-600">
                    {viewingDeduction.deduction_option}
                  </span>
                  <p className="font-semibold text-gray-700">Amount</p>
                  <span className="font-bold text-green-600">
                    Rs. {Number(viewingDeduction.amount).toLocaleString()}
                  </span>
                  <p className="font-semibold text-gray-700">Date</p>
                  <span className="text-gray-900">
                    {new Date(viewingDeduction.start_date).toLocaleDateString()}
                  </span>
                  <p className="font-semibold text-gray-700">Description</p>
                  <span className="text-gray-800">
                    {viewingDeduction.description || "—"}
                  </span>
                </div>
              </div>
            )}
            <div className="flex justify-end mt-6">
              <Button
                variant="outline"
                onClick={() => setViewingDeduction(null)}
                className="px-5 py-2 transition rounded-lg hover:bg-gray-100"
              >
                Close
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}

export default Deduction;
