import React, { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import { Button } from "components/ui/Button";
import { Printer, ArrowLeft, FileText, Calendar, CheckCircle2, XCircle, Clock, CalendarRange, FileSpreadsheet, SlidersHorizontal } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";
import XLSX from "xlsx-js-style";
import ReportFilter from "components/ReportFilter";
import { Input } from "components/ui/Input";
import { ColumnSelector } from "components/ui/ColumnSelector";
import { useTableSort, SortableTh } from "utils/useTableSort";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/Select";

const EmployeeSchedulesReport = () => {
  const navigate = useNavigate();
  const printRef = useRef();

  const allColumns = [
    { key: "index", label: "#", defaultVisible: false, wch: 6 },
    { key: "employeeId", label: "Emp ID", defaultVisible: true, wch: 10 },
    { key: "name", label: "Employee Name", defaultVisible: true, wch: 25 },
    { key: "branchDept", label: "Branch & Dept", defaultVisible: true, wch: 25 },
    { key: "shiftName", label: "Shift Name", defaultVisible: true, wch: 18 },
    { key: "workingHours", label: "Working Hours", defaultVisible: true, wch: 18 },
    { key: "dateRange", label: "Date Range", defaultVisible: true, wch: 20 },
    { key: "status", label: "Status", defaultVisible: true, wch: 12 }
  ];

  const [visibleColumnKeys, setVisibleColumnKeys] = useState(() => {
    const saved = localStorage.getItem("visible_cols_schedules");
    return saved ? JSON.parse(saved) : allColumns.filter(c => c.defaultVisible !== false).map(c => c.key);
  });

  useEffect(() => {
    localStorage.setItem("visible_cols_schedules", JSON.stringify(visibleColumnKeys));
  }, [visibleColumnKeys]);

  const show = (key) => visibleColumnKeys.includes(key);

  const [companySettings, setCompanySettings] = useState({ name: "COMPANY NAME", address: "Address" });
  const [schedulesData, setSchedulesData] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [selectedSchedules, setSelectedSchedules] = useState([]);
  const [error, setError] = useState(null);

  // Mobile / tablet: filters are collapsed by default
  const [showFilters, setShowFilters] = useState(false);

  // Filter States
  const [searchTerm, setSearchTerm] = useState("");
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [shiftId, setShiftId] = useState("");
  const [shiftSearch, setShiftSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [displayMonth, setDisplayMonth] = useState("");
  const [reportView, setReportView] = useState("roster");

  useEffect(() => {
    const fetchBaseData = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const headers = { Authorization: `Bearer ${token}` };
        const [periodRes, branchRes, deptRes, shiftsRes, settingsRes] = await Promise.all([
          axios.get("/company/salary-period-current"),
          axios.get("/branches?feature=employee_schedule", { headers }),
          axios.get("/departments", { headers }),
          axios.get("/shifts", { headers }),
          axios.get("/company-settings")
        ]);

        if (periodRes.data.data) {
          setFromDate(periodRes.data.data.period_start);
          setToDate(periodRes.data.data.period_end);
        }
        setBranches(Array.isArray(branchRes.data) ? branchRes.data : branchRes.data.data || []);
        setDepartments(Array.isArray(deptRes.data) ? deptRes.data : deptRes.data.data || []);
        setShifts(Array.isArray(shiftsRes.data) ? shiftsRes.data : shiftsRes.data.data || []);
        setCompanySettings(settingsRes.data || companySettings);
      } catch (err) {
        console.error("Initialization Error:", err);
      }
    };
    fetchBaseData();
  }, []);

  // Set the display month label based on the date range
  useEffect(() => {
    if (fromDate && companySettings.salary_start_day) {
      const date = new Date(fromDate);
      if (date.getDate() >= Number(companySettings.salary_start_day)) {
        date.setMonth(date.getMonth() + 1);
      }
      setDisplayMonth(date.toLocaleString('default', { month: 'long', year: 'numeric' }).toUpperCase());
    }
  }, [fromDate, companySettings.salary_start_day]);

  // Fetch Report Data on Filter Changes
  useEffect(() => {
    const fetchData = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const res = await axios.get("/employee-schedule-report", {
          headers: { Authorization: `Bearer ${token}` },
          params: {
            from_date: fromDate || null,
            to_date: toDate || null,
            branch_id: branchId || null,
            department_id: departmentId || null,
            shift_id: shiftId || null,
            search: searchTerm || null,
          },
        });
        setSchedulesData(Array.isArray(res.data) ? res.data : []);
        setSelectedSchedules([]); // Clear selection when data updates
        setError(null);
      } catch (err) {
        setError("Failed to load schedule data.");
        setSchedulesData([]);
      }
    };
    fetchData();
  }, [fromDate, toDate, branchId, departmentId, shiftId, searchTerm]);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Employee_Shift_Schedules_Report_${fromDate}_${toDate}`,
  });

  const handleSelectSchedule = (id) => {
    setSelectedSchedules((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };

  const allSelected = schedulesData.length > 0 && selectedSchedules.length === schedulesData.length;

  const handleSelectAll = () => {
    setSelectedSchedules(allSelected ? [] : schedulesData.map((e) => e.id));
  };

  const filteredData = selectedSchedules.length
    ? schedulesData.filter((e) => selectedSchedules.includes(e.id))
    : schedulesData;

  const toDateString = (value) => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  const getTodayString = () => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  const getScheduleStatus = (schedule) => {
    const start = toDateString(schedule.start_date);
    const end = toDateString(schedule.end_date);
    const today = getTodayString();
    if (!schedule.is_active) return "Inactive";
    if (end && end < today) return "Expired";
    if (start > today) return "Upcoming";
    return "Active";
  };

  const rosterDays = React.useMemo(() => {
    const fallback = new Date();
    const start = fromDate ? new Date(`${fromDate}T00:00:00`) : new Date(fallback.getFullYear(), fallback.getMonth(), 1);
    const end = toDate ? new Date(`${toDate}T00:00:00`) : new Date(fallback.getFullYear(), fallback.getMonth() + 1, 0);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return [];
    const days = [];
    const cursor = new Date(start);
    while (cursor <= end) {
      days.push({
        date: toDateString(cursor),
        day: cursor.getDate(),
        weekday: cursor.toLocaleDateString(undefined, { weekday: "short" }),
        isWeekend: cursor.getDay() === 0 || cursor.getDay() === 6,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    return days;
  }, [fromDate, toDate]);

  const rosterEmployees = React.useMemo(() => {
    const grouped = new Map();
    filteredData.forEach((schedule) => {
      const key = String(schedule.employee_id);
      const current = grouped.get(key) || {
        id: key,
        employeeCode: schedule.employee_code,
        employeeName: schedule.employee_name,
        schedules: [],
      };
      current.schedules.push({
        ...schedule,
        start: toDateString(schedule.start_date),
        end: toDateString(schedule.end_date),
      });
      grouped.set(key, current);
    });
    return [...grouped.values()].sort((a, b) => String(a.employeeCode).localeCompare(String(b.employeeCode)));
  }, [filteredData]);

  const getRosterShift = (employee, date) => {
    const matching = employee.schedules
      .filter((schedule) => schedule.is_active && schedule.start <= date && (!schedule.end || schedule.end >= date))
      .sort((a, b) => b.start.localeCompare(a.start));
    if (!matching.length) return null;
    const names = [...new Set(matching.map((schedule) => schedule.shift_name))];
    const codes = [...new Set(matching.map((schedule) => schedule.shift_code).filter(Boolean))];
    const code = codes.length ? codes.join("/") : names.map((name) => {
      const words = String(name || "").trim().split(/\s+/).filter(Boolean);
      return words.length > 1 ? words.map((word) => word[0]).join("").slice(0, 3).toUpperCase() : (words[0] || "–").slice(0, 3).toUpperCase();
    }).join("/");
    const color = matching.find((schedule) => /^#[0-9A-F]{6}$/i.test(schedule.shift_color || ""))?.shift_color;
    return { code, name: names.join(" / "), color };
  };

  const { sortedData, sortConfig, handleSort } = useTableSort(filteredData, "name", "asc", {
    employeeId: schedule => schedule.employee_code,
    name: schedule => schedule.employee_name,
    branchDept: schedule => `${schedule.branchName || ""} ${schedule.departmentName || ""}`,
    shiftName: schedule => schedule.shift_name,
    workingHours: schedule => `${schedule.start_time || ""} ${schedule.end_time || ""}`,
    dateRange: schedule => schedule.start_date,
    status: schedule => getScheduleStatus(schedule),
  });

  // Footer column counts (label cell spans everything before "Working Hours", trailing cell spans everything after it)
  const leadingCount = ["index", "employeeId", "name", "branchDept", "shiftName"].filter(show).length;
  const trailingCount = ["dateRange", "status"].filter(show).length;

  // Sort options for the mobile sort bar (table headers are hidden on mobile)
  const sortOptions = allColumns
    .filter(c => c.key !== "index" && show(c.key))
    .map(c => ({ key: c.key, label: c.label }));

  const getStatusBadge = (status) => {
    const s = status?.toLowerCase();
    if (s === 'active') {
      return (
        <span className="flex items-center gap-1 justify-center text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-100 font-bold uppercase text-[9px]">
          <CheckCircle2 size={10} /> Active
        </span>
      );
    }
    if (s === 'expired') {
      return (
        <span className="flex items-center gap-1 justify-center text-red-600 bg-red-50 px-2.5 py-0.5 rounded border border-red-100 font-bold uppercase text-[9px]">
          <XCircle size={10} /> Expired
        </span>
      );
    }
    if (s === 'upcoming') {
      return (
        <span className="flex items-center gap-1 justify-center text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded border border-blue-100 font-bold uppercase text-[9px]">
          <Calendar size={10} /> Upcoming
        </span>
      );
    }
    return (
      <span className="flex items-center gap-1 justify-center text-slate-500 bg-slate-50 px-2.5 py-0.5 rounded border border-slate-200 font-bold uppercase text-[9px]">
        <Clock size={10} /> Inactive
      </span>
    );
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("en-GB");
  };

  const formatTime = (timeStr) => {
    if (!timeStr) return "";
    return timeStr.slice(0, 5);
  };

  const renderShiftLabel = (schedule) => (
    <div className="inline-flex min-w-[150px] max-w-[220px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-gradient-to-r from-slate-50 to-indigo-50/60 px-2.5 py-1.5 shadow-sm">
      {schedule.shift_code && (
        <span className="shrink-0 rounded-md bg-indigo-600 px-1.5 py-0.5 font-mono text-[9px] font-black tracking-wide text-white">
          {schedule.shift_code}
        </span>
      )}
      <span className="truncate whitespace-nowrap text-[11px] font-bold text-slate-700" title={schedule.shift_name || ""}>
        {schedule.shift_name || "—"}
      </span>
    </div>
  );

  // Builds the list of detail cells for one schedule card (mobile view)
  const buildCardItems = (s) => {
    const items = [];
    if (show("branchDept")) items.push({
      key: "bd",
      label: "Branch & Dept",
      wide: true,
      value: (
        <>
          <span className="block uppercase">{s.branchName || "—"}</span>
          <span className="block text-[10px] font-normal uppercase text-slate-400">{s.departmentName || "—"}</span>
        </>
      )
    });
    if (show("shiftName")) items.push({
      key: "shift",
      label: "Shift Name",
      value: renderShiftLabel(s)
    });
    if (show("workingHours")) items.push({
      key: "hours",
      label: "Working Hours",
      value: (
        <>
          <span className="block">{formatTime(s.start_time)} - {formatTime(s.end_time)}</span>
          <span className="block text-[10px] font-normal text-slate-400">
            Sat: {s.saturday_start_time ? `${formatTime(s.saturday_start_time)} - ${formatTime(s.saturday_end_time)}` : "Half Day"}
          </span>
        </>
      )
    });
    if (show("dateRange")) items.push({
      key: "range",
      label: "Date Range",
      wide: true,
      value: (
        <>
          {formatDate(s.start_date)} <span className="text-slate-300 mx-1">→</span>{" "}
          {s.end_date ? formatDate(s.end_date) : <span className="text-[10px] font-semibold text-indigo-600 uppercase tracking-wider">Ongoing</span>}
        </>
      )
    });
    return items;
  };

  const exportToExcel = () => {
    if (filteredData.length === 0) {
      alert("No data to export!");
      return;
    }

    if (reportView === "roster") {
      const columns = rosterDays.length + 2;
      const headerStyle = {
        font: { bold: true, color: { rgb: "FFFFFF" } },
        fill: { fgColor: { rgb: "1E293B" } },
        alignment: { horizontal: "center", vertical: "center" },
        border: { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } },
      };
      const cellStyle = {
        alignment: { horizontal: "center", vertical: "center" },
        border: { top: { style: "thin", color: { rgb: "CBD5E1" } }, bottom: { style: "thin", color: { rgb: "CBD5E1" } }, left: { style: "thin", color: { rgb: "CBD5E1" } }, right: { style: "thin", color: { rgb: "CBD5E1" } } },
      };
      const title = [{ v: companySettings.name.toUpperCase(), s: { font: { bold: true, sz: 16 }, alignment: { horizontal: "center" } } }];
      const subtitle = [{ v: `EMPLOYEE SHIFT ROSTER — ${fromDate || ""} TO ${toDate || ""}`, s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" } } }];
      const headers = ["Employee ID", "Employee Name", ...rosterDays.map((day) => `${day.day}\n${day.weekday}`)]
        .map((value) => ({ v: value, s: headerStyle }));
      const rows = rosterEmployees.map((employee) => [
        { v: employee.employeeCode || "", s: { ...cellStyle, alignment: { horizontal: "left", vertical: "center" } } },
        { v: employee.employeeName || "", s: { ...cellStyle, alignment: { horizontal: "left", vertical: "center" } } },
        ...rosterDays.map((day) => ({ v: getRosterShift(employee, day.date)?.code || "–", s: cellStyle })),
      ]);
      const ws = XLSX.utils.aoa_to_sheet([title, subtitle, [], headers, ...rows]);
      ws["!cols"] = [{ wch: 14 }, { wch: 28 }, ...rosterDays.map(() => ({ wch: 6 }))];
      ws["!rows"] = [{ hpt: 24 }, { hpt: 20 }, {}, { hpt: 32 }];
      ws["!merges"] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: columns - 1 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: columns - 1 } },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Shift Roster");
      XLSX.writeFile(wb, `Employee_Shift_Roster_${fromDate || "period"}_to_${toDate || "period"}.xlsx`);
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
    if (visibleColumnKeys.includes("branchDept")) {
      activeCols.push({ key: "branch", label: "Branch", wch: 20 });
      activeCols.push({ key: "department", label: "Department", wch: 20 });
    }
    if (visibleColumnKeys.includes("shiftName")) activeCols.push({ key: "shiftName", label: "Shift Name", wch: 18 });
    if (visibleColumnKeys.includes("workingHours")) activeCols.push({ key: "workingHours", label: "Working Hours", wch: 18 });
    if (visibleColumnKeys.includes("dateRange")) {
      activeCols.push({ key: "start_date", label: "Start Date", wch: 14 });
      activeCols.push({ key: "end_date", label: "End Date", wch: 14 });
    }
    if (visibleColumnKeys.includes("status")) activeCols.push({ key: "status", label: "Status", wch: 12 });

    // Header section
    const header = [
      [
        {
          v: companySettings.name.toUpperCase(),
          s: { font: { bold: true, sz: 16, color: { rgb: "000000" } }, alignment: { horizontal: "center" } }
        }
      ],
      [
        {
          v: "EMPLOYEE SHIFT SCHEDULES REPORT",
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
          fill: { fgColor: { rgb: "334155" } }, // Slate-700
          alignment: { horizontal: "center", vertical: "center" },
          border: {
            top: { style: "thin" }, bottom: { style: "thin" },
            left: { style: "thin" }, right: { style: "thin" }
          }
        }
      }))
    ];

    // Data rows section
    const rows = filteredData.map((s, idx) => {
      const status = getScheduleStatus(s);
      const rowData = [];
      activeCols.forEach(col => {
        if (col.key === "index") rowData.push(idx + 1);
        else if (col.key === "employeeId") rowData.push(s.employee_code);
        else if (col.key === "name") rowData.push(s.employee_name);
        else if (col.key === "designation") rowData.push(s.designationName || "-");
        else if (col.key === "branch") rowData.push(s.branchName || "-");
        else if (col.key === "department") rowData.push(s.departmentName || "-");
        else if (col.key === "shiftName") rowData.push(s.shift_name);
        else if (col.key === "workingHours") rowData.push(`${formatTime(s.start_time)} - ${formatTime(s.end_time)}`);
        else if (col.key === "start_date") rowData.push(toDateString(s.start_date));
        else if (col.key === "end_date") rowData.push(s.end_date ? toDateString(s.end_date) : "—");
        else if (col.key === "status") rowData.push(status);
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

    const footerRow = [];
    activeCols.forEach((col, i) => {
      if (i === 0) {
        footerRow.push(`Total Assignments: ${filteredData.length}`);
      } else {
        footerRow.push("");
      }
    });

    const footer = [
      footerRow.map((f, i) => ({
        v: f,
        s: {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "0F172A" } }, // Slate-900
          alignment: { horizontal: "left" },
          border: { top: { style: "medium" } }
        }
      }))
    ];

    const finalData = [...header, ...rows, ...footer];
    const ws = XLSX.utils.aoa_to_sheet(finalData);

    ws["!cols"] = activeCols.map(c => ({ wch: c.wch }));

    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: activeCols.length - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: activeCols.length - 1 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: activeCols.length - 1 } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: activeCols.length - 1 } },
      { s: { r: finalData.length - 1, c: 0 }, e: { r: finalData.length - 1, c: activeCols.length - 1 } }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Shift Schedules");

    const fileName = `Shift_Schedules_Report_${fromDate || 'all'}_to_${toDate || 'all'}.xlsx`;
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
          table { width: 100% !important; min-width: 0 !important; border-collapse: collapse !important; font-size: 8pt !important; }
          th, td { border: 1px solid #cbd5e1 !important; padding: 5px !important; }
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
              <h1 className="text-sm font-black uppercase tracking-tight text-slate-800 truncate">Shift Schedules Report</h1>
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
            {reportView === "details" && <ColumnSelector columns={allColumns} visibleKeys={visibleColumnKeys} onChange={setVisibleColumnKeys} />}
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
          <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-end gap-2.5">
            {/* lg:contents lets ReportFilter's own root sit directly in the desktop row, exactly like before */}
            <div className="w-full min-w-0 lg:w-auto lg:contents">
              <ReportFilter
                branches={branches}
                departments={departments}
                selectedBranch={branchId}
                selectedDepartment={departmentId}
                fromDate={fromDate}
                toDate={toDate}
                searchTerm={searchTerm}
                onBranchChange={setBranchId}
                onDepartmentChange={setDepartmentId}
                onFromDateChange={setFromDate}
                onToDateChange={setToDate}
                onSearchChange={setSearchTerm}
                hideSalaryType={true}
                hidePaymentMethod={true}
              />
            </div>

            {/* Shift filter */}
            <div className="flex flex-col w-full lg:w-auto lg:min-w-[180px]">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 ml-0.5">Shift Type</label>
              <div className="relative group">
                <Clock className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 z-10 transition-colors pointer-events-none" size={16} />
                <Select
                  value={shiftId || "all"}
                  onValueChange={(val) => setShiftId(val === "all" ? "" : val)}
                  onOpenChange={(open) => { if (!open) setShiftSearch(""); }}
                >
                  <SelectTrigger className="w-full h-10 pl-9 pr-3 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500">
                    <SelectValue placeholder="All Shifts" />
                  </SelectTrigger>
                  <SelectContent>
                    <div className="p-2 border-b">
                      <Input
                        value={shiftSearch}
                        onChange={(e) => setShiftSearch(e.target.value)}
                        onKeyDown={(e) => e.stopPropagation()}
                        placeholder="Search shift..."
                        className="h-8"
                      />
                    </div>
                    <SelectItem value="all">All Shifts</SelectItem>
                    {shifts
                      .filter((s) => {
                        const term = shiftSearch.toLowerCase();
                        return s.name?.toLowerCase().includes(term) || String(s.shift_code || "").toLowerCase().includes(term);
                      })
                      .map((s) => (
                        <SelectItem key={s.id} value={String(s.id)}>
                          {s.shift_code ? `${s.shift_code} — ${s.name}` : s.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Report view</span>
            <div className="flex rounded-md border border-slate-200 p-0.5 bg-slate-50">
              <button type="button" onClick={() => setReportView("roster")} className={`px-3 py-1.5 text-[10px] font-bold rounded ${reportView === "roster" ? "bg-indigo-600 text-white" : "text-slate-600"}`}>CALENDAR</button>
              <button type="button" onClick={() => setReportView("details")} className={`px-3 py-1.5 text-[10px] font-bold rounded ${reportView === "details" ? "bg-indigo-600 text-white" : "text-slate-600"}`}>DETAILS</button>
            </div>
          </div>
        </div>

        {/* PRINTABLE AREA */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden mb-10">
          <div ref={printRef} className="p-3 sm:p-6 lg:p-10 bg-white md:min-h-[600px] lg:min-h-[1000px] text-[11px]">

            {/* Print Header */}
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 border-b-2 border-slate-900 pb-4 sm:pb-6 mb-4 sm:mb-8">
              <div className="space-y-1 min-w-0">
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-black uppercase tracking-tighter text-slate-900 break-words">{companySettings.name}</h1>
                <p className="text-xs font-bold text-slate-500 uppercase break-words">{companySettings.address}</p>
              </div>
              <div className="sm:text-right uppercase italic">
                <div className="inline-block bg-slate-900 text-white px-3 sm:px-4 py-1 text-[10px] font-black tracking-widest">Shift Schedules Ledger</div>
                <p className="mt-2 font-black text-slate-900 text-[10px]">MONTH: {displayMonth}</p>
                <p className="text-[9px] font-bold mt-1 text-slate-400">Date: {new Date().toLocaleDateString()}</p>
              </div>
            </div>

            {error && (
              <p className="no-print mb-4 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-600">{error}</p>
            )}

            {reportView === "roster" ? (
              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 no-print">
                  <div>
                    <h2 className="text-sm font-black uppercase text-slate-800">Monthly Employee Shift Roster</h2>
                    <p className="text-[10px] font-bold text-slate-400 uppercase">{rosterDays.length} day period · shift codes by employee</p>
                  </div>
                  <p className="text-[10px] text-slate-500">Hover a code to view its full shift name.</p>
                </div>
                {rosterEmployees.length > 0 && rosterDays.length > 0 ? (
                  <div className="overflow-auto print-scroll">
                    <table className="w-max min-w-full border-collapse text-[10px] print:text-[7pt]">
                      <thead className="bg-slate-800 text-white">
                        <tr>
                          <th className="sticky left-0 z-30 min-w-[78px] border border-slate-600 bg-slate-800 px-2 py-2 text-left font-bold">ID</th>
                          <th className="sticky left-[78px] z-30 min-w-[190px] border border-slate-600 bg-slate-800 px-2 py-2 text-left font-bold">EMPLOYEE NAME</th>
                          {rosterDays.map((day) => (
                            <th key={day.date} className={`min-w-[34px] border border-slate-600 px-1 py-1.5 text-center font-bold ${day.isWeekend ? "bg-slate-700" : ""}`}>
                              <span className="block leading-none">{day.day}</span>
                              <span className="mt-1 block text-[8px] font-normal text-slate-300">{day.weekday}</span>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rosterEmployees.map((employee, index) => (
                          <tr key={employee.id} className={index % 2 ? "bg-slate-50" : "bg-white"}>
                            <td className="sticky left-0 z-10 border border-slate-200 bg-inherit px-2 py-1.5 font-mono font-bold text-slate-600">{employee.employeeCode || "—"}</td>
                            <td className="sticky left-[78px] z-10 border border-slate-200 bg-inherit px-2 py-1.5 font-bold uppercase text-slate-800">{employee.employeeName}</td>
                            {rosterDays.map((day) => {
                              const shift = getRosterShift(employee, day.date);
                              return (
                                <td
                                  key={day.date}
                                  title={shift ? `${day.date}: ${shift.name}` : `${day.date}: No shift assigned`}
                                  style={shift?.color ? { backgroundColor: `${shift.color}18`, borderColor: `${shift.color}45`, color: shift.color } : undefined}
                                  className={`border px-1 py-1 text-center font-bold ${shift ? "bg-indigo-50 text-indigo-800" : day.isWeekend ? "border-slate-200 bg-slate-100 text-slate-400" : "border-slate-200 text-slate-300"}`}
                                >
                                  {shift?.code || "–"}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12 sm:py-20 bg-slate-50 rounded-lg border border-dashed border-slate-200">
                    <FileText className="w-12 h-12 text-slate-200 mb-4" />
                    <p className="text-slate-400 font-medium px-4 text-center">No shift schedules found for the selected period.</p>
                  </div>
                )}
                <p className="mt-3 text-[10px] text-slate-500"><strong className="text-slate-700">Shift codes:</strong> initials from the shift name; a single-name shift uses its first three letters.</p>
              </div>
            ) : schedulesData.length > 0 ? (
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
                    <span>{schedulesData.length} assignment{schedulesData.length === 1 ? "" : "s"}</span>
                    <div className="flex items-center gap-3">
                      <button type="button" onClick={handleSelectAll} className="text-indigo-600 underline">
                        {allSelected ? "Unselect all" : "Select all"}
                      </button>
                      {selectedSchedules.length > 0 && !allSelected && (
                        <button type="button" onClick={() => setSelectedSchedules([])} className="text-indigo-600 underline">
                          Clear ({selectedSchedules.length})
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3">
                    {sortedData.map((s, idx) => {
                      const checked = selectedSchedules.includes(s.id);
                      const items = buildCardItems(s);
                      return (
                        <div
                          key={s.id}
                          className={`rounded-lg border bg-white shadow-sm overflow-hidden ${checked ? "border-indigo-500 ring-1 ring-indigo-500" : "border-slate-200"}`}
                        >
                          <div className="flex items-start gap-3 px-3 py-2.5 bg-slate-50 border-b border-slate-200">
                            <input
                              type="checkbox"
                              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded"
                              checked={checked}
                              onChange={() => handleSelectSchedule(s.id)}
                              aria-label={`Select ${s.employee_name}`}
                            />
                            <div className="min-w-0 flex-1">
                              {show("name") && (
                                <>
                                  <p className="text-xs font-bold uppercase text-slate-900 break-words">{s.employee_name}</p>
                                  <p className="text-[9px] uppercase text-slate-400">{s.designationName || "—"}</p>
                                </>
                              )}
                              {show("employeeId") && <p className="text-[10px] font-mono text-slate-500">ID: {s.employee_code}</p>}
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              {show("status") && getStatusBadge(getScheduleStatus(s))}
                              {show("index") && <span className="text-[10px] font-medium text-slate-400">#{idx + 1}</span>}
                            </div>
                          </div>

                          {items.length > 0 && (
                            <dl className="grid grid-cols-2 gap-px bg-slate-200">
                              {items.map(it => (
                                <div key={it.key} className={`px-3 py-2 min-w-0 bg-white ${it.wide ? "col-span-2" : ""}`}>
                                  <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">{it.label}</dt>
                                  <dd className="text-xs font-semibold text-slate-800 break-words">{it.value}</dd>
                                </div>
                              ))}
                            </dl>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Total card */}
                  <div className="mt-4 rounded-lg overflow-hidden border border-slate-700 bg-slate-900 text-white">
                    <div className="px-3 py-2.5 flex items-center justify-between gap-3">
                      <p className="text-[11px] font-black uppercase tracking-wider">Total Shift Assignments Listed</p>
                      <p className="text-sm font-black tabular-nums">{filteredData.length}</p>
                    </div>
                  </div>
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
                        {show("branchDept") && <SortableTh sortKey="branchDept" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Branch &amp; Dept</SortableTh>}
                        {show("shiftName") && <SortableTh sortKey="shiftName" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center">Shift Name</SortableTh>}
                        {show("workingHours") && <SortableTh sortKey="workingHours" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center"><Clock size={12} className="inline mr-1" /> Working Hours</SortableTh>}
                        {show("dateRange") && <SortableTh sortKey="dateRange" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center"><CalendarRange size={12} className="inline mr-1" /> Date Range</SortableTh>}
                        {show("status") && <SortableTh sortKey="status" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center">Status</SortableTh>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortedData.map((s, idx) => {
                        const status = getScheduleStatus(s);
                        return (
                          <tr key={s.id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="p-3 text-center no-print">
                              <input type="checkbox" checked={selectedSchedules.includes(s.id)} onChange={() => handleSelectSchedule(s.id)} className="rounded" />
                            </td>
                            {show("index") && <td className="p-3 text-[11px] font-mono font-bold text-slate-600 text-center">{idx + 1}</td>}
                            {show("employeeId") && <td className="p-3 text-[11px] font-mono font-bold text-slate-600">{s.employee_code}</td>}
                            {show("name") && (
                              <td className="p-3">
                                <p className="text-[12px] font-bold text-slate-900 uppercase leading-none">{s.employee_name}</p>
                                <p className="text-[9px] text-slate-400 mt-1 uppercase tracking-tighter">{s.designationName || "—"}</p>
                              </td>
                            )}
                            {show("branchDept") && (
                              <td className="p-3">
                                <p className="text-[11px] font-semibold text-slate-700 uppercase leading-none">{s.branchName || "—"}</p>
                                <p className="text-[9px] text-slate-400 mt-1 uppercase tracking-tighter">{s.departmentName || "—"}</p>
                              </td>
                            )}
                            {show("shiftName") && (
                              <td className="min-w-[180px] p-3 text-center">
                                {renderShiftLabel(s)}
                              </td>
                            )}
                            {show("workingHours") && (
                              <td className="p-3 text-[10px] text-center font-medium text-slate-600">
                                {formatTime(s.start_time)} - {formatTime(s.end_time)}
                                <span className="text-[8px] block text-slate-400 mt-0.5">
                                  Sat: {s.saturday_start_time ? `${formatTime(s.saturday_start_time)} - ${formatTime(s.saturday_end_time)}` : "Half Day"}
                                </span>
                              </td>
                            )}
                            {show("dateRange") && (
                              <td className="p-3 text-[10px] text-center font-medium text-slate-500">
                                {formatDate(s.start_date)} <span className="text-slate-300 mx-1">→</span> {s.end_date ? formatDate(s.end_date) : <span className="text-[9px] font-semibold text-indigo-600 uppercase tracking-wider">Ongoing</span>}
                              </td>
                            )}
                            {show("status") && (
                              <td className="p-3">
                                <div className="flex justify-center">{getStatusBadge(status)}</div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-900 text-white font-bold">
                        {/* checkbox column (hidden when printing) */}
                        <td className="p-4 no-print"></td>
                        {leadingCount > 0 && (
                          <td colSpan={leadingCount} className="p-4 text-right text-[10px] uppercase tracking-widest border-r border-slate-700">Total Shift Assignments Listed</td>
                        )}
                        {show("workingHours") && <td className="p-4 text-center text-sm font-black">{filteredData.length}</td>}
                        {trailingCount > 0 && <td colSpan={trailingCount} className="p-4 bg-slate-800"></td>}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 sm:py-20 bg-slate-50 rounded-lg border border-dashed border-slate-200">
                <FileText className="w-12 h-12 text-slate-200 mb-4" />
                <p className="text-slate-400 font-medium px-4 text-center">No shift schedules found for the selected criteria.</p>
              </div>
            )}

            {/* Signature Sections */}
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

export default EmployeeSchedulesReport;
