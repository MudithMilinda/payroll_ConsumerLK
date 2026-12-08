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
const commissionSchema = z.object({
  employee_id: z.string().nonempty("Employee is required"),
  commission_name: z.string().nonempty("Commission name is required"),
  amount: z.string().nonempty("Amount is required"),
  start_date: z.date({ required_error: "Start date is required" }),
  description: z.string().optional(),
});



function Commission() {
  const { canCreate, canEdit, canDelete } = usePermissions();
  const canCreateCommission = canCreate('commission');
  const canEditCommission = canEdit('commission');
  const canDeleteCommission = canDelete('commission');

  const [commissions, setCommissions] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [commissionTypes, setCommissionTypes] = useState([]);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingCommission, setEditingCommission] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("10");
  const [currentPage, setCurrentPage] = useState(1);
  const [viewingCommission, setViewingCommission] = useState(null);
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
    resolver: zodResolver(commissionSchema),
    defaultValues: {
      employee_id: "",
      commission_name: "",
      amount: "",
      start_date: new Date(currentYear, currentMonth - 1, 1), // First day of current month
      description: "",
    },
  });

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
    fetchCommissions();
  }, [selectedMonth, selectedYear, selectedPeriod]);

  useEffect(() => {
    fetchEmployees();
    fetchCompanySettings();
    fetchCommissionTypes();
  }, []);

  const fetchCommissionTypes = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/commission-type", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setCommissionTypes(res.data);
    } catch (err) {
      console.error("Failed to fetch commission types:", err);
    }
  };

  const fetchCompanySettings = async () => {
    try {
      const res = await axios.get("/company-settings");
      if (res.data) setCompanySettings(res.data);
    } catch (err) {
      console.error("Failed to fetch company settings:", err);
    }
  };

  const fetchCommissions = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const params = { month: selectedMonth, year: selectedYear };
      if (selectedPeriod) {
        params.dateFrom = selectedPeriod.period_start;
        params.dateTo = selectedPeriod.period_end;
      }

      const res = await axios.get("/payroll/commission", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        params,
      });
      setCommissions(res.data);
    } catch (err) {
      toast.error("Failed to fetch commissions");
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

  // ---- Filtered & Paginated Data ----
  const filtered = commissions.filter((c) => {
    const kw = searchTerm.toLowerCase();
    return (
      c.employee_name?.toLowerCase().includes(kw) ||
      c.employeeId?.toString().toLowerCase().includes(kw) ||
      c.commission_name?.toLowerCase().includes(kw) ||
      c.description?.toLowerCase().includes(kw)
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
      if (editingCommission) {
        await axios.put(`/payroll/commission/${editingCommission.id}`, data, {
          headers: { Authorization: `Bearer ${token}` },
        });
        toast.success("Commission updated");
      } else {
        await axios.post("/payroll/commission/create", data, {
          headers: { Authorization: `Bearer ${token}` },
        });
        toast.success("Commission created");
      }
      setIsCreateModalOpen(false);
      setEditingCommission(null);
      form.reset();
      fetchCommissions();
    } catch (err) {
      if (err.response?.status === 403 && err.response?.data?.error) {
        toast.error(err.response.data.error); // 🔒 show lock error message
      } else if (err.response?.data?.error) {
        toast.error(err.response.data.error);
      } else {
        toast.error("Failed to save commission");
      }
    }
  };

  const handleEdit = (commission) => {
    setEditingCommission(commission);
    setIsCreateModalOpen(true);

    form.reset({
      employee_id: commission.employee_id?.toString() || "",
      commission_name: commission.commission_name || "",
      amount: commission.amount?.toString() || "",
      start_date: commission.start_date
        ? new Date(commission.start_date)
        : new Date(currentYear, currentMonth - 1, 1),
      description: commission.description || "",
    });
  };

  const handleDelete = (id) => {
    const ToastConfirm = ({ closeToast }) => (
      <div className="flex flex-col gap-2">
        <p>Are you sure you want to delete this commission?</p>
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
                await axios.delete(`/payroll/commission/${id}`, {
                  headers: { Authorization: `Bearer ${token}` },
                });
                toast.success("Commission deleted");
                fetchCommissions();
              } catch (err) {
                if (err.response?.status === 403 && err.response?.data?.error) {
                  toast.error(err.response.data.error); // 🔒 lock message
                } else {
                  toast.error("Failed to delete commission");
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

  const handleExportExcel = () => {
    if (filtered.length === 0) {
      toast.info("No data available to export");
      return;
    }

    const monthLabel = months.find((m) => m.value === selectedMonth)?.label || "";
    const fileName = `Commission_Report_${monthLabel}_${selectedYear}`;

    // 1. Prepare Data for Excel
    const excelData = filtered.map((c, index) => ({
      "No": index + 1,
      "Employee ID": c.employeeId || "—",
      "Employee Name": c.employee_name || employees.find(e => e.id === c.employee_id)?.name || "—",
      "Commission Name": c.commission_name || "—",
      "Amount": Number(c.amount),
      "Date": c.start_date ? new Date(c.start_date).toLocaleDateString("en-CA") : "—",
      "Description": c.description || "—"
    }));

    // 2. Create Workbook & Worksheet
    const wb = XLSX.utils.book_new();
    
    // Setup Header Info (Rows 1-4)
    const companyName = companySettings.name?.toUpperCase() || "COMPANY NAME";
    const reportTitle = "COMMISSION MASTER REPORT";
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
    XLSX.utils.book_append_sheet(wb, ws, "Commissions");
    const excelBuffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    const data = new Blob([excelBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    saveAs(data, `${fileName}.xlsx`);
    toast.success("Excel exported successfully");
  };

  const commissionTemplate = [
    {
      employeeId: "EMP001",
      commission_name: "Sales Commission",
      amount: "5000",
      date:"2026-04-01",
      description: "Monthly sales commission"
    }
  ];
  usePageHeader(
    {
      actions: (
        <div className="flex flex-wrap items-center gap-2">
          {canCreateCommission && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingCommission(null);
                  form.reset({
                    employee_id: "",
                    commission_name: "",
                    amount: "",
                    start_date: new Date(currentYear, currentMonth - 1, 1),
                    description: "",
                  });
                  setIsCreateModalOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm transition-all active:scale-[0.98]"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">Create Commission</span>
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
    [canCreateCommission, currentYear, currentMonth, selectedMonth, selectedYear, commissions]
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
                    {editingCommission ? "Edit Commission" : "Create Commission"}
                  </DialogTitle>
                  <DialogDescription className="mt-1 text-gray-500">
                    {editingCommission
                      ? "Update the commission details below"
                      : "Add a new commission record"}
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
                      name="commission_name"
                      render={({ field }) => (
                        <FormItem className="space-y-1">
                          <FormLabel>Commission Name</FormLabel>
                          <Select
                            onValueChange={field.onChange}
                            value={field.value}
                          >
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select commission type" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {commissionTypes.map((type) => (
                                <SelectItem key={type.id} value={type.name}>
                                  {type.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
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
                        {editingCommission ? "Update" : "Save"}
                      </Button>
                    </div>
                  </form>
                </Form>
              </DialogContent>
            </Dialog>
          </div>
          {isImportOpen && (
            <ExcelImportExportTemplate
              title="Commission"
              fileName="commission_template"
              uploadEndpoint="/payroll/commission/import"
              templateData={commissionTemplate}
              onClose={() => setIsImportOpen(false)}
              onSuccess={() => {
                fetchCommissions();
                setIsImportOpen(false); // Close on success too
              }}
            />
          )}
        </div>

        {/* Commission Table */}
        <Card>
          <CardHeader>
            <CardTitle>Commission Records</CardTitle>
            <CardDescription>
              List of all employee commissions for{" "}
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
                    <TableHead>Name</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paged.map((c, index) => (
                    <TableRow key={c.id}>
                      <TableCell>{start + index + 1}</TableCell>
                      <TableCell>
                        {employees.find((emp) => emp.id === c.employee_id)
                          ?.name || "—"}
                      </TableCell>
                      <TableCell>{c.commission_name || "—"}</TableCell>
                      <TableCell>
                        Rs.{" "}
                        {Number(c.amount).toLocaleString("en-LK", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </TableCell>
                      <TableCell>
                        {c.start_date
                          ? new Date(c.start_date).toLocaleDateString("en-CA")
                          : "—"}
                      </TableCell>
                      <TableCell>{c.description || "—"}</TableCell>
                      <TableCell className="flex gap-2">
                        {canEditCommission && (
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleEdit(c)}
                          >
                            <Edit3 className="w-4 h-4 text-green-600" />
                          </Button>
                        )}
                        {canDeleteCommission && (
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleDelete(c.id)}
                          >
                            <Trash2 className="w-4 h-4 text-red-600" />
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => setViewingCommission(c)}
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
                        No commissions found for the selected period.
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

        {/* Viewing Commission Details */}
        <Dialog
          open={!!viewingCommission}
          onOpenChange={() => setViewingCommission(null)}
        >
          <DialogContent className="w-[95vw] sm:max-w-md max-h-[90vh] overflow-y-auto p-6 bg-white shadow-xl rounded-xl animate-fade-in">
            <DialogHeader>
              <DialogTitle className="text-xl sm:text-2xl font-bold text-gray-900">
                Commission Details
              </DialogTitle>
              <DialogDescription className="mt-1 text-gray-500">
                Detailed information of the selected commission record.
              </DialogDescription>
            </DialogHeader>
            {viewingCommission && (
              <div className="mt-6 space-y-4">
                <div className="p-4 border border-gray-200 rounded-lg bg-gray-50">
                  <p className="font-semibold text-gray-700">Employee</p>
                  <p className="text-gray-900">
                    {viewingCommission.employee_name || `${viewingCommission.employee_firstname || ""} ${viewingCommission.employee_lastname || ""}`.trim() || "—"}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 p-4 border border-gray-200 rounded-lg bg-gray-50">
                  <p className="font-semibold text-gray-700">Name</p>
                  <span className="font-medium text-blue-600">
                    {viewingCommission.commission_name}
                  </span>
                  <p className="font-semibold text-gray-700">Amount</p>
                  <span className="font-bold text-green-600">
                    Rs. {Number(viewingCommission.amount).toLocaleString()}
                  </span>
                  <p className="font-semibold text-gray-700">Date</p>
                  <span className="text-gray-900">
                    {new Date(
                      viewingCommission.start_date,
                    ).toLocaleDateString()}
                  </span>
                  <p className="font-semibold text-gray-700">Description</p>
                  <span className="text-gray-800">
                    {viewingCommission.description || "—"}
                  </span>
                </div>
              </div>
            )}
            <div className="flex justify-end mt-6">
              <Button
                variant="outline"
                onClick={() => setViewingCommission(null)}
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

export default Commission;
