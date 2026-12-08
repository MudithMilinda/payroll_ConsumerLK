import React, { useState, useEffect, useRef } from "react";
import axios from "api/axios";
import { Link } from "react-router-dom";
import { HolidayCalendar } from "components/ui/HolidayCalendar";
import {
  IconUsers,
  IconBuilding,
  IconClock,
  IconTrendingUp,
  IconCalendarMonth,
  IconLock,
  IconSun,
  IconSunHigh,
  IconSunset,
  IconMoon,
  IconUserPlus,
  IconUserX,
  IconCalendarEvent,
  IconFileSpreadsheet,
  IconSettings,
  IconBolt,
  IconChevronRight,
  IconArrowUpRight,
  IconReportMoney,
  IconDeviceLaptop,
  IconAlertTriangle,
} from "@tabler/icons-react";
import { AnimatedGaugeChart } from "components/AnimatedGaugeChart";
import { BirthdayReminders } from "components/BirthdayReminders";
import { UpcomingIncrements } from "components/UpcomingIncrements";
import RejoinRequests from "components/RejoinRequests";
import UnpunchedEmployeesTracker from "components/UnpunchedEmployeesTracker";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  LabelList,
  Legend,
} from "recharts";

export default function Dashboard() {
  const [employeeCount, setEmployeeCount] = useState(0);
  const [departments, setDepartments] = useState([]);
  const [attendanceData, setAttendanceData] = useState([]);
  const [overtimeData, setOvertimeData] = useState({ grand_total_hours: 0, branches: [] });
  const [deptLeaveLateData, setDeptLeaveLateData] = useState({
    totals: { leaves: 0, leave_days: 0, late: 0, late_minutes: 0, late_formatted: "0h 0m", active_departments: 0 },
    departments: [],
  });
  const [deptDateMode, setDeptDateMode] = useState("today");
  const [leaveLateLoading, setLeaveLateLoading] = useState(false);
  const [hoveredDept, setHoveredDept] = useState(null);
  const [popoverPos, setPopoverPos] = useState({ x: 200, y: 50 });
  const [popoverTab, setPopoverTab] = useState("all");
  const [pinnedDept, setPinnedDept] = useState(null);
  const leaveTimeoutRef = useRef(null);
  const chartBoxRef = useRef(null);
  const lastDeptRef = useRef(null);
  const [pendingSalaryCount, setPendingSalaryCount] = useState(0);
  const [pendingLoanCount, setPendingLoanCount] = useState(0);

  const getTodayDateStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const getDaysAgoStr = (days) => {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const todayStr = getTodayDateStr();
  const yesterdayStr = getDaysAgoStr(1);
  const twoDaysAgoStr = getDaysAgoStr(2);

  const [trackerDate, setTrackerDate] = useState(getTodayDateStr);
  const [unpunchedData, setUnpunchedData] = useState(null);
  const [unpunchedLoading, setUnpunchedLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [requiresDashboardBranchAccess, setRequiresDashboardBranchAccess] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [lockLoading, setLockLoading] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState("");
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  useEffect(() => {
    fetchAllData();
    const role = (localStorage.getItem("userRole") || "").toLowerCase();
    setIsAdmin(role === "admin" || role === "superadmin");
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setPinnedDept(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Helper to cross-reference and merge leave employees from department-leave-late into unpunchedData
  const enrichUnpunchedDataWithLeaves = (unpunched, deptData) => {
    if (!unpunched) return unpunched;
    const cloned = { ...unpunched, employees: [...(unpunched.employees || [])] };
    const empIdMap = new Map();
    cloned.employees.forEach((emp, index) => {
      empIdMap.set(Number(emp.id), index);
    });

    const deptList = deptData?.departments || [];
    for (const d of deptList) {
      const leaveList = d.leave_employees || [];
      for (const le of leaveList) {
        const empId = Number(le.employee_id);
        if (!empId) continue;

        const dayTypeLabel =
          le.days < 1 || String(le.days).includes("0.5") ? "half" : "full";

        if (empIdMap.has(empId)) {
          const idx = empIdMap.get(empId);
          cloned.employees[idx] = {
            ...cloned.employees[idx],
            is_on_leave: true,
            status_category: "leave",
            today_leave: cloned.employees[idx].today_leave || {
              employee_id: empId,
              leave_type: le.leave_type || "Leave",
              day_type: dayTypeLabel,
              reason: le.reason || "Approved Leave",
              total_days: le.days || 1,
            },
          };
        } else {
          // Employee was dropped by backend because they punched in (e.g. half-day leave like Mohamed Nular)
          const punchedInDept = (d.present_employees || []).some(
            (pe) => Number(pe.employee_id) === empId
          );
          cloned.employees.unshift({
            id: empId,
            employeeId: le.employeeId || "",
            name: le.name || `Employee #${empId}`,
            firstName: (le.name || "").split(" ")[0] || "",
            lastName: (le.name || "").split(" ").slice(1).join(" ") || "",
            department_name: d.dept_name || "Department",
            designation_name: "Staff",
            phone: "",
            punched_today: punchedInDept,
            has_schedule: true,
            status_category: "leave",
            is_on_leave: true,
            is_marked_absent: false,
            is_unassigned_schedule: false,
            absent_note: null,
            today_leave: {
              employee_id: empId,
              leave_type: le.leave_type || "Leave",
              day_type: dayTypeLabel,
              reason: le.reason || "Approved Leave",
              total_days: le.days || 1,
            },
            leave_summary: {
              total_allocated: 0,
              total_used: 0,
              total_remaining: 0,
              breakdown: [],
            },
          });
          empIdMap.set(empId, 0);
        }
      }
    }

    const leaveCount = cloned.employees.filter(
      (e) => e.status_category === "leave" || e.is_on_leave || e.today_leave
    ).length;
    cloned.on_leave_count = Math.max(Number(cloned.on_leave_count) || 0, leaveCount);

    return cloned;
  };

  const fetchAllData = async () => {
    try {
      const todayStr = getTodayDateStr();
      const results = await Promise.allSettled([
        axios.get("/dashboard/employees/count"),
        axios.get("/dashboard/departments"),
        axios.get("/dashboard/attendance/week"),
        axios.get("/dashboard/overtime/departments"),
        axios.get(`/dashboard/department-leave-late?period=today&date=${todayStr}`),
        axios.get("/dashboard/salaries/pending-count"),
        axios.get("/payroll/loan"),
        axios.get(`/dashboard/unpunched-today?date=${trackerDate || todayStr}`),
      ]);

      const [empRes, deptRes, attRes, otRes, deptLLRes, pendingRes, loanRes, unpunchedRes] = results;

      if (
        empRes.status === "rejected" &&
        empRes.reason?.response?.data?.code === "DASHBOARD_BRANCH_ACCESS_REQUIRED"
      ) {
        setRequiresDashboardBranchAccess(true);
        return;
      }

      if (empRes.status === "fulfilled" && empRes.value?.data?.total !== undefined) {
        setEmployeeCount(empRes.value.data.total);
      }
      if (deptRes.status === "fulfilled" && Array.isArray(deptRes.value?.data)) {
        setDepartments(deptRes.value.data);
      }
      if (attRes.status === "fulfilled" && Array.isArray(attRes.value?.data)) {
        setAttendanceData(attRes.value.data);
      }

      const deptLLData = (deptLLRes.status === "fulfilled" && deptLLRes.value?.data) ? deptLLRes.value.data : {
        totals: { leaves: 0, leave_days: 0, late: 0, late_minutes: 0, late_formatted: "0h 0m", active_departments: 0 },
        departments: [],
      };
      setDeptLeaveLateData(deptLLData);

      if (unpunchedRes.status === "fulfilled" && unpunchedRes.value?.data) {
        const enrichedUnpunched = enrichUnpunchedDataWithLeaves(unpunchedRes.value.data, deptLLData);
        setUnpunchedData(enrichedUnpunched || null);
        if (enrichedUnpunched?.total_active) {
          setEmployeeCount((prev) => prev || enrichedUnpunched.total_active);
        }
      }

      if (otRes.status === "fulfilled" && otRes.value?.data) {
        const otPayload = otRes.value.data;
        if (Array.isArray(otPayload)) {
          setOvertimeData({ grand_total_hours: 0, branches: [{ branch_name: "All", departments: otPayload, formatted: "0h 0m" }] });
        } else {
          setOvertimeData(otPayload);
        }
      }

      if (pendingRes.status === "fulfilled" && pendingRes.value?.data?.pendingCount !== undefined) {
        setPendingSalaryCount(pendingRes.value.data.pendingCount);
      }

      if (loanRes.status === "fulfilled" && Array.isArray(loanRes.value?.data)) {
        const loans = loanRes.value.data;
        const pendingLoans = loans.filter((l) => l.status === "pending").length;
        setPendingLoanCount(pendingLoans);
      }
    } catch (err) {
      console.error("Error fetching dashboard data:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchDeptLeaveLate = async (mode = deptDateMode, dateOverride = null) => {
    try {
      setLeaveLateLoading(true);
      let targetDate = dateOverride;
      if (!targetDate) {
        if (mode === "yesterday") targetDate = yesterdayStr;
        else if (mode === "twoDaysAgo") targetDate = twoDaysAgoStr;
        else targetDate = todayStr;
      }
      const res = await axios.get(`/dashboard/department-leave-late?period=today&date=${targetDate}`);
      const dData = res.data || {
        totals: { present: 0, leaves: 0, leave_days: 0, late: 0, late_minutes: 0, late_formatted: "0h 0m", active_departments: 0 },
        departments: [],
      };
      setDeptLeaveLateData(dData);
      setUnpunchedData((prev) => enrichUnpunchedDataWithLeaves(prev, dData));
    } catch (err) {
      console.error("Error fetching department leave & late:", err);
    } finally {
      setLeaveLateLoading(false);
    }
  };

  const fetchUnpunchedData = async (dateParam) => {
    try {
      setUnpunchedLoading(true);
      const target = dateParam || trackerDate || getTodayDateStr();
      const [unpunchedRes, deptLLRes] = await Promise.all([
        axios.get(`/dashboard/unpunched-today?date=${target}`),
        axios.get(`/dashboard/department-leave-late?period=today&date=${target}`).catch(() => null),
      ]);
      const enriched = enrichUnpunchedDataWithLeaves(
        unpunchedRes.data,
        deptLLRes?.data || deptLeaveLateData
      );
      setUnpunchedData(enriched || null);
    } catch (err) {
      console.error("Error refreshing unpunched data:", err);
    } finally {
      setUnpunchedLoading(false);
    }
  };

  const handleTrackerDateChange = (newDateStr) => {
    setTrackerDate(newDateStr);
    fetchUnpunchedData(newDateStr);
  };

  const handleLockMonth = async () => {
    if (!selectedMonth || !selectedYear) { alert("Please select a month and year first!"); return; }
    const today = new Date();
    const chosenDate = new Date(`${selectedYear}-${selectedMonth}-01`);
    if (chosenDate >= new Date(today.getFullYear(), today.getMonth(), 1)) {
      alert("You can only lock past months, not current or future months."); return;
    }
    try {
      setLockLoading(true);
      const res = await axios.post("/month-end/lock", { month: parseInt(selectedMonth), year: selectedYear });
      alert(res.data.message || "Month locked successfully!");
    } catch (err) {
      alert("Failed to lock the month!");
    } finally {
      setLockLoading(false);
    }
  };

  const getGreeting = () => {
    const h = new Date().getHours();


    if (h < 6 || h >= 20) {
      return {
        text: "Good Night",
        sub: "Rest well and recharge for tomorrow.",
        Icon: IconMoon
      };
    }

    if (h < 12) {
      return {
        text: "Good Morning",
        sub: "Start your day with clarity and purpose.",
        Icon: IconSun
      };
    }

    if (h < 17) {
      return {
        text: "Good Afternoon",
        sub: "Keep the momentum going strong.",
        Icon: IconSunHigh
      };
    }

    return {
      text: "Good Evening",
      sub: "Wrapping up — great work today.",
      Icon: IconSunset
    };
  };

  const getBarGradient = (pct) => {
    if (pct >= 80) return "linear-gradient(to top, #10b981, #34d399)";
    if (pct >= 50) return "linear-gradient(to top, #f59e0b, #fcd34d)";
    return "linear-gradient(to top, #ef4444, #fca5a5)";
  };

  const formatHours = (d) => {
    if (!d) return "0h 0m";
    return `${Math.floor(d)}h ${Math.round((d * 60) % 60)}m`;
  };

  const getDeptShortName = (name = "") => {
    const n = (name || "").trim();
    if (/human resource/i.test(n)) return "HR";
    if (/maintainance|maintenance/i.test(n)) return "Maint";
    if (/account/i.test(n)) return "Accounts";
    if (/^it\b/i.test(n)) return "IT";
    if (/transpotation|transport/i.test(n)) return "Transport";
    if (/whole\s*sale/i.test(n)) return "Wholesale";
    if (/retail\s*0?1/i.test(n)) return "Retail 1";
    if (/retail\s*0?2/i.test(n)) return "Retail 2";
    if (/store\s*0?1/i.test(n)) return "Store 1";
    if (/store\s*0?2/i.test(n)) return "Store 2";
    if (/enderamulla/i.test(n)) return "Enderam.";
    if (/peliyagoda/i.test(n)) return "Peliyagoda";
    if (/banquet/i.test(n)) return "Banquet";
    if (/sales/i.test(n)) return "Sales";
    if (/head office/i.test(n)) return "Head Off";

    const cleaned = n.replace(/Department/gi, "").replace(/Location/gi, "").trim();
    return cleaned.length > 8 ? cleaned.slice(0, 7) + "." : cleaned;
  };

  const renderDeptAxisTick = (props) => {
    const { x, y, payload, index } = props;
    const depts = deptLeaveLateData.departments || [];
    const targetDept =
      depts[index] ||
      depts.find(
        (d) => getDeptShortName(d.dept_name) === payload.value || d.dept_name === payload.value
      );

    return (
      <g
        transform={`translate(${x},${y})`}
        style={{ cursor: "pointer" }}
        onClick={(e) => {
          e.stopPropagation();
          if (targetDept) {
            setPinnedDept(targetDept);
            setPopoverTab("all");
          }
        }}
      >
        <title>{targetDept ? `Click to view ${targetDept.dept_name} staff, leave reasons & late notes` : payload.value}</title>
        <text
          x={0}
          y={0}
          dy={9}
          textAnchor="end"
          fill="#1e293b"
          transform="rotate(-38)"
          fontSize={8.5}
          fontWeight={800}
          className="dept-tick-text"
          style={{ transition: "all 0.15s ease", cursor: "pointer" }}
        >
          {payload.value}
        </text>
      </g>
    );
  };

  const currentMonth = new Date().toLocaleString("en-US", { month: "long", year: "numeric" });
  const { text: greetText, sub: greetSub, Icon: GreetIcon } = getGreeting();
  // Aliases used in the header section
  const greeting = greetText;
  const subtitle = greetSub;



  const getDateLabelSuffix = () => {
    if (!trackerDate || trackerDate === todayStr) return "Today";
    if (trackerDate === yesterdayStr) return "Yesterday";
    if (trackerDate === twoDaysAgoStr) return "2 Days Before";
    try {
      const d = new Date(trackerDate + "T00:00:00");
      return d.toLocaleDateString("en-US", { day: "2-digit", month: "short" });
    } catch {
      return trackerDate;
    }
  };

  const dateSuffix = getDateLabelSuffix();

  const totalActiveCount = Number(employeeCount || unpunchedData?.total_active || 0);
  const presentCountNum = Number(
    unpunchedData?.punched_count !== undefined
      ? unpunchedData.punched_count
      : trackerDate === todayStr
        ? (attendanceData.find((d) => d.date === todayStr)?.present_count ?? 0)
        : 0
  );
  const notPunchedCountNum = Number(
    unpunchedData?.not_punched_count !== undefined
      ? unpunchedData.not_punched_count
      : (unpunchedData?.unpunched_count || 0)
  );
  const absentCountNum = Number(
    unpunchedData?.absent_count !== undefined ? unpunchedData.absent_count : 0
  );
  const onLeaveCountNum = Number(
    unpunchedData?.on_leave_count !== undefined ? unpunchedData.on_leave_count : 0
  );

  const pct = (val) => (totalActiveCount > 0 ? Math.min(100, Math.round((val / totalActiveCount) * 100)) : 0);
  const attendanceRate = pct(presentCountNum);
  const leaveRate = pct(onLeaveCountNum);
  const notPunchedRate = pct(notPunchedCountNum);
  const absentRate = pct(absentCountNum);

  const stats = [
    {
      label: "Total Employees",
      value: totalActiveCount,
      icon: IconUsers,
      pctValue: 100,
      trendText: "100%",
      trendSub: "active headcount",
      accentBar: "bg-gradient-to-r from-blue-600 to-indigo-500",
      glowClass: "from-blue-500/[0.06] via-transparent to-transparent",
      iconClass: "bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/25",
      pillClass: "bg-blue-50 text-blue-700 border-blue-200/80",
    },
    {
      label: dateSuffix === "Today" ? "Present Today" : `Present (${dateSuffix})`,
      value: unpunchedLoading ? "…" : presentCountNum,
      icon: IconClock,
      pctValue: attendanceRate,
      trendText: unpunchedLoading ? "…" : `${attendanceRate}%`,
      trendSub: "attendance rate",
      accentBar: "bg-gradient-to-r from-emerald-500 to-teal-400",
      glowClass: "from-emerald-500/[0.06] via-transparent to-transparent",
      iconClass: "bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/25",
      pillClass: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    },
    {
      label: dateSuffix === "Today" ? "Not Punched" : `No Punch (${dateSuffix})`,
      value: unpunchedLoading ? "…" : notPunchedCountNum,
      icon: IconUserX,
      pctValue: notPunchedRate,
      trendText: unpunchedLoading ? "…" : `${notPunchedRate}%`,
      trendSub: "pending check-in",
      accentBar: "bg-gradient-to-r from-amber-500 to-orange-400",
      glowClass: "from-amber-500/[0.07] via-transparent to-transparent",
      iconClass: "bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/25",
      pillClass: "bg-amber-50 text-amber-800 border-amber-200/80",
      onClick: () => {
        document.getElementById("unpunched-tracker-section")?.scrollIntoView({ behavior: "smooth" });
      },
    },
    {
      label: dateSuffix === "Today" ? "Absent" : `Absent (${dateSuffix})`,
      value: unpunchedLoading ? "…" : absentCountNum,
      icon: IconAlertTriangle,
      pctValue: absentRate,
      trendText: unpunchedLoading ? "…" : `${absentRate}%`,
      trendSub: "absent staff",
      accentBar: "bg-gradient-to-r from-rose-500 to-red-500",
      glowClass: "from-rose-500/[0.06] via-transparent to-transparent",
      iconClass: "bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-md shadow-rose-500/25",
      pillClass: "bg-rose-50 text-rose-700 border-rose-200/80",
      onClick: () => {
        document.getElementById("unpunched-tracker-section")?.scrollIntoView({ behavior: "smooth" });
      },
    },
    {
      label: dateSuffix === "Today" ? "On Leave" : `On Leave (${dateSuffix})`,
      value: unpunchedLoading ? "…" : onLeaveCountNum,
      icon: IconCalendarEvent,
      pctValue: leaveRate,
      trendText: unpunchedLoading ? "…" : `${leaveRate}%`,
      trendSub: "approved leave",
      accentBar: "bg-gradient-to-r from-sky-500 to-cyan-400",
      glowClass: "from-sky-500/[0.06] via-transparent to-transparent",
      iconClass: "bg-gradient-to-br from-sky-500 to-blue-500 text-white shadow-md shadow-sky-500/25",
      pillClass: "bg-sky-50 text-sky-700 border-sky-200/80",
      onClick: () => {
        document.getElementById("unpunched-tracker-section")?.scrollIntoView({ behavior: "smooth" });
      },
    },
  ];

  const donutRadius = 56;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutTotal = Math.max(1, presentCountNum + onLeaveCountNum + absentCountNum + notPunchedCountNum);
  const segPresent = (presentCountNum / donutTotal) * donutCircumference;
  const segLeave = (onLeaveCountNum / donutTotal) * donutCircumference;
  const segOther = ((absentCountNum + notPunchedCountNum) / donutTotal) * donutCircumference;
  const attendanceStatusLabel =
    attendanceRate >= 85 ? "Strong Attendance" : attendanceRate >= 60 ? "Moderate Concern" : "Needs Attention";

  const quickActions = [
    { title: "Employees", desc: "Directory", href: "/employee", Icon: IconUserPlus, iconBg: "bg-blue-50 text-blue-600 border-blue-200/70 group-hover:bg-blue-600 group-hover:text-white" },
    { title: "Attendance", desc: "Daily logs", href: "/attendance/management", Icon: IconCalendarEvent, iconBg: "bg-indigo-50 text-indigo-600 border-indigo-200/70 group-hover:bg-indigo-600 group-hover:text-white" },
    { title: "Paysheets", desc: "Salaries", href: "/Paysheet", Icon: IconFileSpreadsheet, iconBg: "bg-emerald-50 text-emerald-600 border-emerald-200/70 group-hover:bg-emerald-600 group-hover:text-white" },
    { title: "Reports", desc: "Analytics", href: "/Report", Icon: IconReportMoney, iconBg: "bg-amber-50 text-amber-600 border-amber-200/70 group-hover:bg-amber-500 group-hover:text-white" },
    { title: "Assets", desc: "Inventory", href: "/inventory/assets", Icon: IconDeviceLaptop, iconBg: "bg-rose-50 text-rose-600 border-rose-200/70 group-hover:bg-rose-600 group-hover:text-white" },
    { title: "Settings", desc: "System", href: "/companysetting", Icon: IconSettings, iconBg: "bg-violet-50 text-violet-600 border-violet-200/70 group-hover:bg-violet-600 group-hover:text-white" },
  ];

  if (loading) {
    return (
      <div className="-mt-1 sm:-mt-2 space-y-4 pb-6">
        <div className="h-12 rounded-xl bg-slate-200/60 animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-4">
          <div className="h-80 rounded-xl bg-white border border-slate-200 animate-pulse" />
          <div className="h-80 rounded-xl bg-white border border-slate-200 animate-pulse" />
        </div>
      </div>
    );
  }

  if (requiresDashboardBranchAccess) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-7 text-center shadow-sm">
          <h1 className="text-xl font-bold text-amber-900">Dashboard branch access is required</h1>
          <p className="mt-2 text-sm leading-6 text-amber-800">
            A dashboard page permission was granted, but no branch has been assigned for Dashboard.
            Ask an administrator to select the permitted branches in Branch Permission.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative -mt-1 sm:-mt-2 min-h-full pb-5 space-y-4 overflow-x-clip">

      <style>{`
        @keyframes fadeUp { from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)} }
        @keyframes livePulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:0.45;transform:scale(1.4)} }
        @keyframes actionGlow {
          0%, 100% { box-shadow: 0 0 0 0 rgba(244, 63, 94, 0.35), 0 10px 28px -6px rgba(244, 63, 94, 0.22); }
          50% { box-shadow: 0 0 0 6px rgba(244, 63, 94, 0), 0 12px 32px -4px rgba(244, 63, 94, 0.32); }
        }
        .action-highlight-card {
          animation: actionGlow 2.4s ease-in-out infinite;
        }

        .dept-tick-text:hover { fill: #2563eb !important; text-decoration: underline; font-weight: 800 !important; cursor: pointer; }
        .live-dot { animation: livePulse 2s ease-in-out infinite; }

        .anim-1{animation:fadeUp .25s .00s both}
        .anim-2{animation:fadeUp .25s .03s both}
        .anim-3{animation:fadeUp .25s .06s both}
        .anim-4{animation:fadeUp .25s .09s both}
        .anim-5{animation:fadeUp .25s .12s both}
        .anim-6{animation:fadeUp .25s .15s both}
        .anim-7{animation:fadeUp .25s .18s both}

        .glass-card {
          background: rgba(255, 255, 255, 0.96);
          border: 1px solid rgba(226, 232, 240, 0.9);
          box-shadow: 0 2px 12px -4px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.03);
        }

        .glass-pill {
          background: #f1f5f9;
          border: 1px solid #e2e8f0;
        }

        @keyframes radiantFlow {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        @keyframes radiantSweep {
          0% { left: -35%; }
          100% { left: 105%; }
        }
        .greeting-title {
          font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;
          font-style: italic;
          letter-spacing: -0.02em;
        }
        .radiant-underline {
          background: linear-gradient(90deg, rgba(37, 99, 235, 0.65) 0%, rgba(99, 102, 241, 0.55) 35%, rgba(14, 165, 233, 0.55) 70%, rgba(37, 99, 235, 0.65) 100%);
          background-size: 200% 100%;
          animation: radiantFlow 9s ease-in-out infinite;
          overflow: hidden;
        }
        .radiant-underline::after {
          content: "";
          position: absolute;
          top: 0;
          left: -35%;
          width: 30%;
          height: 100%;
          background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.45) 50%, transparent 100%);
          animation: radiantSweep 7s ease-in-out infinite;
        }
        .radiant-shade {
          position: absolute;
          bottom: 0;
          left: -35%;
          width: 45%;
          height: 28px;
          background: radial-gradient(ellipse at 50% 100%, rgba(37, 99, 235, 0.09) 0%, rgba(99, 102, 241, 0.04) 50%, transparent 80%);
          filter: blur(8px);
          animation: radiantSweep 7s ease-in-out infinite;
        }

        .chart-card {
          background: rgba(255, 255, 255, 0.98);
          border-radius: 16px;
          border: 1px solid rgba(226, 232, 240, 0.9);
          box-shadow: 0 2px 14px -4px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.03);
          overflow: hidden;
        }
        .chart-card.dept-chart-card {
          overflow: visible !important;
        }
        .recharts-tooltip-wrapper {
          pointer-events: auto !important;
          z-index: 999999 !important;
        }
        .recharts-tooltip-wrapper:hover {
          visibility: visible !important;
          opacity: 1 !important;
          display: block !important;
        }
        .dept-popover-list::-webkit-scrollbar {
          width: 5px;
        }
        .dept-popover-list::-webkit-scrollbar-track {
          background: #1e293b;
          border-radius: 4px;
        }
        .dept-popover-list::-webkit-scrollbar-thumb {
          background: #475569;
          border-radius: 4px;
        }
        .dept-popover-list::-webkit-scrollbar-thumb:hover {
          background: #64748b;
        }
      `}</style>

      {/* ════════════════════════════════════════
          1. CLEAN WHITE GREETING HEADER WITH RADIANT UNDERLINE
      ════════════════════════════════════════ */}
      <div className="anim-1 relative z-10 glass-card overflow-hidden rounded-2xl px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Soft static bottom wash + subtle moving radiant shade */}
        <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-6 bg-gradient-to-t from-blue-500/[0.04] to-transparent" />
        <div className="radiant-shade pointer-events-none" />
        {/* Subtle radiant gradient underline */}
        <div className="radiant-underline pointer-events-none absolute bottom-0 left-0 right-0 h-[2.5px]" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
            <GreetIcon className="w-5 h-5" strokeWidth={2} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="greeting-title text-[21px] font-extrabold text-slate-900 leading-tight">
                {greeting}
              </h1>
              <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200/80 rounded-full px-2.5 py-0.5">
                <span className="live-dot w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Live
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200/80 rounded-full px-2.5 py-0.5">
                <IconCalendarMonth className="w-3.5 h-3.5 text-blue-600" />
                {currentMonth}
              </span>
            </div>
            <p className="text-[12.5px] text-slate-500 mt-0.5">{subtitle}</p>
          </div>
        </div>

        {/* Right: Clean Date & Lock Controls */}
        <div className="relative z-10 flex flex-wrap items-center gap-2">
          <div className="glass-pill inline-flex items-center p-0.5 rounded-full gap-0.5">
            <button
              onClick={() => handleTrackerDateChange(todayStr)}
              className={`px-3 py-1 rounded-full text-[12px] font-semibold transition-all cursor-pointer ${trackerDate === todayStr
                ? "bg-blue-600 text-white shadow-sm shadow-blue-600/30"
                : "text-slate-700 hover:text-blue-700"
                }`}
            >
              Today
            </button>
            <button
              onClick={() => handleTrackerDateChange(yesterdayStr)}
              className={`px-3 py-1 rounded-full text-[12px] font-semibold transition-all cursor-pointer ${trackerDate === yesterdayStr
                ? "bg-blue-600 text-white shadow-sm shadow-blue-600/30"
                : "text-slate-700 hover:text-blue-700"
                }`}
            >
              Yesterday
            </button>
            <button
              onClick={() => handleTrackerDateChange(twoDaysAgoStr)}
              className={`px-3 py-1 rounded-full text-[12px] font-semibold transition-all cursor-pointer ${trackerDate === twoDaysAgoStr
                ? "bg-blue-600 text-white shadow-sm shadow-blue-600/30"
                : "text-slate-700 hover:text-blue-700"
                }`}
            >
              2 Days
            </button>
          </div>

          <input
            type="date"
            value={trackerDate}
            max={todayStr}
            onChange={(e) => e.target.value && handleTrackerDateChange(e.target.value)}
            className="h-8 text-[12px] font-semibold rounded-full border border-blue-200/80 bg-blue-50/50 text-slate-800 px-3 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />

          {isAdmin && (
            <div className="glass-pill inline-flex items-center gap-1 rounded-full p-0.5">
              <select
                className="bg-white text-[12px] font-semibold text-slate-800 cursor-pointer focus:outline-none px-2.5 py-1 rounded-full border border-slate-200/80"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
              >
                <option value="">Month</option>
                {Array.from({ length: 12 }, (_, i) => {
                  const m = (i + 1).toString().padStart(2, "0");
                  return (
                    <option key={m} value={m}>
                      {new Date(2000, i).toLocaleString("en-US", { month: "short" })}
                    </option>
                  );
                })}
              </select>

              <select
                className="bg-white text-[12px] font-semibold text-slate-800 cursor-pointer focus:outline-none px-2.5 py-1 rounded-full border border-slate-200/80"
                value={selectedYear}
                onChange={(e) => setSelectedYear(parseInt(e.target.value))}
              >
                {Array.from({ length: 5 }, (_, i) => {
                  const y = new Date().getFullYear() - i;
                  return (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  );
                })}
              </select>

              <button
                onClick={handleLockMonth}
                disabled={lockLoading}
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-white bg-slate-950 hover:bg-slate-800 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none rounded-full px-3 py-1 shadow-sm transition-all cursor-pointer"
              >
                <IconLock className="w-3.5 h-3.5" />
                {lockLoading ? "…" : "Lock"}
              </button>
            </div>
          )}
        </div>
      </div>

      {isAdmin && <div className="relative z-10"><RejoinRequests onAction={fetchAllData} /></div>}

      {/* ════════════════════════════════════════
          2. MODERN BENTO KPI ROW (5 CARDS)
      ════════════════════════════════════════ */}
      <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {stats.map((s, i) => {
          const Icon = s.icon;
          return (
            <div
              key={i}
              onClick={s.onClick}
              className={`anim-${i + 2} glass-card group relative overflow-hidden rounded-2xl px-4 py-3.5 transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_14px_28px_-10px_rgba(15,23,42,0.12)] ${s.onClick ? "cursor-pointer" : "cursor-default"}`}
            >
              <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${s.glowClass}`} />

              <div className="relative z-10 flex items-center justify-between gap-2 mb-3">
                <span className="text-[12px] font-semibold text-slate-600 truncate">
                  {s.label}
                </span>
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${s.iconClass}`}>
                  <Icon className="w-4 h-4" strokeWidth={2} />
                </div>
              </div>

              <div className="relative z-10 flex items-baseline justify-between gap-2 mb-2.5">
                <span className="text-[26px] font-extrabold tracking-tight text-slate-950 tabular-nums leading-none">
                  {s.value}
                </span>
                {s.onClick && (
                  <span className="w-6 h-6 rounded-full bg-slate-100/80 group-hover:bg-blue-600 group-hover:text-white text-slate-400 flex items-center justify-center transition-colors shrink-0">
                    <IconArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>

              <div className="relative z-10 flex items-center gap-1.5 text-[11px] truncate mb-2.5">
                <span className={`inline-flex items-center px-1.5 py-0.5 rounded-md border font-semibold text-[10.5px] leading-none ${s.pillClass}`}>
                  {s.trendText}
                </span>
                <span className="text-slate-500 font-medium truncate">{s.trendSub}</span>
              </div>

              <div className="relative z-10 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${s.accentBar}`}
                  style={{ width: `${Math.max(4, Math.min(100, Number(s.pctValue) || 0))}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* ════════════════════════════════════════
          3. MAIN 2-COLUMN GLASSMORPHISM GRID
      ════════════════════════════════════════ */}
      <div className="relative z-10 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">

        {/* ── LEFT COLUMN: ANALYTICS + TRACKER ── */}
        <div className="flex flex-col gap-4 min-w-0">

          {/* DEPARTMENT-WISE ATTENDANCE BAR GRAPH */}
          <div className="chart-card dept-chart-card anim-4 w-full flex flex-col relative z-[2]">
            <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <IconTrendingUp className="w-4 h-4" strokeWidth={2} />
                </div>
                <h2 className="text-[14.5px] font-bold text-slate-950 tracking-tight">
                  Department Attendance Metrics
                </h2>
                {leaveLateLoading && (
                  <span className="text-[11px] text-blue-600 font-semibold">Updating…</span>
                )}
              </div>

              {/* Glass Segmented Filter */}
              <div className="glass-pill inline-flex items-center p-0.5 rounded-xl gap-0.5">
                <button
                  onClick={() => {
                    setDeptDateMode("today");
                    fetchDeptLeaveLate("today", todayStr);
                  }}
                  title={`View Today's metrics (${todayStr})`}
                  className={`px-2.5 py-1 rounded-lg text-[11.5px] font-semibold transition-all cursor-pointer ${deptDateMode === "today"
                    ? "bg-blue-600 text-white shadow-sm shadow-blue-600/30"
                    : "text-slate-700 hover:text-blue-700"
                    }`}
                >
                  Today
                </button>
                <button
                  onClick={() => {
                    setDeptDateMode("yesterday");
                    fetchDeptLeaveLate("yesterday", yesterdayStr);
                  }}
                  title={`View Yesterday's metrics (${yesterdayStr})`}
                  className={`px-2.5 py-1 rounded-lg text-[11.5px] font-semibold transition-all cursor-pointer ${deptDateMode === "yesterday"
                    ? "bg-blue-600 text-white shadow-sm shadow-blue-600/30"
                    : "text-slate-700 hover:text-blue-700"
                    }`}
                >
                  Yesterday
                </button>
                <button
                  onClick={() => {
                    setDeptDateMode("twoDaysAgo");
                    fetchDeptLeaveLate("twoDaysAgo", twoDaysAgoStr);
                  }}
                  title={`View Day Before Yesterday's metrics (${twoDaysAgoStr})`}
                  className={`px-2.5 py-1 rounded-lg text-[11.5px] font-semibold transition-all cursor-pointer ${deptDateMode === "twoDaysAgo"
                    ? "bg-blue-600 text-white shadow-sm shadow-blue-600/30"
                    : "text-slate-700 hover:text-blue-700"
                    }`}
                >
                  Day Before
                </button>
              </div>
            </div>

            <div ref={chartBoxRef} className="px-4 py-3 flex-1 flex flex-col overflow-visible relative">
              {/* Frosted Glass Color-Coded Pill Summary Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-2 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-400/30 text-emerald-800 backdrop-blur-sm">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span className="font-medium">Present</span>
                    <strong className="font-bold tabular-nums">{deptLeaveLateData.totals?.present || 0}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-400/30 text-amber-800 backdrop-blur-sm">
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    <span className="font-medium">Late</span>
                    <strong className="font-bold tabular-nums">
                      {deptLeaveLateData.totals?.late || 0}
                      <span className="text-[10.5px] font-semibold ml-1 opacity-80">
                        ({deptLeaveLateData.totals?.late_formatted || "0h 0m"})
                      </span>
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/10 border border-rose-400/30 text-rose-800 backdrop-blur-sm">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    <span className="font-medium">Absent</span>
                    <strong className="font-bold tabular-nums">{deptLeaveLateData.totals?.absent || 0}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/10 border border-sky-400/30 text-sky-800 backdrop-blur-sm">
                    <span className="w-2 h-2 rounded-full bg-sky-500" />
                    <span className="font-medium">Leaves</span>
                    <strong className="font-bold tabular-nums">
                      {deptLeaveLateData.totals?.leaves || 0}
                      <span className="text-[10.5px] font-semibold ml-1 opacity-80">
                        ({deptLeaveLateData.totals?.leave_days || 0}d)
                      </span>
                    </strong>
                  </span>
                </div>

                <span className="glass-pill inline-flex items-center px-2.5 py-0.5 rounded-lg text-[11px] font-semibold text-slate-700 tabular-nums">
                  {deptLeaveLateData.departments?.length || 15} Depts
                </span>
              </div>

              {(() => {
                const depts = deptLeaveLateData.departments || [];

                if (depts.length === 0) {
                  return (
                    <div style={{ textAlign: "center", color: "#94a3b8", padding: "40px 0", fontSize: "0.8rem" }}>
                      No department attendance data found.
                    </div>
                  );
                }

                const chartItems = depts.map((d) => ({
                  ...d,
                  shortName: getDeptShortName(d.dept_name),
                }));

                const renderDeptDetails = (d) => {
                  if (!d) return null;
                  const presentList = d.present_employees || [];
                  const lateList = d.late_employees || [];
                  const absentList = d.absent_employees || [];
                  const leaveList = d.leave_employees || [];
                  const totalStaff = d.total_employees || (presentList.length + absentList.length + leaveList.length);

                  const dateLabel =
                    deptDateMode === "today"
                      ? `Today (${todayStr})`
                      : deptDateMode === "yesterday"
                        ? `Yesterday (${yesterdayStr})`
                        : `Day Before (${twoDaysAgoStr})`;

                  return (
                    <div style={{ display: "flex", flexDirection: "column", height: "100%", maxHeight: "88vh", overflow: "hidden" }}>
                      {/* Modal Header */}
                      <div style={{
                        padding: "14px 18px",
                        background: "linear-gradient(180deg, #1e293b 0%, #0f172a 100%)",
                        borderBottom: "1px solid #334155",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                      }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            <span style={{ fontWeight: 800, color: "#38bdf8", fontSize: "0.98rem", letterSpacing: "-0.2px" }}>
                              🏢 {d.dept_name}
                            </span>
                            <span style={{
                              fontSize: "0.62rem",
                              background: "rgba(56, 189, 248, 0.15)",
                              color: "#38bdf8",
                              border: "1px solid rgba(56, 189, 248, 0.35)",
                              padding: "1.5px 7px",
                              borderRadius: 4,
                              fontWeight: 700,
                            }}>
                              {dateLabel}
                            </span>
                          </div>
                          <span style={{ fontSize: "0.68rem", color: "#94a3b8" }}>
                            Attendance & Leave Details • Total Department Staff: <strong style={{ color: "#f8fafc" }}>{totalStaff}</strong>
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setPinnedDept(null)}
                          title="Close (Esc)"
                          style={{
                            background: "#334155",
                            color: "#f8fafc",
                            border: "1px solid #475569",
                            borderRadius: "50%",
                            width: 30,
                            height: 30,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            cursor: "pointer",
                            fontSize: "0.85rem",
                            fontWeight: 900,
                            lineHeight: 1,
                            transition: "all 0.15s ease",
                            flexShrink: 0,
                          }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = "#dc2626"; e.currentTarget.style.borderColor = "#ef4444"; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = "#334155"; e.currentTarget.style.borderColor = "#475569"; }}
                        >
                          ✕
                        </button>
                      </div>

                      {/* Summary Count Pills / Interactive Tabs (5 Tabs) */}
                      <div style={{
                        padding: "10px 18px",
                        background: "#0b1324",
                        borderBottom: "1px solid #1e293b",
                        display: "grid",
                        gridTemplateColumns: "repeat(5, 1fr)",
                        gap: 6,
                      }}>
                        {/* All Tab */}
                        <button
                          type="button"
                          onClick={() => setPopoverTab("all")}
                          style={{
                            background: popoverTab === "all" ? "rgba(56, 189, 248, 0.22)" : "rgba(30, 41, 59, 0.6)",
                            border: popoverTab === "all" ? "1.5px solid #38bdf8" : "1px solid #334155",
                            borderRadius: 8,
                            padding: "6px 4px",
                            fontSize: "0.66rem",
                            fontWeight: 800,
                            color: popoverTab === "all" ? "#38bdf8" : "#94a3b8",
                            cursor: "pointer",
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: 2,
                            transition: "all 0.15s ease",
                          }}
                        >
                          <span>👥 All Staff</span>
                          <span style={{ fontSize: "0.88rem", fontWeight: 900, color: "#ffffff" }}>
                            {presentList.length + absentList.length + leaveList.length}
                          </span>
                        </button>

                        {/* Present Tab */}
                        <button
                          type="button"
                          onClick={() => setPopoverTab("present")}
                          style={{
                            background: popoverTab === "present" ? "rgba(16, 185, 129, 0.25)" : "rgba(30, 41, 59, 0.6)",
                            border: popoverTab === "present" ? "1.5px solid #10b981" : "1px solid #334155",
                            borderRadius: 8,
                            padding: "6px 4px",
                            fontSize: "0.66rem",
                            fontWeight: 800,
                            color: popoverTab === "present" ? "#34d399" : "#a7f3d0",
                            cursor: "pointer",
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: 2,
                            transition: "all 0.15s ease",
                          }}
                        >
                          <span>🟢 Present</span>
                          <span style={{ fontSize: "0.88rem", fontWeight: 900, color: "#ffffff" }}>
                            {presentList.length}
                          </span>
                        </button>

                        {/* Late Tab */}
                        <button
                          type="button"
                          onClick={() => setPopoverTab("late")}
                          style={{
                            background: popoverTab === "late" ? "rgba(245, 158, 11, 0.25)" : "rgba(30, 41, 59, 0.6)",
                            border: popoverTab === "late" ? "1.5px solid #f59e0b" : "1px solid #334155",
                            borderRadius: 8,
                            padding: "6px 4px",
                            fontSize: "0.66rem",
                            fontWeight: 800,
                            color: popoverTab === "late" ? "#fbbf24" : "#fde68a",
                            cursor: "pointer",
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: 2,
                            transition: "all 0.15s ease",
                          }}
                        >
                          <span>🟡 Late</span>
                          <span style={{ fontSize: "0.88rem", fontWeight: 900, color: "#ffffff" }}>
                            {lateList.length}
                          </span>
                        </button>

                        {/* Absent Tab (Attendance) */}
                        <button
                          type="button"
                          onClick={() => setPopoverTab("absent")}
                          style={{
                            background: popoverTab === "absent" ? "rgba(239, 68, 68, 0.25)" : "rgba(30, 41, 59, 0.6)",
                            border: popoverTab === "absent" ? "1.5px solid #ef4444" : "1px solid #334155",
                            borderRadius: 8,
                            padding: "6px 4px",
                            fontSize: "0.66rem",
                            fontWeight: 800,
                            color: popoverTab === "absent" ? "#f87171" : "#fca5a5",
                            cursor: "pointer",
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: 2,
                            transition: "all 0.15s ease",
                          }}
                        >
                          <span>🔴 Absent</span>
                          <span style={{ fontSize: "0.88rem", fontWeight: 900, color: "#ffffff" }}>
                            {absentList.length}
                          </span>
                        </button>

                        {/* Leaves Tab (Approved/Pending Leave) */}
                        <button
                          type="button"
                          onClick={() => setPopoverTab("leaves")}
                          style={{
                            background: popoverTab === "leaves" ? "rgba(59, 130, 246, 0.25)" : "rgba(30, 41, 59, 0.6)",
                            border: popoverTab === "leaves" ? "1.5px solid #3b82f6" : "1px solid #334155",
                            borderRadius: 8,
                            padding: "6px 4px",
                            fontSize: "0.66rem",
                            fontWeight: 800,
                            color: popoverTab === "leaves" ? "#60a5fa" : "#93c5fd",
                            cursor: "pointer",
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: 2,
                            transition: "all 0.15s ease",
                          }}
                        >
                          <span>🔵 On Leave</span>
                          <span style={{ fontSize: "0.88rem", fontWeight: 900, color: "#ffffff" }}>
                            {leaveList.length}
                          </span>
                        </button>
                      </div>

                      {/* Scrollable Staff Records List */}
                      <div
                        className="dept-popover-list"
                        style={{
                          padding: "12px 18px",
                          overflowY: "auto",
                          flex: 1,
                          display: "flex",
                          flexDirection: "column",
                          gap: 12,
                        }}
                      >
                        {/* SECTION 1: PRESENT STAFF */}
                        {(popoverTab === "all" || popoverTab === "present") && (
                          <div>
                            <div style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              marginBottom: 6,
                              paddingBottom: 4,
                              borderBottom: "1px solid rgba(16, 185, 129, 0.2)",
                            }}>
                              <span style={{ fontSize: "0.72rem", fontWeight: 800, color: "#34d399", display: "flex", alignItems: "center", gap: 5 }}>
                                🟢 Present Staff Today ({presentList.length})
                              </span>
                              <span style={{ fontSize: "0.62rem", color: "#6ee7b7", fontWeight: 600 }}>
                                {presentList.length > 0 ? `${presentList.length} staff checked in` : "No check-ins"}
                              </span>
                            </div>

                            {presentList.length === 0 ? (
                              <div style={{ fontSize: "0.66rem", color: "#94a3b8", fontStyle: "italic", padding: "6px 0" }}>
                                No employees marked present today in this department.
                              </div>
                            ) : (
                              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                                {presentList.map((emp, idx) => (
                                  <div
                                    key={`pres-${idx}`}
                                    style={{
                                      background: "rgba(16, 185, 129, 0.08)",
                                      border: "1px solid rgba(16, 185, 129, 0.22)",
                                      padding: "7px 10px",
                                      borderRadius: 7,
                                      fontSize: "0.68rem",
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: 4,
                                    }}
                                  >
                                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                        <span style={{
                                          background: "#064e3b",
                                          color: "#a7f3d0",
                                          padding: "1.5px 6px",
                                          borderRadius: 4,
                                          fontWeight: 800,
                                          fontSize: "0.6rem",
                                        }}>
                                          {emp.employeeId || "—"}
                                        </span>
                                        <span style={{ fontWeight: 800, color: "#f8fafc" }}>{emp.name}</span>
                                      </div>
                                      <span style={{
                                        color: "#34d399",
                                        fontWeight: 700,
                                        fontSize: "0.64rem",
                                        background: "rgba(16, 185, 129, 0.16)",
                                        padding: "1px 6px",
                                        borderRadius: 4,
                                      }}>
                                        🕒 In: {emp.clock_in || "Present"}
                                      </span>
                                    </div>
                                    {emp.note && (
                                      <div style={{
                                        color: "#a7f3d0",
                                        fontSize: "0.62rem",
                                        background: "rgba(6, 78, 59, 0.35)",
                                        padding: "3px 7px",
                                        borderRadius: 4,
                                        borderLeft: "2px solid #10b981",
                                      }}>
                                        📝 Attendance Note: {emp.note}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* SECTION 2: LATE ARRIVALS & NOTES */}
                        {(popoverTab === "all" || popoverTab === "late") && (
                          <div>
                            <div style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              marginBottom: 6,
                              paddingBottom: 4,
                              borderBottom: "1px solid rgba(245, 158, 11, 0.25)",
                            }}>
                              <span style={{ fontSize: "0.72rem", fontWeight: 800, color: "#fbbf24", display: "flex", alignItems: "center", gap: 5 }}>
                                🟡 Late Arrivals & Notes ({lateList.length})
                              </span>
                              <span style={{ fontSize: "0.62rem", color: "#fde68a", fontWeight: 600 }}>
                                {lateList.length > 0 ? `${lateList.length} arrived late` : "No late arrivals"}
                              </span>
                            </div>

                            {lateList.length === 0 ? (
                              <div style={{ fontSize: "0.66rem", color: "#94a3b8", fontStyle: "italic", padding: "6px 0" }}>
                                🎉 Excellent! No employees arrived late in this department today.
                              </div>
                            ) : (
                              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                                {lateList.map((emp, idx) => (
                                  <div
                                    key={`late-${idx}`}
                                    style={{
                                      background: "rgba(245, 158, 11, 0.09)",
                                      border: "1px solid rgba(245, 158, 11, 0.3)",
                                      padding: "7px 10px",
                                      borderRadius: 7,
                                      fontSize: "0.68rem",
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: 4,
                                    }}
                                  >
                                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                        <span style={{
                                          background: "#78350f",
                                          color: "#fef08a",
                                          padding: "1.5px 6px",
                                          borderRadius: 4,
                                          fontWeight: 800,
                                          fontSize: "0.6rem",
                                        }}>
                                          {emp.employeeId || "—"}
                                        </span>
                                        <span style={{ fontWeight: 800, color: "#fef08a" }}>{emp.name}</span>
                                      </div>
                                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                        {emp.clock_in && (
                                          <span style={{ color: "#94a3b8", fontSize: "0.6rem" }}>
                                            In: {emp.clock_in}
                                          </span>
                                        )}
                                        <span style={{
                                          color: "#fbbf24",
                                          fontWeight: 800,
                                          fontSize: "0.64rem",
                                          background: "rgba(245, 158, 11, 0.2)",
                                          padding: "1.5px 6px",
                                          borderRadius: 4,
                                          border: "1px solid rgba(245, 158, 11, 0.35)",
                                        }}>
                                          ⏱️ Late {emp.late_formatted || `${emp.late_minutes}m`}
                                        </span>
                                      </div>
                                    </div>
                                    <div style={{
                                      color: "#fef08a",
                                      fontSize: "0.63rem",
                                      background: "rgba(120, 53, 15, 0.35)",
                                      padding: "4px 8px",
                                      borderRadius: 5,
                                      borderLeft: "2.5px solid #f59e0b",
                                      display: "flex",
                                      alignItems: "flex-start",
                                      gap: 5,
                                    }}>
                                      <span style={{ fontWeight: 800, color: "#fcd34d", flexShrink: 0 }}>📝 Late Reason / Note:</span>
                                      <span style={{ fontStyle: emp.note ? "normal" : "italic", color: emp.note ? "#fef08a" : "#ca8a04" }}>
                                        {emp.note ? emp.note : "No reason/note entered"}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* SECTION 3: ABSENT STAFF (MARKED IN ATTENDANCE) */}
                        {(popoverTab === "all" || popoverTab === "absent") && (
                          <div>
                            <div style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              marginBottom: 6,
                              paddingBottom: 4,
                              borderBottom: "1px solid rgba(239, 68, 68, 0.25)",
                            }}>
                              <span style={{ fontSize: "0.72rem", fontWeight: 800, color: "#f87171", display: "flex", alignItems: "center", gap: 5 }}>
                                🔴 Staff Marked Absent ({absentList.length})
                              </span>
                              <span style={{ fontSize: "0.62rem", color: "#fca5a5", fontWeight: 600 }}>
                                {absentList.length > 0 ? `${absentList.length} marked absent in attendance` : "0 absent"}
                              </span>
                            </div>

                            {absentList.length === 0 ? (
                              <div style={{ fontSize: "0.66rem", color: "#94a3b8", fontStyle: "italic", padding: "6px 0" }}>
                                🎉 No staff marked absent in this department today!
                              </div>
                            ) : (
                              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                                {absentList.map((emp, idx) => (
                                  <div
                                    key={`abs-${idx}`}
                                    style={{
                                      background: "rgba(239, 68, 68, 0.09)",
                                      border: "1px solid rgba(239, 68, 68, 0.3)",
                                      padding: "7px 10px",
                                      borderRadius: 7,
                                      fontSize: "0.68rem",
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: 4,
                                    }}
                                  >
                                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                        <span style={{
                                          background: "#7f1d1d",
                                          color: "#fee2e2",
                                          padding: "1.5px 6px",
                                          borderRadius: 4,
                                          fontWeight: 800,
                                          fontSize: "0.6rem",
                                        }}>
                                          {emp.employeeId || "—"}
                                        </span>
                                        <span style={{ fontWeight: 800, color: "#fca5a5" }}>{emp.name}</span>
                                      </div>
                                      <span style={{
                                        color: "#f87171",
                                        fontWeight: 800,
                                        fontSize: "0.64rem",
                                        background: "rgba(239, 68, 68, 0.2)",
                                        padding: "1.5px 6px",
                                        borderRadius: 4,
                                        border: "1px solid rgba(239, 68, 68, 0.35)",
                                      }}>
                                        📌 {emp.absent_type || "Absent"}
                                      </span>
                                    </div>

                                    {/* Note or Reason Display */}
                                    <div style={{
                                      color: "#fecaca",
                                      fontSize: "0.63rem",
                                      background: "rgba(127, 29, 29, 0.35)",
                                      padding: "5px 8px",
                                      borderRadius: 5,
                                      borderLeft: "2.5px solid #ef4444",
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: 2,
                                    }}>
                                      <div style={{ display: "flex", alignItems: "flex-start", gap: 5 }}>
                                        <span style={{ fontWeight: 800, color: "#f87171", flexShrink: 0 }}>
                                          📝 Attendance Note / Reason:
                                        </span>
                                        <span style={{ fontStyle: (emp.note || emp.reason) ? "normal" : "italic", color: (emp.note || emp.reason) ? "#fee2e2" : "#fca5a5" }}>
                                          {emp.note || emp.reason || "Marked absent in attendance"}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* SECTION 4: STAFF ON APPROVED LEAVE */}
                        {(popoverTab === "all" || popoverTab === "leaves") && (
                          <div>
                            <div style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              marginBottom: 6,
                              paddingBottom: 4,
                              borderBottom: "1px solid rgba(59, 130, 246, 0.25)",
                            }}>
                              <span style={{ fontSize: "0.72rem", fontWeight: 800, color: "#60a5fa", display: "flex", alignItems: "center", gap: 5 }}>
                                🔵 Staff on Approved Leave ({leaveList.length})
                              </span>
                              <span style={{ fontSize: "0.62rem", color: "#93c5fd", fontWeight: 600 }}>
                                {leaveList.length > 0 ? `${leaveList.length} on leave today` : "0 on leave"}
                              </span>
                            </div>

                            {leaveList.length === 0 ? (
                              <div style={{ fontSize: "0.66rem", color: "#94a3b8", fontStyle: "italic", padding: "6px 0" }}>
                                🎉 No staff on leave in this department today!
                              </div>
                            ) : (
                              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                                {leaveList.map((emp, idx) => (
                                  <div
                                    key={`lv-${idx}`}
                                    style={{
                                      background: "rgba(59, 130, 246, 0.09)",
                                      border: "1px solid rgba(59, 130, 246, 0.3)",
                                      padding: "7px 10px",
                                      borderRadius: 7,
                                      fontSize: "0.68rem",
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: 4,
                                    }}
                                  >
                                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                        <span style={{
                                          background: "#1e3a8a",
                                          color: "#dbeafe",
                                          padding: "1.5px 6px",
                                          borderRadius: 4,
                                          fontWeight: 800,
                                          fontSize: "0.6rem",
                                        }}>
                                          {emp.employeeId || "—"}
                                        </span>
                                        <span style={{ fontWeight: 800, color: "#bfdbfe" }}>{emp.name}</span>
                                      </div>
                                      <span style={{
                                        color: "#60a5fa",
                                        fontWeight: 800,
                                        fontSize: "0.64rem",
                                        background: "rgba(59, 130, 246, 0.2)",
                                        padding: "1.5px 6px",
                                        borderRadius: 4,
                                        border: "1px solid rgba(59, 130, 246, 0.35)",
                                      }}>
                                        📅 {emp.leave_type || "Leave"} {emp.days ? `(${emp.days}d)` : ""}
                                      </span>
                                    </div>

                                    {/* Leave Reason Display */}
                                    <div style={{
                                      color: "#dbeafe",
                                      fontSize: "0.63rem",
                                      background: "rgba(30, 58, 138, 0.35)",
                                      padding: "5px 8px",
                                      borderRadius: 5,
                                      borderLeft: "2.5px solid #3b82f6",
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: 2,
                                    }}>
                                      <div style={{ display: "flex", alignItems: "flex-start", gap: 5 }}>
                                        <span style={{ fontWeight: 800, color: "#60a5fa", flexShrink: 0 }}>
                                          📋 Leave Reason:
                                        </span>
                                        <span style={{ fontStyle: emp.reason ? "normal" : "italic", color: emp.reason ? "#dbeafe" : "#93c5fd" }}>
                                          {emp.reason || "Approved Leave"}
                                        </span>
                                      </div>
                                    </div>

                                    {emp.work_transfer_notes && (
                                      <div style={{
                                        color: "#93c5fd",
                                        fontSize: "0.6rem",
                                        background: "rgba(30, 58, 138, 0.2)",
                                        padding: "2px 6px",
                                        borderRadius: 4,
                                        fontStyle: "italic",
                                      }}>
                                        🔄 Handover / Transfer: {emp.work_transfer_notes}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Modal Footer */}
                      <div style={{
                        padding: "10px 18px",
                        background: "#080e1a",
                        borderTop: "1px solid #1e293b",
                        fontSize: "0.64rem",
                        color: "#94a3b8",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      }}>
                        <span>
                          💡 Click tabs above to filter • Press <strong style={{ color: "#e2e8f0" }}>Esc</strong> or click outside to close
                        </span>
                        <button
                          type="button"
                          onClick={() => setPinnedDept(null)}
                          style={{
                            background: "#1e293b",
                            color: "#f1f5f9",
                            border: "1px solid #334155",
                            borderRadius: 6,
                            padding: "4px 12px",
                            fontSize: "0.64rem",
                            fontWeight: 700,
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.background = "#334155"}
                          onMouseLeave={(e) => e.currentTarget.style.background = "#1e293b"}
                        >
                          Close [✕]
                        </button>
                      </div>
                    </div>
                  );
                };

                return (
                  <div style={{ display: "flex", flexDirection: "column", position: "relative" }}>
                    <style>{`
                      .dept-popover-list::-webkit-scrollbar {
                        width: 6px;
                      }
                      .dept-popover-list::-webkit-scrollbar-track {
                        background: #0f172a;
                        border-radius: 4px;
                      }
                      .dept-popover-list::-webkit-scrollbar-thumb {
                        background: #334155;
                        border-radius: 4px;
                      }
                      .dept-popover-list::-webkit-scrollbar-thumb:hover {
                        background: #475569;
                      }
                    `}</style>

                    <div style={{ width: "100%", height: 210, position: "relative" }}>
                      <ResponsiveContainer width="100%" height={210}>
                        <BarChart
                          data={chartItems}
                          margin={{ top: 12, right: 14, left: -22, bottom: 42 }}
                          barGap={2}
                          style={{ cursor: "pointer" }}
                          onClick={(state) => {
                            if (state && state.activePayload && state.activePayload.length) {
                              const d = state.activePayload[0].payload;
                              if (d && d.dept_name) {
                                setPinnedDept(d);
                                setPopoverTab("all");
                              }
                            }
                          }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                          <XAxis
                            dataKey="shortName"
                            tick={renderDeptAxisTick}
                            interval={0}
                            height={42}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            tick={{ fontSize: 9.5, fill: "#94a3b8" }}
                            axisLine={false}
                            tickLine={false}
                            allowDecimals={false}
                            domain={[0, (dataMax) => Math.max(dataMax + 4, 8)]}
                          />
                          {/* Column hover guide cursor - no annoying moving popup on hover! */}
                          <Tooltip
                            cursor={{ fill: "rgba(99, 102, 241, 0.08)", cursor: "pointer" }}
                            content={() => null}
                          />
                          <Bar
                            dataKey="present_count"
                            name="Present"
                            fill="#10b981"
                            radius={[3, 3, 0, 0]}
                            maxBarSize={14}

                            style={{ cursor: "pointer" }}
                            label={(props) => {
                              const { x, y, width, value } = props;
                              if (!value || Number(value) <= 0) return null;
                              return (
                                <text
                                  x={x + width / 2}
                                  y={Math.max(y - 4, 12)}
                                  fill="#047857"
                                  textAnchor="middle"
                                  fontSize={7.2}
                                  fontWeight={900}
                                >
                                  {`P-${value}`}
                                </text>
                              );
                            }}
                            onClick={(entry) => {
                              const raw = entry?.payload || entry;
                              if (raw && raw.dept_name) {
                                setPinnedDept(raw);
                                setPopoverTab("all");
                              }
                            }}
                          />
                          <Bar
                            dataKey="late_count"
                            name="Late Arrivals"
                            fill="#f59e0b"
                            radius={[3, 3, 0, 0]}
                            maxBarSize={14}

                            style={{ cursor: "pointer" }}
                            label={(props) => {
                              const { x, y, width, value } = props;
                              if (!value || Number(value) <= 0) return null;
                              return (
                                <text
                                  x={x + width / 2}
                                  y={Math.max(y - 4, 12)}
                                  fill="#b45309"
                                  textAnchor="middle"
                                  fontSize={7.2}
                                  fontWeight={900}
                                >
                                  {`L-${value}`}
                                </text>
                              );
                            }}
                            onClick={(entry) => {
                              const raw = entry?.payload || entry;
                              if (raw && raw.dept_name) {
                                setPinnedDept(raw);
                                setPopoverTab("all");
                              }
                            }}
                          />
                          <Bar
                            dataKey="absent_count"
                            name="Absent (Attendance)"
                            fill="#ef4444"
                            radius={[3, 3, 0, 0]}
                            maxBarSize={13}
                            style={{ cursor: "pointer" }}
                            label={(props) => {
                              const { x, y, width, value } = props;
                              if (!value || Number(value) <= 0) return null;
                              return (
                                <text
                                  x={x + width / 2}
                                  y={Math.max(y - 4, 12)}
                                  fill="#dc2626"
                                  textAnchor="middle"
                                  fontSize={7.2}
                                  fontWeight={900}
                                >
                                  {`A-${value}`}
                                </text>
                              );
                            }}
                            onClick={(entry) => {
                              const raw = entry?.payload || entry;
                              if (raw && raw.dept_name) {
                                setPinnedDept(raw);
                                setPopoverTab("absent");
                              }
                            }}
                          />
                          <Bar
                            dataKey="leave_count"
                            name="On Leave"
                            fill="#3b82f6"
                            radius={[3, 3, 0, 0]}
                            maxBarSize={13}
                            style={{ cursor: "pointer" }}
                            label={(props) => {
                              const { x, y, width, value } = props;
                              if (!value || Number(value) <= 0) return null;
                              return (
                                <text
                                  x={x + width / 2}
                                  y={Math.max(y - 4, 12)}
                                  fill="#2563eb"
                                  textAnchor="middle"
                                  fontSize={7.2}
                                  fontWeight={900}
                                >
                                  {`Lv-${value}`}
                                </text>
                              );
                            }}
                            onClick={(entry) => {
                              const raw = entry?.payload || entry;
                              if (raw && raw.dept_name) {
                                setPinnedDept(raw);
                                setPopoverTab("leaves");
                              }
                            }}
                          />
                        </BarChart>
                      </ResponsiveContainer>

                      {/* Modal Dialog: Shown when user clicks a bar on the chart */}
                      {pinnedDept && (
                        <div
                          onClick={() => setPinnedDept(null)}
                          style={{
                            position: "fixed",
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            background: "rgba(15, 23, 42, 0.7)",
                            backdropFilter: "blur(5px)",
                            WebkitBackdropFilter: "blur(5px)",
                            zIndex: 999999,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            padding: "16px",
                            animation: "fadeUp 0.18s ease-out",
                          }}
                        >
                          <div
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              background: "#0f172a",
                              color: "#ffffff",
                              borderRadius: 14,
                              boxShadow: "0 25px 60px -15px rgba(0,0,0,0.9), 0 0 25px rgba(56, 189, 248, 0.25)",
                              border: "1.5px solid #38bdf8",
                              width: "100%",
                              maxWidth: 560,
                              maxHeight: "88vh",
                              display: "flex",
                              flexDirection: "column",
                              overflow: "hidden",
                              position: "relative",
                            }}
                          >
                            {renderDeptDetails(pinnedDept)}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Chart Legend */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 text-[11.5px] text-slate-600 mt-2 pt-2.5 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-4">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                          <span className="font-semibold text-slate-700">P — Present</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
                          <span className="font-semibold text-slate-700">L — Late Arrivals</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
                          <span className="font-semibold text-slate-700">A — Absent / Leaves</span>
                        </div>
                      </div>

                      <span className="text-[11px] text-slate-500 font-medium">
                        Click any department name or bar to view Present, Late &amp; Leave details
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* 3. UNPUNCHED STAFF & LEAVE TRACKER (Today, Yesterday, Custom) */}
          <div className="anim-7">
            <UnpunchedEmployeesTracker
              data={unpunchedData}
              loading={unpunchedLoading}
              selectedDate={trackerDate}
              onDateChange={handleTrackerDateChange}
              onRefresh={() => fetchUnpunchedData(trackerDate)}
            />
          </div>

        </div>{/* end LEFT STACK */}


        {/* ── RIGHT SIDEBAR (FROSTED GLASS) ── */}
        <div className="flex flex-col gap-4">

          {/* 1. HIGHLIGHTED ACTION REQUIRED CARD */}
          {isAdmin && (pendingSalaryCount > 0 || pendingLoanCount > 0) && (
            <div className="anim-2 action-highlight-card relative overflow-hidden rounded-2xl border-[1.5px] border-rose-400/90 bg-gradient-to-br from-rose-50/90 via-white/80 to-orange-50/85 backdrop-blur-xl p-4">
              <div className="absolute top-0 left-0 right-0 h-[3.5px] bg-gradient-to-r from-rose-600 via-red-500 to-orange-500" />

              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-600 to-orange-500 text-white shadow-md shadow-rose-500/35 flex items-center justify-center shrink-0">
                    <IconBolt className="w-4 h-4" strokeWidth={2.2} />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-[14.5px] font-extrabold text-rose-950 tracking-tight leading-tight">
                        Action Required
                      </h3>
                      <span className="live-dot w-2 h-2 rounded-full bg-rose-600" />
                    </div>
                    <p className="text-[11px] font-semibold text-rose-700">
                      Urgent approvals awaiting sign-off
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-gradient-to-r from-rose-600 to-red-600 text-white shadow-sm shadow-rose-600/30 shrink-0">
                  {pendingSalaryCount + pendingLoanCount} Pending
                </span>
              </div>

              <div className="space-y-2">
                {pendingSalaryCount > 0 && (
                  <Link
                    to="/Paysheet"
                    className="group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white/90 border border-rose-200 hover:border-rose-400 hover:bg-white shadow-sm transition-all no-underline"
                  >
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-bold text-slate-950 truncate">
                        Approve Pending Paysheets
                      </p>
                      <p className="text-[11px] font-medium text-rose-700 truncate">
                        {pendingSalaryCount} salary records awaiting sign-off
                      </p>
                    </div>
                    <span className="text-[11px] font-bold text-white bg-slate-900 group-hover:bg-rose-600 px-3 py-1.5 rounded-lg shrink-0 shadow-sm transition-colors">
                      Review →
                    </span>
                  </Link>
                )}
                {pendingLoanCount > 0 && (
                  <Link
                    to="/payroll/loan"
                    className="group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white/90 border border-orange-200 hover:border-orange-400 hover:bg-white shadow-sm transition-all no-underline"
                  >
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-bold text-slate-950 truncate">
                        Approve Loan Requests
                      </p>
                      <p className="text-[11px] font-medium text-orange-700 truncate">
                        {pendingLoanCount} employee loans awaiting approval
                      </p>
                    </div>
                    <span className="text-[11px] font-bold text-white bg-slate-900 group-hover:bg-orange-600 px-3 py-1.5 rounded-lg shrink-0 shadow-sm transition-colors">
                      Review →
                    </span>
                  </Link>
                )}
              </div>
            </div>
          )}

          {/* 2. Attendance Summary Frosted Glass Donut Card */}
          <div className="anim-3 glass-card rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                  <IconClock className="w-4 h-4" strokeWidth={2} />
                </div>
                <h3 className="text-[14px] font-bold text-slate-950 tracking-tight">
                  Attendance Summary
                </h3>
              </div>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-500/10 text-blue-700 border border-blue-400/30">
                {dateSuffix}
              </span>
            </div>

            <div className="flex items-center justify-center py-2">
              <div className="relative w-40 h-40">
                <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90 drop-shadow-sm">
                  <circle
                    cx="80"
                    cy="80"
                    r={donutRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.7)"
                    strokeWidth="20"
                  />
                  {segPresent > 0 && (
                    <circle
                      cx="80"
                      cy="80"
                      r={donutRadius}
                      fill="none"
                      stroke="#2563eb"
                      strokeWidth="20"
                      strokeDasharray={`${Math.max(0, segPresent - 2)} ${donutCircumference}`}
                      strokeDashoffset={0}
                      className="transition-all duration-700"
                    />
                  )}
                  {segLeave > 0 && (
                    <circle
                      cx="80"
                      cy="80"
                      r={donutRadius}
                      fill="none"
                      stroke="#f59e0b"
                      strokeWidth="20"
                      strokeDasharray={`${Math.max(0, segLeave - 2)} ${donutCircumference}`}
                      strokeDashoffset={-segPresent}
                      className="transition-all duration-700"
                    />
                  )}
                  {segOther > 0 && (
                    <circle
                      cx="80"
                      cy="80"
                      r={donutRadius}
                      fill="none"
                      stroke="#f43f5e"
                      strokeWidth="20"
                      strokeDasharray={`${Math.max(0, segOther - 2)} ${donutCircumference}`}
                      strokeDashoffset={-(segPresent + segLeave)}
                      className="transition-all duration-700"
                    />
                  )}
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-[26px] font-extrabold tracking-tight text-slate-950 tabular-nums leading-none">
                    {unpunchedLoading ? "…" : `${attendanceRate}%`}
                  </span>
                  <span className="text-[11px] font-semibold text-blue-600 mt-1">
                    {attendanceStatusLabel}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 pt-3 mt-2 border-t border-slate-100 text-center">
              <div className="rounded-xl bg-white/55 border border-white/80 py-1.5 px-1 backdrop-blur-sm">
                <div className="flex items-center justify-center gap-1 text-[10.5px] font-semibold text-blue-700">
                  <span className="w-2 h-2 rounded-full bg-blue-600" />
                  Present
                </div>
                <p className="text-[13.5px] font-bold text-slate-950 tabular-nums mt-0.5">{presentCountNum}</p>
              </div>
              <div className="rounded-xl bg-white/55 border border-white/80 py-1.5 px-1 backdrop-blur-sm">
                <div className="flex items-center justify-center gap-1 text-[10.5px] font-semibold text-amber-700">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  Leave
                </div>
                <p className="text-[13.5px] font-bold text-slate-950 tabular-nums mt-0.5">{onLeaveCountNum}</p>
              </div>
              <div className="rounded-xl bg-white/55 border border-white/80 py-1.5 px-1 backdrop-blur-sm">
                <div className="flex items-center justify-center gap-1 text-[10.5px] font-semibold text-rose-700">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  Absent
                </div>
                <p className="text-[13.5px] font-bold text-slate-950 tabular-nums mt-0.5">{absentCountNum + notPunchedCountNum}</p>
              </div>
            </div>
          </div>

          {/* 3. Frosted Glass Quick Navigation */}
          <div className="anim-4 glass-card rounded-2xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-blue-600" />
                <h3 className="text-[14px] font-bold text-slate-950 tracking-tight">
                  Quick Navigation
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-slate-500">Shortcuts</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {quickActions.map((a, i) => {
                const Icon = a.Icon;
                return (
                  <Link
                    key={i}
                    to={a.href}
                    className="group glass-pill flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/90 hover:-translate-y-0.5 transition-all no-underline"
                  >
                    <div className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${a.iconBg}`}>
                      <Icon className="w-3.5 h-3.5" strokeWidth={2} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[12px] font-bold text-slate-800 group-hover:text-blue-700 truncate leading-tight transition-colors">
                        {a.title}
                      </p>
                      <p className="text-[10.5px] text-slate-500 truncate leading-tight">
                        {a.desc}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* 4. Expiring Salary Increments */}
          <div className="anim-5">
            <UpcomingIncrements />
          </div>

          {/* 5. Birthday Reminders */}
          <div className="anim-6">
            <BirthdayReminders />
          </div>

          {/* 6. Frosted Glass Company Calendar Card */}
          <div className="chart-card anim-7 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <IconCalendarEvent className="w-4 h-4" strokeWidth={2} />
                </div>
                <div>
                  <p className="text-[14px] font-bold text-slate-950 leading-tight">Company Calendar</p>
                  <p className="text-[11px] text-slate-600">Holidays &amp; Poya Days</p>
                </div>
              </div>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-500/10 text-emerald-700 border border-emerald-400/30">
                Events
              </span>
            </div>
            <div className="p-2 flex justify-center scale-[0.92] origin-top -mb-4">
              <HolidayCalendar />
            </div>
          </div>

        </div>{/* end RIGHT SIDEBAR */}

      </div>
    </div>
  );
}
