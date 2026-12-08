import { useState, useEffect, useRef, useCallback } from "react";
import axios from "api/axios";
import { usePageHeader } from "components/AppPageHeader";
import {
  Calendar,
  Users,
  FileUp,
  BarChart3,
  Clock,
  Fingerprint,
  RotateCw
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from "components/ui/Card";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent
} from "components/ui/Tabs";
import { AttendanceFilters } from "components/AttendanceFilters";
import { AttendanceTable } from "components/AttendanceTable";
import { AttendanceCalendar } from "components/AttendanceCalendar";
import { ManualEntry } from "components/ManualImport";
import { ExcelImport } from "components/ExcelImport";
import { format, parseISO, startOfWeek, endOfWeek, startOfMonth, endOfMonth, isWithinInterval } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { toast, ToastContainer } from "react-toastify";
import usePermissions from "hooks/usePermissions";

export function AttendanceDashboard() {
  const [attendanceData, setAttendanceData] = useState([]);
  const [currentFilters, setCurrentFilters] = useState({});
  const [filteredData, setFilteredData] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [companySettings, setCompanySettings] = useState(null);
  const [activeTab, setActiveTab] = useState("calendar");
  const [salaryPeriod, setSalaryPeriod] = useState(null);
  const [employeeSchedules, setEmployeeSchedules] = useState([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [requiresAttendanceBranchAccess, setRequiresAttendanceBranchAccess] = useState(false);
  const activeRangeRef = useRef({ dateFrom: null, dateTo: null });
  const lastFetchedRangeRef = useRef("");
  const fetchRequestIdRef = useRef(0);

  const { canView, canCreate, canEdit, canDelete, loading: permissionsLoading } = usePermissions();

  const parseTimeToHours = (timeStr) => {
    if (!timeStr || timeStr === "00:00:00") return "0";
    const [hours, minutes, seconds] = timeStr.split(":").map(Number);
    return (hours + minutes / 60 + seconds / 3600).toFixed(1);
  };

  const mapAttendanceData = (data) => {
    const mapped = data.map(record => {
      let formattedDate = null;
      if (record.date) {
        if (typeof record.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(record.date)) {
          formattedDate = record.date;
        } else {
          formattedDate = formatInTimeZone(new Date(record.date), 'Asia/Colombo', 'yyyy-MM-dd');
        }
      }

      const result = {
        id: record.id,
        employeeId: String(record.employee_id),
        displayEmployeeId: record.emp_id || "",
        date: formattedDate,
        checkIn: '',
        checkOut: '',
        status: record.status || (record.is_absent ? "Absent" : 
                (record.late_minutes > 0 && record.early_leave_minutes > 0) ? "Both" :
                record.late_minutes > 0 ? "Late" : 
                record.early_leave_minutes > 0 ? "Early Out" : 
                "Present"),
        totalHours: parseTimeToHours(record.work_hours),
        overtime: parseTimeToHours(record.overtime_hours),
        lateMinutes: record.late_minutes || 0,
        earlyLeaveMinutes: record.early_leave_minutes || 0,
        note: record.note || "",
        name: record.name || "",
        department: record.department || "",
        shift_id: record.shift_id,
        shift_name: record.shift_name,
        fingerprint_punch_count: Number(record.fingerprint_punch_count) || 0,
        is_auto_checkout: Number(record.is_auto_checkout) === 1,
        is_leave: record.is_leave || 0,
        leave_day_type: record.leave_day_type || null,
      };

      try {
        if (record.clock_in) {
          const fastIn = typeof record.clock_in === "string" && record.clock_in.match(/^\d{4}-\d{2}-\d{2} (\d{2}:\d{2}):\d{2}$/);
          if (fastIn) {
            result.checkIn = fastIn[1];
          } else if (!isNaN(new Date(record.clock_in).getTime())) {
            result.checkIn = formatInTimeZone(new Date(record.clock_in), 'Asia/Colombo', 'HH:mm');
          }
        }
        if (record.clock_out) {
          const fastOut = typeof record.clock_out === "string" && record.clock_out.match(/^\d{4}-\d{2}-\d{2} (\d{2}:\d{2}):\d{2}$/);
          if (fastOut) {
            result.checkOut = fastOut[1];
          } else if (!isNaN(new Date(record.clock_out).getTime())) {
            result.checkOut = formatInTimeZone(new Date(record.clock_out), 'Asia/Colombo', 'HH:mm');
          }
        }
      } catch (error) {
        console.error('Error formatting time for record:', record, error);
      }


      return result;
    });

    return mapped;
  };

    const fetchHolidays = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const res = await axios.get("/public-holidays", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        setHolidays(res.data);
      } catch (err) {
        console.error("Failed to fetch holidays:", err);
        toast.error("Failed to fetch holidays");
      }
    };

    const fetchShifts = async () => {
      const token = localStorage.getItem("authToken");
      try {
        const res = await axios.get("/shifts", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        setShifts(res.data);
      } catch (err) {
        console.error("Failed to fetch shifts:", err);
      }
    };

    const fetchEmployees = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const res = await axios.get("/attendance/employees", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        setEmployees(res.data);
      } catch (err) {
        console.error("Failed to fetch employees:", err);
        toast.error("Failed to fetch employees");
      }
    };

    const fetchCompanySettings = async () => {
      const token = localStorage.getItem('authToken');
      if (!token) {
        console.error("No authentication token found. Redirecting to login.");

        return;
      }

      try {
        const res = await axios.get("/company", {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });

        setCompanySettings(res.data.data);
      } catch (err) {
        console.error("Failed to fetch company settings:", err);
        toast.error("Failed to fetch company settings");
      }
    };

    const fetchSalaryPeriod = async () => {
      const token = localStorage.getItem('authToken');
      if (!token) {
        console.error("No authentication token found.");
        return null;
      }

      try {
        const res = await axios.get("/company/salary-period-current", {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });

        setSalaryPeriod(res.data.data);
        return res.data.data || null;
      } catch (err) {
        console.error("Failed to fetch salary period:", err);
        return null;
      }
    };

    const fetchEmployeeSchedules = async () => {
      const token = localStorage.getItem('authToken');
      try {
        const res = await axios.get("/employee-schedules", {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        setEmployeeSchedules(res.data);
      } catch (err) {
        console.error("Failed to fetch employee schedules:", err);
      }
    };

    const getDefaultRange = () => {
      const now = new Date();
      return {
        dateFrom: format(startOfMonth(now), "yyyy-MM-dd"),
        dateTo: format(endOfMonth(now), "yyyy-MM-dd"),
      };
    };

    const fetchAttendance = useCallback(async (rangeOverride = null) => {
      const range = rangeOverride || activeRangeRef.current;
      const params = {};
      if (range?.dateFrom) params.dateFrom = range.dateFrom;
      if (range?.dateTo) params.dateTo = range.dateTo;

      if (!params.dateFrom && !params.dateTo) {
        const fallback = getDefaultRange();
        params.dateFrom = fallback.dateFrom;
        params.dateTo = fallback.dateTo;
      }

      activeRangeRef.current = {
        dateFrom: params.dateFrom || null,
        dateTo: params.dateTo || null,
      };
      lastFetchedRangeRef.current = `${params.dateFrom || ""}|${params.dateTo || ""}`;

      const requestId = ++fetchRequestIdRef.current;
      setIsLoading(true);
      try {
        const token = localStorage.getItem("authToken");
        const res = await axios.get("/attendance", {
          params,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (requestId !== fetchRequestIdRef.current) return;
        const mappedData = mapAttendanceData(res.data);
        setAttendanceData(mappedData);
      } catch (err) {
        if (requestId !== fetchRequestIdRef.current) return;
        if (err.response?.data?.code === "ATTENDANCE_BRANCH_ACCESS_REQUIRED") {
          setAttendanceData([]);
          setFilteredData([]);
          setRequiresAttendanceBranchAccess(true);
          return;
        }
        console.error("Failed to fetch attendance data:", err);
        toast.error("Failed to fetch attendance data");
      } finally {
        if (requestId === fetchRequestIdRef.current) {
          setIsLoading(false);
        }
      }
    }, []);

  const handleSync = async () => {
    if (!canCreate('attendance')) {
      toast.error("You do not have permission to sync attendance");
      return;
    }
    setIsSyncing(true);
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.post("/attendance-sync/sync", {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const msg = res.data?.message || "Biometric sync triggered successfully!";
      toast.success(msg);
      // Immediately refresh attendance table
      await fetchAttendance();
    } catch (err) {
      toast.error(err.response?.data?.error || "Sync failed");
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    const loadInitialData = async () => {
      try {
        const periodPromise = fetchSalaryPeriod().then((period) => {
          const initialRange =
            period?.period_start && period?.period_end
              ? { dateFrom: period.period_start, dateTo: period.period_end }
              : getDefaultRange();
          return fetchAttendance(initialRange);
        });

        await Promise.all([
          fetchHolidays(),
          fetchEmployees(),
          fetchShifts(),
          fetchCompanySettings(),
          fetchEmployeeSchedules(),
          periodPromise,
        ]);
      } catch (err) {
        console.error("Error in initial data fetch:", err);
      }
    };
    loadInitialData();
  }, [fetchAttendance]);

  const handleCalendarPeriodChange = useCallback(
    ({ dateFrom, dateTo }) => {
      if (!dateFrom || !dateTo || !lastFetchedRangeRef.current) return;
      const rangeKey = `${dateFrom}|${dateTo}`;
      if (rangeKey === lastFetchedRangeRef.current) return;
      fetchAttendance({ dateFrom, dateTo });
    },
    [fetchAttendance],
  );

  const handleFilterChange = (filters) => {
    const nextFilters = filters || {};
    setCurrentFilters(nextFilters);

    const from = nextFilters.dateRange?.from
      ? format(nextFilters.dateRange.from, "yyyy-MM-dd")
      : salaryPeriod?.period_start || getDefaultRange().dateFrom;
    const to = nextFilters.dateRange?.to
      ? format(nextFilters.dateRange.to, "yyyy-MM-dd")
      : salaryPeriod?.period_end || getDefaultRange().dateTo;

    const rangeKey = `${from || ""}|${to || ""}`;
    if (rangeKey !== lastFetchedRangeRef.current) {
      fetchAttendance({ dateFrom: from, dateTo: to });
    }
  };

  useEffect(() => {
    let filtered = [...attendanceData];

    // Filter by employee
    if (currentFilters.employee && currentFilters.employee !== "all") {
      filtered = filtered.filter((record) => record.employeeId === currentFilters.employee);
    }

    // Filter by status
    if (currentFilters.status && currentFilters.status !== "all") {
      filtered = filtered.filter((record) => record.status === currentFilters.status);
    }

    // Filter by date range
    if (currentFilters.dateRange?.from && currentFilters.dateRange?.to) {
      const fromDate = parseISO(format(currentFilters.dateRange.from, 'yyyy-MM-dd'));
      const toDate = parseISO(format(currentFilters.dateRange.to, 'yyyy-MM-dd'));
      filtered = filtered.filter((record) => {
        if (!record.date) return false;
        const recordDate = parseISO(record.date);
        return isWithinInterval(recordDate, { start: fromDate, end: toDate });
      });
    } else if (currentFilters.dateRange?.from) {
      const fromDate = parseISO(format(currentFilters.dateRange.from, 'yyyy-MM-dd'));
      filtered = filtered.filter((record) => {
        if (!record.date) return false;
        const recordDate = parseISO(record.date);
        return recordDate >= fromDate;
      });
    } else if (currentFilters.dateRange?.to) {
      const toDate = parseISO(format(currentFilters.dateRange.to, 'yyyy-MM-dd'));
      filtered = filtered.filter((record) => {
        if (!record.date) return false;
        const recordDate = parseISO(record.date);
        return recordDate <= toDate;
      });
    }

    // Handle filterType (daily, weekly, monthly)
    if (currentFilters.filterType === "weekly") {
      const groupedByWeek = {};
      filtered.forEach((record) => {
        if (!record.date) return;
        const recordDate = parseISO(record.date);
        const weekStart = format(startOfWeek(recordDate, { weekStartsOn: 1 }), 'yyyy-MM-dd');
        const key = `${record.employeeId}-${weekStart}`;
        if (!groupedByWeek[key]) {
          groupedByWeek[key] = {
            weekStart,
            employeeId: record.employeeId,
            displayEmployeeId: record.displayEmployeeId,
            name: record.name,
            department: record.department,
            totalHours: 0,
            overtime: 0,
            lateMinutes: 0,
            earlyLeaveMinutes: 0,
            records: [],
          };
        }
        groupedByWeek[key].totalHours += Number(record.totalHours) || 0;
        groupedByWeek[key].overtime += Number(record.overtime) || 0;
        groupedByWeek[key].lateMinutes += Number(record.lateMinutes) || 0;
        groupedByWeek[key].earlyLeaveMinutes += Number(record.earlyLeaveMinutes) || 0;
        groupedByWeek[key].records.push(record);
      });
      filtered = Object.values(groupedByWeek).map((group) => ({
        ...group,
        totalHours: group.totalHours.toFixed(1),
        overtime: group.overtime.toFixed(1),
        date: group.weekStart,
        status: "Weekly Summary",
      }));
    } else if (currentFilters.filterType === "monthly") {
      const groupedByMonth = {};
      filtered.forEach((record) => {
        if (!record.date) return;
        const recordDate = parseISO(record.date);
        const monthStart = format(startOfMonth(recordDate), 'yyyy-MM-dd');
        const key = `${record.employeeId}-${monthStart}`;
        if (!groupedByMonth[key]) {
          groupedByMonth[key] = {
            monthStart,
            employeeId: record.employeeId,
            displayEmployeeId: record.displayEmployeeId,
            name: record.name,
            department: record.department,
            totalHours: 0,
            overtime: 0,
            lateMinutes: 0,
            earlyLeaveMinutes: 0,
            records: [],
          };
        }
        groupedByMonth[key].totalHours += Number(record.totalHours) || 0;
        groupedByMonth[key].overtime += Number(record.overtime) || 0;
        groupedByMonth[key].lateMinutes += Number(record.lateMinutes) || 0;
        groupedByMonth[key].earlyLeaveMinutes += Number(record.earlyLeaveMinutes) || 0;
        groupedByMonth[key].records.push(record);
      });
      filtered = Object.values(groupedByMonth).map((group) => ({
        ...group,
        totalHours: group.totalHours.toFixed(1),
        overtime: group.overtime.toFixed(1),
        date: group.monthStart,
        status: "Monthly Summary",
      }));
    }

    setFilteredData(filtered);
  }, [attendanceData, currentFilters]);

  const handleManualEntry = async (entry) => {
    if (!canCreate('attendance')) {
      toast.error("You do not have permission to add attendance manually");
      return;
    }
    // Format times properly - just time portion, backend will handle the rest
    const payload = {
      employee_id: entry.employeeId,
      date: entry.date,
      shift_id: entry.shift_id,
      clock_in: entry.checkIn ? entry.checkIn : null, // Just HH:MM format
      clock_out: entry.checkOut ? entry.checkOut : null, // Just HH:MM format
      is_absent: entry.status === "Absent",
      note: entry.notes || null,
    };
    await handleUpdateAttendance(payload);
    setActiveTab("overview");
  };

  const handleExcelImport = async (data) => {
    if (!canCreate('attendance')) {
      toast.error("You do not have permission to import attendance");
      return;
    }
    await fetchAttendance();
    setActiveTab("overview");
  };

  const handleUpdateAttendance = async (updatedRecord) => {
    try {
      const token = localStorage.getItem("authToken");
      setIsLoading(true);
      const existing = attendanceData.find(
        (record) =>
          record.employeeId === String(updatedRecord.employee_id) &&
          record.date === updatedRecord.date &&
          String(record.shift_id) === String(updatedRecord.shift_id)
      );

      // Rows synthesized purely from an approved leave (no real attendance row
      // exists yet — e.g. a half-day leave date with no clock-in/out saved) come
      // back from GET /attendance with an id like "leave_<leaveId>_<date>" so the
      // calendar can render/tooltip them. That id is NOT a real attendance.id —
      // if we PUT against it, the backend finds no matching row and returns 404.
      // Only treat `existing` as updatable when it has a real (non-synthetic) id;
      // otherwise fall through to POST, which creates the row (and safely
      // upserts if one happens to already exist for that employee/date/shift).
      const isRealExistingRecord =
        existing && existing.id && !(typeof existing.id === 'string' && existing.id.startsWith('leave_'));

      if (isRealExistingRecord && !canEdit('attendance')) {
        toast.error("You do not have permission to edit attendance records");
        return;
      }
      if (!isRealExistingRecord && !canCreate('attendance')) {
        toast.error("You do not have permission to create attendance records");
        return;
      }

      if (isRealExistingRecord) {
        await axios.put(`/attendance/${existing.id}`, updatedRecord, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
      } else {
        await axios.post("/attendance", updatedRecord, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
      }

      await fetchAttendance();
      toast.success("Attendance record updated successfully");
    } catch (error) {
      console.error("Failed to update attendance:", error);
      toast.error(error.response?.data?.error || "Failed to save attendance record");
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteAttendance = async (recordId) => {
    if (!canDelete('attendance')) {
      toast.error("You do not have permission to delete attendance records");
      return;
    }
    try {
      const token = localStorage.getItem("authToken");
      setIsLoading(true);

      await axios.delete(`/attendance/${recordId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      await fetchAttendance();
      toast.success("Attendance record deleted successfully");
    } catch (error) {
      console.error("Failed to delete attendance:", error);
      toast.error(error.response?.data?.error || "Failed to delete attendance record");
    } finally {
      setIsLoading(false);
    }
  };

  const userRole = localStorage.getItem("userRole");
  const isSuperAdmin = userRole && userRole.toLowerCase() === 'superadmin';

  const showSyncAction =
    !requiresAttendanceBranchAccess &&
    (isSuperAdmin || canView("attendance")) &&
    canCreate("attendance");

  usePageHeader(
    {
      actions: showSyncAction ? (
        <button
          onClick={() => handleSync()}
          disabled={isSyncing}
          className="flex items-center justify-center gap-2 bg-slate-900 text-white px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold hover:bg-slate-800 transition-all shadow-sm disabled:opacity-50 shrink-0"
        >
          {isSyncing ? <RotateCw className="animate-spin h-4 w-4 shrink-0" /> : <Fingerprint className="h-4 w-4 shrink-0" />}
          <span className="whitespace-nowrap">{isSyncing ? "Syncing Device..." : "Sync Fingerprint"}</span>
        </button>
      ) : null,
    },
    [isSyncing, showSyncAction]
  );

  if (!permissionsLoading && !isSuperAdmin && !canView('attendance')) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-slate-50">
        <div className="text-center p-6 sm:p-8 bg-white rounded-2xl shadow-lg border border-slate-200 max-w-md w-full">
          <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <Users className="w-8 h-8 text-red-500" />
          </div>
          <h2 className="text-xl font-bold text-slate-800 mb-2">Access Denied</h2>
          <p className="text-sm text-slate-600">
            You do not have permission to view attendance records.
          </p>
        </div>
      </div>
    );
  }

  if (requiresAttendanceBranchAccess) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-slate-50">
        <div className="text-center p-6 sm:p-8 bg-white rounded-2xl shadow-lg border border-amber-200 max-w-md w-full">
          <h2 className="text-xl font-bold text-amber-900 mb-2">Attendance branch access is required</h2>
          <p className="text-sm text-amber-800">
            No branch has been assigned for Attendance Management. Ask an administrator to set the permitted branches.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="max-w-full mx-auto space-y-4 sm:space-y-6">

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4 sm:space-y-6">
          <div className="overflow-x-auto -mx-3 px-3 sm:mx-0 sm:px-0">
            <TabsList className="flex flex-nowrap sm:flex-wrap gap-1 w-max sm:w-fit">
              <TabsTrigger value="calendar" className="flex items-center gap-2 whitespace-nowrap shrink-0">
                <Calendar className="h-4 w-4 shrink-0" /> Calendar View
              </TabsTrigger>
              <TabsTrigger value="overview" className="flex items-center gap-2 whitespace-nowrap shrink-0">
                <BarChart3 className="h-4 w-4 shrink-0" /> Overview
              </TabsTrigger>
              {canCreate('attendance') && (
                <TabsTrigger value="manual" className="flex items-center gap-2 whitespace-nowrap shrink-0">
                  <Clock className="h-4 w-4 shrink-0" /> Manual Entry
                </TabsTrigger>
              )}
              {canCreate('attendance') && (
                <TabsTrigger value="import" className="flex items-center gap-2 whitespace-nowrap shrink-0">
                  <FileUp className="h-4 w-4 shrink-0" /> Excel Import
                </TabsTrigger>
              )}
            </TabsList>
          </div>

          <TabsContent value="calendar" className="overflow-x-auto">
            <AttendanceCalendar
              employees={employees}
              shifts={shifts}
              employeeSchedules={employeeSchedules}
              attendanceData={attendanceData}
              holidays={holidays}
              companySettings={companySettings}
              onUpdateAttendance={handleUpdateAttendance}
              isLoading={isLoading}
              salaryPeriodStart={salaryPeriod?.period_start}
              salaryPeriodEnd={salaryPeriod?.period_end}
              salaryPeriodDisplay={salaryPeriod?.display_text}
              onPeriodChange={handleCalendarPeriodChange}
              canEdit={canEdit('attendance')}
              canCreate={canCreate('attendance')}
            />
          </TabsContent>

          <TabsContent value="overview" className="space-y-4 sm:space-y-5">
            <Card className="border-l-[3px] border-l-blue-600">
              <CardHeader className="pb-3 border-b border-slate-100">
                <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
                  <Calendar className="h-4 w-4 text-blue-600 shrink-0" />
                  Attendance Filters
                </CardTitle>
                <CardDescription>
                  Filter attendance records by employee, date range, or status
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <AttendanceFilters
                  employees={employees}
                  onFilterChange={handleFilterChange}
                  salaryPeriodStart={salaryPeriod?.period_start}
                  salaryPeriodEnd={salaryPeriod?.period_end}
                  salaryPeriodDisplay={salaryPeriod?.display_text}
                />
              </CardContent>
            </Card>

            <div className="overflow-x-auto -mx-3 px-3 sm:mx-0 sm:px-0">
              <AttendanceTable
                data={filteredData}
                showAllFeatures
                onDelete={handleDeleteAttendance}
                canDelete={canDelete('attendance')}
              />
            </div>
          </TabsContent>

          {canCreate('attendance') && (
            <TabsContent value="manual">
              <ManualEntry
                employees={employees}
                shifts={shifts}
                employeeSchedules={employeeSchedules}
                onSubmit={handleManualEntry}
                companySettings={companySettings}
                holidays={holidays}
              />
            </TabsContent>
          )}

          {canCreate('attendance') && (
            <TabsContent value="import">
              <ExcelImport onImport={handleExcelImport} />
            </TabsContent>
          )}

          {/* <TabsContent value="records">
            <AttendanceTable data={filteredData} showAllFeatures onDelete={handleDeleteAttendance} />
          </TabsContent> */}
        </Tabs>
      </div>
      <ToastContainer position="top-right" autoClose={3000} />
    </div>
  );
}
