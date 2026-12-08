import { useState, useEffect, useMemo } from "react";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Edit2, Search } from "lucide-react";
import {
  Card, CardContent, CardHeader, CardTitle
} from "components/ui/Card";
import { Button } from "components/ui/Button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "components/ui/Dialog";
import { Input } from "components/ui/Input";
import { Label } from "components/ui/Label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "components/ui/Select";
import {
  Tooltip, TooltipContent, TooltipProvider, TooltipTrigger
} from "components/ui/Tooltip";
import { format, isSunday, isSaturday, differenceInMinutes, parse, addDays, parseISO, isWithinInterval } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { formatCompanyDate } from "utils/dateFormat";
import { toast } from "react-toastify";
import { cn } from "lib/utils";
import axios from "api/axios";

const CALENDAR_BATCH_SIZE = 20;

export function AttendanceCalendar({
  employees,
  shifts,
  employeeSchedules = [],
  attendanceData,
  holidays = [],
  companySettings,
  onUpdateAttendance,
  isLoading,
  salaryPeriodStart,
  salaryPeriodEnd,
  salaryPeriodDisplay,
  onPeriodChange,
  canEdit = true,
  canCreate = true
}) {
  // Initialize with salary period start date if available
  const [currentDate, setCurrentDate] = useState(() => {
    if (salaryPeriodStart) {
      try {
        return parseISO(salaryPeriodStart);
      } catch (error) {
        return new Date();
      }
    }
    return new Date();
  });

  const [editingRecord, setEditingRecord] = useState(null);
  const [calendarPage, setCalendarPage] = useState(1);
  const [punches, setPunches] = useState([]);
  const [multiplePunches, setMultiplePunches] = useState(false);
  useEffect(() => {
    setMultiplePunches(false);
    if (!editingRecord) return;
    let active = true;
    axios.get("/company")
      .then(({ data }) => {
        if (active) setMultiplePunches(Number(data?.data?.allow_multiple_fingerprint_punches) === 1);
      })
      .catch(() => { if (active) toast.error("Unable to load fingerprint settings."); });
    return () => { active = false; };
  }, [editingRecord]);
  useEffect(() => {
    if (!editingRecord || !multiplePunches) { setPunches([]); return; }
    let active = true;
    setPunches([]);
    const attendanceId = /^\d+$/.test(String(editingRecord.id || "")) ? editingRecord.id : undefined;
    axios.get(`/attendance/fingerprint-punches/${editingRecord.employeeId}/${String(editingRecord.date).slice(0, 10)}`, { params: { attendanceId } })
      .then(({ data }) => {
        if (!active) return;
        const times = data.data || [];
        setPunches(times);
        setEditForm(prev => {
          const saved = data.savedBreaks?.source_type === "manual" ? data.savedBreaks : null;
          if (saved) return { ...prev, breakIn: saved.break_in || "", breakOut: saved.break_out || "" };
          if (!times.length) return prev;
          return { ...prev, checkIn: times[0], checkOut: editingRecord.is_auto_checkout ? prev.checkOut : times.length === 2 || times.length >= 4 ? times[times.length - 1] : "", breakIn: times.length >= 3 ? times[1] : "", breakOut: times.length >= 3 ? times[2] : "" };
        });
      })
      .catch(() => { if (active) toast.error("Unable to load fingerprint punches."); });
    return () => { active = false; };
  }, [editingRecord, multiplePunches]);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [editForm, setEditForm] = useState({
    checkIn: "",
    checkOut: "",
    status: "Present",
    overtime: "",
    lateMinutes: "",
    earlyLeaveMinutes: "",
    note: "",
    shift_id: ""
  });

  // Calculate salary period based on currentDate and company settings
  const calculateSalaryPeriodForDate = (date) => {
    if (!companySettings?.salary_start_day || !companySettings?.salary_end_day) {
      return null;
    }

    const salaryStartDay = parseInt(companySettings.salary_start_day);
    const salaryEndDay = parseInt(companySettings.salary_end_day);
    const month = date.getMonth() + 1; // 1-12
    const year = date.getFullYear();
    const currentDay = date.getDate();

    let pStart, pEnd;

    const getClampedDate = (y, m, d) => {
      const lastDay = new Date(y, m, 0).getDate();
      return new Date(y, m - 1, Math.min(d, lastDay));
    };

    if (salaryStartDay <= salaryEndDay) {
      // Period within same month
      pStart = getClampedDate(year, month, salaryStartDay);
      pEnd = getClampedDate(year, month, salaryEndDay);
    } else {
      // Period spans two months (e.g., 26 to 25)
      if (currentDay >= salaryStartDay) {
        // We're in the first part of the period (26th onward)
        pStart = getClampedDate(year, month, salaryStartDay);
        pEnd = getClampedDate(year, month + 1, salaryEndDay);
      } else {
        // We're in the second part of the period (1-25)
        pStart = getClampedDate(year, month - 1, salaryStartDay);
        pEnd = getClampedDate(year, month, salaryEndDay);
      }
    }

    return { start: pStart, end: pEnd };
  };

  // Use salary period if company settings available
  const usingSalaryPeriod = companySettings?.salary_start_day && companySettings?.salary_end_day;

  let periodStart, periodEnd, displayLabel;

  if (usingSalaryPeriod) {
    const periodData = calculateSalaryPeriodForDate(currentDate);
    if (periodData) {
      periodStart = periodData.start;
      periodEnd = periodData.end;
      displayLabel = `${format(periodStart, 'MMM dd')} - ${format(periodEnd, 'MMM dd, yyyy')}`;
    }
  }

  // Generate date ranges
  let days, monthName;

  if (usingSalaryPeriod && periodStart && periodEnd) {
    // Create array of all dates in salary period
    const dateArray = [];
    let currentIterDate = new Date(periodStart);
    while (currentIterDate <= periodEnd) {
      dateArray.push(new Date(currentIterDate));
      currentIterDate.setDate(currentIterDate.getDate() + 1);
    }
    days = dateArray;
    monthName = displayLabel;
  } else {
    // Fallback to calendar month view
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    days = Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1));
    monthName = formatInTimeZone(currentDate, "Asia/Colombo", "MMMM yyyy");
  }

  const visibleDateFrom = days.length > 0 ? format(days[0], "yyyy-MM-dd") : null;
  const visibleDateTo = days.length > 0 ? format(days[days.length - 1], "yyyy-MM-dd") : null;

  useEffect(() => {
    if (onPeriodChange && visibleDateFrom && visibleDateTo) {
      onPeriodChange({ dateFrom: visibleDateFrom, dateTo: visibleDateTo });
    }
  }, [visibleDateFrom, visibleDateTo, onPeriodChange]);

  const holidayDatesSet = new Set(
    holidays.map(h => format(new Date(h.date), "yyyy-MM-dd"))
  );

  const navigateMonth = (direction) => {
    setCurrentDate(prev => {
      const newDate = new Date(prev);
      // Navigate by adding/subtracting months
      newDate.setMonth(direction === 'prev' ? prev.getMonth() - 1 : prev.getMonth() + 1);
      return newDate;
    });
  };

  const isDateInSalaryPeriod = (dateToCheck) => {
    if (!periodStart || !periodEnd) return false;
    try {
      // Handle both Date objects and numeric dates
      let checkDate;
      if (dateToCheck instanceof Date) {
        checkDate = dateToCheck;
      } else {
        checkDate = new Date(dateToCheck);
      }
      return isWithinInterval(checkDate, { start: periodStart, end: periodEnd });
    } catch (error) {
      console.error('Error checking salary period:', error);
      return false;
    }
  };

  const attendanceByEmployeeDay = useMemo(() => {
    const lookup = new Map();
    for (const record of attendanceData) {
      if (!record.date) continue;
      let dateStr;
      if (typeof record.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(record.date)) {
        dateStr = record.date;
      } else {
        const date = new Date(record.date);
        if (Number.isNaN(date.getTime())) continue;
        dateStr = format(date, "yyyy-MM-dd");
      }
      const key = `${record.employeeId}|${dateStr}`;
      if (!lookup.has(key)) lookup.set(key, []);
      lookup.get(key).push(record);
    }
    return lookup;
  }, [attendanceData]);

  const getAttendancesForDay = (employeeId, dateObj) => {
    const dateStr = format(dateObj, "yyyy-MM-dd");
    return attendanceByEmployeeDay.get(`${employeeId}|${dateStr}`) || [];
  };

  const getAttendanceForDay = (employeeId, dateObj) => {
    const records = getAttendancesForDay(employeeId, dateObj);
    return records.length > 0 ? records[0] : null;
  };

  const formatTime = (timeStr) => {
    if (!timeStr || timeStr === "00:00:00") return "";
    return timeStr.substring(0, 5);
  };

  // --- Half-day leave helpers ---------------------------------------------
  const isHalfDayLeave = (record) => {
    return !!record?.is_leave &&
      (record.leave_day_type === 'half_morning' || record.leave_day_type === 'half_afternoon');
  };

  const getHalfDayLabel = (record) => {
    return record.leave_day_type === 'half_morning' ? 'Half Day (Morning)' : 'Half Day (Afternoon)';
  };
  // -------------------------------------------------------------------------


  const getStatusDisplay = (status) => {
    switch (status) {
      case 'Present': return 'P';
      case 'Absent': return 'A';
      case 'Late': return 'L';
      case 'Early Out': return 'E';
      case 'Both': return 'B';
      case 'Holiday': return 'H';
      case 'Weekend': return 'W';
      default: return '-';
    }
  };

  const getStatusClasses = (status) => {
    switch (status) {
      case 'Present': return 'bg-green-100 text-green-700 hover:bg-green-200 border-green-200';
      case 'Absent': return 'bg-red-100 text-red-700 hover:bg-red-200 border-red-200';
      case 'Late': return 'bg-orange-100 text-orange-700 hover:bg-orange-200 border-orange-200';
      case 'Early Out': return 'bg-purple-100 text-purple-700 hover:bg-purple-200 border-purple-200';
      case 'Both': return 'bg-amber-200 text-amber-900 hover:bg-amber-300 border-amber-400';
      case 'Holiday': return 'bg-blue-100 text-blue-700 cursor-not-allowed border-blue-200';
      case 'Weekend': return 'bg-gray-100 text-gray-400 border-gray-200';
      default: return 'hover:bg-gray-50 text-gray-300 border-transparent';
    }
  };

  const calculateAttendanceMetrics = (checkIn, checkOut, date) => {
    if (!checkIn && !checkOut) {
      return { lateMinutes: "", earlyLeaveMinutes: "", overtimeHours: "" };
    }

    const recordDate = new Date(date);
    const isHoliday = holidayDatesSet.has(date);
    const isSundayDay = isSunday(recordDate);

    const parsedCheckIn = checkIn
      ? parse(checkIn, "HH:mm", new Date(`${date}T00:00:00+05:30`))
      : null;
    let parsedCheckOut = checkOut
      ? parse(checkOut, "HH:mm", new Date(`${date}T00:00:00+05:30`))
      : null;

    if (parsedCheckIn && parsedCheckOut && parsedCheckOut < parsedCheckIn) {
      parsedCheckOut = addDays(parsedCheckOut, 1);
    }

    let totalMinutes = 0;
    if (parsedCheckIn && parsedCheckOut) {
      totalMinutes = differenceInMinutes(parsedCheckOut, parsedCheckIn);
    }
    const totalHours = Math.round((totalMinutes / 60) * 10) / 10;

    if (isHoliday || isSundayDay) {
      return {
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        overtimeHours: totalHours,
      };
    }

    if (!companySettings) {
      return { lateMinutes: "", earlyLeaveMinutes: "", overtimeHours: "" };
    }

    const isSaturdayDay = isSaturday(recordDate);
    const startTime = isSaturdayDay
      ? companySettings.saturday_start
      : companySettings.weekday_start;
    const endTime = isSaturdayDay
      ? companySettings.saturday_end
      : companySettings.weekday_end;

    if (!startTime || !endTime) {
      return { lateMinutes: "", earlyLeaveMinutes: "", overtimeHours: "" };
    }

    const parsedStart = parse(startTime, "HH:mm", new Date(`${date}T00:00:00+05:30`));
    const parsedEnd = parse(endTime, "HH:mm", new Date(`${date}T00:00:00+05:30`));

    const lateMinutes =
      parsedCheckIn && differenceInMinutes(parsedCheckIn, parsedStart) > 0
        ? differenceInMinutes(parsedCheckIn, parsedStart)
        : 0;

    const earlyLeaveMinutes =
      parsedCheckOut && differenceInMinutes(parsedEnd, parsedCheckOut) > 0
        ? differenceInMinutes(parsedEnd, parsedCheckOut)
        : 0;

    const standardShiftMinutes = differenceInMinutes(parsedEnd, parsedStart);
    const actualWorkMinutes =
      parsedCheckIn && parsedCheckOut
        ? differenceInMinutes(parsedCheckOut, parsedCheckIn)
        : 0;
    const overtimeMinutes =
      actualWorkMinutes > standardShiftMinutes
        ? actualWorkMinutes - standardShiftMinutes
        : 0;
    const overtimeHours = Math.round((overtimeMinutes / 60) * 10) / 10;

    return { lateMinutes, earlyLeaveMinutes, overtimeHours };
  };

  const handleCheckInChange = (value) => {
    setEditForm(prev => {
      const updated = { ...prev, checkIn: value };
      if (editingRecord) {
        const { lateMinutes } = calculateAttendanceMetrics(
          updated.checkIn,
          updated.checkOut,
          editingRecord.date
        );
        updated.lateMinutes = lateMinutes;
      }
      return updated;
    });
  };

  const handleCheckOutChange = (value) => {
    setEditForm(prev => {
      const updated = { ...prev, checkOut: value };
      if (editingRecord) {
        const { earlyLeaveMinutes, overtimeHours } = calculateAttendanceMetrics(
          updated.checkIn,
          updated.checkOut,
          editingRecord.date
        );
        updated.earlyLeaveMinutes = earlyLeaveMinutes;
        updated.overtime = overtimeHours;
      }
      return updated;
    });
  };

  const handleCellClick = (employeeId, dateObj, specificRecord = null) => {
    const dateStr = format(dateObj, "yyyy-MM-dd");

    const defaults = {
      employeeId,
      date: dateStr,
      checkIn: '',
      checkOut: '',
      status: 'Present',
      totalHours: '0',
      overtime: '',
      lateMinutes: '',
      earlyLeaveMinutes: '',
      note: '',
      shift_id: ''
    };

    let record;
    if (specificRecord) {
      record = { ...defaults, ...specificRecord };
    } else {
      const existing = getAttendancesForDay(employeeId, dateObj);
      record = existing.length > 0 ? existing[0] : defaults;
    }

    let formattedCheckIn = '';
    let formattedCheckOut = '';
    try {
      if (record.checkIn) {
        formattedCheckIn = record.checkIn.match(/^\d{2}:\d{2}$/)
          ? record.checkIn
          : formatInTimeZone(new Date(record.checkIn), 'Asia/Colombo', 'HH:mm');
      }
      if (record.checkOut) {
        formattedCheckOut = record.checkOut.match(/^\d{2}:\d{2}$/)
          ? record.checkOut
          : formatInTimeZone(new Date(record.checkOut), 'Asia/Colombo', 'HH:mm');
      }
    } catch (error) {
      console.error('Error formatting times for edit form:', error);
    }

    const isSyntheticLeaveId = typeof record.id === 'string' && record.id.startsWith('leave_');
    const isExistingRecord = !!(record.id && !isSyntheticLeaveId);

    if (isExistingRecord && !canEdit) {
      toast.warning("You do not have permission to edit attendance records");
      return;
    }
    if (!isExistingRecord && !canCreate) {
      toast.warning("You do not have permission to create attendance records");
      return;
    }

    setEditingRecord(record);
    setEditForm({
      checkIn: formattedCheckIn,
      checkOut: formattedCheckOut,
      breakIn: '',
      breakOut: '',
      status: record.status || 'Present',
      overtime: record.overtime || '',
      lateMinutes: record.lateMinutes || '',
      earlyLeaveMinutes: record.earlyLeaveMinutes || '',
      note: record.note || '',
      shift_id: record.shift_id ? String(record.shift_id) : ''
    });
  };

  const calculateTotalHours = (checkIn, checkOut) => {
    if (!checkIn || !checkOut) return "0";
    try {
      const totalMinutes = differenceInMinutes(
        parse(checkOut, "HH:mm", new Date()),
        parse(checkIn, "HH:mm", new Date())
      );
      const hours = Math.floor(totalMinutes / 60);
      const minutes = totalMinutes % 60;
      return `${hours}.${Math.round((minutes / 60) * 10)}`;
    } catch (error) {
      return "0";
    }
  };

  const handleSaveEdit = async () => {
    if (!editingRecord) return;

    if (editForm.status === "Present" && (!editForm.checkIn || (!editForm.checkOut && !multiplePunches))) {
      toast.error("For Present status, please provide check-in and check-out times");
      return;
    }

    const { lateMinutes, earlyLeaveMinutes, overtimeHours } = calculateAttendanceMetrics(
      editForm.checkIn,
      editForm.checkOut,
      editingRecord.date
    );

    // Rows synthesized from an approved leave (no real attendance row exists yet)
    // arrive from the backend with an id like "leave_<leaveId>_<date>" so the
    // calendar can render/tooltip them. That id is NOT a real attendance.id — if
    // we send it through, the update call does a PUT against an id that matches
    // no row in `attendance`, and the API returns 404. Treat such ids as "no id"
    // so the save flow creates a brand-new attendance record instead (the normal
    // POST path, which upserts on employee_id + date + shift_id on the backend).
    const isSyntheticLeaveId = typeof editingRecord.id === 'string' && editingRecord.id.startsWith('leave_');
    const realId = editingRecord.id && !isSyntheticLeaveId ? editingRecord.id : undefined;

    if (realId && !canEdit) {
      toast.error("You do not have permission to edit attendance records");
      return;
    }
    if (!realId && !canCreate) {
      toast.error("You do not have permission to create attendance records");
      return;
    }

    const updatedRecord = {
      id: realId,
      employee_id: editingRecord.employeeId,
      date: editingRecord.date,
      shift_id: editForm.shift_id || null,
      clock_in: editForm.checkIn ? editForm.checkIn : null, // Just HH:MM format, backend handles rest
      clock_out: editForm.checkOut ? editForm.checkOut : null, // Just HH:MM format, backend handles rest
      ...(multiplePunches ? { break_in: editForm.breakIn || null, break_out: editForm.breakOut || null } : {}),
      is_absent: editForm.status === "Absent",
      work_hours: calculateTotalHours(editForm.checkIn, editForm.checkOut),
      overtime_hours:
        editForm.overtime !== "" ? parseFloat(editForm.overtime) : overtimeHours,
      late_minutes:
        editForm.lateMinutes !== ""
          ? parseInt(editForm.lateMinutes)
          : lateMinutes,
      early_leave_minutes:
        editForm.earlyLeaveMinutes !== ""
          ? parseInt(editForm.earlyLeaveMinutes)
          : earlyLeaveMinutes,
      note: editForm.note || null,
    };

    try {
      await onUpdateAttendance(updatedRecord);
      toast.success("Attendance updated");
      setEditingRecord(null);
    } catch (error) {
      console.error('Error saving attendance record:', error);
      toast.error(error.message || "Failed to save attendance");
    }
  };

  const getAvailableShiftsForEmployeeDate = (employeeId, date) => {
    if (!employeeId || !date) return shifts;

    const selectedDate = new Date(date);
    const assignedShifts = employeeSchedules.filter(s => {
      if (String(s.employee_id) !== String(employeeId)) return false;
      const startDate = new Date(s.start_date);
      const endDate = s.end_date ? new Date(s.end_date) : null;

      const d = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
      const sD = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
      const eD = endDate ? new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate()) : null;

      return d >= sD && (!eD || d <= eD);
    });

    if (assignedShifts.length === 0) {
      // Return a single default shift using company start/end time
      if (!companySettings) return [];
      // Determine if it's Saturday or weekday
      const dayOfWeek = selectedDate.getDay();
      let start = companySettings.weekday_start;
      let end = companySettings.weekday_end;
      let name = "Default";
      if (dayOfWeek === 6 && companySettings.saturday_start && companySettings.saturday_end) {
        start = companySettings.saturday_start;
        end = companySettings.saturday_end;
        name = "Default (Saturday)";
      }
      return [{
        id: "default",
        name,
        start_time: start,
        end_time: end
      }];
    }

    return shifts.filter(s => assignedShifts.some(as => as.shift_id === s.id));
  };

  const getAvailableShifts = () => {
    if (!editingRecord) return shifts;
    return getAvailableShiftsForEmployeeDate(editingRecord.employeeId, editingRecord.date);
  };

  const visibleEmployees = employees.filter((employee) => {
    if (employee.status === "active") return true;

    return days.some((day) => getAttendanceForDay(employee.id, day) !== null);
  });

  // Unique, sorted department list for the filter dropdown
  const departmentOptions = Array.from(
    new Set(
      visibleEmployees
        .map((employee) => String(employee.department || "").trim())
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b));

  const todayStr = format(new Date(), "yyyy-MM-dd");

  const normalizedEmployeeSearch = employeeSearch.trim().toLowerCase();
  const filteredEmployees = visibleEmployees.filter((employee) => {
    // Department filter
    if (
      departmentFilter !== "all" &&
      String(employee.department || "").trim() !== departmentFilter
    ) {
      return false;
    }

    // Search filter
    if (!normalizedEmployeeSearch) return true;

    const name = String(employee.name || "").toLowerCase();
    const id = String(employee.employeeId || "").toLowerCase();
    const department = String(employee.department || "").toLowerCase();

    return (
      name.includes(normalizedEmployeeSearch) ||
      id.includes(normalizedEmployeeSearch) ||
      department.includes(normalizedEmployeeSearch)
    );
  });

  useEffect(() => {
    setCalendarPage(1);
  }, [employeeSearch, departmentFilter, currentDate]);

  const totalCalendarPages = Math.max(1, Math.ceil(filteredEmployees.length / CALENDAR_BATCH_SIZE));
  const activeCalendarPage = Math.min(calendarPage, totalCalendarPages);
  const firstPageNumber = Math.max(1, Math.min(activeCalendarPage - 2, totalCalendarPages - 4));
  const pageNumbers = Array.from({ length: Math.min(5, totalCalendarPages) }, (_, i) => firstPageNumber + i);

  return (
    <TooltipProvider>
      <Card className="shadow-sm border-border/50 bg-background w-full max-w-full overflow-hidden">
        <CardHeader className="pb-4 px-3 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Calendar className="h-5 w-5 text-primary shrink-0" />
              Attendance Overview
            </CardTitle>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-lg shrink-0">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => navigateMonth('prev')}
                  className="h-8 w-8 hover:bg-background shrink-0"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-xs sm:text-sm font-semibold min-w-[130px] sm:min-w-[200px] text-center whitespace-nowrap">
                  {monthName}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => navigateMonth('next')}
                  className="h-8 w-8 hover:bg-background shrink-0"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
              {usingSalaryPeriod && (
                <span className="text-[10px] font-medium text-blue-600 px-2 py-1 bg-blue-50 rounded whitespace-nowrap shrink-0">
                  SALARY PERIOD VIEW
                </span>
              )}
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-3">
            {/* Search + Department filter */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative w-full sm:max-w-sm">
                <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="text"
                  value={employeeSearch}
                  onChange={(e) => setEmployeeSearch(e.target.value)}
                  placeholder="Search employee in calendar..."
                  className="pl-9 w-full"
                />
              </div>

              <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                <SelectTrigger className="w-full sm:w-[220px]">
                  <SelectValue placeholder="All Departments" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Departments</SelectItem>
                  {departmentOptions.map((dept) => (
                    <SelectItem key={dept} value={dept}>
                      {dept}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {(departmentFilter !== "all" || employeeSearch) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDepartmentFilter("all");
                    setEmployeeSearch("");
                  }}
                >
                  Clear
                </Button>
              )}
            </div>

            {/* Status Legend — horizontal scroll on mobile instead of forcing page width */}
            <div className="flex items-center gap-3 text-[11px] font-medium bg-muted/30 p-2 rounded-lg border border-border/50 overflow-x-auto max-w-full">
              <div className="flex items-center gap-1 shrink-0"><span className="flex items-center justify-center w-4 h-4 rounded bg-green-100 text-green-700 font-bold border border-green-200">P</span> Present</div>
              <div className="flex items-center gap-1 shrink-0"><span className="flex items-center justify-center w-4 h-4 rounded bg-red-100 text-red-700 font-bold border border-red-200">A</span> Absent</div>
              <div className="flex items-center gap-1 shrink-0"><span className="flex items-center justify-center w-4 h-4 rounded bg-orange-100 text-orange-700 font-bold border border-orange-200">L</span> Late</div>
              <div className="flex items-center gap-1 shrink-0"><span className="flex items-center justify-center w-4 h-4 rounded bg-purple-100 text-purple-700 font-bold border border-purple-200">E</span> Early Out</div>
              <div className="flex items-center gap-1 shrink-0"><span className="flex items-center justify-center w-4 h-4 rounded bg-amber-200 text-amber-900 font-bold border border-amber-400">B</span> Both (L&E)</div>
              <div className="flex items-center gap-1 shrink-0"><span className="flex items-center justify-center w-4 h-4 rounded bg-indigo-100 text-indigo-700 font-bold border border-indigo-300">HD</span> Half Day Leave</div>
              <div className="flex items-center gap-1 shrink-0"><span className="flex items-center justify-center w-4 h-4 rounded bg-teal-500 text-white font-bold border border-teal-600">HP</span> Holiday Present</div>
              <div className="flex items-center gap-1 shrink-0"><span className="flex items-center justify-center w-4 h-4 rounded bg-blue-100 text-blue-700 font-bold border border-blue-200">H</span> Holiday</div>
              <div className="flex items-center gap-1 shrink-0"><span className="flex items-center justify-center w-4 h-4 rounded bg-gradient-to-r from-gray-100 to-blue-50 text-blue-700 font-bold border border-blue-200">D</span> Default Shift</div>
              <div className="flex items-center gap-1 shrink-0"><span className="flex items-center justify-center w-4 h-4 rounded bg-transparent text-muted-foreground font-bold border border-dashed border-muted-foreground/50">+</span> No Record</div>
              {Number(companySettings?.allow_multiple_fingerprint_punches) === 1 && <div className="flex items-center gap-1.5 shrink-0"><span aria-hidden="true" className="h-2 w-2 rounded-full bg-red-600" /> More than 4 fingerprint punches</div>}
            </div>
          </div>
          {/* Salary Period Display */}
          {salaryPeriodDisplay && (
            <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm font-medium text-blue-900 break-words">📅 {salaryPeriodDisplay}</p>
              <p className="text-xs text-blue-700 mt-1 break-words">✓ Calendar is showing your complete salary period - all dates from start to end</p>
            </div>
          )}
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="text-center py-20 text-muted-foreground">Loading attendance data...</div>
          ) : employees.length === 0 ? (
            <div className="text-center py-20 text-muted-foreground">No employees found</div>
          ) : filteredEmployees.length === 0 ? (
            <div className="text-center py-20 text-muted-foreground">No employees match your search</div>
          ) : (
            <div className="relative max-h-[70vh] w-full max-w-full overflow-auto">
              <div className="min-w-full inline-block align-middle">
                {/* Header Row */}
                <div className="sticky top-0 z-20 flex w-full border-b bg-background shadow-sm">
                  <div className="w-[140px] min-w-[140px] sm:w-[180px] sm:min-w-[180px] flex-shrink-0 p-2 sm:p-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground sticky left-0 bg-background/95 backdrop-blur-sm shadow-[1px_0_0_0_rgba(0,0,0,0.05)] z-20">
                    Employee
                  </div>
                  {days.map((dateObj, index) => {
                    const dateStr = format(dateObj, "yyyy-MM-dd");
                    const isToday = dateStr === todayStr;
                    const isWk = isSunday(dateObj) || isSaturday(dateObj);
                    const inSalaryPeriod = isDateInSalaryPeriod(dateObj);
                    return (
                      <div
                        key={index}
                        className={cn(
                          "flex-1 min-w-[40px] p-2 text-center text-xs font-medium border-l border-border/40",
                          isWk && "bg-muted/30 text-muted-foreground",
                          inSalaryPeriod && !isWk && "bg-blue-100 border-blue-300",
                          inSalaryPeriod && isWk && "bg-blue-50 border-blue-300",
                          isToday && "bg-blue-600 border-blue-600 text-white shadow-md z-10 font-bold"
                        )}
                        title={isToday ? "Today" : (inSalaryPeriod ? "In salary period" : "")}
                      >
                        <div className="opacity-70">{format(dateObj, 'EEE')}</div>
                        <div className="font-bold">{format(dateObj, 'd')}</div>
                      </div>
                    );
                  })}
                </div>

                {/* Data Rows */}
                {filteredEmployees.slice((activeCalendarPage - 1) * CALENDAR_BATCH_SIZE, activeCalendarPage * CALENDAR_BATCH_SIZE).map(employee => (
                  <div key={employee.id} className="flex border-b last:border-0 hover:bg-muted/10 transition-colors w-full">
                    <div className="w-[140px] min-w-[140px] sm:w-[180px] sm:min-w-[180px] flex-shrink-0 p-2 sm:p-3 flex flex-col justify-center sticky left-0 bg-background border-r shadow-[1px_0_0_0_rgba(0,0,0,0.05)] z-10">
                      <div className="font-medium text-sm truncate" title={employee.name}>{employee.name}</div>
                      <div className="text-xs text-muted-foreground truncate" title={employee.department}>{employee.department}</div>
                      <div className="text-[10px] font-bold text-primary/80 truncate uppercase tracking-wider" title={employee.employeeId}>ID: {employee.employeeId}</div>
                    </div>

                    {days.map((dateObj, index) => {
                      const dateStr = format(dateObj, "yyyy-MM-dd");
                      const isHolidayDay = holidayDatesSet.has(dateStr);
                      const isWeekend = isSunday(dateObj) || isSaturday(dateObj);
                      const inSalaryPeriod = isDateInSalaryPeriod(dateObj);
                      const deactivationDate = employee.deactivation_date ? new Date(employee.deactivation_date) : null;
                      // Normalize both dates to midnight for fair comparison (date-only, no time)
                      const isDeactivatedOnDate = deactivationDate &&
                        new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate()) >
                        new Date(deactivationDate.getFullYear(), deactivationDate.getMonth(), deactivationDate.getDate());
                      const records = getAttendancesForDay(employee.id, dateObj);
                      const assignedShifts = getAvailableShiftsForEmployeeDate(employee.id, dateObj);
                      const isToday = dateStr === todayStr;

                      return (
                        <div
                          key={index}
                          className={cn(
                            "flex-1 min-w-[40px] border-l border-border/40 p-[2px]",
                            inSalaryPeriod && "bg-blue-50",
                            isDeactivatedOnDate && "bg-gray-100"
                          )}
                        >
                          <div className="flex flex-col gap-[1px] h-full overflow-hidden">
                            {assignedShifts.map((shift, sIdx) => {
                              const record = records.find(r => r.shift_id === shift.id || r.is_leave === 1) || (records.length > 0 ? records[0] : null);
                              const isDefaultShift = shift.id === "default";
                              const hasExtraPunches = Number(companySettings?.allow_multiple_fingerprint_punches) === 1 && Number(record?.fingerprint_punch_count) > 4;
                              return (
                                <Tooltip key={sIdx} delayDuration={300}>
                                  <TooltipTrigger asChild>
                                    <button
                                      className={cn(
                                        "w-full rounded text-[11px] font-bold transition-colors flex flex-col items-center justify-center border shadow-sm",
                                        record ? (
                                          isHolidayDay && record.checkIn && record.checkOut ? "bg-teal-500 text-white border-teal-600" :
                                          isHalfDayLeave(record) ? "bg-indigo-100 text-indigo-700 hover:bg-indigo-200 border-indigo-300" :
                                            getStatusClasses(record.status)
                                        ) : isDefaultShift ? "bg-gradient-to-r from-gray-100 to-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100" : "bg-transparent text-muted-foreground border-dashed border-muted-foreground/30 hover:border-primary/50 hover:bg-primary/5",
                                        inSalaryPeriod && "border-blue-300",
                                        assignedShifts.length > 1 ? "h-[22px]" : "h-[46px]",
                                        isDefaultShift && "ring-2 ring-blue-200"
                                      )}
                                      style={{ letterSpacing: 0.5 }}
                                      onClick={(e) => {
                                        if (isDeactivatedOnDate) return;
                                        if (isDefaultShift) {
                                          toast.warning((t) => (
                                            <div className="flex flex-col gap-1 text-large">
                                              <span className="font-bold text-amber-800">Action Required</span>
                                              <p className="text-gray-600">Please assign an employee to a shift.</p>
                                              <div className="mt-1 flex items-center gap-1.5 text-large bg-gray-50 border border-gray-200/80 px-2.5 py-1 rounded-md w-fit">
                                                <span className="font-semibold text-gray-500">Go to:</span>
                                                <span className="text-blue-600 font-semibold">Employee Schedules</span>
                                              </div>
                                            </div>
                                          )); return;
                                        }
                                        handleCellClick(employee.id, dateObj, record || { employeeId: employee.id, date: dateStr, shift_id: shift.id });
                                      }}
                                      disabled={isLoading || isDeactivatedOnDate}
                                      title={isDefaultShift ? "Default company shift" : shift.name}
                                    >
                                      {record ? (isHolidayDay && record.checkIn && record.checkOut ? "HP"
                                              : isHalfDayLeave(record) ? "HD"
                                              : getStatusDisplay(record.status)) : isDefaultShift ? "D" : "+"}
                                      {hasExtraPunches && <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-red-600" aria-label={`${record.fingerprint_punch_count} fingerprint punches`} />}
                                    </button>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <div className="text-xs space-y-1">
                                      <div className="font-semibold text-sm">{employee.name}</div>
                                      <div className="text-muted-foreground">{dateStr} ({isDefaultShift ? "Default Shift" : shift.name})</div>
                                      {hasExtraPunches && <div className="font-semibold text-red-600">{record.fingerprint_punch_count} fingerprint punches (more than 4)</div>}
                                      <div className="border-t pt-1 mt-1">
                                        {record ? (
                                          <>
                                            <div className="flex justify-between gap-4"><span className="text-muted-foreground">Status:</span> <span>{isHolidayDay && record.checkIn && record.checkOut ? "Holiday Present" : record.status}</span></div>
                                            <div className="flex justify-between gap-4">
                                              <span className="text-muted-foreground">Status:</span>
                                              <span>
                                                {isHolidayDay && record.checkIn && record.checkOut
                                                  ? "Holiday Present"
                                                  : isHalfDayLeave(record)
                                                    ? getHalfDayLabel(record)
                                                    : record.status}
                                              </span>
                                            </div>
                                            <div className="flex justify-between gap-4"><span className="text-muted-foreground">In:</span> <span>{record.checkIn || '-'} </span></div>
                                            <div className="flex justify-between gap-4"><span className="text-muted-foreground">Out:</span> <span>{record.checkOut || '-'} </span></div>
                                            {record.is_auto_checkout && <div className="text-amber-700">Checkout automatically set to scheduled shift end</div>}
                                            {isDefaultShift && <div className="text-blue-700 text-xs mt-1">Default company shift</div>}
                                          </>
                                        ) : (
                                          <div className="text-muted-foreground italic">No record for this shift</div>
                                        )}
                                      </div>
                                    </div>
                                  </TooltipContent>
                                </Tooltip>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}
          {!isLoading && filteredEmployees.length > 0 && (
            <nav aria-label="Attendance calendar pages" className="flex flex-wrap items-center justify-start gap-2 border-t p-4">
              <Button variant="outline" size="sm" disabled={activeCalendarPage === 1} onClick={() => setCalendarPage(activeCalendarPage - 1)}>Previous</Button>
              {pageNumbers.map(page => <Button key={page} variant={page === activeCalendarPage ? "default" : "outline"} size="sm" aria-current={page === activeCalendarPage ? "page" : undefined} onClick={() => setCalendarPage(page)}>{page}</Button>)}
              <Button variant="outline" size="sm" disabled={activeCalendarPage === totalCalendarPages} onClick={() => setCalendarPage(activeCalendarPage + 1)}>Next</Button>
              <span className="text-xs text-muted-foreground">Page {activeCalendarPage} of {totalCalendarPages} · {filteredEmployees.length} employees</span>
            </nav>
          )}
        </CardContent>

        <Dialog open={!!editingRecord} onOpenChange={() => setEditingRecord(null)}>
          <DialogContent className="sm:max-w-[425px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-xl">
                <Edit2 className="h-5 w-5 text-primary" />
                {editingRecord?.id ? "Edit Attendance" : "Add Attendance"}
              </DialogTitle>
            </DialogHeader>

            {editingRecord && (
              <div className="grid gap-4 py-4">
                <div className="flex flex-col gap-1 bg-muted/40 p-3 rounded-lg border">
                  <span className="font-semibold">{employees.find(e => e.id === editingRecord.employeeId)?.name}</span>
                  <span className="text-xs text-muted-foreground">{formatCompanyDate(editingRecord.date)}</span>
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="shift">Shift</Label>
                  <div className="p-2 border rounded bg-muted/20 font-medium text-sm break-words">
                    {(() => {
                      const shift = shifts.find(s => String(s.id) === String(editForm.shift_id));
                      return shift
                        ? `${shift.name} (${formatTime(shift.start_time)} - ${formatTime(shift.end_time)})`
                        : "No shift assigned";
                    })()}
                  </div>
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="status">Status</Label>
                  <Select
                    value={editForm.status || "Present"}
                    onValueChange={(value) =>
                      setEditForm(prev => ({ ...prev, status: value }))
                    }
                    disabled={isLoading}
                  >
                    <SelectTrigger id="status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Present">Present</SelectItem>
                      <SelectItem value="Absent">Absent</SelectItem>
                      <SelectItem value="Late">Late</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="checkIn">Check In</Label>
                    <Input
                      id="checkIn"
                      type="time"
                      value={editForm.checkIn}
                      onChange={(e) => handleCheckInChange(e.target.value)}
                      disabled={editForm.status === "Absent" || isLoading}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="checkOut">Check Out</Label>
                    <div className="relative">
                    <Input
                      id="checkOut"
                      type="time"
                      value={editForm.checkOut}
                      onChange={(e) => handleCheckOutChange(e.target.value)}
                      disabled={editForm.status === "Absent" || isLoading}
                      className={multiplePunches ? "pr-10" : undefined}
                    />
                    {multiplePunches && <div className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-slate-400"><ChevronDown size={16} className="pointer-events-none" /><select aria-label="Select check out punch" value="" disabled={editForm.status === "Absent" || isLoading} onChange={e => handleCheckOutChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0"><option value="">Select punch</option>{punches.slice(1).map((time, i) => <option key={i} value={time}>{time}</option>)}</select></div>}
                    </div>
                    {editingRecord?.is_auto_checkout && editForm.checkOut === editingRecord.checkOut && <p className="text-xs text-amber-700">Automatically set to the scheduled shift end.</p>}
                  </div>
                </div>

                {multiplePunches && <div className="grid grid-cols-2 gap-4">
                  {[["breakIn", "Break In"], ["breakOut", "Break Out"]].map(([field, label]) => <div className="grid gap-2" key={field}>
                    <Label htmlFor={field}>{label}</Label>
                    <div className="relative"><Input id={field} type="time" value={editForm[field] || ""} onChange={e => setEditForm(prev => ({ ...prev, [field]: e.target.value }))} disabled={editForm.status === "Absent" || isLoading} className="pr-10" />
                      <div className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-slate-400"><ChevronDown size={16} className="pointer-events-none" /><select aria-label={`Select ${label} punch`} value="" disabled={editForm.status === "Absent" || isLoading} onChange={e => setEditForm(prev => ({ ...prev, [field]: e.target.value }))} className="absolute inset-0 h-full w-full cursor-pointer opacity-0"><option value="">Select punch</option>{punches.slice(1).map((time, i) => <option key={i} value={time}>{time}</option>)}</select></div>
                    </div>
                  </div>)}
                </div>}

                {editingRecord?.id && (
                  <div className="space-y-4 pt-2 border-t mt-2">
                    <div className="grid grid-cols-3 gap-2">
                      <div className="grid gap-1.5">
                        <Label htmlFor="late" className="text-xs">Late (m)</Label>
                        <Input
                          id="late"
                          type="number"
                          value={editForm.lateMinutes}
                          onChange={(e) => setEditForm(prev => ({ ...prev, lateMinutes: e.target.value }))}
                          className="h-8"
                        />
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor="early" className="text-xs">Early (m)</Label>
                        <Input
                          id="early"
                          type="number"
                          value={editForm.earlyLeaveMinutes}
                          onChange={(e) => setEditForm(prev => ({ ...prev, earlyLeaveMinutes: e.target.value }))}
                          className="h-8"
                        />
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor="ot" className="text-xs">OT (h)</Label>
                        <Input
                          id="ot"
                          type="number"
                          step="0.1"
                          value={editForm.overtime}
                          onChange={(e) => setEditForm(prev => ({ ...prev, overtime: e.target.value }))}
                          className="h-8"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid gap-2">
                  <Label htmlFor="note">Note</Label>
                  <Input
                    id="note"
                    placeholder="Optional note..."
                    value={editForm.note}
                    onChange={(e) =>
                      setEditForm(prev => ({ ...prev, note: e.target.value }))
                    }
                    disabled={isLoading}
                  />
                </div>
              </div>
            )}

            <DialogFooter>
              <div className="flex w-full justify-between sm:justify-end gap-2">
                <Button variant="ghost" onClick={() => setEditingRecord(null)}>Cancel</Button>
                <Button onClick={handleSaveEdit} disabled={isLoading || (editingRecord?.id ? !canEdit : !canCreate)}>Save Changes</Button>
              </div>
            </DialogFooter>
          </DialogContent>
        </Dialog>

      </Card>
    </TooltipProvider>
  );
}
