import React, { useState, useEffect } from "react";
import { usePageHeader } from "components/AppPageHeader";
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
import { Badge } from "components/ui/Badge";
import { Input } from "components/ui/Input";
import { Textarea } from "components/ui/Textarea";
import { Calendar } from "components/ui/Calendar";
import { Popover, PopoverContent, PopoverTrigger } from "components/ui/Popover";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format } from "date-fns";
import { formatCompanyDate } from "utils/dateFormat";
import { Plus, Edit3, Eye, Trash2, CalendarIcon, Printer } from "lucide-react";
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
import { Upload, Download } from "lucide-react";

// Zod validation schema
const advancePaymentSchema = z.object({
  employee_id: z.string().nonempty("Employee is required"),
  advance_option_id: z.string().nonempty("Advance type is required"),
  amount: z.string().nonempty("Amount is required"),
  payment_date: z.date({ required_error: "Payment date is required" }),
  description: z.string().optional(),
});

// ================== EmployeeSelect Component ==================
function EmployeeSelect({ employees, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const filteredEmployees = employees.filter((emp) =>
    `${emp.name} ${emp.employeeId || ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const selectedEmployee = employees.find((e) => e.id.toString() === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="justify-between w-full font-normal"
        >
          {selectedEmployee
            ? `${selectedEmployee.name}`
            : "Search employee by name..."}
          <span className="pl-2 ml-auto">▼</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[calc(100vw-2rem)] sm:w-[380px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Search employee..."
            value={search}
            onValueChange={setSearch}
          />
          <CommandEmpty>No employee found.</CommandEmpty>
          <CommandGroup className="overflow-auto max-h-64">
            {filteredEmployees.map((employee) => (
              <CommandItem
                key={employee.id}
                value={employee.id.toString()}
                onSelect={(currentValue) => {
                  onChange(currentValue === value ? "" : currentValue);
                  setOpen(false);
                  setSearch("");
                }}
              >
                <span className="font-medium">{employee.name}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

// ================== AdvanceTypeSelect Component ==================
function AdvanceTypeSelect({ advanceTypes, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const filteredAdvanceTypes = advanceTypes.filter((type) =>
    `${type.name} ${type.id}`.toLowerCase().includes(search.toLowerCase())
  );

  const selectedType = advanceTypes.find((t) => t.id.toString() === value);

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
            : "Search advance type by name..."}
          <span className="pl-2 ml-auto">▼</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[calc(100vw-2rem)] sm:w-[380px] p-0" align="start">
        <Command>
          <CommandInput
            placeholder="Search advance type..."
            value={search}
            onValueChange={setSearch}
          />
          <CommandEmpty>No advance type found.</CommandEmpty>
          <CommandGroup className="overflow-auto max-h-64">
            {filteredAdvanceTypes.map((type) => (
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

// ================== MAIN COMPONENT ==================
function AdvancePayment() {
  const { canCreate, canEdit, canDelete } = usePermissions();
  const canCreateAdvance = canCreate('advance');
  const canEditAdvance = canEdit('advance');
  const canDeleteAdvance = canDelete('advance');

  const [advancePayments, setAdvancePayments] = useState([]);
  const [advanceTypes, setAdvanceTypes] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingAdvance, setEditingAdvance] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("10");
  const [currentPage, setCurrentPage] = useState(1);
  const [viewingAdvance, setViewingAdvance] = useState(null);
  const [salaryPeriod, setSalaryPeriod] = useState(null);
  const [selectedPeriod, setSelectedPeriod] = useState(null);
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

  const currentMonth = (new Date().getMonth() + 1).toString();
  const currentYear = new Date().getFullYear().toString();

  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedYear, setSelectedYear] = useState(currentYear);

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
    resolver: zodResolver(advancePaymentSchema),
    defaultValues: {
      employee_id: "",
      advance_option_id: "",
      amount: "",
      payment_date: new Date(currentYear, currentMonth - 1, 1),
      description: "",
    },
  });

  const years = Array.from({ length: 10 }, (_, i) => currentYear - i);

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
    fetchAdvancePayments();
  }, [selectedMonth, selectedYear, selectedPeriod]);

  useEffect(() => {
    fetchEmployees();
    fetchAdvanceTypes();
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

  const fetchAdvanceTypes = async () => {
    const token = localStorage.getItem("authToken");
    try {
      const res = await axios.get("/advance-option", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setAdvanceTypes(res.data);
    } catch (err) {
      toast.error("Failed to fetch advance types");
    }
  };

  const fetchAdvancePayments = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const params = { month: selectedMonth, year: selectedYear };

      if (selectedPeriod) {
        params.dateFrom = selectedPeriod.period_start;
        params.dateTo = selectedPeriod.period_end;
      }

      const res = await axios.get("/payroll/advance-payment", {
        headers: { Authorization: `Bearer ${token}` },
        params,
      });
      setAdvancePayments(res.data);
    } catch (err) {
      toast.error("Failed to fetch advance payments");
    }
  };

  const fetchEmployees = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/payroll/advance-payment/employees", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployees(res.data);
    } catch (err) {
      toast.error("Failed to fetch employees");
    }
  };

  // Filtered & Paginated Data
  const filtered = advancePayments.filter((ap) => {
    const kw = searchTerm.toLowerCase();
    return (
      ap.employee_name?.toLowerCase().includes(kw) ||
      ap.employeeId?.toString().toLowerCase().includes(kw) ||
      ap.advance_name?.toLowerCase().includes(kw) ||
      ap.description?.toLowerCase().includes(kw)
    );
  });

  const entries = parseInt(entriesPerPage, 10);
  const totalPages = Math.ceil(filtered.length / entries) || 1;
  const start = (currentPage - 1) * entries;
  const paged = filtered.slice(start, start + entries);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, entriesPerPage, selectedMonth, selectedYear]);

  const onSubmit = async (data) => {
    try {
      const token = localStorage.getItem("authToken");
      if (editingAdvance) {
        await axios.put(`/payroll/advance-payment/${editingAdvance.id}`, data, {
          headers: { Authorization: `Bearer ${token}` },
        });
        toast.success("Advance payment updated");
      } else {
        await axios.post("/payroll/advance-payment/create", data, {
          headers: { Authorization: `Bearer ${token}` },
        });
        toast.success("Advance payment created");
      }
      setIsCreateModalOpen(false);
      setEditingAdvance(null);
      form.reset();
      fetchAdvancePayments();
    } catch (err) {
      if (err.response?.status === 403 && err.response?.data?.error) {
        toast.error(err.response.data.error);
      } else if (err.response?.data?.error) {
        toast.error(err.response.data.error);
      } else {
        toast.error("Failed to save payment");
      }
    }
  };

  const handleEdit = (advance) => {
    setEditingAdvance(advance);
    setIsCreateModalOpen(true);
    form.reset({
      employee_id: advance.employee_id?.toString() || "",
      advance_option_id: advance.advance_option_id?.toString() || "",
      amount: advance.amount?.toString() || "",
      payment_date: advance.payment_date
        ? new Date(advance.payment_date)
        : new Date(currentYear, currentMonth - 1, 1),
      description: advance.description || "",
    });
  };

  const handleDelete = (id) => {
    const ToastConfirm = ({ closeToast }) => (
      <div className="flex flex-col gap-2">
        <p>Are you sure you want to delete this advance payment?</p>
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
                await axios.delete(`/payroll/advance-payment/${id}`, {
                  headers: { Authorization: `Bearer ${token}` },
                });
                toast.success("Advance payment deleted");
                fetchAdvancePayments();
              } catch (err) {
                if (err.response?.status === 403 && err.response?.data?.error) {
                  toast.error(err.response.data.error);
                } else {
                  toast.error("Failed to delete payment");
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
    const fileName = `Advance_Payment_Report_${monthLabel}_${selectedYear}`;

    // 1. Prepare Data for Excel
    const excelData = filtered.map((ap, index) => ({
      "No": index + 1,
      "Employee ID": ap.employeeId || "—",
      "Employee Name": ap.employee_name || employees.find(e => e.id === ap.employee_id)?.name || "—",
      "Advance Type": ap.advance_option_name || "—",
      "Amount": Number(ap.amount),
      "Date": ap.payment_date ? new Date(ap.payment_date).toLocaleDateString("en-CA") : "—",
      "Description": ap.description || "—"
    }));

    // 2. Create Workbook & Worksheet
    const wb = XLSX.utils.book_new();
    
    // Setup Header Info (Rows 1-4)
    const companyName = companySettings.name?.toUpperCase() || "COMPANY NAME";
    const reportTitle = "ADVANCE PAYMENT MASTER REPORT";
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
    XLSX.utils.book_append_sheet(wb, ws, "AdvancePayments");
    const excelBuffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    const data = new Blob([excelBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    saveAs(data, `${fileName}.xlsx`);
    toast.success("Excel exported successfully");
  };

  const advancePaymentTemplate = [
    {
      employeeId: "EMP001",
      advance_name: "Salary Advance",
      amount: "10000",
      date: "2026-04-01",
      description: "Emergency medical advance"
    }
  ];

  const handlePrint = (advance) => {
    const printContent = `
      <html>
        <head>
          <title>Advance Payment Slip</title>
          <style>
            @page { size: A5 landscape; margin: 15mm; }
            body { font-family: Arial, sans-serif; margin: 0; padding: 0; color: #333; }
            .slip-container { 
              width: 100%; max-width: 148mm; margin: auto; 
              border: 2px solid #000000; padding: 15px 20px; background: #fff; 
            }
            .slip-header { text-align: center; margin-bottom: 15px; border-bottom: 1px solid #000; }
            .slip-header h1 { margin: 0; font-size: 18px; font-weight: bold; }
            .slip-header p { margin: 2px 0; font-size: 12px; color: #555; }
            .slip-details { margin-top: 10px; font-size: 13px; line-height: 1.4; }
            .slip-details p { margin: 4px 0; }
            .slip-details .label { font-weight: bold; display: inline-block; width: 120px; }
            .slip-footer { margin-top: 25px; padding-top: 10px; display: flex; justify-content: space-between; font-size: 12px; }
            .signature { width: 45%; text-align: center; }
            .signature p { margin-top: 40px; border-top: 1px solid #000; display: inline-block; padding: 2px 20px; }
            @media print { .no-print { display: none; } .slip-container { border: 2px solid #000; } }
          </style>
        </head>
        <body>
          <div class="slip-container">
            <div class="slip-header">
              <h1>Company Name</h1>
              <p>Advance Payment Slip</p>
              <p>Period: ${months.find((m) => m.value === selectedMonth)?.label} ${selectedYear}</p>
              <p>Date: ${new Date().toLocaleDateString()}</p>
            </div>
            <div class="slip-details">
              <p><span class="label">Employee:</span> ${employees.find((emp) => emp.id === advance.employee_id)?.name ||
      advance.employee_name ||
      `${advance.employee_firstname || ""} ${advance.employee_lastname || ""}`.trim() ||
      "—"
      }</p>
              <p><span class="label">Advance Name:</span> ${advance.advance_name || "—"}</p>
              <p><span class="label">Amount:</span> Rs. ${Number(advance.amount).toLocaleString("en-LK", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}</p>
              <p><span class="label">Payment Date:</span> ${new Date(advance.payment_date).toLocaleDateString()}</p>
              <p><span class="label">Description:</span> ${advance.description || "—"}</p>
            </div>
            <div class="slip-footer">
              <div class="signature"><p>Authorized By</p></div>
              <div class="signature"><p>Received By</p></div>
            </div>
          </div>
        </body>
      </html>
    `;

    const printWindow = window.open("", "_blank");
    printWindow.document.write(printContent);
    printWindow.document.close();
    printWindow.print();
  };

  usePageHeader(
    {
      actions: (
        <div className="flex flex-wrap items-center gap-2">
          {canCreateAdvance && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingAdvance(null);
                  form.reset({
                    employee_id: "",
                    advance_option_id: "",
                    amount: "",
                    payment_date: new Date(currentYear, currentMonth - 1, 1),
                    description: "",
                  });
                  setIsCreateModalOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm transition-all active:scale-[0.98]"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">Create Advance Payment</span>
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
    [canCreateAdvance, currentYear, currentMonth, selectedMonth, selectedYear, advancePayments]
  );

  return (
    <div className="min-h-screen">
      <div className="flex-1 space-y-5 animate-fade-in max-w-full overflow-x-hidden">
        <ToastContainer position="top-right" autoClose={1500} />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            {salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString() && (
              <Badge variant="secondary" className="flex items-center gap-1 font-medium bg-blue-50 text-blue-700 border-blue-100 w-fit">
                <CalendarIcon className="h-3 w-3" />
                {salaryPeriod.display_text}
              </Badge>
            )}
          </div>

          <div>
            <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>

              <DialogContent className="w-[95vw] sm:max-w-3xl p-4 sm:p-8 bg-white shadow-xl rounded-xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle className="text-xl sm:text-2xl font-bold text-gray-900">
                    {editingAdvance ? "Edit Advance Payment" : "Create Advance Payment"}
                  </DialogTitle>
                  <DialogDescription className="mt-1 text-gray-500">
                    {editingAdvance
                      ? "Update the advance payment details below"
                      : "Add a new advance payment record"}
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
                              employees={employees}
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
                      name="advance_option_id"
                      render={({ field }) => (
                        <FormItem className="space-y-1">
                          <FormLabel>Advance Type</FormLabel>
                          <FormControl>
                            <AdvanceTypeSelect
                              advanceTypes={advanceTypes}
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
                      name="payment_date"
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
                            <PopoverContent className="w-auto p-0">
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
                        onClick={() => setIsCreateModalOpen(false)}
                        className="w-full sm:w-auto"
                      >
                        Cancel
                      </Button>
                      <Button type="submit" className="w-full sm:w-auto">
                        {editingAdvance ? "Update" : "Save"}
                      </Button>
                    </div>
                  </form>
                </Form>
              </DialogContent>
            </Dialog>
          </div>
          {isImportOpen && (
            <ExcelImportExportTemplate
              title="Advance Payments"
              fileName="advance_payment_template"
              uploadEndpoint="/payroll/advance-payment/import"
              templateData={advancePaymentTemplate}
              onClose={() => setIsImportOpen(false)}
              onSuccess={() => {
                fetchAdvancePayments();
                setIsImportOpen(false); // Close on success too
              }}
            />
          )}
        </div>

        {/* Advance Payment Table */}
        <Card>
          <CardHeader className="px-3 sm:px-6">
            <CardTitle className="text-lg sm:text-xl">Advance Payment Records</CardTitle>
            <CardDescription>
              List of all employee advance payments for{" "}
              {months.find((m) => m.value === selectedMonth)?.label} {selectedYear}
            </CardDescription>
            {selectedPeriod && (
              <div className="mt-2 p-3 bg-blue-50 border border-blue-200 rounded-md">
                <div className="text-xs sm:text-sm font-semibold text-blue-900">
                  📅 Salary Cycle Period: {formatCompanyDate(selectedPeriod.period_start)} → {formatCompanyDate(selectedPeriod.period_end)}
                </div>
                <div className="text-xs text-blue-700 mt-1">
                  ✓ {Math.round((new Date(selectedPeriod.period_end) - new Date(selectedPeriod.period_start)) / (1000 * 60 * 60 * 24)) + 1} days in salary cycle (not calendar month)
                </div>
              </div>
            )}
          </CardHeader>

          <CardContent className="px-3 sm:px-6">
            {/* Filters */}
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 mb-4">
              <div className="flex gap-4">
                <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                  <SelectTrigger className="flex-1 min-w-[130px] lg:w-40 lg:flex-none">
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
                  <SelectTrigger className="flex-1 min-w-[100px] lg:w-40 lg:flex-none">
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

              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                <select
                  className="w-20 p-1 text-sm bg-white border rounded text-muted-foreground"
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
                  className="w-full sm:w-64"
                />
              </div>
            </div>

            <div className="overflow-x-auto border rounded-md -mx-3 sm:mx-0 px-3 sm:px-0">
              <Table className="min-w-[760px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Advance Option</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paged.map((ap, index) => (
                    <TableRow key={ap.id}>
                      <TableCell>{start + index + 1}</TableCell>
                      <TableCell>
                        {employees.find((emp) => emp.id === ap.employee_id)?.name || "—"}
                      </TableCell>
                      <TableCell>{ap.advance_option_name || "—"}</TableCell>
                      <TableCell>
                        Rs.{" "}
                        {Number(ap.amount).toLocaleString("en-LK", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </TableCell>
                      <TableCell>
                        {ap.payment_date
                          ? new Date(ap.payment_date).toLocaleDateString("en-CA")
                          : "—"}
                      </TableCell>
                      <TableCell className="max-w-[220px] truncate">{ap.description || "—"}</TableCell>
                      <TableCell className="flex gap-2">
                        {canEditAdvance && (
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleEdit(ap)}
                          >
                            <Edit3 className="w-4 h-4 text-green-600" />
                          </Button>
                        )}
                        {canDeleteAdvance && (
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleDelete(ap.id)}
                          >
                            <Trash2 className="w-4 h-4 text-red-600" />
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => setViewingAdvance(ap)}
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
                        className="py-8 text-center text-gray-500"
                      >
                        No advance payments found for the selected period.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination */}
            <div className="flex justify-between items-center gap-2 mt-6">
              <Button
                size="sm"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((prev) => prev - 1)}
              >
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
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

        {/* View Details Dialog */}
        <Dialog open={!!viewingAdvance} onOpenChange={() => setViewingAdvance(null)}>
          <DialogContent className="w-[95vw] sm:max-w-md p-4 sm:p-6 bg-white shadow-xl rounded-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-xl sm:text-2xl font-bold text-gray-900">
                Advance Payment Details
              </DialogTitle>
              <DialogDescription className="mt-1 text-gray-500">
                Detailed information of the selected advance payment record.
              </DialogDescription>
            </DialogHeader>

            {viewingAdvance && (
              <div className="mt-6 space-y-5">
                <div className="p-4 border border-gray-200 rounded-lg bg-gray-50">
                  <p className="font-semibold text-gray-700">Employee</p>
                  <p className="text-gray-900 mt-1">
                    {viewingAdvance.employee_name || `${viewingAdvance.employee_firstname || ""} ${viewingAdvance.employee_lastname || ""}`.trim() || "—"}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 border border-gray-200 rounded-lg bg-gray-50">
                  <div>
                    <p className="font-semibold text-gray-700">Advance Type</p>
                    <p className="mt-1 font-medium text-blue-600">
                      {viewingAdvance.advance_option_name}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-gray-700">Amount</p>
                    <p className="mt-1 font-bold text-green-600">
                      Rs. {Number(viewingAdvance.amount).toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-gray-700">Date</p>
                    <p className="mt-1 text-gray-900">
                      {new Date(viewingAdvance.payment_date).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="col-span-1 sm:col-span-2">
                    <p className="font-semibold text-gray-700">Description</p>
                    <p className="mt-1 text-gray-800">
                      {viewingAdvance.description || "—"}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row justify-end gap-3 mt-8">
              <Button
                variant="outline"
                onClick={() => handlePrint(viewingAdvance)}
                className="flex items-center justify-center gap-2 w-full sm:w-auto"
              >
                <Printer className="w-4 h-4" />
                Print Slip
              </Button>
              <Button variant="outline" onClick={() => setViewingAdvance(null)} className="w-full sm:w-auto">
                Close
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}

export default AdvancePayment;
