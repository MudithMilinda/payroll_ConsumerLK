import React, { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import {
    IconUserCheck,
    IconUserX,
    IconSearch,
    IconRefresh,
    IconCalendarEvent,
    IconDownload,
    IconChevronLeft,
    IconChevronRight,
    IconPhone,
    IconAlertTriangle,
    IconChevronDown,
    IconChevronUp,
    IconClock,
    IconUsers,
} from "@tabler/icons-react";

export default function UnpunchedEmployeesTracker({
    data,
    loading,
    selectedDate,
    onDateChange,
    onRefresh,
}) {
    const [searchQuery, setSearchQuery] = useState("");
    const [activeTab, setActiveTab] = useState("all"); // 'all' | 'punched' | 'not_punched' | 'unassigned' | 'absent' | 'leave'
    const [selectedDept, setSelectedDept] = useState("all");
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(15);
    const [expandedEmpId, setExpandedEmpId] = useState(null);

    // Date calculation helpers
    const getTodayStr = () => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };

    const getDaysAgoStr = (days) => {
        const d = new Date();
        d.setDate(d.getDate() - days);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };

    const todayStr = getTodayStr();
    const yesterdayStr = getDaysAgoStr(1);
    const twoDaysAgoStr = getDaysAgoStr(2);
    const currentDateStr = selectedDate || todayStr;

    const isToday = currentDateStr === todayStr;
    const isYesterday = currentDateStr === yesterdayStr;
    const isTwoDaysAgo = currentDateStr === twoDaysAgoStr;

    // Format nice human-readable date label
    const formatHumanDate = (dateStr) => {
        if (!dateStr) return "";
        try {
            const d = new Date(dateStr + "T00:00:00");
            return d.toLocaleDateString("en-US", {
                weekday: "short",
                day: "2-digit",
                month: "short",
                year: "numeric",
            });
        } catch {
            return dateStr;
        }
    };

    const employees = useMemo(() => data?.employees || [], [data?.employees]);
    const totalActive = data?.total_active || employees.length || 0;
    const punchedCount = data?.punched_count ?? employees.filter((e) => e.punched_today || e.status_category === "punched" || e.status_category === "late").length;
    const notPunchedCount = data?.not_punched_count ?? employees.filter((e) => e.status_category === "not_punched").length;
    const unassignedCount = data?.unassigned_count ?? employees.filter((e) => e.status_category === "unassigned" || (!e.punched_today && e.is_unassigned_schedule)).length;

    const leaveEmployeesList = useMemo(() => {
        return employees.filter(
            (e) => e.status_category === "leave" || e.is_on_leave || !!e.today_leave
        );
    }, [employees]);

    const onLeaveCount = Math.max(
        Number(data?.on_leave_count) || 0,
        leaveEmployeesList.length
    );
    const absentCount = data?.absent_count ?? employees.filter((e) => e.status_category === "absent" || e.is_absent || e.is_marked_absent).length;

    // Collect unique departments for dropdown
    const departmentOptions = useMemo(() => {
        const set = new Set();
        employees.forEach((e) => {
            if (e.department_name) set.add(e.department_name);
        });
        return Array.from(set).sort();
    }, [employees]);

    // Filtered employees
    const filteredEmployees = useMemo(() => {
        return employees.filter((emp) => {
            const cat = emp.status_category;

            // Tab filter
            if (activeTab === "punched") {
                if (!emp.punched_today && cat !== "punched" && cat !== "late" && cat !== "unassigned_punched") {
                    return false;
                }
            } else if (activeTab === "not_punched") {
                if (emp.is_on_leave || cat === "leave" || !!emp.today_leave) return false;
                if (emp.is_marked_absent || emp.is_absent || cat === "absent") return false;
                if (emp.is_unassigned_schedule || cat === "unassigned" || cat === "unassigned_punched") return false;
                if (emp.punched_today || cat === "punched" || cat === "late") return false;
                if (cat !== "not_punched") return false;
            } else if (activeTab === "unassigned") {
                const isUnassigned =
                    cat === "unassigned" ||
                    cat === "unassigned_punched" ||
                    emp.is_unassigned_schedule;
                if (!isUnassigned) return false;
            } else if (activeTab === "absent") {
                const isAbsent =
                    cat === "absent" || emp.is_absent || emp.is_marked_absent;
                if (!isAbsent) return false;
            } else if (activeTab === "leave") {
                const isLeave = cat === "leave" || emp.is_on_leave || !!emp.today_leave;
                if (!isLeave) return false;
            }

            // Department filter
            if (selectedDept !== "all" && emp.department_name !== selectedDept) {
                return false;
            }

            // Search query filter
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase().trim();
                const name = (emp.name || "").toLowerCase();
                const code = (emp.employeeId || "").toLowerCase();
                const dept = (emp.department_name || "").toLowerCase();
                const desig = (emp.designation_name || "").toLowerCase();
                const phone = (emp.phone || "").toLowerCase();
                const shift = (emp.shift_name || "").toLowerCase();
                if (
                    !name.includes(q) &&
                    !code.includes(q) &&
                    !dept.includes(q) &&
                    !desig.includes(q) &&
                    !phone.includes(q) &&
                    !shift.includes(q)
                ) {
                    return false;
                }
            }

            return true;
        });
    }, [employees, activeTab, selectedDept, searchQuery]);

    // Pagination calculation
    const totalPages = Math.ceil(filteredEmployees.length / pageSize) || 1;
    const paginatedEmployees = useMemo(() => {
        const start = (currentPage - 1) * pageSize;
        return filteredEmployees.slice(start, start + pageSize);
    }, [filteredEmployees, currentPage, pageSize]);

    // Handle Tab change
    const handleTabChange = (tab) => {
        setActiveTab(tab);
        setCurrentPage(1);
    };

    // CSV Export
    const handleExportCSV = () => {
        if (filteredEmployees.length === 0) return;
        const headers = [
            "Report Date",
            "Employee ID",
            "Employee Name",
            "Department",
            "Shift",
            "Today's Status",
            "Clock In",
            "Clock Out",
            "Contact Number",
            "Reason / Note",
            "Total Allocated Leaves",
            "Used Leaves",
            "Remaining Leaves",
        ];

        const rows = filteredEmployees.map((e) => {
            return [
                `"${currentDateStr}"`,
                `"${e.employeeId || ""}"`,
                `"${e.name || ""}"`,
                `"${e.department_name || ""}"`,
                `"${e.shift_name || ""} (${e.shift_time || ""})"`,
                `"${e.status_label || e.status_category || ""}"`,
                `"${e.clock_in || "—"}"`,
                `"${e.clock_out || "—"}"`,
                `"${e.phone || ""}"`,
                `"${(e.today_leave?.reason || e.absent_note || "").replace(/"/g, '""')}"`,
                e.leave_summary?.total_allocated || 0,
                e.leave_summary?.total_used || 0,
                e.leave_summary?.total_remaining || 0,
            ];
        });

        const csvContent =
            "data:text/csv;charset=utf-8," +
            [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `attendance_live_center_${currentDateStr}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const getInitials = (name) => {
        if (!name) return "EMP";
        const parts = name.trim().split(" ");
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    };

    const toggleExpand = (id) => {
        setExpandedEmpId((prev) => (prev === id ? null : id));
    };

    return (
        <div
            id="unpunched-tracker-section"
            className="chart-card anim-6"
            style={{
                background: "#ffffff",
                borderRadius: 16,
                border: "1.5px solid #e2e8f0",
                boxShadow: "0 2px 8px rgba(15, 23, 42, 0.04), 0 1px 3px rgba(15, 23, 42, 0.02)",
                overflow: "hidden",
            }}
        >
            {/* ── TOP HEADER WITH LIVE INDICATOR & DATE SELECTOR ── */}
            <div
                style={{
                    padding: "14px 18px",
                    borderBottom: "1px solid #f1f5f9",
                    background: "linear-gradient(135deg, #ffffff 0%, #fbfcfe 100%)",
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                }}
            >
                {/* Left: Icon, Title & Date subtitle */}
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div
                        style={{
                            width: 40,
                            height: 40,
                            borderRadius: 11,
                            background: "linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "#fff",
                            boxShadow: "0 3px 10px rgba(37, 99, 235, 0.25)",
                            flexShrink: 0,
                        }}
                    >
                        <IconClock style={{ width: 22, height: 22 }} strokeWidth={2.2} />
                    </div>
                    <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            <h2
                                style={{
                                    fontSize: "0.98rem",
                                    fontWeight: 900,
                                    color: "#0f172a",
                                    margin: 0,
                                    letterSpacing: "-0.3px",
                                }}
                            >
                                Today's Live Attendance &amp; Punch Command Center
                            </h2>

                            {/* Status Badge reflecting selected date */}
                            <span
                                style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4,
                                    fontSize: "0.62rem",
                                    fontWeight: 800,
                                    textTransform: "uppercase",
                                    padding: "2px 8px",
                                    borderRadius: 999,
                                    background: isToday ? "#fee2e2" : isYesterday ? "#fef3c7" : "#e0e7ff",
                                    color: isToday ? "#b91c1c" : isYesterday ? "#b45309" : "#4338ca",
                                    border:
                                        "1px solid " +
                                        (isToday ? "#fca5a5" : isYesterday ? "#fde68a" : "#c7d2fe"),
                                }}
                            >
                                {isToday ? (
                                    <>
                                        <span
                                            style={{
                                                width: 6,
                                                height: 6,
                                                borderRadius: "50%",
                                                background: "#ef4444",
                                                display: "inline-block",
                                            }}
                                        />
                                        Live Today
                                    </>
                                ) : isYesterday ? (
                                    "⏪ Yesterday"
                                ) : isTwoDaysAgo ? (
                                    "⏪ 2 Days Before"
                                ) : (
                                    "📅 " + formatHumanDate(currentDateStr)
                                )}
                            </span>
                        </div>

                        <p
                            style={{
                                fontSize: "0.68rem",
                                color: "#64748b",
                                margin: "2px 0 0",
                                fontWeight: 500,
                            }}
                        >
                            Real-time employee attendance tracking with live punch times, shift details, leave status, and complete workforce visibility
                        </p>
                    </div>
                </div>

                {/* Right: Date Switching Controls & Action Buttons */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    {/* Quick Date Pills */}
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            background: "#f1f5f9",
                            padding: 3,
                            borderRadius: 10,
                            gap: 2,
                            border: "1.5px solid #e2e8f0",
                        }}
                    >
                        <button
                            onClick={() => onDateChange && onDateChange(todayStr)}
                            disabled={loading}
                            title="View today's records"
                            style={{
                                border: "none",
                                borderRadius: 7,
                                padding: "4px 10px",
                                fontSize: "0.7rem",
                                fontWeight: 800,
                                cursor: loading ? "wait" : "pointer",
                                transition: "all 0.15s ease",
                                background: isToday ? "#ffffff" : "transparent",
                                color: isToday ? "#0f172a" : "#64748b",
                                boxShadow: isToday ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                            }}
                        >
                            Today
                        </button>

                        <button
                            onClick={() => onDateChange && onDateChange(yesterdayStr)}
                            disabled={loading}
                            title="View yesterday's records"
                            style={{
                                border: "none",
                                borderRadius: 7,
                                padding: "4px 10px",
                                fontSize: "0.7rem",
                                fontWeight: 800,
                                cursor: loading ? "wait" : "pointer",
                                transition: "all 0.15s ease",
                                background: isYesterday ? "#ffffff" : "transparent",
                                color: isYesterday ? "#b45309" : "#64748b",
                                boxShadow: isYesterday ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                            }}
                        >
                            Yesterday
                        </button>

                        <button
                            onClick={() => onDateChange && onDateChange(twoDaysAgoStr)}
                            disabled={loading}
                            title="View 2 days before records"
                            style={{
                                border: "none",
                                borderRadius: 7,
                                padding: "4px 9px",
                                fontSize: "0.7rem",
                                fontWeight: 800,
                                cursor: loading ? "wait" : "pointer",
                                transition: "all 0.15s ease",
                                background: isTwoDaysAgo ? "#ffffff" : "transparent",
                                color: isTwoDaysAgo ? "#4338ca" : "#64748b",
                                boxShadow: isTwoDaysAgo ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                            }}
                        >
                            2 Days Before
                        </button>

                        {/* Custom Date Picker Input */}
                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                paddingLeft: 4,
                                borderLeft: "1px solid #cbd5e1",
                            }}
                        >
                            <input
                                type="date"
                                value={currentDateStr}
                                max={todayStr}
                                disabled={loading}
                                onChange={(e) => {
                                    if (e.target.value && onDateChange) {
                                        onDateChange(e.target.value);
                                    }
                                }}
                                title="Select any custom date"
                                style={{
                                    border: "none",
                                    background:
                                        !isToday && !isYesterday && !isTwoDaysAgo ? "#ffffff" : "transparent",
                                    color:
                                        !isToday && !isYesterday && !isTwoDaysAgo ? "#4f46e5" : "#475569",
                                    fontWeight: 700,
                                    fontSize: "0.68rem",
                                    padding: "3px 6px",
                                    borderRadius: 6,
                                    cursor: "pointer",
                                    outline: "none",
                                    boxShadow:
                                        !isToday && !isYesterday && !isTwoDaysAgo
                                            ? "0 1px 3px rgba(0,0,0,0.1)"
                                            : "none",
                                }}
                            />
                        </div>
                    </div>

                    {/* Export CSV Button */}
                    <button
                        onClick={handleExportCSV}
                        title={`Download CSV report of staff attendance for ${currentDateStr}`}
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 5,
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            color: "#334155",
                            background: "#f8fafc",
                            border: "1.5px solid #e2e8f0",
                            borderRadius: 8,
                            padding: "6px 11px",
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                        }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.background = "#f1f5f9";
                            e.currentTarget.style.borderColor = "#cbd5e1";
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.background = "#f8fafc";
                            e.currentTarget.style.borderColor = "#e2e8f0";
                        }}
                    >
                        <IconDownload style={{ width: 14, height: 14, color: "#64748b" }} />
                        <span>Export CSV</span>
                    </button>

                    {/* Refresh Button */}
                    {onRefresh && (
                        <button
                            onClick={onRefresh}
                            disabled={loading}
                            title="Refresh attendance records for this date"
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 5,
                                fontSize: "0.72rem",
                                fontWeight: 700,
                                color: "#4f46e5",
                                background: "#eef2ff",
                                border: "1.5px solid #c7d2fe",
                                borderRadius: 8,
                                padding: "6px 11px",
                                cursor: loading ? "wait" : "pointer",
                                opacity: loading ? 0.6 : 1,
                                transition: "all 0.15s ease",
                            }}
                            onMouseEnter={(e) => {
                                if (!loading) e.currentTarget.style.background = "#e0e7ff";
                            }}
                            onMouseLeave={(e) => {
                                if (!loading) e.currentTarget.style.background = "#eef2ff";
                            }}
                        >
                            <IconRefresh
                                style={{
                                    width: 14,
                                    height: 14,
                                    animation: loading ? "spin-slow 1s linear infinite" : "none",
                                }}
                            />
                            <span>{loading ? "Loading..." : "Refresh"}</span>
                        </button>
                    )}
                </div>
            </div>

            {/* ── EXECUTIVE KPI METRIC CHIPS ── */}
            <div
                style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
                    gap: 10,
                    padding: "12px 18px",
                    background: "#fafbfd",
                    borderBottom: "1px solid #f1f5f9",
                }}
            >
                {/* KPI 1: Active Staff */}
                <div
                    onClick={() => handleTabChange("all")}
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "8px 12px",
                        background: activeTab === "all" ? "#f1f5f9" : "#ffffff",
                        borderRadius: 10,
                        border: "1.5px solid " + (activeTab === "all" ? "#64748b" : "#e2e8f0"),
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                    }}
                >
                    <div
                        style={{
                            width: 30,
                            height: 30,
                            borderRadius: 8,
                            background: "#f1f5f9",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "#475569",
                            fontWeight: 800,
                            fontSize: "0.8rem",
                        }}
                    >
                        👥
                    </div>
                    <div>
                        <span
                            style={{
                                display: "block",
                                fontSize: "0.6rem",
                                fontWeight: 700,
                                color: "#64748b",
                                textTransform: "uppercase",
                            }}
                        >
                            Active Staff
                        </span>
                        <span
                            style={{
                                fontSize: "1.1rem",
                                fontWeight: 900,
                                color: "#0f172a",
                                lineHeight: 1,
                            }}
                        >
                            {totalActive}
                        </span>
                    </div>
                </div>

                {/* KPI 2: Punched Today (Present) */}
                <div
                    onClick={() => handleTabChange("punched")}
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "8px 12px",
                        background: activeTab === "punched" ? "#ecfdf5" : "#ffffff",
                        borderRadius: 10,
                        border: "1.5px solid " + (activeTab === "punched" ? "#10b981" : "#bbf7d0"),
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                    }}
                >
                    <div
                        style={{
                            width: 30,
                            height: 30,
                            borderRadius: 8,
                            background: "#dcfce7",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "#15803d",
                            fontWeight: 800,
                            fontSize: "0.8rem",
                        }}
                    >
                        🟢
                    </div>
                    <div>
                        <span
                            style={{
                                display: "block",
                                fontSize: "0.6rem",
                                fontWeight: 700,
                                color: "#16a34a",
                                textTransform: "uppercase",
                            }}
                        >
                            Punched (Present)
                        </span>
                        <span
                            style={{
                                fontSize: "1.1rem",
                                fontWeight: 900,
                                color: "#15803d",
                                lineHeight: 1,
                            }}
                        >
                            {punchedCount}
                        </span>
                    </div>
                </div>

                {/* KPI 3: Not Punched (Scheduled Shift) */}
                <div
                    onClick={() => handleTabChange("not_punched")}
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "8px 12px",
                        background: activeTab === "not_punched" ? "#fffbeb" : "#ffffff",
                        borderRadius: 10,
                        border: "1.5px solid " + (activeTab === "not_punched" ? "#f59e0b" : "#fde68a"),
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                    }}
                >
                    <div
                        style={{
                            width: 30,
                            height: 30,
                            borderRadius: 8,
                            background: "#fef3c7",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "#d97706",
                            fontWeight: 800,
                            fontSize: "0.8rem",
                        }}
                    >
                        ⏳
                    </div>
                    <div>
                        <span
                            style={{
                                display: "block",
                                fontSize: "0.6rem",
                                fontWeight: 700,
                                color: "#b45309",
                                textTransform: "uppercase",
                            }}
                        >
                            Scheduled Not Punched
                        </span>
                        <span
                            style={{
                                fontSize: "1.1rem",
                                fontWeight: 900,
                                color: "#d97706",
                                lineHeight: 1,
                            }}
                        >
                            {notPunchedCount}
                        </span>
                    </div>
                </div>

                {/* KPI 4: "D" Unassigned Schedule */}
                <div
                    onClick={() => handleTabChange("unassigned")}
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "8px 12px",
                        background: activeTab === "unassigned" ? "#f5f3ff" : "#ffffff",
                        borderRadius: 10,
                        border: "1.5px solid " + (activeTab === "unassigned" ? "#8b5cf6" : "#ddd6fe"),
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                    }}
                >
                    <div
                        style={{
                            width: 30,
                            height: 30,
                            borderRadius: 8,
                            background: "#f5f3ff",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "#7c3aed",
                            fontWeight: 800,
                            fontSize: "0.8rem",
                        }}
                    >
                        📋
                    </div>
                    <div>
                        <span
                            style={{
                                display: "block",
                                fontSize: "0.6rem",
                                fontWeight: 700,
                                color: "#6d28d9",
                                textTransform: "uppercase",
                            }}
                        >
                            "D" Unassigned Schedule
                        </span>
                        <span
                            style={{
                                fontSize: "1.1rem",
                                fontWeight: 900,
                                color: "#6d28d9",
                                lineHeight: 1,
                            }}
                        >
                            {unassignedCount}
                        </span>
                    </div>
                </div>

                {/* KPI 5: Marked Absent */}
                <div
                    onClick={() => handleTabChange("absent")}
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "8px 12px",
                        background: activeTab === "absent" ? "#fef2f2" : "#ffffff",
                        borderRadius: 10,
                        border: "1.5px solid " + (activeTab === "absent" ? "#ef4444" : "#fecaca"),
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                    }}
                >
                    <div
                        style={{
                            width: 30,
                            height: 30,
                            borderRadius: 8,
                            background: "#fee2e2",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "#dc2626",
                            fontWeight: 800,
                            fontSize: "0.8rem",
                        }}
                    >
                        🔴
                    </div>
                    <div>
                        <span
                            style={{
                                display: "block",
                                fontSize: "0.6rem",
                                fontWeight: 700,
                                color: "#dc2626",
                                textTransform: "uppercase",
                            }}
                        >
                            Marked Absent
                        </span>
                        <span
                            style={{
                                fontSize: "1.1rem",
                                fontWeight: 900,
                                color: "#b91c1c",
                                lineHeight: 1,
                            }}
                        >
                            {absentCount}
                        </span>
                    </div>
                </div>

                {/* KPI 6: On Approved Leave */}
                <div
                    onClick={() => handleTabChange("leave")}
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "8px 12px",
                        background: activeTab === "leave" ? "#eff6ff" : "#ffffff",
                        borderRadius: 10,
                        border: "1.5px solid " + (activeTab === "leave" ? "#3b82f6" : "#bfdbfe"),
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                    }}
                >
                    <div
                        style={{
                            width: 30,
                            height: 30,
                            borderRadius: 8,
                            background: "#dbeafe",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "#2563eb",
                            fontWeight: 800,
                            fontSize: "0.8rem",
                        }}
                    >
                        🌴
                    </div>
                    <div>
                        <span
                            style={{
                                display: "block",
                                fontSize: "0.6rem",
                                fontWeight: 700,
                                color: "#2563eb",
                                textTransform: "uppercase",
                            }}
                        >
                            On Approved Leave
                        </span>
                        <span
                            style={{
                                fontSize: "1.1rem",
                                fontWeight: 900,
                                color: "#1d4ed8",
                                lineHeight: 1,
                            }}
                        >
                            {onLeaveCount}
                        </span>
                    </div>
                </div>
            </div>

            {/* ── FILTER TABS & SEARCH BAR ── */}
            <div
                style={{
                    padding: "10px 18px",
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    background: "#ffffff",
                    borderBottom: "1px solid #f1f5f9",
                }}
            >
                {/* Tab Switcher */}
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        background: "#f1f5f9",
                        padding: 3,
                        borderRadius: 10,
                        gap: 3,
                        flexWrap: "wrap",
                    }}
                >
                    <button
                        onClick={() => handleTabChange("all")}
                        style={{
                            border: "none",
                            borderRadius: 8,
                            padding: "5px 12px",
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                            background: activeTab === "all" ? "#ffffff" : "transparent",
                            color: activeTab === "all" ? "#0f172a" : "#64748b",
                            boxShadow:
                                activeTab === "all" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
                        }}
                    >
                        👥 All Staff ({employees.length})
                    </button>

                    <button
                        onClick={() => handleTabChange("punched")}
                        style={{
                            border: "none",
                            borderRadius: 8,
                            padding: "5px 12px",
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                            background: activeTab === "punched" ? "#ffffff" : "transparent",
                            color: activeTab === "punched" ? "#15803d" : "#64748b",
                            boxShadow:
                                activeTab === "punched" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
                        }}
                    >
                        🟢 Present ({punchedCount})
                    </button>

                    <button
                        onClick={() => handleTabChange("not_punched")}
                        style={{
                            border: "none",
                            borderRadius: 8,
                            padding: "5px 12px",
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                            background: activeTab === "not_punched" ? "#ffffff" : "transparent",
                            color: activeTab === "not_punched" ? "#b45309" : "#64748b",
                            boxShadow:
                                activeTab === "not_punched" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
                        }}
                    >
                        ⏳ Not Punched ({notPunchedCount})
                    </button>

                    <button
                        onClick={() => handleTabChange("unassigned")}
                        style={{
                            border: "none",
                            borderRadius: 8,
                            padding: "5px 12px",
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                            background: activeTab === "unassigned" ? "#ffffff" : "transparent",
                            color: activeTab === "unassigned" ? "#6d28d9" : "#64748b",
                            boxShadow:
                                activeTab === "unassigned" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
                        }}
                    >
                        📋 "D" Unassigned ({unassignedCount})
                    </button>

                    <button
                        onClick={() => handleTabChange("absent")}
                        style={{
                            border: "none",
                            borderRadius: 8,
                            padding: "5px 12px",
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                            background: activeTab === "absent" ? "#ffffff" : "transparent",
                            color: activeTab === "absent" ? "#dc2626" : "#64748b",
                            boxShadow:
                                activeTab === "absent" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
                        }}
                    >
                        🔴 Marked Absent ({absentCount})
                    </button>

                    <button
                        onClick={() => handleTabChange("leave")}
                        style={{
                            border: "none",
                            borderRadius: 8,
                            padding: "5px 12px",
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                            background: activeTab === "leave" ? "#ffffff" : "transparent",
                            color: activeTab === "leave" ? "#2563eb" : "#64748b",
                            boxShadow:
                                activeTab === "leave" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
                        }}
                    >
                        🌴 On Leave ({onLeaveCount})
                    </button>
                </div>

                {/* Search & Department Selector */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    {/* Department Select */}
                    <select
                        value={selectedDept}
                        onChange={(e) => {
                            setSelectedDept(e.target.value);
                            setCurrentPage(1);
                        }}
                        style={{
                            background: "#f8fafc",
                            border: "1.5px solid #e2e8f0",
                            color: "#334155",
                            borderRadius: 8,
                            padding: "5px 10px",
                            fontSize: "0.72rem",
                            fontWeight: 600,
                            outline: "none",
                            cursor: "pointer",
                        }}
                    >
                        <option value="all">All Departments ({departmentOptions.length})</option>
                        {departmentOptions.map((dept) => (
                            <option key={dept} value={dept}>
                                {dept}
                            </option>
                        ))}
                    </select>

                    {/* Instant Search Box */}
                    <div
                        style={{
                            position: "relative",
                            display: "flex",
                            alignItems: "center",
                            minWidth: 230,
                        }}
                    >
                        <IconSearch
                            style={{
                                position: "absolute",
                                left: 9,
                                width: 14,
                                height: 14,
                                color: "#94a3b8",
                                pointerEvents: "none",
                            }}
                        />
                        <input
                            type="text"
                            placeholder="Search name, ID (#1), dept, shift..."
                            value={searchQuery}
                            onChange={(e) => {
                                setSearchQuery(e.target.value);
                                setCurrentPage(1);
                            }}
                            style={{
                                width: "100%",
                                padding: "5.5px 28px 5.5px 28px",
                                fontSize: "0.72rem",
                                borderRadius: 8,
                                border: "1.5px solid #e2e8f0",
                                background: "#f8fafc",
                                color: "#0f172a",
                                outline: "none",
                                fontWeight: 500,
                                transition: "border-color 0.15s ease",
                            }}
                            onFocus={(e) => (e.target.style.borderColor = "#6366f1")}
                            onBlur={(e) => (e.target.style.borderColor = "#e2e8f0")}
                        />
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery("")}
                                title="Clear search"
                                style={{
                                    position: "absolute",
                                    right: 8,
                                    border: "none",
                                    background: "transparent",
                                    color: "#94a3b8",
                                    cursor: "pointer",
                                    fontSize: "0.85rem",
                                    fontWeight: 700,
                                    padding: 0,
                                }}
                            >
                                &times;
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* ── EMPLOYEE DATA TABLE (EMPLOYEE | DEPARTMENT & SHIFT | TODAY'S STATUS | PUNCH IN | PUNCH OUT) ── */}
            <div style={{ overflowX: "auto" }}>
                <table
                    style={{
                        width: "100%",
                        borderCollapse: "collapse",
                        fontSize: "0.73rem",
                        textAlign: "left",
                    }}
                >
                    <thead>
                        <tr
                            style={{
                                background: "#f8fafc",
                                borderBottom: "1.5px solid #e2e8f0",
                                color: "#475569",
                                fontSize: "0.65rem",
                                fontWeight: 800,
                                textTransform: "uppercase",
                                letterSpacing: "0.5px",
                            }}
                        >
                            <th style={{ padding: "10px 16px", width: "24%" }}>EMPLOYEE</th>
                            <th style={{ padding: "10px 14px", width: "22%" }}>DEPARTMENT &amp; SHIFT</th>
                            <th style={{ padding: "10px 14px", width: "18%" }}>TODAY'S STATUS</th>
                            <th style={{ padding: "10px 14px", width: "12%" }}>PUNCH IN</th>
                            <th style={{ padding: "10px 14px", width: "12%" }}>PUNCH OUT</th>
                            <th style={{ padding: "10px 14px", width: "12%" }}>LEAVE &amp; DETAILS</th>
                        </tr>
                    </thead>
                    <tbody>
                        {paginatedEmployees.length === 0 ? (
                            <tr>
                                <td colSpan={6} style={{ padding: "40px 16px", textAlign: "center" }}>
                                    <div
                                        style={{
                                            display: "flex",
                                            flexDirection: "column",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            gap: 8,
                                        }}
                                    >
                                        <div
                                            style={{
                                                width: 44,
                                                height: 44,
                                                borderRadius: "50%",
                                                background: "#f0fdf4",
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                color: "#16a34a",
                                                fontSize: "1.4rem",
                                            }}
                                        >
                                            {activeTab === "not_punched" && notPunchedCount === 0 ? "🎉" : "🔍"}
                                        </div>
                                        <p
                                            style={{
                                                fontSize: "0.85rem",
                                                fontWeight: 800,
                                                color: "#0f172a",
                                                margin: 0,
                                            }}
                                        >
                                            {activeTab === "not_punched" && notPunchedCount === 0
                                                ? `All scheduled employees have punched on ${formatHumanDate(currentDateStr)}!`
                                                : "No matching employees found"}
                                        </p>
                                        <p
                                            style={{
                                                fontSize: "0.68rem",
                                                color: "#64748b",
                                                margin: 0,
                                                maxWidth: 340,
                                            }}
                                        >
                                            {activeTab === "not_punched" && notPunchedCount === 0
                                                ? `Great news! Zero unpunched exceptions recorded for ${formatHumanDate(currentDateStr)}.`
                                                : "Try switching tabs, clearing search filters, or selecting a different date."}
                                        </p>
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            paginatedEmployees.map((emp) => {
                                const isExpanded = expandedEmpId === emp.id;
                                const totalRem = emp.leave_summary?.total_remaining ?? 0;
                                const totalUsed = emp.leave_summary?.total_used ?? 0;
                                const totalAlloc = emp.leave_summary?.total_allocated ?? 0;
                                const breakdown = emp.leave_summary?.breakdown || [];

                                // Dot indicator style
                                const dotColor = emp.punched_today
                                    ? "#10b981"
                                    : emp.status_category === "leave" || emp.is_on_leave
                                        ? "#3b82f6"
                                        : emp.status_category === "absent" || emp.is_absent
                                            ? "#ef4444"
                                            : emp.status_category === "unassigned" || emp.is_unassigned_schedule
                                                ? "#8b5cf6"
                                                : "#f59e0b";

                                return (
                                    <React.Fragment key={emp.id}>
                                        <tr
                                            style={{
                                                borderBottom: "1px solid #f1f5f9",
                                                background: isExpanded ? "#f8faff" : "#ffffff",
                                                transition: "background 0.15s ease",
                                            }}
                                            onMouseEnter={(e) => {
                                                if (!isExpanded) e.currentTarget.style.background = "#fafbfc";
                                            }}
                                            onMouseLeave={(e) => {
                                                if (!isExpanded) e.currentTarget.style.background = "#ffffff";
                                            }}
                                        >
                                            {/* Column 1: EMPLOYEE */}
                                            <td style={{ padding: "10px 16px", verticalAlign: "middle" }}>
                                                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                                    <div style={{ position: "relative", flexShrink: 0 }}>
                                                        {emp.image ? (
                                                            <img
                                                                src={emp.image}
                                                                alt={emp.name}
                                                                style={{
                                                                    width: 34,
                                                                    height: 34,
                                                                    borderRadius: "50%",
                                                                    objectFit: "cover",
                                                                    border: "1.5px solid #e2e8f0",
                                                                    display: "block",
                                                                }}
                                                                onError={(e) => {
                                                                    e.target.style.display = "none";
                                                                    if (e.target.nextSibling) {
                                                                        e.target.nextSibling.style.display = "flex";
                                                                    }
                                                                }}
                                                            />
                                                        ) : null}
                                                        <div
                                                            style={{
                                                                width: 34,
                                                                height: 34,
                                                                borderRadius: "50%",
                                                                background: emp.punched_today
                                                                    ? "linear-gradient(135deg, #10b981 0%, #059669 100%)"
                                                                    : "linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)",
                                                                display: emp.image ? "none" : "flex",
                                                                alignItems: "center",
                                                                justifyContent: "center",
                                                                color: "#fff",
                                                                fontWeight: 800,
                                                                fontSize: "0.68rem",
                                                            }}
                                                        >
                                                            {getInitials(emp.name)}
                                                        </div>

                                                        {/* Status Live Dot */}
                                                        <span
                                                            style={{
                                                                position: "absolute",
                                                                bottom: -1,
                                                                right: -1,
                                                                width: 9,
                                                                height: 9,
                                                                borderRadius: "50%",
                                                                background: dotColor,
                                                                border: "2px solid #ffffff",
                                                                boxShadow: "0 0 2px rgba(0,0,0,0.3)",
                                                            }}
                                                        />
                                                    </div>

                                                    <div style={{ minWidth: 0 }}>
                                                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                                            <span
                                                                style={{
                                                                    fontWeight: 800,
                                                                    color: "#0f172a",
                                                                    fontSize: "0.78rem",
                                                                    whiteSpace: "nowrap",
                                                                    overflow: "hidden",
                                                                    textOverflow: "ellipsis",
                                                                }}
                                                            >
                                                                {emp.name}
                                                            </span>
                                                            {emp.employeeId && (
                                                                <span
                                                                    style={{
                                                                        fontSize: "0.6rem",
                                                                        fontWeight: 700,
                                                                        color: "#475569",
                                                                        background: "#f1f5f9",
                                                                        padding: "1px 5px",
                                                                        borderRadius: 5,
                                                                        border: "1px solid #e2e8f0",
                                                                    }}
                                                                >
                                                                    #{emp.employeeId}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 1 }}>
                                                            <span
                                                                style={{
                                                                    fontSize: "0.64rem",
                                                                    color: "#64748b",
                                                                    fontWeight: 600,
                                                                    textTransform: "uppercase",
                                                                    whiteSpace: "nowrap",
                                                                    overflow: "hidden",
                                                                    textOverflow: "ellipsis",
                                                                }}
                                                            >
                                                                {emp.designation_name || "Staff"}
                                                            </span>
                                                            {emp.phone && (
                                                                <a
                                                                    href={`tel:${emp.phone}`}
                                                                    title={`Call ${emp.phone}`}
                                                                    style={{
                                                                        fontSize: "0.6rem",
                                                                        color: "#2563eb",
                                                                        textDecoration: "none",
                                                                        display: "inline-flex",
                                                                        alignItems: "center",
                                                                        gap: 2,
                                                                    }}
                                                                >
                                                                    <IconPhone style={{ width: 10, height: 10 }} />
                                                                </a>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Column 2: DEPARTMENT & SHIFT */}
                                            <td style={{ padding: "10px 14px", verticalAlign: "middle" }}>
                                                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                                    <span
                                                        style={{
                                                            fontWeight: 800,
                                                            color: "#0f172a",
                                                            fontSize: "0.72rem",
                                                            textTransform: "uppercase",
                                                            letterSpacing: "0.3px",
                                                        }}
                                                    >
                                                        {emp.department_name || "General"}
                                                    </span>
                                                    <span
                                                        style={{
                                                            fontSize: "0.62rem",
                                                            color: "#64748b",
                                                            fontWeight: 600,
                                                            display: "flex",
                                                            alignItems: "center",
                                                            gap: 3,
                                                        }}
                                                    >
                                                        <IconClock style={{ width: 11, height: 11, color: "#94a3b8" }} />
                                                        {emp.shift_name || "General Shift"}{" "}
                                                        {emp.shift_time && emp.shift_time !== "Assigned" && emp.shift_time !== "No Shift Assigned"
                                                            ? `(${emp.shift_time})`
                                                            : ""}
                                                    </span>
                                                </div>
                                            </td>

                                            {/* Column 3: TODAY'S STATUS */}
                                            <td style={{ padding: "10px 14px", verticalAlign: "middle" }}>
                                                {emp.status_category === "leave" || emp.is_on_leave ? (
                                                    <span
                                                        style={{
                                                            display: "inline-flex",
                                                            alignItems: "center",
                                                            gap: 4,
                                                            padding: "3px 9px",
                                                            borderRadius: 999,
                                                            background: "#eff6ff",
                                                            color: "#1d4ed8",
                                                            border: "1px solid #bfdbfe",
                                                            fontSize: "0.66rem",
                                                            fontWeight: 800,
                                                        }}
                                                    >
                                                        🌴 On Leave {emp.today_leave?.leave_type ? `(${emp.today_leave.leave_type})` : ""}
                                                    </span>
                                                ) : emp.status_category === "absent" || emp.is_absent || emp.is_marked_absent ? (
                                                    <span
                                                        style={{
                                                            display: "inline-flex",
                                                            alignItems: "center",
                                                            gap: 4,
                                                            padding: "3px 9px",
                                                            borderRadius: 999,
                                                            background: "#fef2f2",
                                                            color: "#b91c1c",
                                                            border: "1px solid #fecaca",
                                                            fontSize: "0.66rem",
                                                            fontWeight: 800,
                                                        }}
                                                    >
                                                        🔴 Marked Absent
                                                    </span>
                                                ) : emp.status_category === "late" ? (
                                                    <span
                                                        style={{
                                                            display: "inline-flex",
                                                            alignItems: "center",
                                                            gap: 4,
                                                            padding: "3px 9px",
                                                            borderRadius: 999,
                                                            background: "#fffbeb",
                                                            color: "#b45309",
                                                            border: "1px solid #fde68a",
                                                            fontSize: "0.66rem",
                                                            fontWeight: 800,
                                                        }}
                                                    >
                                                        ⚠️ Present (Late {emp.late_minutes}m)
                                                    </span>
                                                ) : emp.punched_today || emp.status_category === "punched" ? (
                                                    <span
                                                        style={{
                                                            display: "inline-flex",
                                                            alignItems: "center",
                                                            gap: 4,
                                                            padding: "3px 9px",
                                                            borderRadius: 999,
                                                            background: "#ecfdf5",
                                                            color: "#065f46",
                                                            border: "1px solid #a7f3d0",
                                                            fontSize: "0.66rem",
                                                            fontWeight: 800,
                                                        }}
                                                    >
                                                        ✓ Present (On Time)
                                                    </span>
                                                ) : emp.status_category === "unassigned" || emp.is_unassigned_schedule ? (
                                                    <span
                                                        style={{
                                                            display: "inline-flex",
                                                            alignItems: "center",
                                                            gap: 4,
                                                            padding: "3px 9px",
                                                            borderRadius: 999,
                                                            background: "#f5f3ff",
                                                            color: "#6d28d9",
                                                            border: "1px solid #ddd6fe",
                                                            fontSize: "0.66rem",
                                                            fontWeight: 800,
                                                        }}
                                                    >
                                                        📋 "D" Unassigned
                                                    </span>
                                                ) : (
                                                    <span
                                                        style={{
                                                            display: "inline-flex",
                                                            alignItems: "center",
                                                            gap: 4,
                                                            padding: "3px 9px",
                                                            borderRadius: 999,
                                                            background: "#fff7ed",
                                                            color: "#c2410c",
                                                            border: "1px solid #fed7aa",
                                                            fontSize: "0.66rem",
                                                            fontWeight: 800,
                                                        }}
                                                    >
                                                        ⏳ Not Punched
                                                    </span>
                                                )}
                                            </td>

                                            {/* Column 4: PUNCH IN */}
                                            <td style={{ padding: "10px 14px", verticalAlign: "middle" }}>
                                                {emp.clock_in ? (
                                                    <span
                                                        style={{
                                                            display: "inline-flex",
                                                            alignItems: "center",
                                                            gap: 4,
                                                            padding: "3px 9px",
                                                            borderRadius: 6,
                                                            background: "#ecfdf5",
                                                            color: "#065f46",
                                                            border: "1px solid #a7f3d0",
                                                            fontWeight: 800,
                                                            fontSize: "0.72rem",
                                                        }}
                                                    >
                                                        {emp.clock_in}
                                                    </span>
                                                ) : (
                                                    <span
                                                        style={{
                                                            display: "inline-flex",
                                                            padding: "3px 8px",
                                                            borderRadius: 6,
                                                            background: "#f1f5f9",
                                                            color: "#94a3b8",
                                                            fontSize: "0.68rem",
                                                            fontWeight: 600,
                                                        }}
                                                    >
                                                        —
                                                    </span>
                                                )}
                                            </td>

                                            {/* Column 5: PUNCH OUT */}
                                            <td style={{ padding: "10px 14px", verticalAlign: "middle" }}>
                                                {emp.clock_out ? (
                                                    <span
                                                        style={{
                                                            display: "inline-flex",
                                                            alignItems: "center",
                                                            gap: 4,
                                                            padding: "3px 9px",
                                                            borderRadius: 6,
                                                            background: "#f8fafc",
                                                            color: "#1e293b",
                                                            border: "1px solid #cbd5e1",
                                                            fontWeight: 800,
                                                            fontSize: "0.72rem",
                                                        }}
                                                    >
                                                        {emp.clock_out}
                                                    </span>
                                                ) : (
                                                    <span
                                                        style={{
                                                            display: "inline-flex",
                                                            padding: "3px 8px",
                                                            borderRadius: 6,
                                                            background: "#f1f5f9",
                                                            color: "#94a3b8",
                                                            fontSize: "0.68rem",
                                                            fontWeight: 600,
                                                        }}
                                                    >
                                                        —
                                                    </span>
                                                )}
                                            </td>

                                            {/* Column 6: ANNUAL LEAVE & DETAILS */}
                                            <td style={{ padding: "10px 14px", verticalAlign: "middle" }}>
                                                <div
                                                    onClick={() => toggleExpand(emp.id)}
                                                    style={{
                                                        cursor: "pointer",
                                                        display: "inline-flex",
                                                        alignItems: "center",
                                                        gap: 6,
                                                        padding: "4px 8px",
                                                        borderRadius: 8,
                                                        background: isExpanded ? "#e0e7ff" : "#f8fafc",
                                                        border: "1px solid " + (isExpanded ? "#a5b4fc" : "#e2e8f0"),
                                                        transition: "all 0.15s ease",
                                                    }}
                                                    title="Click to view leave breakdown & details"
                                                >
                                                    <span
                                                        style={{
                                                            fontSize: "0.68rem",
                                                            fontWeight: 800,
                                                            color: totalRem > 0 ? "#15803d" : "#991b1b",
                                                        }}
                                                    >
                                                        {totalRem}d left
                                                    </span>
                                                    {isExpanded ? (
                                                        <IconChevronUp style={{ width: 13, height: 13, color: "#4f46e5" }} />
                                                    ) : (
                                                        <IconChevronDown style={{ width: 13, height: 13, color: "#64748b" }} />
                                                    )}
                                                </div>
                                            </td>
                                        </tr>

                                        {/* Expanded Row: Full Leave Entitlement Breakdown & Reasons */}
                                        {isExpanded && (
                                            <tr style={{ background: "#f8faff", borderBottom: "1.5px solid #e2e8f0" }}>
                                                <td colSpan={6} style={{ padding: "12px 18px" }}>
                                                    <div
                                                        style={{
                                                            background: "#ffffff",
                                                            borderRadius: 10,
                                                            border: "1.5px solid #e0e7ff",
                                                            padding: "10px 14px",
                                                            boxShadow: "0 2px 6px rgba(99, 102, 241, 0.05)",
                                                        }}
                                                    >
                                                        <div
                                                            style={{
                                                                display: "flex",
                                                                alignItems: "center",
                                                                justifyContent: "space-between",
                                                                marginBottom: 8,
                                                                borderBottom: "1px solid #f1f5f9",
                                                                paddingBottom: 6,
                                                            }}
                                                        >
                                                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                                                <IconCalendarEvent
                                                                    style={{ width: 15, height: 15, color: "#4f46e5" }}
                                                                />
                                                                <span
                                                                    style={{
                                                                        fontSize: "0.72rem",
                                                                        fontWeight: 800,
                                                                        color: "#1e293b",
                                                                        textTransform: "uppercase",
                                                                        letterSpacing: "0.5px",
                                                                    }}
                                                                >
                                                                    Annual Leave Breakdown &bull; {emp.name} ({emp.employeeId ? `#${emp.employeeId}` : "ID: —"})
                                                                </span>
                                                            </div>
                                                            {emp.phone && (
                                                                <a
                                                                    href={`tel:${emp.phone}`}
                                                                    style={{
                                                                        display: "flex",
                                                                        alignItems: "center",
                                                                        gap: 4,
                                                                        fontSize: "0.68rem",
                                                                        fontWeight: 700,
                                                                        color: "#2563eb",
                                                                        textDecoration: "none",
                                                                        background: "#eff6ff",
                                                                        padding: "2px 8px",
                                                                        borderRadius: 6,
                                                                    }}
                                                                >
                                                                    <IconPhone style={{ width: 12, height: 12 }} />
                                                                    <span>{emp.phone}</span>
                                                                </a>
                                                            )}
                                                        </div>

                                                        {/* Leave note or reason if on leave or absent */}
                                                        {(emp.today_leave?.reason || emp.absent_note) && (
                                                            <div
                                                                style={{
                                                                    marginBottom: 8,
                                                                    padding: "6px 10px",
                                                                    borderRadius: 7,
                                                                    background: emp.today_leave ? "#eff6ff" : "#fef2f2",
                                                                    borderLeft: "3px solid " + (emp.today_leave ? "#3b82f6" : "#ef4444"),
                                                                    fontSize: "0.68rem",
                                                                    color: emp.today_leave ? "#1e40af" : "#991b1b",
                                                                    fontWeight: 600,
                                                                }}
                                                            >
                                                                {emp.today_leave ? (
                                                                    <>
                                                                        <strong>Leave Reason ({emp.today_leave.leave_type || "Leave"}):</strong>{" "}
                                                                        {emp.today_leave.reason || "Approved"} (Duration: {emp.today_leave.day_type || "Full Day"})
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        <strong>Attendance Note / Absence:</strong> {emp.absent_note}
                                                                    </>
                                                                )}
                                                            </div>
                                                        )}

                                                        <div
                                                            style={{
                                                                display: "grid",
                                                                gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
                                                                gap: 8,
                                                            }}
                                                        >
                                                            {breakdown.map((b) => (
                                                                <div
                                                                    key={b.leave_type_id}
                                                                    style={{
                                                                        padding: "6px 9px",
                                                                        borderRadius: 8,
                                                                        background: "#fafbfc",
                                                                        border: "1px solid #f1f5f9",
                                                                    }}
                                                                >
                                                                    <span
                                                                        style={{
                                                                            display: "block",
                                                                            fontSize: "0.65rem",
                                                                            fontWeight: 800,
                                                                            color: "#334155",
                                                                            whiteSpace: "nowrap",
                                                                            overflow: "hidden",
                                                                            textOverflow: "ellipsis",
                                                                        }}
                                                                    >
                                                                        {b.name}
                                                                    </span>
                                                                    <div
                                                                        style={{
                                                                            display: "flex",
                                                                            alignItems: "center",
                                                                            justifyContent: "space-between",
                                                                            marginTop: 3,
                                                                            fontSize: "0.62rem",
                                                                        }}
                                                                    >
                                                                        <span style={{ color: "#64748b" }}>Alloc: {b.allocated}d</span>
                                                                        <span style={{ color: "#dc2626", fontWeight: 700 }}>
                                                                            Used: {b.used}d
                                                                        </span>
                                                                    </div>
                                                                    <div
                                                                        style={{
                                                                            marginTop: 3,
                                                                            fontSize: "0.64rem",
                                                                            fontWeight: 800,
                                                                            color: b.remaining > 0 ? "#15803d" : "#64748b",
                                                                        }}
                                                                    >
                                                                        Remaining: {b.remaining} days
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>

                                                        <div
                                                            style={{
                                                                marginTop: 8,
                                                                display: "flex",
                                                                justifyContent: "flex-end",
                                                                gap: 8,
                                                            }}
                                                        >
                                                            <Link
                                                                to="/attendance/management"
                                                                style={{
                                                                    fontSize: "0.64rem",
                                                                    fontWeight: 700,
                                                                    color: "#4f46e5",
                                                                    textDecoration: "none",
                                                                }}
                                                            >
                                                                Manage in Attendance &rarr;
                                                            </Link>
                                                        </div>
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            {/* ── PAGINATION & FOOTER ── */}
            <div
                style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "10px 18px",
                    borderTop: "1px solid #f1f5f9",
                    background: "#fafbfd",
                    gap: 10,
                }}
            >
                <div style={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>
                    Showing{" "}
                    <strong style={{ color: "#0f172a" }}>
                        {filteredEmployees.length === 0
                            ? 0
                            : (currentPage - 1) * pageSize + 1}
                    </strong>{" "}
                    to{" "}
                    <strong style={{ color: "#0f172a" }}>
                        {Math.min(currentPage * pageSize, filteredEmployees.length)}
                    </strong>{" "}
                    of <strong style={{ color: "#0f172a" }}>{filteredEmployees.length}</strong> staff
                    ({employees.length} total active)
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <select
                        value={pageSize}
                        onChange={(e) => {
                            setPageSize(Number(e.target.value));
                            setCurrentPage(1);
                        }}
                        style={{
                            background: "#ffffff",
                            border: "1.5px solid #e2e8f0",
                            color: "#475569",
                            borderRadius: 6,
                            padding: "3px 6px",
                            fontSize: "0.68rem",
                            fontWeight: 600,
                            cursor: "pointer",
                            outline: "none",
                        }}
                    >
                        <option value={10}>10 / page</option>
                        <option value={15}>15 / page</option>
                        <option value={25}>25 / page</option>
                        <option value={50}>50 / page</option>
                        <option value={100}>100 / page</option>
                    </select>

                    <button
                        onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                        disabled={currentPage <= 1}
                        style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            width: 28,
                            height: 28,
                            borderRadius: 6,
                            border: "1.5px solid #e2e8f0",
                            background: "#ffffff",
                            cursor: currentPage <= 1 ? "not-allowed" : "pointer",
                            opacity: currentPage <= 1 ? 0.4 : 1,
                            color: "#334155",
                        }}
                    >
                        <IconChevronLeft style={{ width: 14, height: 14 }} />
                    </button>

                    <span
                        style={{
                            fontSize: "0.68rem",
                            fontWeight: 700,
                            color: "#334155",
                            padding: "0 4px",
                        }}
                    >
                        {currentPage} / {totalPages}
                    </span>

                    <button
                        onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                        disabled={currentPage >= totalPages}
                        style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            width: 28,
                            height: 28,
                            borderRadius: 6,
                            border: "1.5px solid #e2e8f0",
                            background: "#ffffff",
                            cursor: currentPage >= totalPages ? "not-allowed" : "pointer",
                            opacity: currentPage >= totalPages ? 0.4 : 1,
                            color: "#334155",
                        }}
                    >
                        <IconChevronRight style={{ width: 14, height: 14 }} />
                    </button>
                </div>
            </div>
        </div>
    );
}
