import React, { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import { Button } from "components/ui/Button";
import { Printer, ArrowLeft, Download, DollarSign, Calendar, FileSpreadsheet, SlidersHorizontal } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";
import XLSX from "xlsx-js-style";
import ReportFilter from "components/ReportFilter";
import { ColumnSelector } from "components/ui/ColumnSelector";
import { useTableSort, SortableTh } from "utils/useTableSort";

// Small label/value block used by the mobile cards
const Field = ({ label, children, className = "" }) => (
  <div className={`min-w-0 ${className}`}>
    <p className="text-xs text-slate-500">{label}</p>
    {children}
  </div>
);

const AllowanceReport = () => {
  const navigate = useNavigate();
  const printRef = useRef();

  const allColumns = [
    { key: "index", label: "#", defaultVisible: true, wch: 6 },
    { key: "empId", label: "Emp ID", defaultVisible: true, wch: 12 },
    { key: "name", label: "Employee Name", defaultVisible: true, wch: 25 },
    { key: "branch", label: "Branch", defaultVisible: true, wch: 15 },
    { key: "department", label: "Department", defaultVisible: true, wch: 20 },
    { key: "type", label: "Allowance Type", defaultVisible: true, wch: 20 },
    { key: "date", label: "Date", defaultVisible: true, wch: 12 },
    { key: "amount", label: "Amount", defaultVisible: true, wch: 15 },
    { key: "description", label: "Description", defaultVisible: true, wch: 25 }
  ];

  const [visibleColumnKeys, setVisibleColumnKeys] = useState(() => {
    const saved = localStorage.getItem("visible_cols_allowance");
    return saved ? JSON.parse(saved) : allColumns.filter(c => c.defaultVisible !== false).map(c => c.key);
  });

  useEffect(() => {
    localStorage.setItem("visible_cols_allowance", JSON.stringify(visibleColumnKeys));
  }, [visibleColumnKeys]);

  const [selectedRecords, setSelectedRecords] = useState([]);
  const [companySettings, setCompanySettings] = useState({ name: "COMPANY NAME", address: "Address" });
  const [dataList, setDataList] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [displayMonth, setDisplayMonth] = useState("");

  // Mobile / tablet: filter strip is collapsed by default
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    const fetchBaseData = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const headers = { Authorization: `Bearer ${token}` };
        const [periodRes, branchRes, deptRes, settingsRes] = await Promise.all([
          axios.get("/company/salary-period-current"),
          axios.get("/branches?feature=allowance_rule", { headers }),
          axios.get("/departments", { headers }),
          axios.get("/company-settings")
        ]);

        if (periodRes.data.data) {
          setFromDate(periodRes.data.data.period_start);
          setToDate(periodRes.data.data.period_end);
        }
        setBranches(Array.isArray(branchRes.data) ? branchRes.data : branchRes.data.data || []);
        setDepartments(Array.isArray(deptRes.data) ? deptRes.data : deptRes.data.data || []);
        setEmployees([]);
        setCompanySettings(settingsRes.data || companySettings);
      } catch (err) {
        console.error("Initialization Error:", err);
      }
    };
    fetchBaseData();
  }, []);

  // Date Handling Logic to determine Display Month
  useEffect(() => {
    if (fromDate && companySettings.salary_start_day) {
      const date = new Date(fromDate);
      if (date.getDate() >= Number(companySettings.salary_start_day)) {
        date.setMonth(date.getMonth() + 1);
      }
      setDisplayMonth(date.toLocaleString('default', { month: 'long', year: 'numeric' }).toUpperCase());
    }
  }, [fromDate, companySettings.salary_start_day]);

  // Fetch Report Data
  useEffect(() => {
    const fetchData = async () => {
      if (!fromDate || !toDate) return;
      try {
        const token = localStorage.getItem("authToken");
        const res = await axios.get("/payroll/allowance", {
          params: {
            dateFrom: fromDate,
            dateTo: toDate
          },
          headers: { Authorization: `Bearer ${token}` }
        });
        setDataList(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        setError("Failed to load allowance data.");
        setDataList([]);
      }
    };
    fetchData();
  }, [fromDate, toDate]);

  // Enrich data with employee branch, department, and filter
  const enrichedData = dataList.map(record => {
    const emp = employees.find(e => String(e.id) === String(record.employee_id)) || {};
    const bName = record.branch_name || branches.find(b => String(b.id) === String(record.branch_id || emp.branchId || emp.branch_id))?.name || "-";
    const dName = record.department_name || departments.find(d => String(d.id) === String(record.department_id || emp.departmentId || emp.department_id))?.name || "-";

    return {
      ...record,
      branchId: record.branch_id || emp.branchId || emp.branch_id || "",
      branchName: bName,
      departmentId: record.department_id || emp.departmentId || emp.department_id || "",
      departmentName: dName,
      employeeId: record.employeeId || emp.employeeId || "N/A",
      name: record.employee_name || emp.name || `${emp.firstname || ""} ${emp.lastname || ""}`.trim() || "N/A"
    };
  });

  const filteredData = enrichedData.filter(record => {
    let match = true;
    if (branchId && String(record.branchId) !== String(branchId)) match = false;
    if (departmentId && String(record.departmentId) !== String(departmentId)) match = false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      if (
        !String(record.name).toLowerCase().includes(q) &&
        !String(record.employeeId).toLowerCase().includes(q) &&
        !String(record.allowance_option || "").toLowerCase().includes(q)
      ) {
        match = false;
      }
    }
    return match;
  });

  const { sortedData, sortConfig, handleSort } = useTableSort(filteredData, "name", "asc", {
    empId: item => item.employeeId,
    name: item => item.name,
    branch: item => item.branchName,
    department: item => item.departmentName,
    type: item => item.allowance_option,
    date: item => item.start_date,
    amount: item => Number(item.amount) || 0,
    description: item => item.description,
  });

  const selectedOrAllData = selectedRecords.length
    ? filteredData.filter(r => selectedRecords.includes(r.id))
    : filteredData;

  const totalAmount = selectedOrAllData.reduce((sum, r) => sum + Number(r.amount || 0), 0);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Allowance_Report_${fromDate}_${toDate}`,
  });

  const handleSelectRecord = (id) => {
    setSelectedRecords(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleSelectAll = () => {
    setSelectedRecords(selectedRecords.length === filteredData.length ? [] : filteredData.map(e => e.id));
  };

  const formatDate = (dateStr) => (dateStr ? new Date(dateStr).toLocaleDateString("en-CA") : "-");
  const fmt = (v) => Number(v || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const show = (key) => visibleColumnKeys.includes(key);

  // Sort options for the mobile sort bar (table headers are hidden on phones)
  const sortOptions = allColumns.filter(c => c.key !== "index" && show(c.key));

  const exportToExcel = () => {
    if (selectedOrAllData.length === 0) {
      alert("No data to export!");
      return;
    }

    const periodText = `PERIOD: ${fromDate || "ANY"} TO ${toDate || "ANY"}`;
    const reportDate = `Report Generated: ${new Date().toLocaleDateString()}`;

    const activeCols = [];
    if (visibleColumnKeys.includes("index")) activeCols.push({ key: "index", label: "#", wch: 6 });
    if (visibleColumnKeys.includes("empId")) activeCols.push({ key: "empId", label: "Emp ID", wch: 12 });
    if (visibleColumnKeys.includes("name")) activeCols.push({ key: "name", label: "Employee Name", wch: 25 });
    if (visibleColumnKeys.includes("branch")) activeCols.push({ key: "branch", label: "Branch", wch: 15 });
    if (visibleColumnKeys.includes("department")) activeCols.push({ key: "department", label: "Department", wch: 20 });
    if (visibleColumnKeys.includes("type")) activeCols.push({ key: "type", label: "Allowance Type", wch: 20 });
    if (visibleColumnKeys.includes("date")) activeCols.push({ key: "date", label: "Date", wch: 12 });
    if (visibleColumnKeys.includes("amount")) activeCols.push({ key: "amount", label: "Amount (LKR)", wch: 15 });
    if (visibleColumnKeys.includes("description")) activeCols.push({ key: "description", label: "Description", wch: 25 });

    const header = [
      [
        {
          v: companySettings.name.toUpperCase(),
          s: { font: { bold: true, sz: 16 }, alignment: { horizontal: "center" } }
        }
      ],
      [
        {
          v: "EMPLOYEE ALLOWANCE MASTER REPORT",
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
      [],
      activeCols.map(col => col.label).map(h => ({
        v: h,
        s: {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "4F46E5" } }, // Indigo-600
          alignment: { horizontal: "center", vertical: "center" },
          border: {
            top: { style: "thin" }, bottom: { style: "thin" },
            left: { style: "thin" }, right: { style: "thin" }
          }
        }
      }))
    ];

    const rows = selectedOrAllData.map((item, idx) => {
      const rowData = [];
      activeCols.forEach(col => {
        if (col.key === "index") rowData.push(idx + 1);
        else if (col.key === "empId") rowData.push(item.employeeId);
        else if (col.key === "name") rowData.push(item.name);
        else if (col.key === "branch") rowData.push(item.branchName);
        else if (col.key === "department") rowData.push(item.departmentName);
        else if (col.key === "type") rowData.push(item.allowance_option);
        else if (col.key === "date") rowData.push(formatDate(item.start_date));
        else if (col.key === "amount") rowData.push(Number(item.amount) || 0);
        else if (col.key === "description") rowData.push(item.description || "-");
      });
      return rowData.map(cell => ({
        v: cell,
        s: {
          alignment: { horizontal: typeof cell === 'number' ? "right" : "left", vertical: "center" },
          border: {
            bottom: { style: "thin", color: { rgb: "E2E8F0" } },
            left: { style: "thin", color: { rgb: "E2E8F0" } },
            right: { style: "thin", color: { rgb: "E2E8F0" } }
          }
        }
      }));
    });

    const footerRow = [];
    activeCols.forEach((col, i) => {
      if (i === 0) {
        footerRow.push("GRAND TOTAL");
      } else if (col.key === "amount") {
        footerRow.push(totalAmount);
      } else {
        footerRow.push("");
      }
    });

    const footer = [
      footerRow.map((f, i) => {
        const isTotalVal = activeCols[i]?.key === "amount";
        return {
          v: f,
          s: {
            font: { bold: true, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "0F172A" } }, // Slate-900
            alignment: { horizontal: isTotalVal ? "right" : "left" },
            border: { top: { style: "medium" } }
          }
        };
      })
    ];

    const finalData = [...header, ...rows, ...footer];
    const ws = XLSX.utils.aoa_to_sheet(finalData);

    ws["!cols"] = activeCols.map(c => ({ wch: c.wch }));
    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: activeCols.length - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: activeCols.length - 1 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: activeCols.length - 1 } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: activeCols.length - 1 } }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Allowances");

    XLSX.writeFile(wb, `Allowance_Report_${displayMonth.replace(" ", "_")}.xlsx`);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 10mm; }
          .no-print { display: none !important; }
          .print-scroll { overflow: visible !important; }
          .print-card { border: none !important; box-shadow: none !important; padding: 0 !important; width: 100% !important; }
          table { width: 100% !important; min-width: 0 !important; border-collapse: collapse !important; font-size: 9pt !important; }
          th, td { border: 1px solid #cbd5e1 !important; padding: 6px !important; }
          th { background-color: #f8fafc !important; color: #000 !important; }
        }
      `}</style>

      {/* Toolbar + filters (same pattern as the Monthly Salary sheet). Sticky only from md up. */}
      <div className="no-print bg-white border-b md:sticky md:top-0 z-50 shadow-sm">
        <div className="w-full px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Button onClick={() => navigate(-1)} variant="ghost" size="icon" className="h-9 w-9 shrink-0 border rounded-md">
              <ArrowLeft size={18} className="text-slate-600" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black tracking-tight text-slate-900 uppercase truncate">Allowance Master Report</h1>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">Payroll Management System</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            {/* Filters toggle: phones & tablets only */}
            <Button
              onClick={() => setShowFilters(v => !v)}
              variant="outline"
              className="lg:hidden h-9 px-3 text-[12px] font-bold gap-2"
              aria-expanded={showFilters}
            >
              <SlidersHorizontal size={16} />
              <span className="hidden sm:inline">FILTERS</span>
            </Button>
            <ColumnSelector columns={allColumns} visibleKeys={visibleColumnKeys} onChange={setVisibleColumnKeys} />
            <Button onClick={exportToExcel} variant="outline" className="h-9 px-3 sm:px-4 text-emerald-600 border-emerald-600 hover:bg-emerald-50 text-[12px] font-bold gap-2" aria-label="Export Excel">
              <FileSpreadsheet size={16} /> <span className="hidden sm:inline">EXPORT EXCEL</span>
            </Button>
            <Button onClick={handlePrint} className="h-9 px-3 sm:px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-[12px] font-bold gap-2" aria-label="Print">
              <Printer size={16} /> <span className="hidden sm:inline">PRINT</span>
            </Button>
          </div>
        </div>

        {/* Filters */}
        <div
          className={`${showFilters ? "block" : "hidden"} lg:block report-filter-bar w-full px-3 sm:px-6 py-2.5 bg-white border-t border-slate-100`}
        >
          <ReportFilter
            branches={branches}
            departments={departments}
            selectedBranch={branchId}
            selectedDepartment={departmentId}
            fromDate={fromDate}
            toDate={toDate}
            onBranchChange={setBranchId}
            onDepartmentChange={setDepartmentId}
            onFromDateChange={setFromDate}
            onToDateChange={setToDate}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
          />
        </div>
      </div>

      <main className="max-w-[1600px] mx-auto p-3 sm:p-6 space-y-4">
        {/* PRINTABLE AREA */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden mb-10">
          <div ref={printRef} className="p-3 sm:p-6 lg:p-10 print:p-10 bg-white md:min-h-[1000px] print:min-h-0 text-[11px]">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 border-b-2 border-slate-900 pb-6 mb-6 sm:mb-8">
              <div className="space-y-1 min-w-0">
                <h1 className="text-xl sm:text-3xl font-black uppercase tracking-tighter text-slate-900 break-words">{companySettings.name}</h1>
                <p className="text-xs font-bold text-slate-500 uppercase break-words">{companySettings.address}</p>
              </div>
              <div className="sm:text-right uppercase italic">
                <div className="inline-block bg-slate-900 text-white px-4 py-1 text-[10px] font-black tracking-widest">Allowance Report Ledger</div>
                <p className="mt-2 font-black text-slate-900 text-[10px]">MONTH: {displayMonth}</p>
                <p className="text-[9px] font-bold mt-1 text-slate-400">Date: {new Date().toLocaleDateString()}</p>
              </div>
            </div>

            {filteredData.length > 0 ? (
              <>
                {/* ===== MOBILE: card view (below md only; never printed) ===== */}
                <div className="lg:hidden print:hidden flex flex-col gap-4">
                  {/* Sort + select-all bar */}
                  <div className="flex items-center gap-2">
                    <select
                      className="flex-1 min-w-0 h-9 px-2 bg-white border border-slate-200 rounded-md text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      value={sortConfig.key}
                      onChange={(e) => handleSort(e.target.value)}
                      aria-label="Sort by"
                    >
                      {sortOptions.map(c => <option key={c.key} value={c.key}>Sort: {c.label}</option>)}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleSort(sortConfig.key)}
                      className="h-9 w-9 shrink-0 border border-slate-200 rounded-md text-sm font-bold text-slate-700 bg-white"
                      aria-label="Toggle sort direction"
                    >
                      {sortConfig.direction === "desc" ? "↓" : "↑"}
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
                    <span>{filteredData.length} record{filteredData.length === 1 ? "" : "s"}</span>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-slate-300"
                        checked={selectedRecords.length === filteredData.length}
                        onChange={handleSelectAll}
                      />
                      Select all
                    </label>
                  </div>

                  {sortedData.map((item, idx) => {
                    const checked = selectedRecords.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        className={`border rounded-md p-4 space-y-3 bg-white shadow-sm ${checked ? "border-indigo-500 ring-1 ring-indigo-500" : "border-slate-200"}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            {show("name") && <p className="text-sm font-bold uppercase text-slate-900 break-words">{item.name}</p>}
                            {show("empId") && <p className="text-[10px] font-mono text-slate-500">ID: {item.employeeId}</p>}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleSelectRecord(item.id)}
                              className="rounded border-slate-300 h-4 w-4 cursor-pointer"
                              aria-label={`Select ${item.name}`}
                            />
                            {show("index") && <span className="text-[10px] font-medium text-slate-400">#{idx + 1}</span>}
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {show("branch") && <Field label="Branch"><p className="font-medium text-sm break-words">{item.branchName}</p></Field>}
                          {show("department") && <Field label="Department"><p className="font-medium text-sm break-words">{item.departmentName}</p></Field>}
                          {show("type") && <Field label="Allowance Type"><p className="font-semibold text-sm uppercase text-indigo-600 break-words">{item.allowance_option}</p></Field>}
                          {show("date") && <Field label="Date"><p className="font-medium text-sm font-mono">{formatDate(item.start_date)}</p></Field>}
                          {show("amount") && <Field label="Amount (LKR)"><p className="font-bold text-sm font-mono text-slate-900">{fmt(item.amount)}</p></Field>}
                          {show("description") && item.description && (
                            <Field label="Description" className="col-span-2">
                              <p className="text-xs text-slate-500 italic break-words">{item.description}</p>
                            </Field>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Grand total card */}
                  <div className="rounded-md border border-slate-700 bg-slate-900 text-white p-4 space-y-2">
                    <p className="text-[11px] font-black uppercase tracking-wider">Grand Total ({selectedOrAllData.length} records)</p>
                    {show("amount") && (
                      <div>
                        <p className="text-xs text-slate-400">Amount (LKR)</p>
                        <p className="font-black text-base font-mono text-emerald-300">{fmt(totalAmount)}</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* ===== TABLET / DESKTOP / PRINT: table with horizontal scroll ===== */}
                <div className="hidden lg:block print:block overflow-x-auto print-scroll">
                  <table className="w-full min-w-[900px] print:min-w-0 text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-y border-slate-200">
                        <th className="p-3 text-center no-print w-10">
                          <input type="checkbox" checked={selectedRecords.length === filteredData.length} onChange={handleSelectAll} className="rounded border-slate-300" />
                        </th>
                        {visibleColumnKeys.includes("index") && <th className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center">#</th>}
                        {visibleColumnKeys.includes("empId") && <SortableTh sortKey="empId" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Emp ID</SortableTh>}
                        {visibleColumnKeys.includes("name") && <SortableTh sortKey="name" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Employee Name</SortableTh>}
                        {visibleColumnKeys.includes("branch") && <SortableTh sortKey="branch" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Branch</SortableTh>}
                        {visibleColumnKeys.includes("department") && <SortableTh sortKey="department" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Department</SortableTh>}
                        {visibleColumnKeys.includes("type") && <SortableTh sortKey="type" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Type</SortableTh>}
                        {visibleColumnKeys.includes("date") && <SortableTh sortKey="date" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center"><Calendar size={12} className="inline mr-1" /> Date</SortableTh>}
                        {visibleColumnKeys.includes("amount") && <SortableTh sortKey="amount" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" className="p-3 text-[10px] font-bold uppercase text-slate-500 text-right"><DollarSign size={12} className="inline mr-1" /> Amount (LKR)</SortableTh>}
                        {visibleColumnKeys.includes("description") && <SortableTh sortKey="description" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Description</SortableTh>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortedData.map((item, idx) => (
                        <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="p-3 text-center no-print">
                            <input type="checkbox" checked={selectedRecords.includes(item.id)} onChange={() => handleSelectRecord(item.id)} className="rounded border-slate-300" />
                          </td>
                          {visibleColumnKeys.includes("index") && <td className="p-3 text-[11px] font-mono font-bold text-slate-600 text-center">{idx + 1}</td>}
                          {visibleColumnKeys.includes("empId") && <td className="p-3 text-[11px] font-mono font-bold text-slate-600">{item.employeeId}</td>}
                          {visibleColumnKeys.includes("name") && <td className="p-3 text-[12px] font-bold text-slate-900 uppercase">{item.name}</td>}
                          {visibleColumnKeys.includes("branch") && <td className="p-3 text-[10px] font-medium text-slate-600 uppercase">{item.branchName}</td>}
                          {visibleColumnKeys.includes("department") && <td className="p-3 text-[10px] font-medium text-slate-600 uppercase">{item.departmentName}</td>}
                          {visibleColumnKeys.includes("type") && <td className="p-3 text-[11px] font-semibold text-indigo-600 uppercase">{item.allowance_option}</td>}
                          {visibleColumnKeys.includes("date") && <td className="p-3 text-[11px] font-mono text-slate-600 text-center">{formatDate(item.start_date)}</td>}
                          {visibleColumnKeys.includes("amount") && (
                            <td className="p-3 text-[12px] font-bold text-slate-900 text-right font-mono">{fmt(item.amount)}</td>
                          )}
                          {visibleColumnKeys.includes("description") && <td className="p-3 text-[11px] text-slate-500 max-w-[200px] truncate">{item.description || "—"}</td>}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-900 text-white font-bold">
                        <td className="p-3 no-print"></td>
                        <td colSpan={visibleColumnKeys.filter(k => k !== "amount" && k !== "index").length} className="p-3 text-[11px] uppercase tracking-wider">
                          Grand Total ({selectedOrAllData.length} records)
                        </td>
                        {visibleColumnKeys.includes("index") && <td></td>}
                        {visibleColumnKeys.includes("amount") && (
                          <td className="p-3 text-[12px] text-right font-mono">{fmt(totalAmount)}</td>
                        )}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            ) : (
              <div className="text-center py-12 sm:py-20 border-2 border-dashed border-slate-200 rounded-xl px-4">
                <p className="text-slate-400 font-bold">No allowance records found for the selected filters.</p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default AllowanceReport;
