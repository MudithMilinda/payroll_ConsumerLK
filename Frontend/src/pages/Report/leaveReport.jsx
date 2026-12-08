import React, { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import { Button } from "components/ui/Button";
import { Printer, ArrowLeft, FileText, Calendar, CheckCircle2, XCircle, Clock, FileSpreadsheet, SlidersHorizontal } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";
import XLSX from "xlsx-js-style";
import ReportFilter from "components/ReportFilter";
import { ColumnSelector } from "components/ui/ColumnSelector";
import { useTableSort, SortableTh } from "utils/useTableSort";

const LeaveReport = () => {
  const navigate = useNavigate();
  const printRef = useRef();

  const allColumns = [
    { key: "index", label: "#", defaultVisible: false, wch: 6 },
    { key: "employeeId", label: "Emp ID", defaultVisible: true, wch: 10 },
    { key: "name", label: "Employee Name", defaultVisible: true, wch: 25 },
    { key: "department", label: "Department", defaultVisible: true, wch: 20 },
    { key: "leave_type", label: "Type", defaultVisible: true, wch: 12 },
    { key: "period", label: "Period", defaultVisible: true, wch: 25 },
    { key: "total_days", label: "Days", defaultVisible: true, wch: 8 },
    { key: "reason", label: "Reason", defaultVisible: true, wch: 30 },
    { key: "status", label: "Status", defaultVisible: true, wch: 12 }
  ];

  const [visibleColumnKeys, setVisibleColumnKeys] = useState(() => {
    const saved = localStorage.getItem("visible_cols_leave");
    return saved ? JSON.parse(saved) : allColumns.filter(c => c.defaultVisible !== false).map(c => c.key);
  });

  useEffect(() => {
    localStorage.setItem("visible_cols_leave", JSON.stringify(visibleColumnKeys));
  }, [visibleColumnKeys]);

  const show = (key) => visibleColumnKeys.includes(key);

  const [selectedLeaves, setSelectedLeaves] = useState([]);
  const [companySettings, setCompanySettings] = useState({ name: "COMPANY NAME", address: "Address" });
  const [leaveData, setLeaveData] = useState([]);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [leaveTypeId, setLeaveTypeId] = useState("");
  const [status, setStatus] = useState("");
  const [displayMonth, setDisplayMonth] = useState("");

  // Mobile / tablet: filters are collapsed by default
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    const fetchBaseData = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const headers = { Authorization: `Bearer ${token}` };
        const [periodRes, branchRes, deptRes, settingsRes, leaveTypeRes] = await Promise.all([
          axios.get("/company/salary-period-current"),
          axios.get("/branches?feature=leave", { headers }),
          axios.get("/departments", { headers }),
          axios.get("/company-settings"),
          axios.get("/leave-type", { headers })
        ]);

        if (periodRes.data.data) {
          setFromDate(periodRes.data.data.period_start);
          setToDate(periodRes.data.data.period_end);
        }
        setBranches(Array.isArray(branchRes.data) ? branchRes.data : branchRes.data.data || []);
        setDepartments(Array.isArray(deptRes.data) ? deptRes.data : deptRes.data.data || []);
        setLeaveTypes(Array.isArray(leaveTypeRes.data) ? leaveTypeRes.data : leaveTypeRes.data?.data || []);
        setCompanySettings(settingsRes.data || companySettings);
      } catch (err) {
        console.error("Initialization Error:", err);
      }
    };
    fetchBaseData();
  }, []);

  // Date Handling Logic
  useEffect(() => {
    if (fromDate && companySettings.salary_start_day) {
      const date = new Date(fromDate);
      if (date.getDate() >= Number(companySettings.salary_start_day)) {
        date.setMonth(date.getMonth() + 1);
      }
      setDisplayMonth(date.toLocaleString('default', { month: 'long', year: 'numeric' }).toUpperCase());
    }
  }, [fromDate, companySettings.salary_start_day]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await axios.get("/leave-report/monthly", {
          params: {
            from_date: fromDate || null,
            to_date: toDate || null,
            branch_id: branchId || null,
            search: searchTerm || null,
            department_id: departmentId || null,
            leave_type_id: leaveTypeId || null,
            status: status || null,
          },
        });
        setLeaveData(Array.isArray(res.data) ? res.data : []);
        setError(null);
      } catch (err) {
        setError("Failed to load leave data.");
        setLeaveData([]);
      }
    };
    fetchData();
  }, [fromDate, toDate, branchId, departmentId, searchTerm, leaveTypeId, status]);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Leave_Report_${fromDate}_${toDate}`,
  });

  const handleSelectLeave = (id) => {
    setSelectedLeaves((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };

  const allSelected = leaveData.length > 0 && selectedLeaves.length === leaveData.length;

  const handleSelectAll = () => {
    setSelectedLeaves(allSelected ? [] : leaveData.map((e) => e.id));
  };

  const filteredData = selectedLeaves.length ? leaveData.filter((e) => selectedLeaves.includes(e.id)) : leaveData;
  const { sortedData, sortConfig, handleSort } = useTableSort(filteredData, "name", "asc", {
    employeeId: leave => leave.employeeId,
    name: leave => leave.name,
    department: leave => leave.department,
    leave_type: leave => leave.leave_type,
    period: leave => leave.start_date,
    total_days: leave => Number(leave.total_days) || 0,
    reason: leave => leave.reason,
    status: leave => leave.status,
  });
  const totalDays = filteredData.reduce((s, e) => s + Number(e.total_days || 0), 0);
  const formatDate = (dateStr) => (dateStr ? new Date(dateStr).toLocaleDateString("en-GB") : "-");

  // Footer column counts (label cell spans everything before "Days", trailing cell spans everything after it)
  const leadingCount = ["index", "employeeId", "name", "department", "leave_type", "period"].filter(show).length;
  const trailingCount = ["reason", "status"].filter(show).length;

  // Sort options for the mobile sort bar (table headers are hidden on mobile)
  const sortOptions = allColumns
    .filter(c => c.key !== "index" && show(c.key))
    .map(c => ({ key: c.key, label: c.label }));

  const getStatusBadge = (status) => {
    const s = status?.toLowerCase();
    if (s === 'approved') return <span className="flex items-center gap-1 text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100 font-bold uppercase text-[9px]"><CheckCircle2 size={10} /> Approved</span>;
    if (s === 'rejected') return <span className="flex items-center gap-1 text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-100 font-bold uppercase text-[9px]"><XCircle size={10} /> Rejected</span>;
    return <span className="flex items-center gap-1 text-amber-600 bg-amber-50 px-2 py-0.5 rounded border border-amber-100 font-bold uppercase text-[9px]"><Clock size={10} /> Pending</span>;
  };

  // Builds the list of detail cells for one leave card (mobile view)
  const buildCardItems = (lv) => {
    const items = [];
    if (show("department")) items.push({ key: "dept", label: "Department", value: lv.department || "-", cls: "uppercase" });
    if (show("leave_type")) items.push({
      key: "type",
      label: "Leave Type",
      value: <span className="text-[10px] font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded italic capitalize">{lv.leave_type || "-"}</span>
    });
    if (show("period")) items.push({ key: "period", label: "Period", value: `${formatDate(lv.start_date)} → ${formatDate(lv.end_date)}`, wide: true, cls: "font-mono" });
    if (show("total_days")) items.push({ key: "days", label: "Days", value: lv.total_days, cls: "font-black text-sm" });
    if (show("reason")) items.push({ key: "reason", label: "Reason", value: lv.reason || "No reason provided", wide: true, cls: "italic font-normal text-slate-600" });
    return items;
  };

  const exportToExcel = () => {
    if (filteredData.length === 0) {
      alert("No data to export!");
      return;
    }

    const periodText = `PERIOD: ${fromDate || "ANY"} TO ${toDate || "ANY"}`;
    const reportDate = `Report Generated: ${new Date().toLocaleDateString()}`;

    const activeCols = [];
    if (visibleColumnKeys.includes("index")) activeCols.push({ key: "index", label: "#", wch: 6 });
    if (visibleColumnKeys.includes("employeeId")) activeCols.push({ key: "employeeId", label: "Emp ID", wch: 10 });
    if (visibleColumnKeys.includes("name")) {
      activeCols.push({ key: "name", label: "Name", wch: 25 });
      activeCols.push({ key: "designation", label: "Designation", wch: 20 });
    }
    if (visibleColumnKeys.includes("department")) activeCols.push({ key: "department", label: "Department", wch: 20 });
    if (visibleColumnKeys.includes("leave_type")) activeCols.push({ key: "leave_type", label: "Leave Type", wch: 12 });
    if (visibleColumnKeys.includes("period")) {
      activeCols.push({ key: "start_date", label: "Start Date", wch: 15 });
      activeCols.push({ key: "end_date", label: "End Date", wch: 15 });
    }
    if (visibleColumnKeys.includes("total_days")) activeCols.push({ key: "total_days", label: "Days", wch: 8 });
    if (visibleColumnKeys.includes("reason")) activeCols.push({ key: "reason", label: "Reason", wch: 30 });
    if (visibleColumnKeys.includes("status")) activeCols.push({ key: "status", label: "Status", wch: 12 });

    // 1. Header Section (Company, Title, Period)
    const header = [
      [
        {
          v: companySettings.name.toUpperCase(),
          s: { font: { bold: true, sz: 16, color: { rgb: "000000" } }, alignment: { horizontal: "center" } }
        }
      ],
      [
        {
          v: "EMPLOYEE LEAVE MASTER REPORT",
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
          fill: { fgColor: { rgb: "334155" } }, // Slate-700 color
          alignment: { horizontal: "center", vertical: "center" },
          border: {
            top: { style: "thin" }, bottom: { style: "thin" },
            left: { style: "thin" }, right: { style: "thin" }
          }
        }
      }))
    ];

    // 2. Data Rows Section
    const rows = filteredData.map((lv, idx) => {
      const rowData = [];
      activeCols.forEach(col => {
        if (col.key === "index") rowData.push(idx + 1);
        else if (col.key === "employeeId") rowData.push(lv.employeeId);
        else if (col.key === "name") rowData.push(lv.name);
        else if (col.key === "designation") rowData.push(lv.designation || "-");
        else if (col.key === "department") rowData.push(lv.department || "-");
        else if (col.key === "leave_type") rowData.push(lv.leave_type || "-");
        else if (col.key === "start_date") rowData.push(formatDate(lv.start_date));
        else if (col.key === "end_date") rowData.push(formatDate(lv.end_date));
        else if (col.key === "total_days") rowData.push(Number(lv.total_days) || 0);
        else if (col.key === "reason") rowData.push(lv.reason || "-");
        else if (col.key === "status") rowData.push(lv.status || "Pending");
      });
      return rowData.map(cell => ({
        v: cell,
        s: {
          alignment: { horizontal: "left", vertical: "center" },
          border: {
            bottom: { style: "thin", color: { rgb: "E2E8F0" } },
            left: { style: "thin", color: { rgb: "E2E8F0" } },
            right: { style: "thin", color: { rgb: "E2E8F0" } }
          }
        }
      }));
    });

    // 3. Footer Section (Total Days)
    const footerRow = [];
    activeCols.forEach((col, i) => {
      if (i === 0) {
        footerRow.push("TOTAL ACCUMULATED DAYS");
      } else if (col.key === "total_days") {
        footerRow.push(totalDays);
      } else {
        footerRow.push("");
      }
    });

    const footer = [
      footerRow.map((f, i) => {
        const isTotalVal = activeCols[i]?.key === "total_days";
        return {
          v: f,
          s: {
            font: { bold: true, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "0F172A" } }, // Slate-900 (Dark)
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
    XLSX.utils.book_append_sheet(wb, ws, "Leave Report");

    const fileName = `Leave_Report_${fromDate || 'all'}_to_${toDate || 'all'}.xlsx`;
    XLSX.writeFile(wb, fileName);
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

      {/* TOOLBAR (sticky only from md up, so it never eats the whole phone screen) */}
      <div className="no-print bg-white border-b border-slate-200 md:sticky md:top-0 z-50 shadow-sm">
        <div className="w-full px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Button onClick={() => navigate(-1)} variant="ghost" size="icon" className="rounded-full shrink-0">
              <ArrowLeft className="w-5 h-5 text-slate-600" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-sm font-black uppercase tracking-tight text-slate-800 truncate">Leave Master Report</h1>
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
          <ReportFilter
            branches={branches} departments={departments} selectedBranch={branchId}
            selectedDepartment={departmentId}
            fromDate={fromDate} toDate={toDate}
            onBranchChange={setBranchId} onDepartmentChange={setDepartmentId}
            onFromDateChange={setFromDate} onToDateChange={setToDate}
            searchTerm={searchTerm} onSearchChange={setSearchTerm}
            leaveTypes={leaveTypes} selectedLeaveType={leaveTypeId}
            onLeaveTypeChange={setLeaveTypeId}
            selectedStatus={status} onStatusChange={setStatus}
          />
        </div>

        {/* PRINTABLE AREA */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden mb-10">
          <div ref={printRef} className="p-3 sm:p-6 lg:p-10 bg-white md:min-h-[600px] lg:min-h-[1000px] text-[11px]">

            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 border-b-2 border-slate-900 pb-4 sm:pb-6 mb-4 sm:mb-8">
              <div className="space-y-1 min-w-0">
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-black uppercase tracking-tighter text-slate-900 break-words">{companySettings.name}</h1>
                <p className="text-xs font-bold text-slate-500 uppercase break-words">{companySettings.address}</p>
              </div>
              <div className="sm:text-right uppercase italic">
                <div className="inline-block bg-slate-900 text-white px-3 sm:px-4 py-1 text-[10px] font-black tracking-widest">Monthly Leave Ledger</div>
                <p className="mt-2 font-black text-slate-900 text-[10px]">MONTH: {displayMonth}</p>
                <p className="text-[9px] font-bold mt-1 text-slate-400">Date: {new Date().toLocaleDateString()}</p>
              </div>
            </div>

            {error && (
              <p className="no-print mb-4 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-600">{error}</p>
            )}

            {leaveData.length > 0 ? (
              <>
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
                    <span>{leaveData.length} record{leaveData.length === 1 ? "" : "s"}</span>
                    <div className="flex items-center gap-3">
                      <button type="button" onClick={handleSelectAll} className="text-indigo-600 underline">
                        {allSelected ? "Unselect all" : "Select all"}
                      </button>
                      {selectedLeaves.length > 0 && !allSelected && (
                        <button type="button" onClick={() => setSelectedLeaves([])} className="text-indigo-600 underline">
                          Clear ({selectedLeaves.length})
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3">
                    {sortedData.map((lv, idx) => {
                      const checked = selectedLeaves.includes(lv.id);
                      const items = buildCardItems(lv);
                      return (
                        <div
                          key={lv.id}
                          className={`rounded-lg border bg-white shadow-sm overflow-hidden ${checked ? "border-indigo-500 ring-1 ring-indigo-500" : "border-slate-200"}`}
                        >
                          <div className="flex items-start gap-3 px-3 py-2.5 bg-slate-50 border-b border-slate-200">
                            <input
                              type="checkbox"
                              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded"
                              checked={checked}
                              onChange={() => handleSelectLeave(lv.id)}
                              aria-label={`Select ${lv.name}`}
                            />
                            <div className="min-w-0 flex-1">
                              {show("name") && (
                                <>
                                  <p className="text-xs font-bold uppercase text-slate-900 break-words">{lv.name}</p>
                                  {lv.designation && <p className="text-[9px] uppercase text-slate-400">{lv.designation}</p>}
                                </>
                              )}
                              {show("employeeId") && <p className="text-[10px] font-mono text-slate-500">ID: {lv.employeeId}</p>}
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              {show("status") && getStatusBadge(lv.status)}
                              {show("index") && <span className="text-[10px] font-medium text-slate-400">#{idx + 1}</span>}
                            </div>
                          </div>

                          {items.length > 0 && (
                            <dl className="grid grid-cols-2 gap-px bg-slate-200">
                              {items.map(it => (
                                <div key={it.key} className={`px-3 py-2 min-w-0 bg-white ${it.wide ? "col-span-2" : ""}`}>
                                  <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">{it.label}</dt>
                                  <dd className={`text-xs font-semibold text-slate-800 break-words ${it.cls || ""}`}>{it.value}</dd>
                                </div>
                              ))}
                            </dl>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Grand total card */}
                  {show("total_days") && (
                    <div className="mt-4 rounded-lg overflow-hidden border border-slate-700 bg-slate-900 text-white">
                      <div className="px-3 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-black uppercase tracking-wider">Accumulated Total Days</p>
                          <p className="text-[10px] text-slate-300">{filteredData.length} record{filteredData.length === 1 ? "" : "s"}</p>
                        </div>
                        <p className="text-sm font-black tabular-nums">{totalDays}</p>
                      </div>
                    </div>
                  )}
                </div>

                {/* ================= TABLET / DESKTOP / PRINT: table with horizontal scroll ================= */}
                <div className="hidden lg:block print:block overflow-x-auto print-scroll">
                  <table className="w-full min-w-[900px] print:min-w-0 text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-y border-slate-200">
                        <th className="p-3 text-center no-print w-10">
                          <input type="checkbox" checked={allSelected} onChange={handleSelectAll} className="rounded" />
                        </th>
                        {show("index") && <th className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center">#</th>}
                        {show("employeeId") && <SortableTh sortKey="employeeId" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Emp ID</SortableTh>}
                        {show("name") && <SortableTh sortKey="name" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Employee Name</SortableTh>}
                        {show("department") && <SortableTh sortKey="department" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Department</SortableTh>}
                        {show("leave_type") && <SortableTh sortKey="leave_type" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center">Type</SortableTh>}
                        {show("period") && <SortableTh sortKey="period" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center"><Calendar size={12} className="inline mr-1" /> Period</SortableTh>}
                        {show("total_days") && <SortableTh sortKey="total_days" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" className="p-3 text-[10px] font-bold uppercase text-slate-500 text-right">Days</SortableTh>}
                        {show("reason") && <SortableTh sortKey="reason" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Reason</SortableTh>}
                        {show("status") && <SortableTh sortKey="status" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center">Status</SortableTh>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortedData.map((lv, idx) => (
                        <tr key={lv.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="p-3 text-center no-print">
                            <input type="checkbox" checked={selectedLeaves.includes(lv.id)} onChange={() => handleSelectLeave(lv.id)} className="rounded" />
                          </td>
                          {show("index") && <td className="p-3 text-[11px] font-mono font-bold text-slate-600 text-center">{idx + 1}</td>}
                          {show("employeeId") && <td className="p-3 text-[11px] font-mono font-bold text-slate-600">{lv.employeeId}</td>}
                          {show("name") && (
                            <td className="p-3">
                              <p className="text-[12px] font-bold text-slate-900 uppercase leading-none">{lv.name}</p>
                              <p className="text-[9px] text-slate-400 mt-1 uppercase tracking-tighter">{lv.designation}</p>
                            </td>
                          )}
                          {show("department") && <td className="p-3 text-[10px] font-medium text-slate-600 uppercase">{lv.department}</td>}
                          {show("leave_type") && (
                            <td className="p-3 text-center">
                              <span className="text-[10px] font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded italic capitalize">{lv.leave_type}</span>
                            </td>
                          )}
                          {show("period") && (
                            <td className="p-3 text-[10px] text-center font-medium text-slate-500">
                              {formatDate(lv.start_date)} <span className="text-slate-300 mx-1">→</span> {formatDate(lv.end_date)}
                            </td>
                          )}
                          {show("total_days") && <td className="p-3 text-[12px] font-black text-slate-900 text-right">{lv.total_days}</td>}
                          {show("reason") && <td className="p-3 text-[10px] text-slate-500 italic max-w-xs truncate print:max-w-none print:whitespace-normal">{lv.reason || 'No reason provided'}</td>}
                          {show("status") && (
                            <td className="p-3">
                              <div className="flex justify-center">{getStatusBadge(lv.status)}</div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-900 text-white font-bold">
                        {/* checkbox column (hidden when printing) */}
                        <td className="p-4 no-print"></td>
                        {leadingCount > 0 && (
                          <td colSpan={leadingCount} className="p-4 text-right text-[10px] uppercase tracking-widest border-r border-slate-700">Accumulated Total Days</td>
                        )}
                        {show("total_days") && <td className="p-4 text-right text-sm font-black">{totalDays}</td>}
                        {trailingCount > 0 && <td colSpan={trailingCount} className="p-4 bg-slate-800"></td>}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 sm:py-20 bg-slate-50 rounded-lg border border-dashed border-slate-200">
                <FileText className="w-12 h-12 text-slate-200 mb-4" />
                <p className="text-slate-400 font-medium px-4 text-center">No leave records found for the selected criteria.</p>
              </div>
            )}

            <div className="mt-10 sm:mt-16 flex flex-wrap justify-between items-end gap-6 border-t border-dashed border-slate-300 pt-8 no-print-section">
              <div className="text-center">
                <div className="w-36 sm:w-48 border-b-2 border-slate-900 mb-2 mx-auto"></div>
                <p className="text-[10px] font-black uppercase tracking-widest">Prepared By</p>
              </div>
              <div className="text-center">
                <div className="w-36 sm:w-48 border-b-2 border-slate-900 mb-2 mx-auto"></div>
                <p className="text-[10px] font-black uppercase tracking-widest">Authorized Signatory</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default LeaveReport;
