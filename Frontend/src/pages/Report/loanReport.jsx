import React, { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import { Button } from "components/ui/Button";
import { Printer, ArrowLeft, FileText, FileSpreadsheet, SlidersHorizontal } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";
import XLSX from "xlsx-js-style";
import Filter from "components/Filter";
import { ColumnSelector } from "components/ui/ColumnSelector";
import { useTableSort, SortableTh } from "utils/useTableSort";


const LoanReport = () => {
  const navigate = useNavigate();
  const printRef = useRef();

  const allColumns = [
    { key: "index", label: "#", defaultVisible: true, wch: 8 },
    { key: "empId", label: "Emp ID", defaultVisible: true, wch: 10 },
    { key: "name", label: "Name", defaultVisible: true, wch: 25 },
    { key: "type", label: "Type", defaultVisible: true, wch: 15 },
    { key: "installments", label: "Inst.", defaultVisible: true, wch: 8 },
    { key: "applicableFrom", label: "App. Date", defaultVisible: true, wch: 12 },
    { key: "requestDate", label: "Request Date", defaultVisible: true, wch: 12 },
    { key: "loanAmount", label: "Loan Amt", defaultVisible: true, wch: 12 },
    { key: "interestAmount", label: "Interest", defaultVisible: true, wch: 10 },
    { key: "monthlyPayment", label: "Monthly", defaultVisible: true, wch: 12 },
    { key: "totalPaid", label: "Paid", defaultVisible: true, wch: 12 },
    { key: "remainingBalance", label: "Balance", defaultVisible: true, wch: 12 },
    { key: "purpose", label: "Purpose", defaultVisible: true, wch: 20 },
    { key: "status", label: "Status", defaultVisible: true, wch: 10 },
    { key: "approvedBy", label: "Approved By", defaultVisible: true, wch: 15 },
    { key: "approvedAt", label: "Approved At", defaultVisible: true, wch: 12 }
  ];

  const [visibleColumnKeys, setVisibleColumnKeys] = useState(() => {
    const saved = localStorage.getItem("visible_cols_loan");
    return saved ? JSON.parse(saved) : allColumns.filter(c => c.defaultVisible !== false).map(c => c.key);
  });

  useEffect(() => {
    localStorage.setItem("visible_cols_loan", JSON.stringify(visibleColumnKeys));
  }, [visibleColumnKeys]);

  const show = (key) => visibleColumnKeys.includes(key);

  const currentMonthNum = new Date().getMonth() + 1;

  const [selectedEmployees, setSelectedEmployees] = useState([]);
  const [companySettings, setCompanySettings] = useState({ name: "COMPANY NAME", address: "Address" });
  const [loanData, setLoanData] = useState([]);
  const [error, setError] = useState(null);
  const [month, setMonth] = useState(currentMonthNum);
  const [year, setYear] = useState(new Date().getFullYear());
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [salaryPeriod, setSalaryPeriod] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [loanTypes, setLoanTypes] = useState([]);
  const [loanTypeId, setLoanTypeId] = useState("");

  // Mobile / tablet: filters are collapsed by default
  const [showFilters, setShowFilters] = useState(false);

  // 1. Fetch Salary Period
  useEffect(() => {
    const fetchSalaryPeriod = async () => {
      try {
        const res = await axios.get("/company/salary-period-current");
        const periodData = res.data.data;
        setSalaryPeriod(periodData);
        if (periodData) {
          setFromDate(periodData.period_start);
          setToDate(periodData.period_end);
          setMonth(periodData.month);
          setYear(periodData.year);
        }
      } catch (err) { console.error("Period fetch error:", err); }
    };
    fetchSalaryPeriod();
  }, []);

  // 2. Fetch Meta Data
  useEffect(() => {
    const token = localStorage.getItem("authToken");
    const headers = { Authorization: `Bearer ${token}` };
    axios.get("/branches?feature=loan", { headers }).then(res => setBranches(res.data.data || res.data));
    axios.get("/departments", { headers }).then(res => setDepartments(res.data.data || res.data));
    axios.get("/loan-option", { headers }).then(res => setLoanTypes(res.data.data || res.data));
  }, []);

  // 3. Fetch Loan Data
  useEffect(() => {
    const fetchData = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const [settingsRes, loanRes] = await Promise.all([
          axios.get("/company-settings", { headers: { Authorization: `Bearer ${token}` } }),
          axios.get("/loan/monthly", {
            params: {
              month, year,
              branch_id: branchId || null,
              department_id: departmentId || null,
              dateFrom: fromDate || null,
              dateTo: toDate || null,
              search: searchTerm || null,
              loan_type_id: loanTypeId || null
            }
          }),
        ]);
        setCompanySettings(settingsRes.data || companySettings);
        setLoanData(Array.isArray(loanRes.data) ? loanRes.data : []);
        setError(null);
      } catch (err) { setError("Failed to load loan data."); }
    };
    fetchData();
  }, [month, branchId, departmentId, year, fromDate, toDate, searchTerm, loanTypeId]);

  const handleSelectEmployee = (id) => {
    setSelectedEmployees(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  // A loan row is "selected" by its employee_id, so select-all compares against the rows themselves
  const allSelected = loanData.length > 0 && loanData.every(e => selectedEmployees.includes(e.employee_id));

  const handleSelectAll = () => {
    setSelectedEmployees(allSelected ? [] : Array.from(new Set(loanData.map(e => e.employee_id))));
  };

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Loan_Report_${year}_${month}`,
  });

  const safeNumber = (val) => Number(val) || 0;
  const formatCurrency = (amount) => safeNumber(amount).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const filteredData = (selectedEmployees.length ? loanData.filter(e => selectedEmployees.includes(e.employee_id)) : loanData)
    .filter(emp => emp.name?.toLowerCase().includes(searchTerm.toLowerCase()) || emp.employeeId?.toString().includes(searchTerm));

  const { sortedData, sortConfig, handleSort } = useTableSort(filteredData, "name", "asc", {
    empId: emp => emp.employeeId,
    name: emp => emp.name,
    type: emp => emp.loanOptionName,
    installments: emp => Number(emp.installments) || 0,
    applicableFrom: emp => emp.applicableFrom,
    requestDate: emp => emp.requestDate,
    loanAmount: emp => safeNumber(emp.loanAmount),
    interestAmount: emp => safeNumber(emp.interestAmount),
    monthlyPayment: emp => safeNumber(emp.monthlyPayment),
    totalPaid: emp => safeNumber(emp.totalPaid),
    remainingBalance: emp => safeNumber(emp.remainingBalance),
    purpose: emp => emp.purpose,
    status: emp => emp.status,
    approvedBy: emp => emp.approvedBy,
    approvedAt: emp => emp.approvedAt,
  });

  const totals = {
    loanAmount: filteredData.reduce((s, e) => s + safeNumber(e.loanAmount), 0),
    totalPaid: filteredData.reduce((s, e) => s + safeNumber(e.totalPaid), 0),
    remainingBalance: filteredData.reduce((s, e) => s + safeNumber(e.remainingBalance), 0),
    interestAmount: filteredData.reduce((s, e) => s + safeNumber(e.interestAmount), 0),
    monthlyPayment: filteredData.reduce((s, e) => s + safeNumber(e.monthlyPayment), 0),
  };

  // Footer column counts (label cell spans everything before "Loan Amt", trailing cell spans everything after "Balance")
  const leadingCount = ["index", "empId", "name", "type", "installments", "applicableFrom", "requestDate"].filter(show).length;
  const trailingCount = ["purpose", "status", "approvedBy", "approvedAt"].filter(show).length;

  // Sort options for the mobile sort bar (table headers are hidden on mobile)
  const sortOptions = allColumns
    .filter(c => c.key !== "index" && show(c.key))
    .map(c => ({ key: c.key, label: c.label }));

  const TONES = {
    "": "text-slate-800",
    strong: "text-slate-900 font-bold",
    paid: "text-emerald-600",
    due: "text-red-600",
  };

  // Builds the list of amount / detail cells for one loan card (mobile view)
  const buildLoanItems = (emp) => {
    const items = [];
    const add = (key, label, value, tone = "", wide = false) => {
      if (show(key)) items.push({ key, label, value, tone, wide });
    };
    add("installments", "Installments", emp.installments ?? "-");
    add("applicableFrom", "App. Date", emp.applicableFrom || "-");
    add("requestDate", "Request Date", emp.requestDate || "-");
    add("loanAmount", "Loan Amt", formatCurrency(emp.loanAmount));
    add("interestAmount", "Interest", formatCurrency(emp.interestAmount));
    add("monthlyPayment", "Monthly", formatCurrency(emp.monthlyPayment), "strong");
    add("totalPaid", "Paid", formatCurrency(emp.totalPaid), "paid");
    add("remainingBalance", "Balance", formatCurrency(emp.remainingBalance), safeNumber(emp.remainingBalance) > 0 ? "due" : "paid");
    add("purpose", "Purpose", emp.purpose || "-", "", true);
    add("approvedBy", "Approved By", emp.approvedBy || "-");
    add("approvedAt", "Approved At", emp.approvedAt ? emp.approvedAt.split("T")[0] : "N/A");
    return items;
  };

  const grandItems = () => {
    const items = [];
    if (show("loanAmount")) items.push({ key: "loanAmount", label: "Loan Amt", value: totals.loanAmount, cls: "" });
    if (show("interestAmount")) items.push({ key: "interestAmount", label: "Interest", value: totals.interestAmount, cls: "" });
    if (show("monthlyPayment")) items.push({ key: "monthlyPayment", label: "Monthly", value: totals.monthlyPayment, cls: "text-amber-400" });
    if (show("totalPaid")) items.push({ key: "totalPaid", label: "Paid", value: totals.totalPaid, cls: "text-emerald-400" });
    if (show("remainingBalance")) items.push({ key: "remainingBalance", label: "Balance", value: totals.remainingBalance, cls: "text-yellow-400" });
    return items;
  };

  const exportToExcel = () => {
    if (filteredData.length === 0) {
      alert("No data to export!");
      return;
    }

    const periodText = `PERIOD: ${year} - ${month || "ALL MONTHS"}`;
    const reportDate = `Report Generated: ${new Date().toLocaleDateString()}`;

    const excelHeaderMapping = {
      index: "#",
      empId: "Emp ID",
      name: "Name",
      type: "Loan Type",
      installments: "Inst.",
      applicableFrom: "App. Date",
      requestDate: "Req. Date",
      loanAmount: "Loan Amt",
      interestAmount: "Interest",
      monthlyPayment: "Monthly",
      totalPaid: "Paid",
      remainingBalance: "Balance",
      purpose: "Purpose",
      status: "Status",
      approvedBy: "Approved By",
      approvedAt: "Approved At"
    };

    const activeCols = allColumns.filter(c => visibleColumnKeys.includes(c.key));

    const headerRow = activeCols.map(c => ({
      v: excelHeaderMapping[c.key],
      s: {
        font: { bold: true, color: { rgb: "FFFFFF" } },
        fill: { fgColor: { rgb: "334155" } },
        alignment: { horizontal: "center", vertical: "center" },
        border: {
          top: { style: "thin" }, bottom: { style: "thin" },
          left: { style: "thin" }, right: { style: "thin" }
        }
      }
    }));

    // 1. Header Section (Company, Title, Period)
    const header = [
      [
        {
          v: companySettings.name.toUpperCase(),
          s: { font: { bold: true, sz: 16 }, alignment: { horizontal: "center" } }
        }
      ],
      [
        {
          v: "EMPLOYEE LOAN MASTER REPORT",
          s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" } }
        }
      ],
      [
        {
          v: periodText,
          s: { font: { italic: true, sz: 10 }, alignment: { horizontal: "center" } }
        }
      ],
      [
        {
          v: reportDate,
          s: { font: { sz: 9 }, alignment: { horizontal: "center" } }
        }
      ],
      [], // empty spacer row
      // Table Headers (Dark Background)
      headerRow
    ];

    // 2. Data Rows Section
    const rows = filteredData.map((emp, idx) => {
      const cells = [];
      if (visibleColumnKeys.includes("index")) cells.push(idx + 1);
      if (visibleColumnKeys.includes("empId")) cells.push(emp.employeeId);
      if (visibleColumnKeys.includes("name")) cells.push(emp.name || "-");
      if (visibleColumnKeys.includes("type")) cells.push(emp.loanOptionName || "-");
      if (visibleColumnKeys.includes("installments")) cells.push(emp.installments);
      if (visibleColumnKeys.includes("applicableFrom")) cells.push(emp.applicableFrom);
      if (visibleColumnKeys.includes("requestDate")) cells.push(emp.requestDate);
      if (visibleColumnKeys.includes("loanAmount")) cells.push(Number(emp.loanAmount) || 0);
      if (visibleColumnKeys.includes("interestAmount")) cells.push(Number(emp.interestAmount) || 0);
      if (visibleColumnKeys.includes("monthlyPayment")) cells.push(Number(emp.monthlyPayment) || 0);
      if (visibleColumnKeys.includes("totalPaid")) cells.push(Number(emp.totalPaid) || 0);
      if (visibleColumnKeys.includes("remainingBalance")) cells.push(Number(emp.remainingBalance) || 0);
      if (visibleColumnKeys.includes("purpose")) cells.push(emp.purpose || "-");
      if (visibleColumnKeys.includes("status")) cells.push(emp.status || "-");
      if (visibleColumnKeys.includes("approvedBy")) cells.push(emp.approvedBy || "-");
      if (visibleColumnKeys.includes("approvedAt")) cells.push(emp.approvedAt ? emp.approvedAt.split('T')[0] : "N/A");

      return cells.map(cell => ({
        v: cell,
        s: {
          alignment: { horizontal: typeof cell === 'number' ? "right" : "left", vertical: "center" },
          border: { bottom: { style: "thin", color: { rgb: "E2E8F0" } } }
        }
      }));
    });

    // 3. Footer Section (Grand Total)
    const footerCells = [];
    activeCols.forEach((col, colIdx) => {
      if (colIdx === 0) {
        footerCells.push("GRAND TOTAL");
      } else if (col.key === "loanAmount") {
        footerCells.push(totals.loanAmount);
      } else if (col.key === "interestAmount") {
        footerCells.push(totals.interestAmount);
      } else if (col.key === "monthlyPayment") {
        footerCells.push(totals.monthlyPayment);
      } else if (col.key === "totalPaid") {
        footerCells.push(totals.totalPaid);
      } else if (col.key === "remainingBalance") {
        footerCells.push(totals.remainingBalance);
      } else {
        footerCells.push("");
      }
    });

    const footer = [
      footerCells.map((f, i) => ({
        v: f,
        s: {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "0F172A" } }, // Dark Footer
          alignment: {
            horizontal: ["loanAmount", "interestAmount", "monthlyPayment", "totalPaid", "remainingBalance"].includes(activeCols[i].key)
              ? "right"
              : "left"
          }
        }
      }))
    ];

    // Combine everything
    const finalData = [...header, ...rows, ...footer];
    const ws = XLSX.utils.aoa_to_sheet(finalData);

    // Column widths
    ws["!cols"] = activeCols.map(c => ({ wch: c.wch }));

    // Merge header rows
    const lastColIndex = activeCols.length - 1;
    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: lastColIndex } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: lastColIndex } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: lastColIndex } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: lastColIndex } }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Loan Report");

    // Download
    XLSX.writeFile(wb, `Loan_Report_${year}_${month}.xlsx`);
  };

  const getStatusStyle = (status) => {
    switch (status?.toLowerCase()) {
      case 'approved': return 'bg-blue-100 text-blue-700 border border-blue-200';
      case 'finished': return 'bg-emerald-100 text-emerald-700 border border-emerald-200';
      default: return 'bg-slate-100 text-slate-600';
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      <style>{`
        @media print {
          @page { size: landscape; margin: 5mm; }
          .no-print { display: none !important; }
          .print-scroll { overflow: visible !important; border: none !important; }
          .print-container { width: 100% !important; padding: 0 !important; }
          table { width: 100% !important; min-width: 0 !important; font-size: 8px !important; border-collapse: collapse !important; }
          th, td { border: 1px solid #cbd5e1 !important; padding: 4px !important; }
        }
      `}</style>

      {/* TOOLBAR (sticky only from md up, so it never eats the whole phone screen) */}
      <div className="no-print bg-white border-b border-slate-200 md:sticky md:top-0 z-50 shadow-sm">
        <div className="w-full px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Button onClick={() => navigate(-1)} variant="ghost" size="icon" className="rounded-full shrink-0">
              <ArrowLeft className="w-5 h-5 text-slate-600" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-sm font-black uppercase tracking-tight text-slate-800 truncate">Loan Master Report</h1>
              <p className="text-[10px] font-bold text-slate-400 truncate">PAYROLL MANAGEMENT SYSTEM</p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Filters toggle: phones & tablets only */}
            <Button
              onClick={() => setShowFilters(v => !v)}
              variant="outline"
              className="lg:hidden h-9 px-3 text-[12px] font-bold gap-2"
              aria-expanded={showFilters}
              aria-label="Toggle filters"
            >
              <SlidersHorizontal size={16} />
              <span className="hidden sm:inline">FILTERS</span>
            </Button>
            <ColumnSelector columns={allColumns} visibleKeys={visibleColumnKeys} onChange={setVisibleColumnKeys} />
            <Button
              onClick={exportToExcel}
              variant="outline"
              className="h-9 px-3 sm:px-4 text-emerald-600 border-emerald-600 hover:bg-emerald-50 text-[12px] font-bold gap-2"
              aria-label="Export Excel"
            >
              <FileSpreadsheet size={16} /> <span className="hidden sm:inline">EXPORT EXCEL</span>
            </Button>
            <Button
              onClick={handlePrint}
              className="h-9 px-3 sm:px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-2"
              aria-label="Print"
            >
              <Printer className="w-4 h-4" /> <span className="hidden sm:inline">PRINT</span>
            </Button>
          </div>
        </div>
      </div>

      <main className="max-w-[1600px] mx-auto p-2 sm:p-4 lg:p-6 space-y-4">
        {/* FILTER SECTION: collapsible on mobile/tablet, always visible on desktop */}
        <div
          className={`${showFilters ? "block" : "hidden"} lg:block report-filter-bar bg-white px-3 py-2.5 sm:px-4 sm:py-3 rounded-xl border border-slate-200/90 no-print shadow-[0_1px_3px_rgba(15,23,42,0.04)]`}
        >
          <div className="flex items-center gap-1.5 mb-2 text-slate-400">
            <FileText size={13} />
            <span className="text-[10px] font-bold uppercase tracking-widest">Filters</span>
          </div>
          <Filter
            branches={branches} departments={departments} selectedBranch={branchId}
            selectedDepartment={departmentId} fromDate={fromDate} toDate={toDate}
            searchTerm={searchTerm} onBranchChange={setBranchId} onDepartmentChange={setDepartmentId}
            onFromDateChange={setFromDate} onToDateChange={setToDate} onSearchChange={setSearchTerm}
            loanTypes={loanTypes} selectedLoanType={loanTypeId} onLoanTypeChange={setLoanTypeId}
          />
        </div>

        {/* PRINTABLE AREA */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden mb-10">
          <div ref={printRef} className="p-3 sm:p-6 lg:p-10 bg-white md:min-h-[600px] lg:min-h-[1000px] text-[11px]">

            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 border-b-2 border-slate-900 pb-4 sm:pb-6 mb-4 sm:mb-6">
              <div className="space-y-1 min-w-0">
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-black uppercase tracking-tighter break-words">{companySettings.name}</h1>
                <p className="text-[11px] font-bold text-slate-500 uppercase break-words">{companySettings.address}</p>
              </div>
              <div className="sm:text-right uppercase italic">
                <div className="inline-block bg-slate-900 text-white px-4 py-1 text-xs font-bold">Monthly Loan Report</div>
                <p className="text-[10px] font-bold mt-1">Generated: {new Date().toLocaleString()}</p>
              </div>
            </div>

            {error && (
              <p className="no-print mb-4 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-600">{error}</p>
            )}

            {/* ================= MOBILE: card view (hidden from md up and when printing) ================= */}
            <div className="lg:hidden print:hidden">
              {/* Sort bar */}
              <div className="flex items-center gap-2 mb-3">
                <select
                  className="flex-1 min-w-0 h-9 px-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  value={sortConfig.key}
                  onChange={(e) => handleSort(e.target.value)}
                  aria-label="Sort by"
                >
                  {sortOptions.map(o => <option key={o.key} value={o.key}>Sort: {o.label}</option>)}
                </select>
                <button
                  type="button"
                  onClick={() => handleSort(sortConfig.key)}
                  className="h-9 w-9 shrink-0 border border-slate-200 rounded-lg text-sm font-bold text-slate-700 bg-white"
                  aria-label="Toggle sort direction"
                >
                  {sortConfig.direction === "desc" ? "↓" : "↑"}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 mb-3 text-[11px] font-bold text-slate-500 uppercase">
                <span>{sortedData.length} loan{sortedData.length === 1 ? "" : "s"}</span>
                <div className="flex items-center gap-3">
                  <button type="button" onClick={handleSelectAll} className="text-indigo-600 underline">
                    {allSelected ? "Unselect all" : "Select all"}
                  </button>
                  {selectedEmployees.length > 0 && !allSelected && (
                    <button type="button" onClick={() => setSelectedEmployees([])} className="text-indigo-600 underline">
                      Clear ({selectedEmployees.length})
                    </button>
                  )}
                </div>
              </div>

              {sortedData.length === 0 && (
                <p className="py-10 text-center text-sm text-slate-400">No records for the selected filters.</p>
              )}

              <div className="space-y-3">
                {sortedData.map((emp, index) => {
                  const checked = selectedEmployees.includes(emp.employee_id);
                  const items = buildLoanItems(emp);
                  return (
                    <div
                      key={`${emp.employee_id}-${index}`}
                      className={`rounded-lg border bg-white shadow-sm overflow-hidden ${checked ? "border-indigo-500 ring-1 ring-indigo-500" : "border-slate-200"}`}
                    >
                      <div className="flex items-start gap-3 px-3 py-2.5 bg-slate-50 border-b border-slate-200">
                        <input
                          type="checkbox"
                          className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer"
                          checked={checked}
                          onChange={() => handleSelectEmployee(emp.employee_id)}
                          aria-label={`Select ${emp.name}`}
                        />
                        <div className="min-w-0 flex-1">
                          {show("name") && <p className="text-xs font-bold uppercase text-slate-900 break-words">{emp.name}</p>}
                          {(show("empId") || show("type")) && (
                            <p className="text-[10px] text-slate-500 break-words">
                              {show("empId") && <span className="font-mono">ID: {emp.employeeId}</span>}
                              {show("empId") && show("type") && " - "}
                              {show("type") && <span className="font-bold">{emp.loanOptionName}</span>}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          {show("status") && (
                            <span className={`px-2 py-0.5 rounded-full text-[9px] uppercase font-bold ${getStatusStyle(emp.status)}`}>{emp.status}</span>
                          )}
                          {show("index") && <span className="text-[10px] font-medium text-slate-400">#{index + 1}</span>}
                        </div>
                      </div>

                      {items.length > 0 && (
                        <dl className="grid grid-cols-2 gap-px bg-slate-200">
                          {items.map(it => (
                            <div key={it.key} className={`px-3 py-2 min-w-0 bg-white ${it.wide ? "col-span-2" : ""}`}>
                              <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">{it.label}</dt>
                              <dd className={`text-xs tabular-nums break-words ${TONES[it.tone]} ${it.tone ? "" : "font-semibold"}`}>{it.value}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Grand totals card */}
              {sortedData.length > 0 && grandItems().length > 0 && (
                <div className="mt-4 rounded-lg overflow-hidden border border-slate-700 bg-slate-900 text-white">
                  <p className="px-3 py-2 text-[11px] font-black uppercase tracking-wider">
                    Grand Total ({sortedData.length} loan{sortedData.length === 1 ? "" : "s"})
                  </p>
                  <dl className="grid grid-cols-2 gap-px bg-slate-700">
                    {grandItems().map(it => (
                      <div key={it.key} className="px-3 py-2 min-w-0 bg-slate-900">
                        <dt className="text-[9px] uppercase font-bold text-slate-300 truncate">{it.label}</dt>
                        <dd className={`text-xs font-bold tabular-nums ${it.cls}`}>{formatCurrency(it.value)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </div>

            {/* ================= TABLET / DESKTOP / PRINT: table with horizontal scroll ================= */}
            <div className="hidden lg:block print:block overflow-x-auto border rounded-md print-scroll">
              <table className="w-full min-w-[1000px] print:min-w-0 border-collapse border border-slate-300 text-[10px]">
                <thead>
                  <tr className="bg-slate-100 uppercase font-bold text-slate-700">
                    <th className="p-2 border border-slate-300 no-print text-center w-8">
                      <input type="checkbox" checked={allSelected} onChange={handleSelectAll} aria-label="Select all" />
                    </th>
                    {show("index") && <th className="p-2 border border-slate-300 text-center">#</th>}
                    {show("empId") && <SortableTh sortKey="empId" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-2 border border-slate-300 text-center">Emp ID</SortableTh>}
                    {show("name") && <SortableTh sortKey="name" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-2 border border-slate-300 text-left">Name</SortableTh>}
                    {show("type") && <SortableTh sortKey="type" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-2 border border-slate-300">Type</SortableTh>}
                    {show("installments") && <SortableTh sortKey="installments" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-2 border border-slate-300 text-center">Inst.</SortableTh>}
                    {show("applicableFrom") && <SortableTh sortKey="applicableFrom" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-2 border border-slate-300 text-center">App. Date</SortableTh>}
                    {show("requestDate") && <SortableTh sortKey="requestDate" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-2 border border-slate-300 text-center">Request Date</SortableTh>}
                    {show("loanAmount") && <SortableTh sortKey="loanAmount" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" className="p-2 border border-slate-300 text-right">Loan Amt</SortableTh>}
                    {show("interestAmount") && <SortableTh sortKey="interestAmount" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" className="p-2 border border-slate-300 text-right">Interest</SortableTh>}
                    {show("monthlyPayment") && <SortableTh sortKey="monthlyPayment" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" className="p-2 border border-slate-300 text-right">Monthly</SortableTh>}
                    {show("totalPaid") && <SortableTh sortKey="totalPaid" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" className="p-2 border border-slate-300 text-right font-bold text-emerald-600">Paid</SortableTh>}
                    {show("remainingBalance") && <SortableTh sortKey="remainingBalance" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" className="p-2 border border-slate-300 text-right font-bold">Balance</SortableTh>}
                    {show("purpose") && <SortableTh sortKey="purpose" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-2 border border-slate-300 text-center">Purpose</SortableTh>}
                    {show("status") && <SortableTh sortKey="status" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-2 border border-slate-300 text-center">Status</SortableTh>}
                    {show("approvedBy") && <SortableTh sortKey="approvedBy" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-2 border border-slate-300 text-center">Approved By</SortableTh>}
                    {show("approvedAt") && <SortableTh sortKey="approvedAt" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-2 border border-slate-300 text-center">Approved At</SortableTh>}
                  </tr>
                </thead>
                <tbody>
                  {sortedData.map((emp, index) => (
                    <tr key={`${emp.employee_id}-${index}`} className="border-b border-slate-200 hover:bg-slate-50">
                      <td className="p-2 border border-slate-300 no-print text-center">
                        <input type="checkbox" checked={selectedEmployees.includes(emp.employee_id)} onChange={() => handleSelectEmployee(emp.employee_id)} />
                      </td>
                      {show("index") && <td className="p-2 border border-slate-300 text-center">{index + 1}</td>}
                      {show("empId") && <td className="p-2 border border-slate-300 text-center font-bold">{emp.employeeId}</td>}
                      {show("name") && <td className="p-2 border border-slate-300 uppercase font-bold">{emp.name}</td>}
                      {show("type") && <td className="p-2 border border-slate-300 text-center font-bold">{emp.loanOptionName}</td>}
                      {show("installments") && <td className="p-2 border border-slate-300 text-center">{emp.installments}</td>}
                      {show("applicableFrom") && <td className="p-2 border border-slate-300 text-center">{emp.applicableFrom}</td>}
                      {show("requestDate") && <td className="p-2 border border-slate-300 text-center">{emp.requestDate}</td>}
                      {show("loanAmount") && <td className="p-2 border border-slate-300 text-right">{formatCurrency(emp.loanAmount)}</td>}
                      {show("interestAmount") && <td className="p-2 border border-slate-300 text-right">{formatCurrency(emp.interestAmount)}</td>}
                      {show("monthlyPayment") && <td className="p-2 border border-slate-300 text-right font-bold">{formatCurrency(emp.monthlyPayment)}</td>}
                      {show("totalPaid") && <td className="p-2 border border-slate-300 text-right font-bold text-emerald-600">{formatCurrency(emp.totalPaid)}</td>}
                      {show("remainingBalance") && <td className={`p-2 border border-slate-300 text-right font-black ${safeNumber(emp.remainingBalance) > 0 ? 'text-red-600' : 'text-emerald-600'}`}>{formatCurrency(emp.remainingBalance)}</td>}
                      {show("purpose") && <td className="p-2 border border-slate-300 text-center uppercase text-[8px]">{emp.purpose}</td>}
                      {show("status") && <td className="p-2 border border-slate-300 text-center"><span className={`px-2 py-0.5 rounded-full text-[8px] uppercase font-bold ${getStatusStyle(emp.status)}`}>{emp.status}</span></td>}
                      {show("approvedBy") && <td className="p-2 border border-slate-300 text-center uppercase text-[10px]">{emp.approvedBy}</td>}
                      {show("approvedAt") && (
                        <td className="p-1.5 border border-slate-300 text-center font-mono">
                          {emp.approvedAt ? emp.approvedAt.split('T')[0] : "N/A"}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-900 text-white font-bold text-[10px] uppercase">
                  <tr>
                    {/* checkbox column (hidden when printing) */}
                    <td className="p-3 border border-slate-700 no-print"></td>
                    {leadingCount > 0 && (
                      <td colSpan={leadingCount} className="p-3 text-right border border-slate-700">Grand Total</td>
                    )}
                    {show("loanAmount") && <td className="p-3 text-right border border-slate-700">{formatCurrency(totals.loanAmount)}</td>}
                    {show("interestAmount") && <td className="p-3 text-right border border-slate-700">{formatCurrency(totals.interestAmount)}</td>}
                    {show("monthlyPayment") && <td className="p-3 text-right border border-slate-700 text-amber-400">{formatCurrency(totals.monthlyPayment)}</td>}
                    {show("totalPaid") && <td className="p-3 text-right border border-slate-700 text-emerald-400">{formatCurrency(totals.totalPaid)}</td>}
                    {show("remainingBalance") && <td className="p-3 text-right border border-slate-700 text-yellow-400">{formatCurrency(totals.remainingBalance)}</td>}
                    {trailingCount > 0 && <td colSpan={trailingCount} className="border border-slate-700"></td>}
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="mt-10 sm:mt-16 flex flex-wrap justify-between items-end gap-6 border-t border-dashed border-slate-400 pt-8">
              <div className="text-center"><div className="w-36 sm:w-48 border-b-2 border-slate-900 mb-2"></div><p className="text-[10px] font-bold">Human Resources</p></div>
              <div className="text-center"><div className="w-36 sm:w-48 border-b-2 border-slate-900 mb-2"></div><p className="text-[10px] font-bold">Authorized Signatory</p></div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default LoanReport;
