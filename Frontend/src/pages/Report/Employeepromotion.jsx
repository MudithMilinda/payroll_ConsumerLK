import React, { useRef, useState, useEffect, useMemo } from "react";
import { useReactToPrint } from "react-to-print";
import { Button } from "components/ui/Button";
import {
  Printer, ArrowLeft, Search, FileText,
  ChevronLeft, ChevronRight, FileSpreadsheet, SlidersHorizontal
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";
import XLSX from "xlsx-js-style";
import { ColumnSelector } from "components/ui/ColumnSelector";
import { useTableSort, SortableTh } from "utils/useTableSort";

// Turns a day-count into a compact "Xy Xm Xd" string instead of a raw
// number of days. Negative day-counts happen when effective_date is in
// the future (duration is measured against today), so those show as
// "Starts in ..." instead of a confusing negative number.
const formatDuration = (days) => {
  if (days === null || days === undefined) return "-";

  if (days < 0) {
    const future = Math.abs(days);
    if (future < 30) return `Starts in ${future}D`;
    const fYears = Math.floor(future / 365);
    const fMonths = Math.floor((future % 365) / 30);
    const parts = [];
    if (fYears > 0) parts.push(`${fYears}Y`);
    if (fMonths > 0) parts.push(`${fMonths}M`);
    if (parts.length === 0) parts.push(`${future}D`);
    return `Starts in ${parts.join(" ")}`;
  }

  const years = Math.floor(days / 365);
  const remAfterYears = days % 365;
  const months = Math.floor(remAfterYears / 30);
  const remDays = remAfterYears % 30;

  const parts = [];
  if (years > 0) parts.push(`${years}Y`);
  if (months > 0) parts.push(`${months}M`);
  if (years === 0 && months === 0) parts.push(`${remDays}D`);
  if (parts.length === 0) parts.push("0D");
  return parts.join(" ");
};

const formatChangePair = (previousValue, currentValue) => {
  if (!previousValue && !currentValue) return "-";
  return `${previousValue || "-"} → ${currentValue || "-"}`;
};

const formatSalary = (val) => (val ? Number(val).toLocaleString() : "-");

const EmployeePromotionReport = () => {
  const navigate = useNavigate();
  const printRef = useRef();

  const allColumns = [
    { key: "index", label: "#", defaultVisible: true, wch: 5 },
    { key: "employeeId", label: "ID", defaultVisible: true, wch: 10 },
    { key: "name", label: "Employee", defaultVisible: true, wch: 25 },
    { key: "designationChange", label: "Designation Change", defaultVisible: true, wch: 28 },
    { key: "departmentChange", label: "Department Change", defaultVisible: true, wch: 28 },
    { key: "branchChange", label: "Branch Change", defaultVisible: false, wch: 24 },
    { key: "salaryChange", label: "Salary Change", defaultVisible: true, wch: 22 },
    { key: "changeType", label: "Type", defaultVisible: false, wch: 12 },
    { key: "effectiveDate", label: "Promotion Date", defaultVisible: true, wch: 14 },
    { key: "promotionDate", label: "Promotion Date", defaultVisible: false, wch: 14 },
    { key: "duration", label: "Duration", defaultVisible: true, wch: 12 },
    { key: "reason", label: "Reason", defaultVisible: true, wch: 22 },
  ];

  const [visibleColumnKeys, setVisibleColumnKeys] = useState(() => {
    const saved = localStorage.getItem("visible_cols_promotion_report");
    return saved ? JSON.parse(saved) : allColumns.filter(c => c.defaultVisible !== false).map(c => c.key);
  });

  useEffect(() => {
    localStorage.setItem("visible_cols_promotion_report", JSON.stringify(visibleColumnKeys));
  }, [visibleColumnKeys]);

  const show = (key) => visibleColumnKeys.includes(key);
  // "effectiveDate" and "promotionDate" both describe the promotion date column
  const showDate = show("effectiveDate") || show("promotionDate");

  // --- State Management ---
  const [promotionData, setPromotionData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [companySettings, setCompanySettings] = useState({ name: "COMPANY NAME", address: "Company Address" });
  const [meta, setMeta] = useState({ branches: [], departments: [], designations: [] });

  // Mobile / tablet: filters are collapsed by default
  const [showFilters, setShowFilters] = useState(false);

  const [filters, setFilters] = useState({
    branch: "",
    dept: "",
    desig: "",
    changeType: "",
    year: "",
    search: "",
  });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  // Reset to page 1 whenever any filter changes, so switching filters
  // never leaves the view stuck on a now-empty page.
  useEffect(() => {
    setCurrentPage(1);
  }, [filters]);

  // --- Initial Data Fetch ---
  useEffect(() => {
    const fetchAllData = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const config = { headers: { Authorization: `Bearer ${token}` } };

        const [promos, options, settings] = await Promise.all([
          axios.get("/employee-promotions?report=1", config),
          axios.get("/employee/options", config),
          axios.get("/company-settings"),
        ]);

        const reportPromotions = Array.isArray(promos.data) ? promos.data : promos.data.data || [];
        const visibleBranchIds = new Set(reportPromotions.map((promotion) => String(promotion.branchId)).filter(Boolean));
        setPromotionData(reportPromotions);
        setCompanySettings(settings.data || companySettings);
        setMeta({
          branches: (options.data.branches || []).filter((branch) => visibleBranchIds.has(String(branch.id))),
          departments: options.data.departments || [],
          designations: options.data.designations || [],
        });
      } catch (err) {
        console.error("Error fetching data:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchAllData();
  }, []);

  // Distinct years present in the data (based on promotion_date), oldest first.
  const availableYears = useMemo(() => {
    const years = new Set(
      promotionData
        .filter(p => p.promotion_date)
        .map(p => new Date(p.promotion_date).getFullYear())
        .filter(y => !Number.isNaN(y))
    );
    return Array.from(years).sort((a, b) => a - b);
  }, [promotionData]);

  // --- Filter Logic ---
  const filteredData = useMemo(() => {
    return promotionData.filter(p => {
      const matchBranch = !filters.branch || p.branchId?.toString() === filters.branch;
      const matchDept = !filters.dept || p.departmentId?.toString() === filters.dept;
      const matchDesig = !filters.desig || p.designationId?.toString() === filters.desig;
      const matchType = !filters.changeType || p.change_type === filters.changeType;
      const matchYear = !filters.year || (p.promotion_date && new Date(p.promotion_date).getFullYear().toString() === filters.year);
      const matchSearch = !filters.search ||
        `${p.employee_name} ${p.employee_code} ${p.reason || ''} ${p.designation_name || ''} ${p.department_name || ''}`.toLowerCase().includes(filters.search.toLowerCase());

      return matchBranch && matchDept && matchDesig && matchType && matchYear && matchSearch;
    });
  }, [filters, promotionData]);

  // --- Value Getters for sorting ---
  const valueGettersPromotion = useMemo(() => ({
    employeeId: (p) => p.employee_code || "",
    name: (p) => p.employee_name || "",
    designationChange: (p) => p.designation_name || "",
    departmentChange: (p) => p.department_name || "",
    branchChange: (p) => p.branch_name || "",
    salaryChange: (p) => Number(p.basic_salary) || 0,
    changeType: (p) => p.change_type || "",
    effectiveDate: (p) => p.promotion_date ? new Date(p.promotion_date).getTime() : 0,
    promotionDate: (p) => p.promotion_date ? new Date(p.promotion_date).getTime() : 0,
    duration: (p) => p.durationDays || 0,
    reason: (p) => p.reason || ""
  }), []);

  // Use the table sort hook (default sorted by promotionDate descending)
  const { sortedData, sortConfig, handleSort } = useTableSort(filteredData, "promotionDate", "desc", valueGettersPromotion);

  const selectedLabels = useMemo(() => {
    const branch = meta.branches.find(b => b.id.toString() === filters.branch)?.name || "ALL BRANCHES";
    const dept = meta.departments.find(d => d.id.toString() === filters.dept)?.name || "ALL DEPARTMENTS";
    const desig = meta.designations.find(d => d.id.toString() === filters.desig)?.name || "ALL DESIGNATIONS";
    const changeType = filters.changeType || "ALL TYPES";
    const year = filters.year || "ALL YEARS";
    return { branch, dept, desig, changeType, year };
  }, [filters, meta]);

  // Pagination Calculations on sorted data
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = sortedData.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(sortedData.length / itemsPerPage) || 1;

  // Sort options for the mobile sort bar (table headers are hidden on mobile)
  const sortOptions = allColumns
    .filter(c => {
      if (c.key === "index" || c.key === "effectiveDate") return false;
      if (c.key === "promotionDate") return showDate;
      return show(c.key);
    })
    .map(c => ({ key: c.key, label: c.label }));

  // Old value crossed out, new value in bold (mobile card cell)
  const changeCell = (prev, next, newClass) => (
    <>
      <span className="block text-[10px] font-normal text-slate-400 line-through break-words">{prev || "-"}</span>
      <span className={`block text-xs font-bold break-words ${newClass}`}>{next || "-"}</span>
    </>
  );

  // Builds the list of detail cells for one promotion card (mobile view)
  const buildCardItems = (p) => {
    const items = [];
    if (show("designationChange")) items.push({ key: "des", label: "Designation", value: changeCell(p.previous_designation, p.designation_name, "text-emerald-700") });
    if (show("departmentChange")) items.push({ key: "dep", label: "Department", value: changeCell(p.previous_department, p.department_name, "text-slate-700") });
    if (show("branchChange")) items.push({ key: "br", label: "Branch", value: changeCell(p.previous_branch, p.branch_name, "text-slate-700") });
    if (show("salaryChange")) items.push({ key: "sal", label: "Salary", mono: true, value: changeCell(formatSalary(p.previous_salary), formatSalary(p.basic_salary), "text-blue-700") });
    if (showDate) items.push({ key: "date", label: "Promotion Date", mono: true, value: p.promotion_date?.split("T")[0] || "-" });
    if (show("duration")) items.push({ key: "dur", label: "Duration", value: formatDuration(p.durationDays) });
    if (show("reason")) items.push({ key: "reason", label: "Reason", wide: true, italic: true, value: p.reason || "-" });
    return items;
  };

  const handleExportExcel = () => {
    if (sortedData.length === 0) {
      alert("No data to export!");
      return;
    }

    const activeCols = allColumns.filter(c => visibleColumnKeys.includes(c.key));
    const companyName = companySettings.name?.toUpperCase() || "COMPANY NAME";

    const headerInfo = [
      [{ v: companyName, s: { font: { bold: true, sz: 14 }, alignment: { horizontal: "center" } } }],
      [{ v: "EMPLOYEE PROMOTION HISTORY REPORT", s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" } } }],
      [{ v: `Branch: ${selectedLabels.branch} | Dept: ${selectedLabels.dept} | Designation: ${selectedLabels.desig} | Type: ${selectedLabels.changeType} | Year: ${selectedLabels.year}`, s: { alignment: { horizontal: "center" } } }],
      [],
    ];

    const excelRows = sortedData.map((p, idx) => {
      const row = {};
      activeCols.forEach(col => {
        if (col.key === "index") row[col.label] = idx + 1;
        else if (col.key === "employeeId") row[col.label] = p.employee_code;
        else if (col.key === "name") row[col.label] = p.employee_name;
        else if (col.key === "designationChange") row[col.label] = formatChangePair(p.previous_designation, p.designation_name);
        else if (col.key === "departmentChange") row[col.label] = formatChangePair(p.previous_department, p.department_name);
        else if (col.key === "branchChange") row[col.label] = formatChangePair(p.previous_branch, p.branch_name);
        else if (col.key === "salaryChange") row[col.label] = formatChangePair(
          p.previous_salary ? Number(p.previous_salary).toLocaleString() : "",
          p.basic_salary ? Number(p.basic_salary).toLocaleString() : ""
        );
        else if (col.key === "changeType") row[col.label] = p.change_type || "-";
        else if (col.key === "effectiveDate") row[col.label] = p.promotion_date ? p.promotion_date.split("T")[0] : "-";
        else if (col.key === "promotionDate") row[col.label] = p.promotion_date ? p.promotion_date.split("T")[0] : "-";
        else if (col.key === "duration") row[col.label] = formatDuration(p.durationDays);
        else if (col.key === "reason") row[col.label] = p.reason || "-";
      });
      return row;
    });

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet(headerInfo);

    const lastColIndex = activeCols.length - 1;
    worksheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: lastColIndex } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: lastColIndex } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: lastColIndex } },
    ];

    XLSX.utils.sheet_add_json(worksheet, excelRows, { origin: "A5", skipHeader: false });
    worksheet["!cols"] = activeCols.map(c => ({ wch: c.wch }));

    const range = XLSX.utils.decode_range(worksheet["!ref"]);
    for (let C = range.s.c; C <= range.e.c; ++C) {
      const headerCell = XLSX.utils.encode_cell({ r: 4, c: C });
      if (worksheet[headerCell]) {
        worksheet[headerCell].s = {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "334155" } },
          alignment: { horizontal: "center" },
          border: { bottom: { style: "thin", color: { rgb: "000000" } } }
        };
      }
    }

    XLSX.utils.book_append_sheet(workbook, worksheet, "Promotions");
    XLSX.writeFile(workbook, `Promotion_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handlePrint = useReactToPrint({ contentRef: printRef });

  if (loading) return <div className="p-10 text-center font-bold text-slate-400 uppercase tracking-widest">Loading Promotion Report...</div>;

  const selectClass =
    "w-full min-w-0 h-10 text-[12px] border rounded-lg px-2 bg-slate-50 outline-none font-medium focus:ring-2 focus:ring-indigo-500";

  return (
    <div className="min-h-screen bg-[#f1f5f9] font-sans antialiased">
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 8mm; }
          .no-print { display: none !important; }
          .print-scroll { overflow: visible !important; }
          table { width: 100% !important; min-width: 0 !important; }
        }
      `}</style>

      {/* Toolbar (sticky only from md up, so it never eats the whole phone screen) */}
      <div className="bg-white border-b border-slate-200 no-print shadow-sm md:sticky md:top-0 z-50">
        <div className="w-full px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Button onClick={() => navigate(-1)} variant="ghost" size="icon" className="rounded-full shrink-0">
              <ArrowLeft className="w-5 h-5 text-slate-600" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-sm font-black uppercase tracking-tight text-slate-800 truncate">Employee Promotion History Report</h1>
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
              onClick={handleExportExcel}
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

      <main className="max-w-[1500px] mx-auto p-2 sm:p-4 lg:p-6 space-y-4">
        {/* Filters: collapsible grid on mobile/tablet, always visible on desktop */}
        <div
          className={`${showFilters ? "grid" : "hidden"} lg:grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 bg-white p-3 sm:p-4 rounded-xl border border-slate-200 no-print shadow-sm`}
        >
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input
              className="w-full h-10 pl-9 pr-3 text-[12px] border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="Search employee, reason..."
              value={filters.search}
              onChange={e => setFilters({ ...filters, search: e.target.value })}
            />
          </div>

          <select className={selectClass} value={filters.branch} onChange={e => setFilters({ ...filters, branch: e.target.value })}>
            <option value="">All Branches</option>
            {meta.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>

          <select className={selectClass} value={filters.dept} onChange={e => setFilters({ ...filters, dept: e.target.value })}>
            <option value="">All Departments</option>
            {meta.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>

          <select className={selectClass} value={filters.desig} onChange={e => setFilters({ ...filters, desig: e.target.value })}>
            <option value="">All Designations</option>
            {meta.designations.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>

          <select className={`${selectClass} font-black text-indigo-600 uppercase`} value={filters.changeType} onChange={e => setFilters({ ...filters, changeType: e.target.value })}>
            <option value="">All Types</option>
            <option value="Promotion">Promotion</option>
            <option value="Demotion">Demotion</option>
            <option value="Transfer">Transfer</option>
            <option value="Salary Revision">Salary Revision</option>
          </select>

          <select className={selectClass} value={filters.year} onChange={e => setFilters({ ...filters, year: e.target.value })}>
            <option value="">All Years</option>
            {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>

        {/* Report Canvas */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden mb-10">
          <div ref={printRef} className="p-3 sm:p-6 lg:p-10 bg-white md:min-h-[600px] lg:min-h-[1000px] text-[11px]">
            <div className="mb-6">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 border-b-2 border-black pb-4">
                <div className="min-w-0">
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tighter uppercase leading-none break-words">{companySettings.name}</h2>
                  <p className="font-bold text-slate-500 text-xs mt-1 break-words">{companySettings.address}</p>
                </div>
                <div className="sm:text-right uppercase">
                  <span className="inline-block bg-black text-white px-3 py-1 font-black text-[10px]">PROMOTION HISTORY REPORT</span>
                  <p className="mt-2 font-black text-slate-900">PRINTED: {new Date().toLocaleDateString()}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap gap-x-6 gap-y-2 mt-4 text-[10px] uppercase font-bold text-slate-700 border-b pb-4">
                <div className="flex flex-col sm:flex-row sm:gap-2"><span>Branch:</span><span className="text-black break-words">{selectedLabels.branch}</span></div>
                <div className="flex flex-col sm:flex-row sm:gap-2"><span>Department:</span><span className="text-black break-words">{selectedLabels.dept}</span></div>
                <div className="flex flex-col sm:flex-row sm:gap-2"><span>Designation:</span><span className="text-black break-words">{selectedLabels.desig}</span></div>
                <div className="flex flex-col sm:flex-row sm:gap-2"><span>Type:</span><span className="text-black break-words">{selectedLabels.changeType}</span></div>
                <div className="flex flex-col sm:flex-row sm:gap-2"><span>Year:</span><span className="text-black break-words">{selectedLabels.year}</span></div>
                <div className="flex flex-col sm:flex-row sm:gap-2"><span>Total Records:</span><span className="text-black">{sortedData.length}</span></div>
              </div>
            </div>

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

              <p className="mb-3 text-[11px] font-bold text-slate-500 uppercase">
                {sortedData.length} record{sortedData.length === 1 ? "" : "s"}
              </p>

              {currentItems.length === 0 && (
                <p className="py-10 text-center text-sm text-slate-400">No records for the selected filters.</p>
              )}

              <div className="space-y-3">
                {currentItems.map((p, idx) => {
                  const items = buildCardItems(p);
                  return (
                    <div key={p.id} className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
                      <div className="flex items-start gap-3 px-3 py-2.5 bg-slate-50 border-b border-slate-200">
                        <div className="min-w-0 flex-1">
                          {show("name") && <p className="text-xs font-black uppercase text-slate-900 break-words">{p.employee_name}</p>}
                          {show("employeeId") && <p className="text-[10px] font-mono font-bold text-slate-500">ID: #{p.employee_code}</p>}
                          {show("changeType") && (
                            <div className="mt-1.5">
                              <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 font-bold rounded text-[9px] uppercase">
                                {p.change_type || "Promotion"}
                              </span>
                              <p className="text-[10px] text-slate-600 mt-1 italic break-words">{p.reason || "No reason provided"}</p>
                            </div>
                          )}
                        </div>
                        {show("index") && (
                          <span className="text-[10px] font-medium text-slate-400">#{indexOfFirstItem + idx + 1}</span>
                        )}
                      </div>

                      {items.length > 0 && (
                        <dl className="grid grid-cols-2 gap-px bg-slate-200">
                          {items.map(it => (
                            <div key={it.key} className={`px-3 py-2 min-w-0 bg-white ${it.wide ? "col-span-2" : ""}`}>
                              <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">{it.label}</dt>
                              <dd className={`text-xs font-semibold text-slate-800 break-words ${it.mono ? "font-mono" : ""} ${it.italic ? "italic font-normal text-slate-600" : ""}`}>
                                {it.value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ================= TABLET / DESKTOP / PRINT: table with horizontal scroll ================= */}
            <div className="hidden lg:block print:block overflow-x-auto print-scroll">
              <table className="w-full min-w-[900px] print:min-w-0 border-collapse border border-slate-300 text-[10px]">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold uppercase border-b border-slate-300">
                    {show("index") && <th className="border border-slate-300 p-2 text-center w-8">#</th>}

                    {show("employeeId") && (
                      <SortableTh sortKey="employeeId" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-slate-300 p-2 text-center">ID</SortableTh>
                    )}
                    {show("name") && (
                      <SortableTh sortKey="name" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="left" className="border border-slate-300 p-2 text-left">Employee Details</SortableTh>
                    )}
                    {show("changeType") && (
                      <SortableTh sortKey="changeType" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="left" className="border border-slate-300 p-2 text-left">Change Type & Reason</SortableTh>
                    )}
                    {show("designationChange") && (
                      <SortableTh sortKey="designationChange" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-slate-300 p-2 text-center">Designation Update</SortableTh>
                    )}
                    {show("departmentChange") && (
                      <SortableTh sortKey="departmentChange" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-slate-300 p-2 text-center">Department Update</SortableTh>
                    )}
                    {show("branchChange") && (
                      <SortableTh sortKey="branchChange" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-slate-300 p-2 text-center">Branch Update</SortableTh>
                    )}
                    {show("salaryChange") && (
                      <SortableTh sortKey="salaryChange" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-slate-300 p-2 text-center">Salary Update</SortableTh>
                    )}
                    {showDate && (
                      <SortableTh sortKey="promotionDate" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-slate-300 p-2 text-center">Promotion Date</SortableTh>
                    )}
                    {show("duration") && (
                      <SortableTh sortKey="duration" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-slate-300 p-2 text-center">Duration</SortableTh>
                    )}
                    {show("reason") && (
                      <SortableTh sortKey="reason" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="left" className="border border-slate-300 p-2 text-left">Reason</SortableTh>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {currentItems.map((p, idx) => (
                    <tr key={p.id} className="hover:bg-slate-50 text-slate-800">
                      {show("index") && (
                        <td className="border border-slate-300 p-2 text-center text-slate-500 font-medium">
                          {indexOfFirstItem + idx + 1}
                        </td>
                      )}

                      {show("employeeId") && (
                        <td className="border border-slate-300 p-2 text-center font-mono font-bold">
                          #{p.employee_code}
                        </td>
                      )}
                      {show("name") && (
                        <td className="border border-slate-300 p-2">
                          <div className="font-bold text-black uppercase">{p.employee_name}</div>
                          <div className="text-[9px] text-slate-500">ID: #{p.employee_code}</div>
                        </td>
                      )}
                      {show("changeType") && (
                        <td className="border border-slate-300 p-2">
                          <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 font-bold rounded text-[9px] uppercase">
                            {p.change_type || "Promotion"}
                          </span>
                          <div className="text-[9px] text-slate-600 mt-1 italic">{p.reason || "No reason provided"}</div>
                        </td>
                      )}
                      {show("designationChange") && (
                        <td className="border border-slate-300 p-2 text-center">
                          <div className="text-slate-500 line-through text-[9px]">{p.previous_designation || "-"}</div>
                          <div className="font-bold text-emerald-700">{p.designation_name || "-"}</div>
                        </td>
                      )}
                      {show("departmentChange") && (
                        <td className="border border-slate-300 p-2 text-center">
                          <div className="text-slate-500 line-through text-[9px]">{p.previous_department || "-"}</div>
                          <div className="font-bold text-slate-700">{p.department_name || "-"}</div>
                        </td>
                      )}
                      {show("branchChange") && (
                        <td className="border border-slate-300 p-2 text-center">
                          <div className="text-slate-500 line-through text-[9px]">{p.previous_branch || "-"}</div>
                          <div className="font-bold text-slate-700">{p.branch_name || "-"}</div>
                        </td>
                      )}
                      {show("salaryChange") && (
                        <td className="border border-slate-300 p-2 text-center font-mono">
                          <div className="text-slate-500 line-through text-[9px]">
                            {formatSalary(p.previous_salary)}
                          </div>
                          <div className="font-bold text-blue-700">
                            {formatSalary(p.basic_salary)}
                          </div>
                        </td>
                      )}
                      {showDate && (
                        <td className="border border-slate-300 p-2 text-center font-mono font-bold">
                          {p.promotion_date?.split('T')[0] || "-"}
                        </td>
                      )}
                      {show("duration") && (
                        <td className="border border-slate-300 p-2 text-center font-medium">
                          {formatDuration(p.durationDays)}
                        </td>
                      )}
                      {show("reason") && (
                        <td className="border border-slate-300 p-2 italic text-slate-600">
                          {p.reason || "-"}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="mt-4 flex flex-wrap justify-between items-center gap-2 no-print border-t pt-4">
              <p className="text-[10px] font-bold uppercase text-slate-400">
                {sortedData.length === 0 ? "0 records" : `${indexOfFirstItem + 1}-${Math.min(indexOfLastItem, sortedData.length)} of ${sortedData.length}`}
              </p>
              <div className="flex gap-1 items-center">
                <Button disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)} variant="outline" size="sm" className="h-8 w-8 p-0 border-slate-300" aria-label="Previous page">
                  <ChevronLeft size={16} />
                </Button>
                <div className="px-3 font-black text-xs text-indigo-600">{currentPage} / {totalPages}</div>
                <Button disabled={currentPage === totalPages} onClick={() => setCurrentPage(p => p + 1)} variant="outline" size="sm" className="h-8 w-8 p-0 border-slate-300" aria-label="Next page">
                  <ChevronRight size={16} />
                </Button>
              </div>
            </div>

          </div>
        </div>
      </main>
    </div>
  );
};

export default EmployeePromotionReport;
