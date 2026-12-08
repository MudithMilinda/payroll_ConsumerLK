import React, { useState, useEffect } from "react";
import { usePageHeader } from "components/AppPageHeader";
import axios from "api/axios";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import { Badge } from "components/ui/Badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/Table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "components/ui/Card";
import { Search, Eye, Check, Calendar as CalendarIcon, Mail, RefreshCw, Printer, Send, MessageCircle } from "lucide-react";
import { Checkbox } from "components/ui/Checkbox"; // Your custom Checkbox component
import { PayslipModal } from "components/payslipmodal";
import { PayslipSheetPrint } from "components/PayslipSheetPrint";
import { PayslipDesignCanvas, printPaperSize, isPayslipFieldClipped } from "components/PayslipDesignCanvas";
import { renderToStaticMarkup } from "react-dom/server";
import { applyPayslipFlow } from "utils/payslipFlow";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "components/ui/Select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "components/ui/Dialog";
import { toast, ToastContainer } from "react-toastify";
import { useAuth } from "context/AuthContext";


const Salary = () => {
  const { hasPermission, loading: permissionsLoading } = useAuth();
  const canGenerateSalary = hasPermission("salary_sheet.create");
  const canApproveSalary = hasPermission("salary_sheet.approve");
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("10");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedPayslip, setSelectedPayslip] = useState(null);
  const [printSelection, setPrintSelection] = useState(null);
  const [salaryData, setSalaryData] = useState([]);
  const [companySettings, setCompanySettings] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [selectedDepartment, setSelectedDepartment] = useState("all");
  const [selectedSalaryType, setSelectedSalaryType] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedIds, setSelectedIds] = useState([]);
  // Set default to current month and year
  const currentMonth = (new Date().getMonth() + 1).toString(); // getMonth() is 0-based, so add 1
  const currentYear = new Date().getFullYear().toString();
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [salaryPeriod, setSalaryPeriod] = useState(null);
  const [salaryCycles, setSalaryCycles] = useState([]);
  const [selectedSalaryCyclePeriod, setSelectedSalaryCyclePeriod] = useState("");
  const [isSendingEmails, setIsSendingEmails] = useState(false);
  const [userProfile, setUserProfile] = useState(null);
  const [senderEmailOption, setSenderEmailOption] = useState("default");
  const [whatsappEnabled, setWhatsappEnabled] = useState(false);
  const [sendingWhatsapp, setSendingWhatsapp] = useState(false);
  const [whatsappResults, setWhatsappResults] = useState(null);

  useEffect(() => {
    if (permissionsLoading) return;
    axios.get("/whatsapp-payslips/setting").then(({ data }) => setWhatsappEnabled(data.enabled)).catch(() => setWhatsappEnabled(false));
  }, [permissionsLoading]);

  const handleSendWhatsApp = async () => {
    if (!selectedIds.length || sendingWhatsapp) return;
    setSendingWhatsapp(true);
    setWhatsappResults(null);
    try {
      const { data } = await axios.post("/whatsapp-payslips/send", { salaryIds: selectedIds });
      setWhatsappResults(data.results);
    } catch (error) { toast.error(error.response?.data?.error || "Could not send WhatsApp payslips."); }
    finally { setSendingWhatsapp(false); }
  };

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

  useEffect(() => {
    axios.get("/salary-cycles").then((res) => {
      const cycles = res.data || [];
      setSalaryCycles(cycles);
      const defaultCycle = cycles.find((cycle) => Number(cycle.is_default) === 1 && cycle.is_active);
      const defaultPeriod = defaultCycle?.periods?.[0];
      if (defaultCycle && defaultPeriod) setSelectedSalaryCyclePeriod(`${defaultCycle.id}:${defaultPeriod.id || defaultPeriod.period_order}`);
    }).catch(() => setSalaryCycles([]));
  }, []);

  const getSelectedCycleDates = () => {
    if (!selectedSalaryCyclePeriod) return null;
    const [cycleId, periodId] = selectedSalaryCyclePeriod.split(":");
    const cycle = salaryCycles.find((item) => String(item.id) === cycleId);
    const period = cycle?.periods?.find((item) => String(item.id || item.period_order) === periodId);
    if (!period) return null;
    const lastDay = new Date(Number(selectedYear), Number(selectedMonth), 0).getDate();
    const endDay = period.end_of_month ? lastDay : Number(period.end_day);
    if (Number(period.start_day) > endDay) {
      const start = new Date(Number(selectedYear), Number(selectedMonth) - 2, Number(period.start_day));
      const formatDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      return { dateFrom: formatDate(start), dateTo: `${selectedYear}-${String(selectedMonth).padStart(2, "0")}-${String(endDay).padStart(2, "0")}` };
    }
    return { dateFrom: `${selectedYear}-${String(selectedMonth).padStart(2, "0")}-${String(period.start_day).padStart(2, "0")}`, dateTo: `${selectedYear}-${String(selectedMonth).padStart(2, "0")}-${String(endDay).padStart(2, "0")}` };
  };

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

  // Reset page on search, entriesPerPage, month, or year change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, entriesPerPage, selectedMonth, selectedYear, selectedSalaryType, selectedStatus]);

  useEffect(() => {
    fetchSalaries();
    fetchCompanySettings();
    fetchDepartments(); // Add this to fetch departments
    fetchUserProfile();
  }, [selectedMonth, selectedYear]);

  const fetchSalaries = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const params = { month: selectedMonth, year: selectedYear };

      const cycleDates = getSelectedCycleDates();
      if (cycleDates) {
        Object.assign(params, cycleDates);
      } else if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        params.dateFrom = salaryPeriod.period_start;
        params.dateTo = salaryPeriod.period_end;
      }

      const res = await axios.get("/salaries", {
        params,
        headers: { Authorization: `Bearer ${token}` },
      });
      setSalaryData(res.data || []);
    } catch (err) {
      console.error("Error fetching salaries:", err);
      if (err.response?.status === 403 && err.response?.data?.error) {
        toast.error(err.response.data.error);
      } else {
        toast.error("Failed to fetch salaries. Please try again.");
      }
      setSalaryData([]);
    }
  };

  const fetchCompanySettings = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get(`/salaries/company-settings`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setCompanySettings(res.data);
    } catch (err) {
      console.error("Error fetching company settings:", err);
      setCompanySettings(null);
    }
  };

  const fetchUserProfile = async () => {
    try {
      const token = localStorage.getItem("authToken");
      if (!token) return;
      const res = await axios.get("/profile", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setUserProfile(res.data);
    } catch (err) {
      console.error("Error fetching user profile:", err);
    }
  };

  const fetchDepartments = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const response = await axios.get(`/salaries/departments`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setDepartments(response.data || []);
    } catch (error) {
      console.error("Error fetching departments:", error);
      if (error.response?.status === 403 && error.response?.data?.error) {
        toast.error(error.response.data.error);
      } else {
        toast.error("Failed to fetch departments");
      }
    }
  };

  const handleGenerate = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const params = { month: selectedMonth, year: selectedYear };
      const cycleDates = getSelectedCycleDates();
      if (cycleDates) {
        Object.assign(params, cycleDates);
      } else if (salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString()) {
        params.dateFrom = salaryPeriod.period_start;
        params.dateTo = salaryPeriod.period_end;
      }

      await axios.post("/salaries/generate", {}, {
        params,
        headers: { Authorization: `Bearer ${token}` },
      });
      setTimeout(fetchSalaries, 500);
      toast.success("Salaries generated successfully!");
    } catch (err) {
      console.error("Error generating salaries:", err);
      if (err.response?.status === 403 && err.response?.data?.error) {
        toast.error(err.response.data.error);
      } else {
        toast.error("Error generating salaries. They may already be generated for this month.");
      }
    }
  };

  const handleApprove = async (id) => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.patch(`/salaries/${id}/approve`, {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setSalaryData((prev) =>
        prev.map((s) => (s.id === id ? { ...s, status: "Paid" } : s))
      );
      toast.success("Salary approved successfully!");
    } catch (err) {
      console.error("Error approving salary:", err);
      if (err.response?.status === 403 && err.response?.data?.error) {
        toast.error(err.response.data.error);
      } else {
        toast.error("Failed to approve salary.");
      }
    }
  };

  const handleSelectAll = (checked) => {
    if (checked) {
      setSelectedIds(filteredData.map((record) => record.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((sid) => sid !== id) : [...prev, id]
    );
  };

  const handleSendEmails = async () => {
    if (selectedIds.length === 0) {
      toast.warn("No employees selected for emailing.");
      return;
    }
    setIsSendingEmails(true);
    try {
      // Resolve custom sender email based on selected option
      let senderEmail = null;
      let senderName = null;
      if (senderEmailOption === "company") {
        senderEmail = companySettings?.email;
        senderName = companySettings?.name;
      } else if (senderEmailOption === "user") {
        senderEmail = userProfile?.email;
        senderName = userProfile?.name;
      }

      await axios.post("/send-emails", {
        salaryIds: selectedIds,
        month: selectedMonth,
        year: selectedYear,
        senderEmail,
        senderName
      });
      toast.success("Emails sent successfully!");
    } catch (err) {
      console.error(err);
      toast.error("Failed to send emails. " + (err.response?.data?.error || ""));
    } finally {
      setIsSendingEmails(false);
    }
  };

  const handleBulkPrint = async () => {
    const selected = salaryData.filter((s) => selectedIds.includes(s.id));
    if (selected.length === 0) {
      toast.warn("No employees selected for printing.");
      return;
    }

    const printWindow = window.open("", "", "height=800, width=1000");
    let design;
    try {
      const response = await axios.get("/company/payslip-design");
      design = response.data.design;
    } catch (error) {
      printWindow?.close();
      toast.error("Could not load payslip design. Please try again.");
      return;
    }
    if (design?.printLayout) {
      printWindow?.close();
      setPrintSelection({ payslips: selected, design });
      return;
    }
    if (!printWindow) { toast.error("Please allow pop-ups to print payslips."); return; }
    if (design) {
      const pages = selected.map(payslip => renderToStaticMarkup(<PayslipDesignCanvas design={design} payslip={payslip} company={companySettings || {}} />)).join("");
      printWindow.document.write(`<html><head><title>Payslip Bulk Print</title><style>@page { size: ${printPaperSize(design)}; margin: 0; } body { margin: 0; } .payslip-design-paper { break-after: page; page-break-after: always; } .payslip-design-paper:last-child { break-after: auto; page-break-after: auto; }</style></head><body>${pages}</body></html>`);
      printWindow.document.close();
      const images = Array.from(printWindow.document.images);
      await Promise.all(images.map(image => image.complete ? Promise.resolve() : new Promise(resolve => { image.onload = resolve; image.onerror = resolve; })));
      if (printWindow.document.fonts?.ready) await printWindow.document.fonts.ready;
      printWindow.document.querySelectorAll(".payslip-design-paper").forEach(paper => applyPayslipFlow(paper, design));
      const clipped = Array.from(printWindow.document.querySelectorAll("[data-payslip-field]")).some(isPayslipFieldClipped);
      if (clipped) {
        printWindow.close();
        toast.error("Some payslip fields are too small. Ask the superadmin to enlarge them before printing.", { autoClose: 8000 });
        return;
      }
      printWindow.focus();
      printWindow.print();
      return;
    }
    printWindow.document.write("<html><head><title>Payslip Bulk Print</title>");

    printWindow.document.write(`
      <style>
        @media print {
          .payslip { page-break-after: always; }
        }
        body { font-family: 'Inter', sans-serif; color: black; background: white; padding: 0; margin: 0; }
        .payslip {
          padding: 40px;
          max-width: 800px;
          margin: 0 auto;
        }
        .header-section { display: flex; border-bottom: 1px solid black; padding-bottom: 15px; margin-bottom: 20px; }
        .logo-box { width: 80px; height: 80px; border: 1px dashed #ccc; display: flex; align-items: center; justify-content: center; }
        .company-details { padding-left: 20px; flex: 1; }
        .company-name { font-size: 18px; font-weight: bold; text-transform: uppercase; margin: 0; }
        .slip-title { font-size: 14px; font-weight: 500; margin: 2px 0; }

        .emp-info { margin-bottom: 20px; line-height: 1.6; font-size: 13px; }
        .emp-row { display: flex; }
        .emp-label { width: 130px; }

        hr { border: 0; border-top: 1px solid black; margin: 15px 0; }
        .table-head { display: flex; justify-content: space-between; font-weight: bold; margin-bottom: 10px; }

        .section-title { font-weight: bold; text-decoration: underline; margin-bottom: 8px; }
        .data-row { display: flex; justify-content: space-between; padding: 2px 5px; font-size: 13px; }
        .total-row { display: flex; justify-content: space-between; font-weight: bold; border-top: 1px dotted black; margin-top: 8px; padding-top: 4px; }

        .net-salary-box {
          border-top: 2px double black;
          border-bottom: 2px double black;
          padding: 8px 0;
          margin: 20px 0;
          display: flex;
          justify-content: space-between;
          font-weight: bold;
          font-size: 14px;
        }

        .attendance-box { font-size: 12px; margin-bottom: 20px; }
        .att-row { display: flex; justify-content: space-between; border-bottom: 1px solid black; padding: 4px 0; }
        .att-row.double { border-bottom: 3px double black; font-weight: bold; }

        .contribution-box { font-size: 12px; }
        .cont-row { display: flex; justify-content: space-between; padding: 2px 0; }
        .cont-val { width: 150px; border-left: 1px solid black; padding-left: 30px; }

        .signatures { display: flex; justify-content: space-between; margin-top: 50px; font-size: 12px; }
        .sig-line { border-top: 1px solid black; width: 200px; text-align: center; padding-top: 5px; }
      </style>
    `);
    printWindow.document.write("</head><body>");

    const formatCurrency = (amount) => Number(amount || 0).toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

    selected.forEach((p) => {
      // Real basicSalary: Shift/Daily/Hybrid = shifts×rate already stored; Monthly = fixed base
      const basicSalary = Number(p.basicSalary) || 0;
      const allowances = p.allowances || [];
      const deductions = p.deductions || [];
      const totalAllowances = Number(p.totalAllowances) || 0;
      // Total Deductions from DB (same as salary table column)
      const totalDeductions = Number(p.totalDeductions) || 0;
      const taxAmount = Number(p.taxAmount) || 0;
      const grossAllowance = basicSalary + totalAllowances;
      const netPay = Number(p.netPay) || 0;

      printWindow.document.write(`
        <div class="payslip">
          <div class="header-section">
            <div class="logo-box">
              ${companySettings?.logo ? `<img src="${companySettings.logo}" style="width:100%; height:100%; object-fit:contain;">` : "LOGO"}
            </div>
            <div class="company-details">
              <h1 class="company-name">${companySettings?.name || "COMPANY NAME"}</h1>
              <p class="slip-title">Employee Pay Slip</p>
              <p class="slip-title">For the Month of ${p.month} - ${p.year}</p>
            </div>
          </div>

          <div class="emp-info">
            <div class="emp-row"><span class="emp-label">Employee No</span><span>: ${p.employeeId || "000000"}</span></div>
            <div class="emp-row"><span class="emp-label">Employee Name</span><span>: ${p.employeeName}</span></div>
            <div class="emp-row"><span class="emp-label">Designation</span><span>: ${p.employee?.designation || "-"}</span></div>
          </div>

          <hr />

          <div class="table-head">
            <span>Description</span>
            <span>Rs.</span>
          </div>

          <div class="section-title">Earnings</div>
          <div class="data-row"><span>Basic Salary</span><span>${formatCurrency(basicSalary)}</span></div>
          ${allowances.map((a) => `<div class="data-row"><span>${a.type}</span><span>${formatCurrency(a.amount)}</span></div>`).join("")}
          <div class="data-row"><span>Total Allowance</span><span>${formatCurrency(totalAllowances)}</span></div>
          <div class="total-row"><span>Gross Allowance</span><span>${formatCurrency(grossAllowance)}</span></div>

          <div style="margin-top: 15px;">
            <div class="section-title">Deduction</div>
            ${taxAmount > 0 ? `<div class="data-row"><span>APIT Tax</span><span>${formatCurrency(taxAmount)}</span></div>` : ""}
            ${deductions.length > 0
          ? deductions.map((d) => `<div class="data-row"><span>${d.type}</span><span>${formatCurrency(d.amount)}</span></div>`).join("")
          : '<div class="data-row"><span>-</span><span>0.00</span></div>'}
            <div class="data-row"><span>Total Deduction</span><span>${formatCurrency(totalDeductions)}</span></div>
          </div>

          <div class="net-salary-box">
            <span>Net Salary</span>
            <span>${formatCurrency(netPay)}</span>
          </div>

          <div class="attendance-box">
            <div class="att-row">
              <span>No of Normal working Days / Shift Count</span>
              <span>${p.workedDays != null ? Number(p.workedDays).toFixed(2) : "-"}</span>
            </div>
            <div class="att-row" style="border-bottom:none;">
              <span>No of OT working Days / Shift Count</span>
              <span>${p.otDays != null ? Number(p.otDays).toFixed(2) : "-"}</span>
            </div>
          </div>

          <div class="contribution-box">
            <div class="section-title" style="text-decoration: underline;">Company Contribution</div>
            <div class="cont-row">
              <span>EPF 12%</span>
              <span class="cont-val">: ${formatCurrency(p.epfEmployer || basicSalary * 0.12)}</span>
            </div>
            <div class="cont-row">
              <span>ETF 3%</span>
              <span class="cont-val">: ${formatCurrency(p.etfEmployer || basicSalary * 0.03)}</span>
            </div>
          </div>

          <div class="signatures">
            <div class="sig-line">Employee Signature</div>
            <div class="sig-line">Authorized Signatory</div>
          </div>
        </div>
      `);
    });

    printWindow.document.write("</body></html>");
    printWindow.document.close();

    setTimeout(() => {
      printWindow.print();
    }, 500);
  };

  const filteredData = salaryData.filter((record) => {
    const matchesSearch =
      (record.employeeName || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (record.employeeId || "").toLowerCase().includes(searchTerm.toLowerCase());
    const matchesDepartment =
      selectedDepartment === "all" ||
      String(record.employee?.departmentId) === String(selectedDepartment);
    const matchesSalaryType =
      selectedSalaryType === "all" ||
      String(record.salaryType || "").toLowerCase() === String(selectedSalaryType).toLowerCase();
    const statusLower = (record.status || "Pending").toLowerCase();
    const matchesStatus =
      selectedStatus === "all" ||
      (selectedStatus === "Paid" && statusLower === "paid") ||
      (selectedStatus === "Pending" && (statusLower === "pending" || statusLower === "unpaid"));
    return matchesSearch && matchesDepartment && matchesSalaryType && matchesStatus;
  });

  const entries = parseInt(entriesPerPage, 10);
  const totalPages = Math.ceil(filteredData.length / entries) || 1;
  const start = (currentPage - 1) * entries;
  const pagedData = filteredData.slice(start, start + entries);

  const formatCurrency = (amount) => {
    return `${Number(amount).toFixed(2)}`;
  };

  usePageHeader(
    {
      actions: (
        <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedMonth} onValueChange={setSelectedMonth}>
            <SelectTrigger className="w-32 sm:w-36 h-9 rounded-lg border-[1.5px] border-blue-300 bg-blue-50 text-slate-900 font-semibold hover:bg-blue-100/70 hover:border-blue-400">
              <SelectValue placeholder="Month" />
            </SelectTrigger>
            <SelectContent>
              {months.map((m) => (
                <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={selectedYear} onValueChange={setSelectedYear}>
            <SelectTrigger className="w-24 h-9 rounded-lg border-[1.5px] border-blue-300 bg-blue-50 text-slate-900 font-semibold hover:bg-blue-100/70 hover:border-blue-400">
              <SelectValue placeholder="Year" />
            </SelectTrigger>
            <SelectContent>
              {years.map((y) => (
                <SelectItem key={y} value={y.toString()}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={selectedSalaryCyclePeriod} onValueChange={setSelectedSalaryCyclePeriod}>
            <SelectTrigger className="w-40 sm:w-48 h-9 rounded-lg border-[1.5px] border-blue-300 bg-blue-50 text-slate-900 font-semibold hover:bg-blue-100/70 hover:border-blue-400">
              <SelectValue placeholder="Salary cycle" />
            </SelectTrigger>
            <SelectContent>
              {salaryCycles.filter((cycle) => cycle.is_active).flatMap((cycle) => (cycle.periods || []).map((period) => (
                <SelectItem key={`${cycle.id}:${period.id || period.period_order}`} value={`${cycle.id}:${period.id || period.period_order}`}>
                  {cycle.name}: {period.start_day} – {period.end_of_month ? "EOM" : period.end_day}
                </SelectItem>
              )))}
              {salaryCycles.length === 0 && <SelectItem value="none" disabled>No active salary cycles</SelectItem>}
            </SelectContent>
          </Select>
          {!permissionsLoading && canGenerateSalary && (
            <button
              type="button"
              onClick={handleGenerate}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm active:scale-[0.98] transition-all group"
            >
              <RefreshCw className="w-3.5 h-3.5 group-hover:rotate-180 transition-transform duration-500 shrink-0" />
              <span className="whitespace-nowrap">Generate Salaries</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleBulkPrint}
            disabled={selectedIds.length === 0}
            className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium shadow-sm transition-all active:scale-[0.98] ${selectedIds.length === 0
              ? "bg-slate-200 text-slate-400 cursor-not-allowed"
              : "bg-slate-900 hover:bg-slate-800 text-white"
              }`}
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">
              {selectedIds.length === 0 ? "Bulk Print" : `Print (${selectedIds.length})`}
            </span>
          </button>
        </div>
      ),
    },
    [selectedMonth, selectedYear, selectedSalaryCyclePeriod, salaryCycles, permissionsLoading, canGenerateSalary, selectedIds.length]
  );

  return (
    <div>
      <div className="flex flex-col min-h-screen">
        <div className="flex-1 space-y-4 max-w-full overflow-x-hidden">
          {/* ── Period Badge & Email Dispatch Bar ── */}
          <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {salaryPeriod && selectedMonth === salaryPeriod.month.toString() && selectedYear === salaryPeriod.year.toString() ? (
                <Badge className="flex items-center gap-1.5 bg-blue-50 text-blue-700 border border-blue-200 text-xs px-3 py-1 rounded-lg font-medium w-fit">
                  <CalendarIcon className="h-3.5 w-3.5" />
                  {salaryPeriod.display_text}
                </Badge>
              ) : (
                <span className="text-xs font-medium text-slate-500">
                  {months.find((m) => m.value === selectedMonth)?.label} {selectedYear}
                </span>
              )}
            </div>

            {/* Email Dispatch */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-slate-500 shrink-0" />
                <Select value={senderEmailOption} onValueChange={setSenderEmailOption}>
                  <SelectTrigger className="w-40 sm:w-44 h-9">
                    <SelectValue placeholder="From email" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">System Default</SelectItem>
                    {companySettings?.email && (
                      <SelectItem value="company">Company ({companySettings.email})</SelectItem>
                    )}
                    {userProfile?.email && (
                      <SelectItem value="user">My Account ({userProfile.email})</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>

              <button
                type="button"
                onClick={handleSendEmails}
                disabled={isSendingEmails || selectedIds.length === 0}
                className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium shadow-sm transition-all active:scale-[0.98] ${selectedIds.length === 0 || isSendingEmails
                  ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                  : "bg-slate-900 hover:bg-slate-800 text-white"
                  }`}
              >
                <Send className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">
                  {isSendingEmails
                    ? "Sending..."
                    : selectedIds.length === 0
                      ? "Send Emails"
                      : `Send (${selectedIds.length})`}
                </span>
              </button>
              {whatsappEnabled && <button type="button" onClick={handleSendWhatsApp} disabled={sendingWhatsapp || selectedIds.length === 0} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-medium text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"><MessageCircle className="h-4 w-4" />{sendingWhatsapp ? "Sending..." : `WhatsApp (${selectedIds.length})`}</button>}
            </div>
          </div>
          <Dialog open={whatsappResults !== null} onOpenChange={open => { if (!open) setWhatsappResults(null); }}>
            <DialogContent className="w-[calc(100%-2rem)] max-w-lg rounded-2xl p-6">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-slate-900"><span className="rounded-lg bg-emerald-50 p-2 text-emerald-600"><MessageCircle className="h-5 w-5" /></span>WhatsApp payslip results</DialogTitle>
                <DialogDescription>Check the result for each selected employee.</DialogDescription>
              </DialogHeader>
              <ul className="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
                {whatsappResults?.map(result => <li key={result.salaryId} className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm"><div className="flex items-start justify-between gap-3"><span className="font-medium text-slate-800">{result.name} ({result.employeeCode})</span><span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${result.status === "sent" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>{result.status === "sent" ? "Sent" : "Failed"}</span></div>{result.status !== "sent" && <p className="mt-1 text-xs leading-5 text-rose-700">{result.reason}</p>}</li>)}
              </ul>
              <div className="flex justify-end"><button type="button" onClick={() => setWhatsappResults(null)} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800">Close</button></div>
            </DialogContent>
          </Dialog>
          {/* ── Live Stats Bar ── */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 px-1">
            <button
              type="button"
              onClick={() => setSelectedStatus("all")}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs transition-all cursor-pointer ${selectedStatus === "all"
                ? "bg-blue-50 dark:bg-blue-950/40 border-2 border-blue-500 shadow-sm"
                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-slate-300"
                }`}
            >
              <span className="font-semibold text-slate-500 dark:text-slate-400">Total Payroll</span>
              <span className="font-extrabold text-slate-800 dark:text-white">
                Rs. {formatCurrency(salaryData.reduce((sum, r) => sum + (Number(r.netPay) || 0), 0))}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedStatus(selectedStatus === "Paid" ? "all" : "Paid")}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs transition-all cursor-pointer ${selectedStatus === "Paid"
                ? "bg-emerald-100 dark:bg-emerald-900/50 border-2 border-emerald-500 shadow-sm"
                : "bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/40 shadow-sm hover:border-emerald-300"
                }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">Paid Salary</span>
              <span className="font-extrabold text-emerald-700 dark:text-emerald-300">{salaryData.filter((r) => r.status === "Paid").length}</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedStatus(selectedStatus === "Pending" ? "all" : "Pending")}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs transition-all cursor-pointer ${selectedStatus === "Pending"
                ? "bg-amber-100 dark:bg-amber-900/50 border-2 border-amber-500 shadow-sm"
                : "bg-amber-50 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/40 shadow-sm hover:border-amber-300"
                }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              <span className="font-semibold text-amber-700 dark:text-amber-400">Unpaid Salary</span>
              <span className="font-extrabold text-amber-700 dark:text-amber-300">{salaryData.filter((r) => r.status === "Pending").length}</span>
            </button>
          </div>

          {/* ── Search and Filters ── */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 px-4 py-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            {/* Left: Department and Salary Type filters */}
            <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
              <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                <SelectTrigger className="flex-1 min-w-[160px] lg:w-52 lg:flex-none h-9 rounded-lg border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium">
                  <SelectValue placeholder="All Departments" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Departments</SelectItem>
                  {departments.length > 0 ? (
                    departments.map((dept) => (
                      <SelectItem key={dept.id} value={String(dept.id)}>
                        {dept.name}
                      </SelectItem>
                    ))
                  ) : (
                    <SelectItem value="none" disabled>No departments available</SelectItem>
                  )}
                </SelectContent>
              </Select>

              <Select value={selectedSalaryType} onValueChange={setSelectedSalaryType}>
                <SelectTrigger className="flex-1 min-w-[140px] lg:w-44 lg:flex-none h-9 rounded-lg border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium">
                  <SelectValue placeholder="All Salary Types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Salary Types</SelectItem>
                  <SelectItem value="Monthly">Monthly</SelectItem>
                  <SelectItem value="Daily">Daily</SelectItem>
                  <SelectItem value="Shift">Shift</SelectItem>
                  <SelectItem value="Hourly">Hourly</SelectItem>
                  <SelectItem value="Hybrid">Hybrid</SelectItem>
                </SelectContent>
              </Select>

              <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                <SelectTrigger className="flex-1 min-w-[140px] lg:w-44 lg:flex-none h-9 rounded-lg border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium">
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="Paid">Paid Salary</SelectItem>
                  <SelectItem value="Pending">Unpaid Salary</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Right: Entries + Search */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full lg:w-auto">
              <div className="flex items-center gap-2">
                <Select
                  value={entriesPerPage}
                  onValueChange={(v) => { setEntriesPerPage(v); setCurrentPage(1); }}
                >
                  <SelectTrigger className="w-20 h-9 rounded-lg border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["5", "10", "25", "50"].map((v) => (
                      <SelectItem key={v} value={v}>{v}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <span className="text-xs text-muted-foreground font-medium whitespace-nowrap">per page</span>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="absolute w-3.5 h-3.5 transform -translate-y-1/2 left-3 top-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search by name, ID..."
                  value={searchTerm}
                  onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                  className="w-full pl-9 h-9 rounded-lg border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </div>
            </div>
          </div>

          {/* ── Salary Table ── */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <Table className="min-w-[1100px]">
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="font-semibold w-[50px]">
                      <Checkbox
                        checked={selectedIds.length === pagedData.length && pagedData.length > 0}
                        onCheckedChange={handleSelectAll}
                      />
                    </TableHead>
                    <TableHead className="font-semibold">#</TableHead>
                    <TableHead className="font-semibold">Employee ID</TableHead>
                    <TableHead className="font-semibold">Employee Name</TableHead>
                    <TableHead className="font-semibold text-right">Net Pay (Rs)</TableHead>
                    <TableHead className="font-semibold text-center">Worked Days</TableHead>
                    <TableHead className="font-semibold text-right">Basic Salary (for EPF)</TableHead>
                    <TableHead className="font-semibold text-right">Tax (Rs)</TableHead>
                    <TableHead className="font-semibold text-right">Total Deductions (Rs)</TableHead>
                    <TableHead className="font-semibold text-right">Total Allowances (Rs)</TableHead>
                    <TableHead className="font-semibold text-center">Status</TableHead>
                    <TableHead className="font-semibold text-center">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedData.length > 0 ? (
                    pagedData.map((record, index) => (
                      <TableRow
                        key={record.id}
                        className="hover:bg-muted/30 animate-fade-in"
                        style={{ animationDelay: `${0.4 + index * 0.1}s` }}
                      >
                        <TableCell>
                          <Checkbox
                            checked={selectedIds.includes(record.id)}
                            onCheckedChange={() => handleSelect(record.id)}
                          />
                        </TableCell>
                        <TableCell>{start + index + 1}</TableCell>
                        <TableCell className="font-medium">{record.employeeId}</TableCell>
                        <TableCell>
                          <div className="font-medium text-foreground">{record.employeeName}</div>
                        </TableCell>
                        <TableCell className="font-semibold text-right text-green-600">
                          {formatCurrency(record.netPay)}
                        </TableCell>
                        <TableCell className="text-center font-medium">
                          {record.workedDays != null ? Number(record.workedDays).toFixed(2) : "-"}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {record.epfBase != null ? formatCurrency(record.epfBase) : "-"}
                        </TableCell>
                        <TableCell className="text-right font-semibold text-yellow-600">
                          {formatCurrency(record.taxAmount || 0)}
                        </TableCell>
                        <TableCell className="text-right text-red-600">
                          {formatCurrency(record.totalDeductions)}
                        </TableCell>
                        <TableCell className="text-right text-blue-600">
                          {formatCurrency(record.totalAllowances)}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant={record.status === "Paid" ? "default" : "secondary"}
                            className={
                              record.status === "Paid"
                                ? "bg-green-100 text-green-800 hover:bg-green-200"
                                : "bg-orange-100 text-orange-800 hover:bg-orange-200"
                            }
                          >
                            {record.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setSelectedPayslip(record)}
                              className="hover-scale"
                            >
                              <Eye className="w-4 h-4 mr-1" />
                              View
                            </Button>
                            {!permissionsLoading && canApproveSalary && record.status === "Pending" && (
                              <Button
                                variant="default"
                                size="sm"
                                onClick={() => handleApprove(record.id)}
                                className="hover-scale"
                              >
                                <Check className="w-4 h-4 mr-1" />
                                Approve
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={9}
                        className="py-8 text-center text-muted-foreground"
                      >
                        No salary records found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            {filteredData.length > 0 && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-4 py-3 border-t border-slate-100 dark:border-slate-800 text-sm text-muted-foreground">
                <div>
                  Showing {start + 1} to{" "}
                  {Math.min(start + entries, filteredData.length)} of{" "}
                  {filteredData.length} entries
                </div>
                {totalPages > 1 && (
                  <div className="flex items-center justify-between sm:justify-start gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="h-8 rounded-lg text-xs"
                    >
                      Previous
                    </Button>
                    <span className="text-xs font-medium px-2 whitespace-nowrap">
                      Page {currentPage} of {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="h-8 rounded-lg text-xs"
                    >
                      Next
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      {/* Payslip Modal */}
      <PayslipModal
        payslip={selectedPayslip}
        isOpen={!!selectedPayslip}
        onClose={() => setSelectedPayslip(null)}
        companySettings={companySettings}
        onPageLayout={(payslips, design) => setPrintSelection({ payslips, design })}
      />
      {printSelection && <PayslipSheetPrint payslips={printSelection.payslips} designOverride={printSelection.design} company={companySettings} onClose={() => setPrintSelection(null)} />}
      <ToastContainer position="top-right" autoClose={3000} />
    </div>
  );
};

export default Salary;
