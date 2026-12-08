import React, { useState, useEffect, useMemo } from "react";
import axios from "api/axios";
import { Combobox } from "components/ui/combobox";
import { Button } from "components/ui/Button";
import { Card, CardContent } from "components/ui/Card";
import { ArrowLeft, FileSpreadsheet, Search, Clock, Calendar as CalendarIcon, UserCheck, UserX, AlertCircle, SlidersHorizontal } from "lucide-react";
import { useNavigate } from "react-router-dom";
import XLSX from "xlsx-js-style";
import { ColumnSelector } from "components/ui/ColumnSelector";
import { useTableSort, SortableTh } from "utils/useTableSort";


const AttendanceReport = () => {
  const navigate = useNavigate();

  const allColumns = [
    { key: "index", label: "#", defaultVisible: true, wch: 5 },
    { key: "empId", label: "Emp ID", defaultVisible: true, wch: 12 },
    { key: "name", label: "Name", defaultVisible: true, wch: 25 },
    { key: "department", label: "Department", defaultVisible: true, wch: 20 },
    { key: "date", label: "Date", defaultVisible: true, wch: 12 },
    { key: "salaryType", label: "Salary Type", defaultVisible: true, wch: 15 },
    { key: "designation", label: "Designation", defaultVisible: false, wch: 20 },
    { key: "shift", label: "Shift", defaultVisible: true, wch: 15 },
    { key: "checkIn", label: "Check In", defaultVisible: true, wch: 10 },
    { key: "breakIn", label: "Break In", defaultVisible: true, wch: 12 },
    { key: "breakOut", label: "Break Out", defaultVisible: true, wch: 12 },
    { key: "checkOut", label: "Check Out", defaultVisible: true, wch: 10 },
    { key: "breakDuration", label: "Break Duration", defaultVisible: true, wch: 16 },
    { key: "workHours", label: "Work Hours", defaultVisible: true, wch: 12 },
    { key: "otHours", label: "OT Hours", defaultVisible: true, wch: 12 },
    { key: "late", label: "Late (Min)", defaultVisible: true, wch: 10 },
    { key: "earlyIn", label: "Early In", defaultVisible: true, wch: 10 },
    { key: "early", label: "Early Out (Min)", defaultVisible: true, wch: 10 },
    { key: "holidayType", label: "Holiday Type", defaultVisible: false, wch: 15 },
    { key: "note", label: "Note", defaultVisible: true, wch: 25 },
    { key: "status", label: "Status", defaultVisible: true, wch: 12 }
  ];

  const [selectedColumnKeys, setVisibleColumnKeys] = useState(() => {
    const saved = localStorage.getItem("visible_cols_attendance");
    const keys = saved ? JSON.parse(saved) : allColumns.filter(c => c.defaultVisible !== false).map(c => c.key);
    if (!localStorage.getItem("attendance_break_columns_initialized")) {
      ["breakIn", "breakOut", "breakDuration"].forEach(key => { if (!keys.includes(key)) keys.push(key); });
      localStorage.setItem("attendance_break_columns_initialized", "1");
    }
    return keys;
  });

  useEffect(() => {
    localStorage.setItem("visible_cols_attendance", JSON.stringify(selectedColumnKeys));
  }, [selectedColumnKeys]);

  const [loading, setLoading] = useState(false);
  const [attendance, setAttendance] = useState([]);
  const [employees, setEmployees] = useState([]);

  // Metadata
  const [departments, setDepartments] = useState([]);
  const [branches, setBranches] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [staffTypes, setStaffTypes] = useState([]);
  const [holidayTypes, setHolidayTypes] = useState([]);
  const [publicHolidays, setPublicHolidays] = useState([]);
  const [companySettings, setCompanySettings] = useState({});
  const multiplePunches = Number(companySettings.allow_multiple_fingerprint_punches) === 1;
  const breakKeys = ["breakIn", "breakOut", "breakDuration"];
  const visibleColumnKeys = selectedColumnKeys.filter(key => multiplePunches || !breakKeys.includes(key));
  const availableColumns = allColumns.filter(column => multiplePunches || !breakKeys.includes(column.key));

  const salaryTypes = [
    { value: "Monthly", label: "Monthly" },
    { value: "Daily", label: "Daily" },
    { value: "Shift", label: "Shift" },
    { value: "Hybrid", label: "Hybrid" }
  ];

  // Filters
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [departmentId, setDepartmentId] = useState("all");
  const [branchId, setBranchId] = useState("all");
  const [designationId, setDesignationId] = useState("all");
  const [shiftId, setShiftId] = useState("all");
  const [salaryType, setSalaryType] = useState("all");
  const [staffTypeId, setStaffTypeId] = useState("all");
  const [holidayTypeId, setHolidayTypeId] = useState("all");
  const [status, setStatus] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);

  // Mobile / tablet: filter panel is collapsed by default
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    setCurrentPage(1);
  }, [fromDate, toDate, departmentId, branchId, designationId, shiftId, salaryType, staffTypeId, holidayTypeId, status, searchTerm]);

  useEffect(() => {
    fetchMetadata();
  }, []);

  const fetchMetadata = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("authToken");
      const config = { headers: { Authorization: `Bearer ${token}` } };

      const [deptRes, brRes, desRes, shiftRes, stRes, empRes, attRes, compRes, htRes, phRes] = await Promise.all([
        axios.get("/departments", config),
        axios.get("/branches?feature=attendance", config),
        axios.get("/designations", config),
        axios.get("/shifts", config),
        axios.get("/employee-type", config),
        axios.get("/attendance/employees", config),
        axios.get("/attendance", config),
        axios.get("/company", config),
        axios.get("/public-holidays/holiday-types", config),
        axios.get("/public-holidays", config)
      ]);

      setDepartments(deptRes.data.data || deptRes.data);
      setBranches(brRes.data.data || brRes.data);
      setDesignations(desRes.data.data || desRes.data);
      setShifts(shiftRes.data.data || shiftRes.data);
      setStaffTypes(stRes.data.data || stRes.data);
      setHolidayTypes(htRes.data);
      setPublicHolidays(phRes.data);
      setEmployees(empRes.data.data || empRes.data);
      setAttendance(attRes.data);
      setCompanySettings(compRes.data.data || {});
      setLoading(false);
    } catch (err) {
      console.error("Failed to fetch data", err);
      setLoading(false);
    }
  };

  // Converts "HH:mm" or "HH:mm:ss" into minutes-from-midnight. Returns null
  // if the string can't be parsed, so callers can skip the comparison safely.
  const timeStrToMinutes = (t) => {
    if (!t || typeof t !== "string") return null;
    const parts = t.split(":");
    if (parts.length < 2) return null;
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    if (Number.isNaN(h) || Number.isNaN(m)) return null;
    return h * 60 + m;
  };
  const breakMinutes = (record) => {
    const start = timeStrToMinutes(record.break_in);
    const end = timeStrToMinutes(record.break_out);
    if (start == null || end == null) return null;
    return (end - start + 1440) % 1440;
  };
  const formatBreakDuration = (record) => {
    const minutes = breakMinutes(record);
    return minutes == null ? "-" : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  };

  // Map attendance with employee details
  const enrichedAttendance = attendance.map(att => {
    // Match employee by database ID, employeeId string, or even card_id as a last resort
    const emp = employees.find(e =>
      e.id != null && String(e.id) === String(att.employee_id)
    ) || {};

    const dateStr = att.date ? att.date.split('T')[0] : "";
    const holiday = publicHolidays.find(h => h.date === dateStr) || {};

    // Find names and IDs from metadata with robust fallbacks
    const bId = emp.branchId || emp.branch_id || att.branchId || att.branch_id;
    const dId = emp.departmentId || emp.department_id || att.departmentId || att.department_id;
    const desId = emp.designationId || emp.designation_id || att.designationId || att.designation_id;
    const stId = emp.staffTypeId || emp.employeeTypeId || emp.employee_type_id || att.employeeTypeId || att.employee_type_id;

    const branchName = branches.find(b => String(b.id) === String(bId))?.name || emp.branch || "N/A";
    const departmentName = departments.find(d => String(d.id) === String(dId))?.name || emp.department || att.department || "N/A";
    const designationName = designations.find(d => String(d.id) === String(desId))?.name || emp.designation || emp.position || "N/A";
    const staffTypeName = staffTypes.find(st => String(st.id) === String(stId))?.name || emp.employeeType || "N/A";

    // --- Early In ---
    // If the employee clocked in before their shift's start time, record how
    // many minutes early they were (shown the same way as Late / Early Out —
    // "Xh Ym"). Shift start time field name can vary by API — check
    // start_time / startTime / shift_start / start, in that order.
    const shift = shifts.find(s => String(s.id) === String(att.shift_id)) || {};
    const shiftStartRaw = shift.start_time || shift.startTime || shift.shift_start || shift.start || null;

    let earlyInMinutes = 0;

    const clockInTimePart = att.clock_in ? (att.clock_in.split(' ')[1] || att.clock_in) : null;
    const clockInMins = timeStrToMinutes(clockInTimePart);
    const shiftStartMins = timeStrToMinutes(shiftStartRaw);

    if (clockInMins != null && shiftStartMins != null && clockInMins < shiftStartMins) {
      earlyInMinutes = shiftStartMins - clockInMins;
    }

    return {
      ...att,
      branchId: bId,
      departmentId: dId,
      designationId: desId,
      employeeTypeId: stId,
      salary_type: emp.salary_type || att.salary_type || "N/A",
      holidayTypeId: holiday.holiday_type_id,
      holidayTypeName: holiday.holiday_type_name,
      staffTypeName,
      branchName,
      designationName,
      departmentName,
      earlyInMinutes,
    };
  });

  const filteredData = enrichedAttendance.filter(record => {
    let match = true;
    if (fromDate && record.date < fromDate) match = false;
    if (toDate && record.date > toDate) match = false;
    if (departmentId !== "all" && String(record.departmentId || "") !== String(departmentId)) match = false;
    if (branchId !== "all" && String(record.branchId || "") !== String(branchId)) match = false;
    if (designationId !== "all" && String(record.designationId || "") !== String(designationId)) match = false;
    if (shiftId !== "all" && String(record.shift_id || "") !== String(shiftId)) match = false;
    if (salaryType !== "all" && String(record.salary_type || "") !== String(salaryType)) match = false;
    if (holidayTypeId !== "all" && String(record.holidayTypeId || "") !== String(holidayTypeId)) match = false;
    if (status !== "all" && String(record.status || "") !== String(status)) match = false;

    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      if (!record.name?.toLowerCase().includes(q) && !record.emp_id?.toLowerCase().includes(q)) {
        match = false;
      }
    }
    return match;
  });

  const { sortedData, sortConfig, handleSort } = useTableSort(filteredData, "name", "asc", {
    empId: record => record.emp_id || "—",
    name: record => record.name,
    department: record => record.departmentName,
    date: record => record.date,
    salaryType: record => record.salary_type,
    designation: record => record.designationName,
    shift: record => record.shift_name,
    checkIn: record => record.clock_in,
    breakIn: record => record.break_in,
    breakOut: record => record.break_out,
    checkOut: record => record.clock_out,
    breakDuration: record => breakMinutes(record),
    workHours: record => record.work_hours,
    otHours: record => record.overtime_hours,
    late: record => Number(record.late_minutes) || 0,
    earlyIn: record => Number(record.earlyInMinutes) || 0,
    // Uses the same field the table/cards display (early_leave_minutes)
    early: record => Number(record.early_leave_minutes) || 0,
    // Uses the same value the table/cards display
    holidayType: record => record.holidayTypeName,
    note: record => record.note,
    status: record => record.status,
  });

  const totals = useMemo(() => {
    let presentCount = 0;
    let totalMinutes = 0;
    let otMinutes = 0;
    let lateMinutes = 0;
    let earlyOutMinutes = 0;

    filteredData.forEach(record => {
      if (record.status === 'Present') presentCount++;

      // Sum Work Hours
      if (record.work_hours && record.work_hours !== "00:00:00") {
        const [h, m, s] = record.work_hours.split(':').map(Number);
        totalMinutes += (h * 60) + m;
      }

      // Sum OT Hours
      if (record.overtime_hours && record.overtime_hours !== "00:00:00") {
        const [h, m, s] = record.overtime_hours.split(':').map(Number);
        otMinutes += (h * 60) + m;
      }

      // Sum Late/Early Out
      lateMinutes += Number(record.late_minutes || 0);
      earlyOutMinutes += Number(record.early_leave_minutes || 0);
    });

    const formatMins = (mins) => {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    };

    return {
      present: presentCount,
      workHours: formatMins(totalMinutes),
      otHours: formatMins(otMinutes),
      lateHours: formatMins(lateMinutes),
      earlyOutHours: formatMins(earlyOutMinutes),
      totalRecords: filteredData.length
    };
  }, [filteredData]);

  const appliedFilters = [];
  if (fromDate || toDate) appliedFilters.push({ label: 'Date', value: `${fromDate || 'Start'} to ${toDate || 'End'}` });
  if (departmentId !== 'all') appliedFilters.push({ label: 'Department', value: departments.find(d => String(d.id) === String(departmentId))?.name });
  if (branchId !== 'all') appliedFilters.push({ label: 'Branch', value: branches.find(b => String(b.id) === String(branchId))?.name });
  if (designationId !== 'all') appliedFilters.push({ label: 'Designation', value: designations.find(d => String(d.id) === String(designationId))?.name });
  if (shiftId !== 'all') appliedFilters.push({ label: 'Shift', value: shifts.find(s => String(s.id) === String(shiftId))?.name || shifts.find(s => String(s.id) === String(shiftId))?.shift_name });
  if (salaryType !== 'all') appliedFilters.push({ label: 'Salary Type', value: salaryType });
  if (staffTypeId !== 'all') appliedFilters.push({ label: 'Staff Type', value: staffTypes.find(s => String(s.id) === String(staffTypeId))?.name });
  if (holidayTypeId !== 'all') appliedFilters.push({ label: 'Holiday Type', value: holidayTypes.find(h => String(h.id) === String(holidayTypeId))?.name });
  if (status !== 'all') appliedFilters.push({ label: 'Status', value: status });

  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedData = sortedData.slice(startIndex, startIndex + itemsPerPage);

  // Sort options for the mobile sort bar (table headers are hidden on phones)
  const sortOptions = availableColumns.filter(c => c.key !== "index" && visibleColumnKeys.includes(c.key));

  const handleExportExcel = () => {
    if (filteredData.length === 0) {
      alert("No data to export!");
      return;
    }

    const companyName = companySettings.name?.toUpperCase() || "COMPANY NAME";
    const activeFiltersStr = appliedFilters.map(f => `${f.label}: ${f.value}`).join(' | ');

    const headerInfo = [
      [{ v: companyName, s: { font: { bold: true, sz: 14 }, alignment: { horizontal: "center" } } }],
      [{ v: "ATTENDANCE REPORT", s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" } } }],
      [{ v: `Filters: ${activeFiltersStr || 'None'}`, s: { font: { italic: true }, alignment: { horizontal: "center" } } }],
      [],
    ];

    const excelRows = filteredData.map((record, idx) => {
      const row = {};
      if (visibleColumnKeys.includes("index")) row["#"] = idx + 1;
      if (visibleColumnKeys.includes("empId")) row["Emp ID"] = record.emp_id || "—";
      if (visibleColumnKeys.includes("name")) row["Name"] = record.name || "-";
      if (visibleColumnKeys.includes("department")) row["Department"] = record.departmentName || "-";
      if (visibleColumnKeys.includes("date")) row["Date"] = record.date ? record.date.split('T')[0] : "-";
      if (visibleColumnKeys.includes("salaryType")) row["Salary Type"] = record.salary_type || "-";
      if (visibleColumnKeys.includes("designation")) row["Designation"] = record.designationName || "-";
      if (visibleColumnKeys.includes("shift")) row["Shift"] = record.shift_name || "Regular";
      if (visibleColumnKeys.includes("checkIn")) row["Check In"] = record.clock_in ? record.clock_in.split(' ')[1] || record.clock_in : "-";
      if (visibleColumnKeys.includes("breakIn")) row["Break In"] = record.break_in || "-";
      if (visibleColumnKeys.includes("breakOut")) row["Break Out"] = record.break_out || "-";
      if (visibleColumnKeys.includes("checkOut")) row["Check Out"] = record.clock_out ? record.clock_out.split(' ')[1] || record.clock_out : "-";
      if (visibleColumnKeys.includes("breakDuration")) row["Break Duration"] = formatBreakDuration(record);
      if (visibleColumnKeys.includes("workHours")) row["Work Hours"] = record.work_hours || "00:00:00";
      if (visibleColumnKeys.includes("otHours")) row["OT Hours"] = record.overtime_hours || "00:00:00";
      if (visibleColumnKeys.includes("late")) row["Late (Min)"] = record.late_minutes || 0;
      if (visibleColumnKeys.includes("earlyIn")) row["Early In"] = record.earlyInMinutes || 0;
      if (visibleColumnKeys.includes("early")) row["Early Out (Min)"] = record.early_leave_minutes || 0;
      if (visibleColumnKeys.includes("holidayType")) row["Holiday Type"] = record.holidayTypeName || "-";
      if (visibleColumnKeys.includes("note")) row["Note"] = record.note || "-";
      if (visibleColumnKeys.includes("status")) row["Status"] = record.status || "-";
      return row;
    });

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet(headerInfo);

    const activeCols = allColumns.filter(c => visibleColumnKeys.includes(c.key));
    const lastColIndex = activeCols.length - 1;
    worksheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: lastColIndex } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: lastColIndex } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: lastColIndex } },
    ];

    XLSX.utils.sheet_add_json(worksheet, excelRows, { origin: "A6", skipHeader: false });

    worksheet["!cols"] = activeCols.map(c => ({ wch: c.wch }));

    for (let C = 0; C <= lastColIndex; C++) {
      const headerCell = XLSX.utils.encode_cell({ r: 5, c: C });
      if (worksheet[headerCell]) {
        worksheet[headerCell].s = {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "334155" } },
          alignment: { horizontal: "center" },
          border: { top: { style: "thin" }, bottom: { style: "thin" } }
        };
      }
    }

    XLSX.utils.book_append_sheet(workbook, worksheet, "Attendance Report");
    XLSX.writeFile(workbook, `Attendance_Report_${new Date().getTime()}.xlsx`);
  };

  const mapToOptions = (data) => [
    { value: "all", label: "All" },
    ...data.map(item => ({ value: String(item.id), label: item.name || item.shift_name || item.holiday_type_name }))
  ];

  // Filter field styling (same look as the Monthly Salary sheet filters)
  const fieldWrap = "flex flex-col min-w-0 w-full lg:w-auto";
  const labelCls = "text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 ml-0.5";
  const inputCls = "w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 transition-all duration-200 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500";

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      {/* Toolbar (sticky from md up) */}
      <div className="md:sticky md:top-0 z-30 bg-white border-b border-slate-200 shadow-sm no-print">
        <div className="w-full px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Button onClick={() => navigate(-1)} variant="ghost" size="icon" className="h-9 w-9 shrink-0 border rounded-md">
              <ArrowLeft size={18} className="text-slate-600" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black tracking-tight text-slate-900 uppercase truncate">Attendance Report</h1>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">Filter & Export Attendance</p>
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
              {appliedFilters.length > 0 && (
                <span className="text-[10px] font-bold bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded-full">{appliedFilters.length}</span>
              )}
            </Button>
            <ColumnSelector columns={availableColumns} visibleKeys={visibleColumnKeys} onChange={(keys) => setVisibleColumnKeys(multiplePunches ? keys : [...keys, ...selectedColumnKeys.filter(key => breakKeys.includes(key))])} />
            <Button onClick={handleExportExcel} variant="outline" className="h-9 px-3 sm:px-4 text-emerald-600 border-emerald-600 hover:bg-emerald-50 text-[12px] font-bold gap-2" aria-label="Export Excel">
              <FileSpreadsheet size={16} /> <span className="hidden sm:inline">EXPORT EXCEL</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div
        className={`no-print report-filter-bar ${showFilters ? "grid" : "hidden"} lg:flex lg:flex-wrap lg:items-end lg:gap-2.5 grid-cols-1 sm:grid-cols-2 gap-2.5 w-full px-3 sm:px-6 py-2.5 bg-white border-b border-slate-200`}
      >
        <div className={`${fieldWrap} lg:w-[200px]`}>
          <label className={labelCls}>Search Employee</label>
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              className={`${inputCls} pl-9`}
              placeholder="Name or ID"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
        <div className={`${fieldWrap} lg:w-[150px]`}>
          <label className={labelCls}>From Date</label>
          <input type="date" className={inputCls} value={fromDate} onChange={e => setFromDate(e.target.value)} />
        </div>
        <div className={`${fieldWrap} lg:w-[150px]`}>
          <label className={labelCls}>To Date</label>
          <input type="date" className={inputCls} value={toDate} onChange={e => setToDate(e.target.value)} />
        </div>
        <div className={`${fieldWrap} lg:w-[160px]`}>
          <label className={labelCls}>Salary Type</label>
          <Combobox
            options={[{ value: "all", label: "All" }, ...salaryTypes]}
            value={salaryType}
            onChange={setSalaryType}
            placeholder="All Salary Types"
          />
        </div>
        <div className={`${fieldWrap} lg:w-[170px]`}>
          <label className={labelCls}>Department</label>
          <Combobox
            options={mapToOptions(departments)}
            value={departmentId}
            onChange={setDepartmentId}
            placeholder="All Departments"
          />
        </div>
        <div className={`${fieldWrap} lg:w-[160px]`}>
          <label className={labelCls}>Branch</label>
          <Combobox
            options={mapToOptions(branches)}
            value={branchId}
            onChange={setBranchId}
            placeholder="All Branches"
          />
        </div>
        <div className={`${fieldWrap} lg:w-[170px]`}>
          <label className={labelCls}>Designation</label>
          <Combobox
            options={mapToOptions(designations)}
            value={designationId}
            onChange={setDesignationId}
            placeholder="All Designations"
          />
        </div>
        <div className={`${fieldWrap} lg:w-[160px]`}>
          <label className={labelCls}>Shift Type</label>
          <Combobox
            options={mapToOptions(shifts.map(s => ({ ...s, name: s.shift_name || s.name })))}
            value={shiftId}
            onChange={setShiftId}
            placeholder="All Shifts"
          />
        </div>
        <div className={`${fieldWrap} lg:w-[170px]`}>
          <label className={labelCls}>Holiday Type</label>
          <Combobox
            options={mapToOptions(holidayTypes)}
            value={holidayTypeId}
            onChange={setHolidayTypeId}
            placeholder="All Holiday Types"
          />
        </div>
        <div className={`${fieldWrap} lg:w-[150px]`}>
          <label className={labelCls}>Status</label>
          <Combobox
            options={[
              { value: "all", label: "All Statuses" },
              { value: "Present", label: "Present" },
              { value: "Absent", label: "Absent" },
              { value: "Late", label: "Late" },
              { value: "Half Day", label: "Half Day" }
            ]}
            value={status}
            onChange={setStatus}
            placeholder="All Statuses"
          />
        </div>
      </div>

      <div className="p-3 sm:p-4 md:p-8 max-w-[1600px] mx-auto space-y-4 sm:space-y-6">
        {/* Summary Dashboard: 2 columns on phones, last card spans full width */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          <Card className="bg-emerald-50 border-emerald-100 shadow-none">
            <CardContent className="p-3 sm:p-4 flex items-center gap-3 sm:gap-4">
              <div className="p-2 bg-emerald-100 text-emerald-600 rounded-lg shrink-0"><UserCheck size={20} /></div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider truncate">Total Present</p>
                <h4 className="text-lg sm:text-xl font-black text-emerald-900">{totals.present} <span className="text-[10px] font-medium text-emerald-500">Days</span></h4>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-blue-50 border-blue-100 shadow-none">
            <CardContent className="p-3 sm:p-4 flex items-center gap-3 sm:gap-4">
              <div className="p-2 bg-blue-100 text-blue-600 rounded-lg shrink-0"><Clock size={20} /></div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider truncate">Work Hours</p>
                <h4 className="text-lg sm:text-xl font-black text-blue-900">{totals.workHours} <span className="text-[10px] font-medium text-blue-500">Hrs</span></h4>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-purple-50 border-purple-100 shadow-none">
            <CardContent className="p-3 sm:p-4 flex items-center gap-3 sm:gap-4">
              <div className="p-2 bg-purple-100 text-purple-600 rounded-lg shrink-0"><Clock size={20} /></div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-purple-600 uppercase tracking-wider truncate">Total OT</p>
                <h4 className="text-lg sm:text-xl font-black text-purple-900">{totals.otHours} <span className="text-[10px] font-medium text-purple-500">Hrs</span></h4>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-orange-50 border-orange-100 shadow-none">
            <CardContent className="p-3 sm:p-4 flex items-center gap-3 sm:gap-4">
              <div className="p-2 bg-orange-100 text-orange-600 rounded-lg shrink-0"><AlertCircle size={20} /></div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-orange-600 uppercase tracking-wider truncate">Total Late</p>
                <h4 className="text-lg sm:text-xl font-black text-orange-900">{totals.lateHours} <span className="text-[10px] font-medium text-orange-500">Hrs</span></h4>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-amber-50 border-amber-100 shadow-none col-span-2 lg:col-span-1">
            <CardContent className="p-3 sm:p-4 flex items-center gap-3 sm:gap-4">
              <div className="p-2 bg-amber-100 text-amber-600 rounded-lg shrink-0"><AlertCircle size={20} /></div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-amber-600 uppercase tracking-wider truncate">Early Out</p>
                <h4 className="text-lg sm:text-xl font-black text-amber-900">{totals.earlyOutHours} <span className="text-[10px] font-medium text-amber-500">Hrs</span></h4>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardContent className="p-0">
            {appliedFilters.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 p-3 sm:p-4 bg-slate-50 border-b">
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wider mr-2">Active Filters:</span>
                {appliedFilters.map((f, i) => (
                  <span key={i} className="text-[11px] bg-white border border-slate-200 text-slate-700 px-2.5 py-1 rounded-full shadow-sm font-medium max-w-full break-words">
                    <span className="text-slate-400 mr-1">{f.label}:</span>{f.value}
                  </span>
                ))}
              </div>
            )}

            {/* ===== MOBILE: card view (shown only below md) ===== */}
            <div className="lg:hidden flex flex-col gap-4 p-3 sm:p-4">
              {/* Sort bar (table headers are hidden on phones) */}
              <div className="flex items-center gap-2">
                <select
                  className="flex-1 min-w-0 h-9 px-2 bg-white border border-slate-200 rounded-md text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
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

              {loading ? (
                <p className="text-center py-4 text-slate-500">Loading...</p>
              ) : paginatedData.length > 0 ? (
                paginatedData.map((record, index) => (
                  <div key={record.id} className="border rounded-md p-4 space-y-3 bg-white shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        {visibleColumnKeys.includes("name") && (
                          <p className="text-sm font-bold text-slate-900 break-words">{record.name}</p>
                        )}
                        {visibleColumnKeys.includes("empId") && (
                          <p className="text-[10px] font-mono text-slate-500">ID: {record.emp_id || "—"}</p>
                        )}
                        {visibleColumnKeys.includes("date") && (
                          <p className="text-[10px] font-mono text-slate-400">{record.date ? record.date.split('T')[0] : "-"}</p>
                        )}
                      </div>
                      <div className="shrink-0">
                        {visibleColumnKeys.includes("status") && (
                          <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${record.status === 'Present' ? 'bg-emerald-100 text-emerald-700' : record.status === 'Leave' ? 'bg-blue-100 text-blue-700' : 'bg-rose-100 text-rose-700'}`}>
                            {record.status}
                          </span>
                        )}
                        {visibleColumnKeys.includes("index") && (
                          <span className="block text-[10px] font-medium text-slate-400 text-right mt-1">#{startIndex + index + 1}</span>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {visibleColumnKeys.includes("department") && (
                        <div className="min-w-0">
                          <p className="text-xs text-muted-foreground">Department</p>
                          <p className="font-medium text-sm break-words">{record.departmentName}</p>
                        </div>
                      )}
                      {visibleColumnKeys.includes("salaryType") && (
                        <div>
                          <p className="text-xs text-muted-foreground">Salary Type</p>
                          <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full text-xs font-medium">{record.salary_type}</span>
                        </div>
                      )}
                      {visibleColumnKeys.includes("shift") && (
                        <div className="min-w-0">
                          <p className="text-xs text-muted-foreground">Shift</p>
                          <p className="font-medium text-sm break-words">{record.shift_name || "-"}</p>
                        </div>
                      )}
                      {visibleColumnKeys.includes("designation") && (
                        <div className="min-w-0">
                          <p className="text-xs text-muted-foreground">Designation</p>
                          <p className="font-medium text-sm break-words">{record.designationName || "-"}</p>
                        </div>
                      )}
                      {visibleColumnKeys.includes("checkIn") && (
                        <div>
                          <p className="text-xs text-muted-foreground">Check In</p>
                          <p className="font-medium text-sm font-mono text-emerald-600">{record.clock_in ? record.clock_in.split(' ')[1] || record.clock_in : "-"}</p>
                        </div>
                      )}
                      {visibleColumnKeys.includes("breakIn") && <div><p className="text-xs text-muted-foreground">Break In</p><p className="font-medium text-sm font-mono">{record.break_in || "-"}</p></div>}
                      {visibleColumnKeys.includes("breakOut") && <div><p className="text-xs text-muted-foreground">Break Out</p><p className="font-medium text-sm font-mono">{record.break_out || "-"}</p></div>}
                      {visibleColumnKeys.includes("checkOut") && (
                        <div>
                          <p className="text-xs text-muted-foreground">Check Out</p>
                          <p className="font-medium text-sm font-mono text-amber-600">{record.clock_out ? record.clock_out.split(' ')[1] || record.clock_out : "-"}</p>
                        </div>
                      )}
                      {visibleColumnKeys.includes("breakDuration") && <div><p className="text-xs text-muted-foreground">Break Duration</p><p className="font-medium text-sm font-mono">{formatBreakDuration(record)}</p></div>}
                      {visibleColumnKeys.includes("workHours") && (
                        <div>
                          <p className="text-xs text-muted-foreground">Work Hours</p>
                          <p className="font-bold text-sm font-mono">{record.work_hours || "00:00:00"}</p>
                        </div>
                      )}
                      {visibleColumnKeys.includes("otHours") && (
                        <div>
                          <p className="text-xs text-muted-foreground">OT Hours</p>
                          <p className="font-bold text-sm font-mono text-purple-600">{record.overtime_hours || "00:00:00"}</p>
                        </div>
                      )}
                      {visibleColumnKeys.includes("late") && (
                        <div>
                          <p className="text-xs text-muted-foreground">Late</p>
                          <p className="font-bold text-sm font-mono text-orange-600">{record.late_minutes ? `${Math.floor(record.late_minutes / 60)}h ${record.late_minutes % 60}m` : "-"}</p>
                        </div>
                      )}
                      {visibleColumnKeys.includes("earlyIn") && (
                        <div>
                          <p className="text-xs text-muted-foreground">Early In</p>
                          <p className="font-bold text-sm font-mono text-cyan-600">{record.earlyInMinutes > 0 ? `${Math.floor(record.earlyInMinutes / 60)}h ${record.earlyInMinutes % 60}m` : "-"}</p>
                        </div>
                      )}
                      {visibleColumnKeys.includes("early") && (
                        <div>
                          <p className="text-xs text-muted-foreground">Early Out</p>
                          <p className="font-bold text-sm font-mono text-amber-600">{record.early_leave_minutes ? `${Math.floor(record.early_leave_minutes / 60)}h ${record.early_leave_minutes % 60}m` : "-"}</p>
                        </div>
                      )}
                      {visibleColumnKeys.includes("holidayType") && (
                        <div className="min-w-0">
                          <p className="text-xs text-muted-foreground">Holiday Type</p>
                          <p className="font-medium text-sm break-words">{record.holidayTypeName || "-"}</p>
                        </div>
                      )}
                      {visibleColumnKeys.includes("note") && record.note && (
                        <div className="col-span-2">
                          <p className="text-xs text-muted-foreground">Note</p>
                          <p className="text-xs text-slate-500 italic break-words">{record.note}</p>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-center py-8 text-slate-500">No attendance records found matching filters</p>
              )}
            </div>

            {/* ===== TABLET / DESKTOP: full table with horizontal scroll (hidden below md) ===== */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-sm text-left whitespace-nowrap">
                <thead className="text-xs text-slate-700 uppercase bg-slate-50 border-b">
                  <tr>
                    {visibleColumnKeys.includes("index") && <th className="px-4 py-3 w-10">#</th>}
                    {visibleColumnKeys.includes("empId") && <SortableTh sortKey="empId" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3">Emp ID</SortableTh>}
                    {visibleColumnKeys.includes("name") && <SortableTh sortKey="name" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3">Name</SortableTh>}
                    {visibleColumnKeys.includes("department") && <SortableTh sortKey="department" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3">Department</SortableTh>}
                    {visibleColumnKeys.includes("date") && <SortableTh sortKey="date" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3">Date</SortableTh>}
                    {visibleColumnKeys.includes("salaryType") && <SortableTh sortKey="salaryType" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3">Salary Type</SortableTh>}
                    {visibleColumnKeys.includes("designation") && <SortableTh sortKey="designation" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3">Designation</SortableTh>}
                    {visibleColumnKeys.includes("shift") && <SortableTh sortKey="shift" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3">Shift</SortableTh>}
                    {visibleColumnKeys.includes("checkIn") && <SortableTh sortKey="checkIn" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3">Check In</SortableTh>}
                    {visibleColumnKeys.includes("breakIn") && <SortableTh sortKey="breakIn" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3">Break In</SortableTh>}
                    {visibleColumnKeys.includes("breakOut") && <SortableTh sortKey="breakOut" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3">Break Out</SortableTh>}
                    {visibleColumnKeys.includes("checkOut") && <SortableTh sortKey="checkOut" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3">Check Out</SortableTh>}
                    {visibleColumnKeys.includes("breakDuration") && <SortableTh sortKey="breakDuration" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3">Break Duration</SortableTh>}
                    {visibleColumnKeys.includes("workHours") && <SortableTh sortKey="workHours" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3">Work Hrs</SortableTh>}
                    {visibleColumnKeys.includes("otHours") && <SortableTh sortKey="otHours" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3">OT Hrs</SortableTh>}
                    {visibleColumnKeys.includes("late") && <SortableTh sortKey="late" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3 text-orange-600">Late</SortableTh>}
                    {visibleColumnKeys.includes("earlyIn") && <SortableTh sortKey="earlyIn" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3 text-cyan-600">Early In</SortableTh>}
                    {visibleColumnKeys.includes("early") && <SortableTh sortKey="early" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3 font-bold text-amber-600">Early Out</SortableTh>}
                    {visibleColumnKeys.includes("holidayType") && <SortableTh sortKey="holidayType" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3">Holiday Type</SortableTh>}
                    {visibleColumnKeys.includes("note") && <SortableTh sortKey="note" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3">Note</SortableTh>}
                    {visibleColumnKeys.includes("status") && <SortableTh sortKey="status" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="px-4 py-3">Status</SortableTh>}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={visibleColumnKeys.length} className="text-center py-4">Loading...</td></tr>
                  ) : paginatedData.length > 0 ? (
                    paginatedData.map((record, index) => (
                      <tr key={record.id} className="border-b hover:bg-slate-50">
                        {visibleColumnKeys.includes("index") && (
                          <td className="px-4 py-3 text-slate-400 font-mono text-xs">
                            {startIndex + index + 1}
                          </td>
                        )}
                        {visibleColumnKeys.includes("empId") && (
                          <td className="px-4 py-3 font-medium text-slate-900">{record.emp_id || "—"}</td>
                        )}
                        {visibleColumnKeys.includes("name") && (
                          <td className="px-4 py-3">{record.name}</td>
                        )}
                        {visibleColumnKeys.includes("department") && (
                          <td className="px-4 py-3">{record.departmentName}</td>
                        )}
                        {visibleColumnKeys.includes("date") && (
                          <td className="px-4 py-3 whitespace-nowrap">{record.date ? record.date.split('T')[0] : "-"}</td>
                        )}
                        {visibleColumnKeys.includes("salaryType") && (
                          <td className="px-4 py-3 text-xs">
                            <div className="flex flex-col gap-1">
                              <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full w-fit">{record.salary_type}</span>
                            </div>
                          </td>
                        )}
                        {visibleColumnKeys.includes("designation") && (
                          <td className="px-4 py-3">{record.designationName || "-"}</td>
                        )}
                        {visibleColumnKeys.includes("shift") && (
                          <td className="px-4 py-3">{record.shift_name || "-"}</td>
                        )}
                        {visibleColumnKeys.includes("checkIn") && (
                          <td className="px-4 py-3 text-emerald-600 font-mono">
                            {record.clock_in ? record.clock_in.split(' ')[1] || record.clock_in : "-"}
                          </td>
                        )}
                        {visibleColumnKeys.includes("breakIn") && <td className="px-4 py-3 font-mono">{record.break_in || "-"}</td>}
                        {visibleColumnKeys.includes("breakOut") && <td className="px-4 py-3 font-mono">{record.break_out || "-"}</td>}
                        {visibleColumnKeys.includes("checkOut") && (
                          <td className="px-4 py-3 text-amber-600 font-mono">
                            {record.clock_out ? record.clock_out.split(' ')[1] || record.clock_out : "-"}
                          </td>
                        )}
                        {visibleColumnKeys.includes("breakDuration") && <td className="px-4 py-3 font-mono">{formatBreakDuration(record)}</td>}
                        {visibleColumnKeys.includes("workHours") && (
                          <td className="px-4 py-3 font-mono text-[11px] font-bold">{record.work_hours || "00:00:00"}</td>
                        )}
                        {visibleColumnKeys.includes("otHours") && (
                          <td className="px-4 py-3 font-mono text-[11px] font-bold text-purple-600">{record.overtime_hours || "00:00:00"}</td>
                        )}
                        {visibleColumnKeys.includes("late") && (
                          <td className="px-4 py-3 font-mono text-[11px] font-bold text-orange-600">{record.late_minutes ? `${Math.floor(record.late_minutes / 60)}h ${record.late_minutes % 60}m` : "-"}</td>
                        )}
                        {visibleColumnKeys.includes("earlyIn") && (
                          <td className="px-4 py-3 font-mono text-[11px] font-bold text-cyan-600">
                            {record.earlyInMinutes > 0 ? `${Math.floor(record.earlyInMinutes / 60)}h ${record.earlyInMinutes % 60}m` : "-"}
                          </td>
                        )}
                        {visibleColumnKeys.includes("early") && (
                          <td className="px-4 py-3 font-mono text-[11px] font-bold text-amber-600">{record.early_leave_minutes ? `${Math.floor(record.early_leave_minutes / 60)}h ${record.early_leave_minutes % 60}m` : "-"}</td>
                        )}
                        {visibleColumnKeys.includes("holidayType") && (
                          <td className="px-4 py-3">{record.holidayTypeName || "-"}</td>
                        )}
                        {visibleColumnKeys.includes("note") && (
                          <td className="px-4 py-3">
                            <span className="text-[10px] text-slate-500 italic block max-w-[100px] truncate" title={record.note}>
                              {record.note || "-"}
                            </span>
                          </td>
                        )}
                        {visibleColumnKeys.includes("status") && (
                          <td className="px-4 py-3">
                            <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${record.status === 'Present' ? 'bg-emerald-100 text-emerald-700' : record.status === 'Leave' ? 'bg-blue-100 text-blue-700' : 'bg-rose-100 text-rose-700'}`}>
                              {record.status}
                            </span>
                          </td>
                        )}
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan={visibleColumnKeys.length} className="text-center py-8 text-slate-500">No attendance records found matching filters</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls: stacked on phones */}
            {!loading && filteredData.length > 0 && (
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between p-3 sm:p-4 border-t bg-white">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 font-medium">Rows per page:</span>
                  <select
                    value={itemsPerPage}
                    onChange={e => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                    className="text-xs border border-slate-200 rounded p-1 bg-slate-50 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 text-xs text-slate-500">
                  <span className="font-medium">
                    Showing {startIndex + 1} to {Math.min(startIndex + itemsPerPage, filteredData.length)} of {filteredData.length} records
                  </span>
                  <div className="flex items-center justify-between sm:justify-start gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="h-9 sm:h-8 px-3 sm:px-2 text-xs"
                    >
                      Prev
                    </Button>
                    <span className="px-2 font-medium text-slate-700">
                      {currentPage} / {totalPages || 1}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages || totalPages === 0}
                      className="h-9 sm:h-8 px-3 sm:px-2 text-xs"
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

export default AttendanceReport;
