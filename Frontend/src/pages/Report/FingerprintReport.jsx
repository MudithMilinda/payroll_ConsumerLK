import React, { useState, useEffect, useMemo } from "react";
import axios from "api/axios";
import { Button } from "components/ui/Button";
import { Card, CardContent } from "components/ui/Card";
import { ArrowLeft, FileSpreadsheet, Search, Clock, CalendarDays, User, CreditCard, Building2, Layers, CalendarClock, AlertCircle, SlidersHorizontal } from "lucide-react";
import { useNavigate } from "react-router-dom";
import XLSX from "xlsx-js-style";
import { ColumnSelector } from "components/ui/ColumnSelector";
import { useTableSort, SortableTh } from "utils/useTableSort";

const FingerprintReport = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selectedBranch, setSelectedBranch] = useState("");
  const [selectedDepartment, setSelectedDepartment] = useState("");
  const [punchFilter, setPunchFilter] = useState(""); // "" = All, "missing" = single punch only (no Out)

  // Mobile / tablet: filters are collapsed by default
  const [showFilters, setShowFilters] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);

  const allColumns = useMemo(() => ([
    { key: "index", label: "#", defaultVisible: true },
    { key: "employee", label: "Employee", defaultVisible: true },
    { key: "cardId", label: "Fingerprint Card ID", defaultVisible: true },
    { key: "branch", label: "Branch", defaultVisible: true },
    { key: "department", label: "Department", defaultVisible: true },
    { key: "workDate", label: "Work Date", defaultVisible: true },
    { key: "in", label: "In", defaultVisible: true },
    { key: "out", label: "Out", defaultVisible: true },
  ]), []);

  const [visibleColumnKeys, setVisibleColumnKeys] = useState([]);

  useEffect(() => {
    const saved = localStorage.getItem("visible_cols_fingerprint_report");
    if (saved) {
      try {
        const savedKeys = JSON.parse(saved);
        const currentKeys = allColumns.map(c => c.key);
        const validSaved = savedKeys.filter(k => currentKeys.includes(k));
        const newKeys = currentKeys.filter(k => !savedKeys.includes(k));
        setVisibleColumnKeys([...validSaved, ...newKeys]);
      } catch (e) {
        setVisibleColumnKeys(allColumns.map(c => c.key));
      }
    } else {
      setVisibleColumnKeys(allColumns.map(c => c.key));
    }
  }, [allColumns]);

  useEffect(() => {
    if (visibleColumnKeys.length > 0) {
      localStorage.setItem("visible_cols_fingerprint_report", JSON.stringify(visibleColumnKeys));
    }
  }, [visibleColumnKeys]);

  const show = (key) => visibleColumnKeys.includes(key);

  useEffect(() => {
    fetchSessions();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, fromDate, toDate, selectedBranch, selectedDepartment, punchFilter]);

  const fetchSessions = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("authToken");
      const config = { headers: { Authorization: `Bearer ${token}` } };

      const res = await axios.get("/fingerprint-report", config);
      const rawData = res.data.data || [];
      console.log("Fetched rawData:", rawData);

      // Backend now returns one row per employee per work_date
      // (card_id, work_date as "YYYY-MM-DD" string, time_in, time_out,
      // firstname, lastname, emp_code, branch_name, department_name)
      const withKeys = rawData.map((record) => ({
        ...record,
        uniqueId: `${record.card_id || "unknown"}_${record.work_date}`,
      }));
      console.log("Mapped withKeys:", withKeys);

      setSessions(withKeys);
      setLoading(false);
    } catch (err) {
      console.error("Failed to fetch fingerprint sessions", err);
      setLoading(false);
    }
  };

  // Unique branch / department options derived from the loaded sessions
  const branchOptions = useMemo(() => {
    const set = new Set(sessions.map(s => s.branch_name).filter(Boolean));
    return Array.from(set).sort();
  }, [sessions]);

  const departmentOptions = useMemo(() => {
    const set = new Set(sessions.map(s => s.department_name).filter(Boolean));
    return Array.from(set).sort();
  }, [sessions]);

  const getLocalDateString = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

  // Safely turns a "YYYY-MM-DD" string into a display string WITHOUT ever
  // going through `new Date("YYYY-MM-DD")` (which parses as UTC midnight
  // and can shift a day depending on the browser's local timezone).
  // Using the multi-arg Date constructor builds the date from local
  // components directly, so there is no UTC conversion involved at all.
  const formatWorkDate = (dateStr) => {
    if (!dateStr) return "-";
    const [y, m, d] = dateStr.split("-").map(Number);
    if (!y || !m || !d) return "-";
    return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  // An employee with only ONE fingerprint punch that day has time_in === time_out
  // (backend MIN/MAX collapse to the same value). In that case we treat "Out" as
  // not recorded rather than duplicating the same time in both columns.
  // Falls back to comparing time_in/time_out directly if punch_count isn't present.
  const hasCheckOut = (record) => {
    if (record.punch_count != null) return Number(record.punch_count) > 1;
    return !!(record.time_in && record.time_out && record.time_in !== record.time_out);
  };

  const formatPunchTime = (value) =>
    new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const handleQuickRangeChange = (value) => {
    if (value === 'today') {
      const s = getLocalDateString(new Date());
      setFromDate(s);
      setToDate(s);
    } else if (value === 'yesterday') {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      const s = getLocalDateString(y);
      setFromDate(s);
      setToDate(s);
    } else {
      // "Custom / All" selected — clear the date filters
      setFromDate("");
      setToDate("");
    }
  };

  // Derives which preset (if any) matches the currently active From/To dates,
  // so the dropdown reflects manual date edits too.
  const currentQuickRangeValue = useMemo(() => {
    if (fromDate && toDate && fromDate === toDate) {
      if (fromDate === getLocalDateString(new Date())) return 'today';
      const y = new Date();
      y.setDate(y.getDate() - 1);
      if (fromDate === getLocalDateString(y)) return 'yesterday';
    }
    return '';
  }, [fromDate, toDate]);

  // Memoized so the array reference only changes when a filter input actually
  // changes. Without this, `.filter()` returns a brand-new array on every
  // render (including the render caused by a sort click), which made the
  // sort hook see "new data" each time and reset/ignore the toggle — sort
  // appeared to work once, then stopped working until a page refresh.
  const filteredData = useMemo(() => sessions.filter(record => {
    let match = true;

    // work_date already arrives as a plain "YYYY-MM-DD" string from the
    // backend (DATE_FORMAT'd) — compare it directly, never re-parse it
    // through `new Date()` here, or timezone conversion can shift it by
    // a day and silently break the from/to and Today/Yesterday filters.
    const localDateStr = record.work_date || "";

    if (fromDate && localDateStr < fromDate) match = false;
    if (toDate && localDateStr > toDate) match = false;

    if (selectedBranch && record.branch_name !== selectedBranch) match = false;
    if (selectedDepartment && record.department_name !== selectedDepartment) match = false;

    if (punchFilter === "missing" && hasCheckOut(record)) match = false;

    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      const fullName = `${record.firstname} ${record.lastname}`.toLowerCase();
      if (
        !fullName.includes(q) &&
        !(record.emp_code && String(record.emp_code).toLowerCase().includes(q)) &&
        !(record.card_id && String(record.card_id).toLowerCase().includes(q))
      ) {
        match = false;
      }
    }
    return match;
  }), [sessions, fromDate, toDate, selectedBranch, selectedDepartment, punchFilter, searchTerm]);

  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;

  const sortValueGetters = useMemo(() => ({
    employee: (r) => `${r.firstname || ""} ${r.lastname || ""}`.trim().toLowerCase(),
    cardId: (r) => r.card_id || "",
    branch: (r) => r.branch_name || "",
    department: (r) => r.department_name || "",
    workDate: (r) => r.work_date || "",
    in: (r) => r.time_in || "",
    out: (r) => r.time_out || "",
  }), []);

  const {
    sortedData: sortedFilteredData,
    sortConfig,
    handleSort,
  } = useTableSort(filteredData, "workDate", "desc", sortValueGetters);

  const paginatedData = sortedFilteredData.slice(startIndex, startIndex + itemsPerPage);

  // Sort options for the mobile sort bar (table headers are hidden on mobile)
  const sortOptions = allColumns
    .filter(c => c.key !== "index" && show(c.key))
    .map(c => ({ key: c.key, label: c.label }));

  const handleExportExcel = () => {
    if (filteredData.length === 0) {
      alert("No data to export!");
      return;
    }

    const headerInfo = [
      [{ v: "FINGERPRINT MACHINE LOGS", s: { font: { bold: true, sz: 16 }, alignment: { horizontal: "center" } } }],
      [],
    ];

    const excelRows = filteredData.map((record, idx) => ({
      "#": idx + 1,
      "Emp ID": record.emp_code || "-",
      "Card ID": record.card_id || "-",
      "Name": `${record.firstname} ${record.lastname}`,
      "Branch": record.branch_name || "-",
      "Department": record.department_name || "-",
      "Work Date": formatWorkDate(record.work_date),
      "In": record.time_in ? new Date(record.time_in).toLocaleTimeString() : "-",
      "Out": hasCheckOut(record) ? new Date(record.time_out).toLocaleTimeString() : "-",
    }));

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet(headerInfo);

    worksheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 8 } },
    ];

    XLSX.utils.sheet_add_json(worksheet, excelRows, { origin: "A3", skipHeader: false });

    const colWidths = [
      { wch: 5 }, { wch: 15 }, { wch: 15 }, { wch: 30 }, { wch: 18 },
      { wch: 18 }, { wch: 15 }, { wch: 15 }, { wch: 15 }
    ];
    worksheet["!cols"] = colWidths;

    for (let C = 0; C <= 8; C++) {
      const headerCell = XLSX.utils.encode_cell({ r: 2, c: C });
      if (worksheet[headerCell]) {
        worksheet[headerCell].s = {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "4F46E5" } }, // Indigo-600
          alignment: { horizontal: "center" },
          border: { top: { style: "thin" }, bottom: { style: "thin" } }
        };
      }
    }

    XLSX.utils.book_append_sheet(workbook, worksheet, "Fingerprint Logs");
    XLSX.writeFile(workbook, `Fingerprint_Logs_${new Date().getTime()}.xlsx`);
  };

  // Shared style for all filter inputs / selects
  const fieldClass =
    "w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all bg-white";

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 pb-12">
      {/* Header (sticky only from md up, so it never eats the whole phone screen) */}
      <div className="md:sticky md:top-0 z-30 bg-white/80 backdrop-blur-md border-b border-slate-200 shadow-sm no-print px-3 sm:px-6 py-3 sm:py-4">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Button onClick={() => navigate(-1)} variant="outline" size="sm" className="rounded-full w-10 h-10 p-0 shrink-0 border-slate-200 hover:bg-slate-100 transition-colors" aria-label="Back">
              <ArrowLeft size={18} className="text-slate-600" />
            </Button>
            <div className="flex flex-col min-w-0">
              <h1 className="text-base sm:text-xl font-bold tracking-tight text-slate-800 flex items-center gap-2">
                <Clock className="w-5 h-5 text-indigo-600 shrink-0" />
                <span className="truncate">Fingerprint Machine Logs</span>
              </h1>
              <p className="hidden sm:block text-xs text-slate-500 font-medium tracking-wide">Monitor raw employee check-in and check-out logs</p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Filters toggle: phones & tablets only */}
            <Button
              onClick={() => setShowFilters(v => !v)}
              variant="outline"
              className="lg:hidden h-10 px-3 text-sm font-semibold gap-2 rounded-lg"
              aria-expanded={showFilters}
              aria-label="Toggle filters"
            >
              <SlidersHorizontal size={16} />
              <span className="hidden sm:inline">Filters</span>
            </Button>
            <ColumnSelector columns={allColumns} visibleKeys={visibleColumnKeys} onChange={setVisibleColumnKeys} />
            <Button onClick={handleExportExcel} className="h-10 px-3 sm:px-5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold gap-2 shadow-sm transition-all rounded-lg" aria-label="Export Excel">
              <FileSpreadsheet size={18} /> <span className="hidden sm:inline">Export Excel</span>
            </Button>
          </div>
        </div>
      </div>

      <div className="p-2 sm:p-4 md:p-6 max-w-[1600px] mx-auto space-y-4 sm:space-y-6">
        {/* Filters: collapsible on mobile/tablet, always visible on desktop */}
        <Card className={`${showFilters ? "block" : "hidden"} lg:block report-filter-bar bg-white border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-xl overflow-hidden`}>
          <CardContent className="px-3 py-2.5 sm:px-4 sm:py-3 space-y-2.5">
            <div className="flex items-center gap-1.5 text-slate-400">
              <Search className="w-3.5 h-3.5" />
              <span className="text-[10px] font-bold uppercase tracking-widest">Filters</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Search Employee</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <User className="h-4 w-4 text-slate-400" />
                  </div>
                  <input
                    type="text"
                    className={fieldClass}
                    placeholder="Search by Name, Emp ID, or Card ID..."
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Branch</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Building2 className="h-4 w-4 text-slate-400" />
                  </div>
                  <select
                    className={`${fieldClass} appearance-none cursor-pointer`}
                    value={selectedBranch}
                    onChange={e => setSelectedBranch(e.target.value)}
                  >
                    <option value="">All Branches</option>
                    {branchOptions.map(b => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Department</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Layers className="h-4 w-4 text-slate-400" />
                  </div>
                  <select
                    className={`${fieldClass} appearance-none cursor-pointer`}
                    value={selectedDepartment}
                    onChange={e => setSelectedDepartment(e.target.value)}
                  >
                    <option value="">All Departments</option>
                    {departmentOptions.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">From Date</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <CalendarDays className="h-4 w-4 text-slate-400" />
                  </div>
                  <input
                    type="date"
                    className={fieldClass}
                    value={fromDate}
                    onChange={e => setFromDate(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">To Date</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <CalendarDays className="h-4 w-4 text-slate-400" />
                  </div>
                  <input
                    type="date"
                    className={fieldClass}
                    value={toDate}
                    onChange={e => setToDate(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Quick Range</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <CalendarClock className="h-4 w-4 text-slate-400" />
                  </div>
                  <select
                    className={`${fieldClass} appearance-none cursor-pointer`}
                    value={currentQuickRangeValue}
                    onChange={e => handleQuickRangeChange(e.target.value)}
                  >
                    <option value="">All</option>
                    <option value="today">Today</option>
                    <option value="yesterday">Yesterday</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Punch Status</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <AlertCircle className="h-4 w-4 text-slate-400" />
                  </div>
                  <select
                    className={`${fieldClass} appearance-none cursor-pointer`}
                    value={punchFilter}
                    onChange={e => setPunchFilter(e.target.value)}
                  >
                    <option value="">All</option>
                    <option value="missing">Missing Out Only</option>
                  </select>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm rounded-xl overflow-hidden">
          <CardContent className="p-0">
            {/* ================= MOBILE: card view (hidden from md up) ================= */}
            <div className="lg:hidden p-3">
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

              {loading ? (
                <div className="flex flex-col items-center justify-center space-y-3 py-12">
                  <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
                  <p className="text-slate-500 text-sm font-medium">Fetching machine logs...</p>
                </div>
              ) : paginatedData.length > 0 ? (
                <div className="space-y-3">
                  {paginatedData.map((record, index) => (
                    <div key={record.uniqueId} className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
                      <div className="flex items-center gap-3 px-3 py-2.5 bg-slate-50 border-b border-slate-200">
                        {show("employee") ? (
                          <>
                            <div className="h-8 w-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs border border-indigo-200 shrink-0">
                              {record.firstname ? record.firstname[0].toUpperCase() : "U"}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-slate-800 text-xs break-words">{`${record.firstname || ""} ${record.lastname || ""}`}</p>
                              <p className="text-[10px] font-medium text-slate-500">ID: {record.emp_code || "-"}</p>
                            </div>
                          </>
                        ) : (
                          <div className="min-w-0 flex-1" />
                        )}
                        {show("index") && <span className="text-[10px] font-medium text-slate-400">#{startIndex + index + 1}</span>}
                      </div>

                      <dl className="grid grid-cols-2 gap-px bg-slate-200">
                        {show("cardId") && (
                          <div className="px-3 py-2 min-w-0 bg-white">
                            <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">Card ID</dt>
                            <dd className="flex items-center gap-1.5 text-xs font-mono text-slate-700 min-w-0">
                              <CreditCard className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{record.card_id || "N/A"}</span>
                            </dd>
                          </div>
                        )}
                        {show("workDate") && (
                          <div className="px-3 py-2 min-w-0 bg-white">
                            <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">Work Date</dt>
                            <dd className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                              <CalendarDays className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              {formatWorkDate(record.work_date)}
                            </dd>
                          </div>
                        )}
                        {show("branch") && (
                          <div className="px-3 py-2 min-w-0 bg-white">
                            <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">Branch</dt>
                            <dd className="text-xs font-medium text-slate-700 break-words">{record.branch_name || "-"}</dd>
                          </div>
                        )}
                        {show("department") && (
                          <div className="px-3 py-2 min-w-0 bg-white">
                            <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">Department</dt>
                            <dd className="text-xs font-medium text-slate-700 break-words">{record.department_name || "-"}</dd>
                          </div>
                        )}
                        {show("in") && (
                          <div className="px-3 py-2 min-w-0 bg-white">
                            <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">In</dt>
                            <dd>
                              {record.time_in ? (
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200">
                                  <Clock className="w-3 h-3 text-emerald-500" />
                                  <span className="font-mono font-bold text-emerald-700 text-xs">{formatPunchTime(record.time_in)}</span>
                                </span>
                              ) : (
                                <span className="text-slate-400 text-xs">-</span>
                              )}
                            </dd>
                          </div>
                        )}
                        {show("out") && (
                          <div className="px-3 py-2 min-w-0 bg-white">
                            <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">Out</dt>
                            <dd>
                              {hasCheckOut(record) ? (
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200">
                                  <Clock className="w-3 h-3 text-amber-500" />
                                  <span className="font-mono font-bold text-amber-700 text-xs">{formatPunchTime(record.time_out)}</span>
                                </span>
                              ) : (
                                <span className="text-slate-400 text-xs">-</span>
                              )}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center space-y-3 py-12 text-center">
                  <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mb-2">
                    <Search className="w-5 h-5 text-slate-400" />
                  </div>
                  <h4 className="text-slate-700 font-semibold text-base">No logs found</h4>
                  <p className="text-slate-500 text-sm max-w-sm px-2">Try adjusting your filters, searching for a different employee, or selecting a broader date range.</p>
                </div>
              )}
            </div>

            {/* ================= TABLET / DESKTOP: table with horizontal scroll ================= */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm text-left table-fixed">
                <thead className="text-xs text-slate-500 font-bold uppercase bg-slate-50/80 border-b border-slate-200 tracking-wider">
                  <tr>
                    {show("index") && <th className="px-3 py-2.5 w-[3%] text-center">#</th>}
                    {show("employee") && (
                      <SortableTh sortKey="employee" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="left" className="px-3 py-2.5 w-[22%]">Employee</SortableTh>
                    )}
                    {show("cardId") && (
                      <SortableTh sortKey="cardId" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="left" className="px-3 py-2.5 w-[13%]">Card ID</SortableTh>
                    )}
                    {show("branch") && (
                      <SortableTh sortKey="branch" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="left" className="px-3 py-2.5 w-[13%]">Branch</SortableTh>
                    )}
                    {show("department") && (
                      <SortableTh sortKey="department" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="left" className="px-3 py-2.5 w-[13%]">Department</SortableTh>
                    )}
                    {show("workDate") && (
                      <SortableTh sortKey="workDate" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="left" className="px-3 py-2.5 w-[14%]">Work Date</SortableTh>
                    )}
                    {show("in") && (
                      <SortableTh sortKey="in" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="left" className="px-3 py-2.5 w-[11%]">In</SortableTh>
                    )}
                    {show("out") && (
                      <SortableTh sortKey="out" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="left" className="px-3 py-2.5 w-[11%]">Out</SortableTh>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {loading ? (
                    <tr>
                      <td colSpan={visibleColumnKeys.length || 8} className="text-center py-12">
                        <div className="flex flex-col items-center justify-center space-y-3">
                          <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
                          <p className="text-slate-500 text-sm font-medium">Fetching machine logs...</p>
                        </div>
                      </td>
                    </tr>
                  ) : paginatedData.length > 0 ? (
                    paginatedData.map((record, index) => (
                      <tr key={record.uniqueId} className="hover:bg-indigo-50/30 transition-colors group">
                        {show("index") && (
                          <td className="px-3 py-2.5 text-center text-slate-400 font-mono text-xs">
                            {startIndex + index + 1}
                          </td>
                        )}
                        {show("employee") && (
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <div className="h-7 w-7 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs border border-indigo-200 shrink-0">
                                {record.firstname ? record.firstname[0].toUpperCase() : "U"}
                              </div>
                              <div className="flex flex-col min-w-0">
                                <span className="font-bold text-slate-800 text-xs truncate">{`${record.firstname || ""} ${record.lastname || ""}`}</span>
                                <span className="text-[10px] font-medium text-slate-500 truncate">ID: {record.emp_code || "-"}</span>
                              </div>
                            </div>
                          </td>
                        )}
                        {show("cardId") && (
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-1.5 text-slate-600">
                              <CreditCard className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="font-mono text-xs truncate">{record.card_id || "N/A"}</span>
                            </div>
                          </td>
                        )}
                        {show("branch") && (
                          <td className="px-3 py-2.5">
                            <span className="text-slate-700 font-medium text-xs truncate block">{record.branch_name || "-"}</span>
                          </td>
                        )}
                        {show("department") && (
                          <td className="px-3 py-2.5">
                            <span className="text-slate-700 font-medium text-xs truncate block">{record.department_name || "-"}</span>
                          </td>
                        )}
                        {show("workDate") && (
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <CalendarDays className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="font-medium text-slate-700 text-xs">
                                {formatWorkDate(record.work_date)}
                              </span>
                            </div>
                          </td>
                        )}
                        {show("in") && (
                          <td className="px-3 py-2.5">
                            {record.time_in ? (
                              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200">
                                <Clock className="w-3 h-3 text-emerald-500" />
                                <span className="font-mono font-bold text-emerald-700 text-xs">
                                  {formatPunchTime(record.time_in)}
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-400 text-xs">-</span>
                            )}
                          </td>
                        )}
                        {show("out") && (
                          <td className="px-3 py-2.5">
                            {hasCheckOut(record) ? (
                              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200">
                                <Clock className="w-3 h-3 text-amber-500" />
                                <span className="font-mono font-bold text-amber-700 text-xs">
                                  {formatPunchTime(record.time_out)}
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-400 text-xs">-</span>
                            )}
                          </td>
                        )}
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={visibleColumnKeys.length || 8} className="text-center py-16">
                        <div className="flex flex-col items-center justify-center space-y-3">
                          <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mb-2">
                            <Search className="w-5 h-5 text-slate-400" />
                          </div>
                          <h4 className="text-slate-700 font-semibold text-base">No logs found</h4>
                          <p className="text-slate-500 text-sm max-w-sm">Try adjusting your filters, searching for a different employee, or selecting a broader date range.</p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {!loading && filteredData.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-3 p-3 sm:p-4 sm:px-6 border-t border-slate-200 bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-500 font-semibold uppercase tracking-wider">Rows per page:</span>
                  <select
                    value={itemsPerPage}
                    onChange={e => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                    className="text-xs font-medium border border-slate-300 rounded-md py-1.5 px-2 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-xs text-slate-600">
                  <span className="font-medium">
                    Showing <span className="font-bold text-slate-900">{startIndex + 1}</span> to <span className="font-bold text-slate-900">{Math.min(startIndex + itemsPerPage, filteredData.length)}</span> of <span className="font-bold text-slate-900">{filteredData.length}</span> records
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="h-8 px-3 text-xs font-semibold rounded-md border-slate-300"
                    >
                      Prev
                    </Button>
                    <div className="px-2 font-medium text-slate-700 flex items-center justify-center min-w-[2.5rem]">
                      {currentPage} <span className="text-slate-400 mx-1">/</span> {totalPages || 1}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages || totalPages === 0}
                      className="h-8 px-3 text-xs font-semibold rounded-md border-slate-300"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default FingerprintReport;