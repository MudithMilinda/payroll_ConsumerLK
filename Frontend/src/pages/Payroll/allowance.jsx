import React, { useState, useEffect } from "react";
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
import { Plus, Edit3, Eye, Trash2, CalendarIcon } from "lucide-react";
import { toast, ToastContainer } from "react-toastify";
import axios from "api/axios";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
} from "components/ui/Command";

// ---- Zod validation schema ----
const allowanceSchema = z.object({
  employee_id: z.string().nonempty("Employee is required"),
  allowance_option_id: z.string().nonempty("Allowance type is required"),
  amount: z.string().nonempty("Amount is required"),
  start_date: z.date({ required_error: "Start date is required" }),
  description: z.string().optional(),
  // When true, this allowance amount is mirrored into deductions at salary
  // generation time (net-zero on net pay) — shows on both sides of the breakdown.
  also_deduct: z.boolean().optional().default(false),
});

const createDefaultFormValues = (currentYear, currentMonth) => ({
  employee_id: "",
  allowance_option_id: "",
  amount: "",
  start_date: new Date(currentYear, currentMonth - 1, 1), // First day of current month
  description: "",
  also_deduct: false,
});

function AllowanceTypeSelect({ allowanceTypes, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const filteredAllowanceTypes = allowanceTypes.filter((type) =>
    `${type.name} ${type.id}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const selectedType = allowanceTypes.find((t) => t.id.toString() === value);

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
            : "Search allowance type by name..."}
          <span className="pl-2 ml-auto">▼</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-full p-0" align="start">
        <Command>
          <CommandInput
            placeholder="Search allowance type..."
            value={search}
            onValueChange={setSearch}
          />
          <CommandEmpty>No allowance type found.</CommandEmpty>
          <CommandGroup className="overflow-auto max-h-64">
            {filteredAllowanceTypes.map((type) => (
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

function Allowance() {
  const [allowances, setAllowances] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [allowanceTypes, setAllowanceTypes] = useState([]);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingAllowance, setEditingAllowance] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("10");
  const [currentPage, setCurrentPage] = useState(1);
  const [viewingAllowance, setViewingAllowance] = useState(null);
  const [salaryPeriod, setSalaryPeriod] = useState(null);
  const [selectedPeriod, setSelectedPeriod] = useState(null);

  // Set default to current month and year
  const currentMonth = (new Date().getMonth() + 1).toString();
  const currentYear = new Date().getFullYear().toString();
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedYear, setSelectedYear] = useState(currentYear);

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
    resolver: zodResolver(allowanceSchema),
    defaultValues: createDefaultFormValues(currentYear, currentMonth),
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
    fetchAllowances();
  }, [selectedMonth, selectedYear, selectedPeriod]);

  useEffect(() => {
    fetchEmployees();
    fetchAllowanceTypes();
  }, []);

  const fetchAllowances = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const params = { month: selectedMonth, year: selectedYear };
      if (selectedPeriod) {
        params.dateFrom = selectedPeriod.period_start;
        params.dateTo = selectedPeriod.period_end;
      }

      const res = await axios.get("/payroll/allowance", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        params,
      });
      setAllowances(res.data);
    } catch (err) {
      toast.error("Failed to fetch allowances");
    }
  };

  const fetchEmployees = async () => {
    const token = localStorage.getItem("authToken");
    try {
      const res = await axios.get("/allowance-rules/employees", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setEmployees(res.data);
    } catch (err) {
      toast.error("Failed to fetch employees");
    }
  };

  const fetchAllowanceTypes = async () => {
    const token = localStorage.getItem("authToken");
    try {
      const res = await axios.get("/allowance-option", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setAllowanceTypes(res.data);
    } catch (err) {
      toast.error("Failed to fetch allowance types");
    }
  };

  // ---- Filtered & Paginated Data ----
  const filtered = allowances.filter((a) => {
    const kw = searchTerm.toLowerCase();
    return (
      a.employee_name?.toLowerCase().includes(kw) ||
      a.employeeId?.toString().toLowerCase().includes(kw) ||
      a.allowance_option?.toLowerCase().includes(kw) ||
      a.description?.toLowerCase().includes(kw)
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
      if (editingAllowance) {
        await axios.put(`/payroll/allowance/${editingAllowance.id}`, data, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        toast.success("Allowance updated");
      } else {
        await axios.post("/payroll/allowance/create", data, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        toast.success("Allowance created");
      }
      setIsCreateModalOpen(false);
      setEditingAllowance(null);
      form.reset(createDefaultFormValues(currentYear, currentMonth));
      fetchAllowances();
    } catch (err) {
      if (err.response?.status === 403 && err.response?.data?.error) {
        toast.error(err.response.data.error); // 🔒 show lock error message
      } else if (err.response?.data?.error) {
        toast.error(err.response.data.error);
      } else {
        toast.error("Failed to save allowance");
      }
    }
  };

  const handleEdit = (allowance) => {
    setEditingAllowance(allowance);
    setIsCreateModalOpen(true);

    form.reset({
      employee_id: allowance.employee_id?.toString() || "",
      allowance_option_id: allowance.allowance_option_id?.toString() || "",
      amount: allowance.amount?.toString() || "",
      start_date: allowance.start_date
        ? new Date(allowance.start_date)
        : new Date(),
      description: allowance.description || "",
      also_deduct: !!allowance.also_deduct,
    });
  };

  const handleDelete = (id) => {
    const ToastConfirm = ({ closeToast }) => (
      <div className="flex flex-col gap-2">
        <p>Are you sure you want to delete this allowance?</p>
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
                await axios.delete(`/payroll/allowance/${id}`, {
                  headers: {
                    Authorization: `Bearer ${token}`,
                  },
                });
                toast.success("Allowance deleted");
                fetchAllowances();
              } catch (err) {
                if (err.response?.status === 403 && err.response?.data?.error) {
                  toast.error(err.response.data.error); // 🔒 lock message
                } else {
                  toast.error("Failed to delete allowance");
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

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted/20">
      <div className="flex-1 p-8 pt-2 space-y-6 animate-fade-in">
        <ToastContainer position="top-right" autoClose={1500} />
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-3xl font-bold text-transparent bg-gradient-to-r from-primary to-blue-600 bg-clip-text">
              Allowance
            </h2>
            <p className="mt-1 text-gray-500">
              Manage employee allowances efficiently.
            </p>
            {salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString() && (
              <Badge variant="secondary" className="flex items-center gap-1 font-medium bg-blue-50 text-blue-700 border-blue-100 mt-2 w-fit">
                <CalendarIcon className="h-3 w-3" />
                {salaryPeriod.display_text}
              </Badge>
            )}
          </div>

          {/* Create/Edit Modal */}
          <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
            <Button 
              className="flex items-center gap-2 text-white bg-blue-600 hover:bg-blue-700"
              onClick={() => {
                setEditingAllowance(null);
                form.reset(createDefaultFormValues(currentYear, currentMonth));
                setIsCreateModalOpen(true);
              }}
            >
              <Plus className="w-4 h-4" /> Create Allowance
            </Button>
            <DialogContent className="max-w-3xl p-4 sm:p-8 bg-white shadow-xl rounded-xl">
              <DialogHeader>
                <DialogTitle className="text-2xl font-bold text-gray-900">
                  {editingAllowance ? "Edit Allowance" : "Create Allowance"}
                </DialogTitle>
                <DialogDescription className="mt-1 text-gray-500">
                  {editingAllowance
                    ? "Update the allowance details below"
                    : "Add a new allowance record"}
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

                            employees={employees.filter(emp => emp.status === "active")}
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
                    name="allowance_option_id"
                    render={({ field }) => (
                      <FormItem className="space-y-1">
                        <FormLabel>Allowance Type</FormLabel>
                        <FormControl>
                          <AllowanceTypeSelect allowanceTypes={allowanceTypes} value={field.value} onChange={field.onChange} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="calculation_type"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Frequency (How to calculate?)</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select frequency" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="monthly">Monthly Fixed</SelectItem>
                            <SelectItem value="daily">Daily Wise (Attendance Based)</SelectItem>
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
                    name="also_deduct"
                    render={({ field }) => (
                      <FormItem className="col-span-1 md:col-span-2">
                        <div className="flex items-start gap-2 p-3 border rounded-lg bg-purple-50/50">
                          <FormControl>
                            <input
                              type="checkbox"
                              checked={!!field.value}
                              onChange={(e) => field.onChange(e.target.checked)}
                              className="mt-1 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                            />
                          </FormControl>
                          <div>
                            <FormLabel className="font-medium text-gray-800">
                              Also deduct this amount (net-zero on net pay)
                            </FormLabel>
                            <p className="text-xs text-gray-500 mt-0.5">
                              Adds this amount to the allowance side AND deducts the same
                              amount from the deduction side during salary generation — net
                              pay stays unchanged, but it shows on both sides of the breakdown.
                            </p>
                          </div>
                        </div>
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

                  <div className="flex justify-end col-span-1 gap-3 mt-4 md:col-span-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setIsCreateModalOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button type="submit">
                      {editingAllowance ? "Update" : "Save"}
                    </Button>
                  </div>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Allowance Table */}
        <Card>
          <CardHeader>
            <CardTitle>Allowance Records</CardTitle>
            <CardDescription>
              List of all employee allowances for{" "}
              {months.find((m) => m.value === selectedMonth)?.label} {selectedYear}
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
            <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-4">
              <div className="flex gap-4">
                <Select
                  value={selectedMonth}
                  onValueChange={setSelectedMonth}
                >
                  <SelectTrigger className="w-40">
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

                <Select
                  value={selectedYear}
                  onValueChange={setSelectedYear}
                >
                  <SelectTrigger className="w-40">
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

              <div className="flex gap-4">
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
                  className="w-1/3"
                />
              </div>
            </div>

            <div className="overflow-x-auto border rounded-md">
              <Table>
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
                  {paged.map((a, index) => (
                    <TableRow key={a.id}>
                      <TableCell>{start + index + 1}</TableCell>
                      <TableCell>
                        {employees.find((emp) => emp.id === a.employee_id)
                          ?.name || "—"}
                      </TableCell>
                      <TableCell>{a.allowance_option || "—"}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span>
                            Rs.{" "}
                            {Number(a.amount).toLocaleString("en-LK", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </span>
                          {Number(a.also_deduct) === 1 && (
                            <span
                              title="Also deducted (net-zero on net pay)"
                              className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-purple-100 text-purple-700"
                            >
                              Net-Zero
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {a.start_date
                          ? new Date(a.start_date).toLocaleDateString("en-CA")
                          : "—"}
                      </TableCell>
                      <TableCell>{a.description || "—"}</TableCell>
                      <TableCell className="flex gap-2">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => handleEdit(a)}
                        >
                          <Edit3 className="w-4 h-4 text-green-600" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => handleDelete(a.id)}
                        >
                          <Trash2 className="w-4 h-4 text-red-600" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => setViewingAllowance(a)}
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
                        No allowances found for the selected period.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination Controls */}
            <div className="flex justify-between mt-4">
              <Button
                size="sm"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((prev) => prev - 1)}
              >
                Previous
              </Button>
              <span>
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

        {/* Viewing Allowance Details */}
        <Dialog
          open={!!viewingAllowance}
          onOpenChange={() => setViewingAllowance(null)}
        >
          <DialogContent className="max-w-md p-6 bg-white shadow-xl rounded-xl animate-fade-in">
            <DialogHeader>
              <DialogTitle className="text-2xl font-bold text-gray-900">
                Allowance Details
              </DialogTitle>
              <DialogDescription className="mt-1 text-gray-500">
                Detailed information of the selected allowance record.
              </DialogDescription>
            </DialogHeader>
            {viewingAllowance && (
              <div className="mt-6 space-y-4">
                <div className="p-4 border border-gray-200 rounded-lg bg-gray-50">
                  <p className="font-semibold text-gray-700">Employee</p>
                  <p className="text-gray-900">
                    {viewingAllowance.employee_name || `${viewingAllowance.employee_firstname || ""} ${viewingAllowance.employee_lastname || ""}`.trim() || "—"}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 p-4 border border-gray-200 rounded-lg bg-gray-50">
                  <p className="font-semibold text-gray-700">Type</p>
                  <span className="font-medium text-blue-600">
                    {viewingAllowance.allowance_option}
                  </span>
                  <p className="font-semibold text-gray-700">Amount</p>
                  <span className="font-bold text-green-600">
                    Rs. {Number(viewingAllowance.amount).toLocaleString()}
                  </span>
                  <p className="font-semibold text-gray-700">Also Deducted</p>
                  <span className="text-gray-900">
                    {Number(viewingAllowance.also_deduct) === 1 ? "Yes (Net-Zero)" : "No"}
                  </span>
                  <p className="font-semibold text-gray-700">Date</p>
                  <span className="text-gray-900">
                    {new Date(viewingAllowance.start_date).toLocaleDateString()}
                  </span>
                  <p className="font-semibold text-gray-700">Description</p>
                  <span className="text-gray-800">
                    {viewingAllowance.description || "—"}
                  </span>
                </div>
              </div>
            )}
            <div className="flex justify-end mt-6">
              <Button
                variant="outline"
                onClick={() => setViewingAllowance(null)}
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

export default Allowance;
