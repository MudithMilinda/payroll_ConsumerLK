import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronRight, Home } from "lucide-react";

const ROUTE_META = [
  {
    match: (p) => p === "/",
    title: "Dashboard",
    description: "Overview of workforce metrics, payroll summaries, attendance, and upcoming reminders.",
  },
  {
    match: (p) => p === "/activity-logs",
    title: "Activity Logs",
    description: "Monitor audit history, record changes, and active user sessions across the system.",
  },
  // Users
  {
    match: (p) => p === "/user",
    title: "User Management",
    description: "Manage system accounts, roles, access status, and user permissions.",
  },
  {
    match: (p) => p.startsWith("/user/create-user"),
    title: "Create User",
    parent: "User Management",
    parentHref: "/user",
    description: "Add a new user account and assign role permissions.",
  },
  {
    match: (p) => p.startsWith("/user/edit-user"),
    title: "Edit User",
    parent: "User Management",
    parentHref: "/user",
    description: "Update user details, role assignments, and account settings.",
  },
  {
    match: (p) => p.startsWith("/user/permission/user"),
    title: "User Permissions",
    parent: "User Management",
    parentHref: "/user",
    description: "Configure module-level view and manage permissions for this user.",
  },
  {
    match: (p) => p.startsWith("/user/permission"),
    title: "Permission Rules",
    parent: "User Management",
    parentHref: "/user",
    description: "Configure role-based access control and module permission rules.",
  },
  {
    match: (p) => p === "/profile",
    title: "User Profile",
    description: "View and update your personal account information and password.",
  },
  // Employees
  {
    match: (p) => p.startsWith("/employee/management"),
    title: "Employee Management",
    description: "Manage employee records, profiles, departments, and employment status.",
  },
  {
    match: (p) => p.startsWith("/employee/create"),
    title: "Create Employee",
    parent: "Employee Management",
    parentHref: "/employee/management",
    description: "Register a new employee with personal, job, and payroll details.",
  },
  {
    match: (p) => p.startsWith("/employee/view"),
    title: "Employee Details",
    parent: "Employee Management",
    parentHref: "/employee/management",
    description: "View complete employment, contact, and payroll information.",
  },
  {
    match: (p) => p.startsWith("/employee/360"),
    title: "Employee 360° Profile",
    parent: "Employees",
    parentHref: "/employee/management",
    description: "Comprehensive 360-degree view of employee performance, attendance, and payroll.",
  },
  {
    match: (p) => p.startsWith("/employee/promotion"),
    title: "Employee Promotion",
    parent: "Employees",
    parentHref: "/employee/management",
    description: "Record and track employee promotions, role changes, and salary increments.",
  },
  {
    match: (p) => p.startsWith("/inventory/assets"),
    title: "Asset Inventory",
    description: "Track company assets, categories, assignments, returns, and replacements.",
  },
  // Attendance & Leave
  {
    match: (p) => p.startsWith("/attendance/management"),
    title: "Attendance Management",
    description: "Monitor daily check-ins, check-outs, shifts, and attendance records.",
  },
  {
    match: (p) => p.startsWith("/attendance/leave/create-leave"),
    title: "Create Leave Request",
    parent: "Leave Management",
    parentHref: "/attendance/leave",
    description: "Submit a new employee leave application.",
  },
  {
    match: (p) => p.startsWith("/attendance/leave/edit-leave"),
    title: "Edit Leave Request",
    parent: "Leave Management",
    parentHref: "/attendance/leave",
    description: "Modify leave dates, type, or approval details.",
  },
  {
    match: (p) => p.startsWith("/attendance/leave"),
    title: "Leave Management",
    description: "Review, approve, reject, and manage employee leave requests and balances.",
  },
  // Payroll
  {
    match: (p) => p.toLowerCase() === "/payroll/basicsalary",
    title: "Basic Salary",
    parent: "Payroll",
    parentHref: "/payroll/basicsalary",
    description: "Manage employee basic salaries, pay grades, and salary adjustments.",
  },
  {
    match: (p) => p.toLowerCase() === "/payroll/epf-etf",
    title: "EPF & ETF",
    parent: "Payroll",
    parentHref: "/payroll/basicsalary",
    description: "Configure and review employee EPF and ETF statutory contributions.",
  },
  {
    match: (p) => p.toLowerCase() === "/payroll/deduction",
    title: "Deductions",
    parent: "Payroll",
    parentHref: "/payroll/basicsalary",
    description: "Manage recurring and one-time employee payroll deductions.",
  },
  {
    match: (p) => p.toLowerCase() === "/payroll/commission",
    title: "Commissions",
    parent: "Payroll",
    parentHref: "/payroll/basicsalary",
    description: "Track and assign employee sales and performance commissions.",
  },
  {
    match: (p) => p.toLowerCase().startsWith("/payroll/loan/create-loan"),
    title: "Create Loan",
    parent: "Loans",
    parentHref: "/payroll/loan",
    description: "Issue a new employee loan and configure installment schedules.",
  },
  {
    match: (p) => p.toLowerCase().startsWith("/payroll/loan"),
    title: "Loans",
    parent: "Payroll",
    parentHref: "/payroll/basicsalary",
    description: "Manage employee loans, repayment schedules, and installment deductions.",
  },
  {
    match: (p) => p.toLowerCase() === "/payroll/overtime",
    title: "Overtime",
    parent: "Payroll",
    parentHref: "/payroll/basicsalary",
    description: "Review and calculate employee overtime hours and payments.",
  },
  {
    match: (p) => p.toLowerCase() === "/payroll/advance",
    title: "Advance Payment",
    parent: "Payroll",
    parentHref: "/payroll/basicsalary",
    description: "Manage salary advance requests, disbursements, and recoveries.",
  },
  {
    match: (p) => p.toLowerCase() === "/payroll/late" || p.toLowerCase() === "/payroll/lateabsent",
    title: "Late & Absent",
    parent: "Payroll",
    parentHref: "/payroll/basicsalary",
    description: "Review late arrival and absence deductions for payroll processing.",
  },
  {
    match: (p) => p.toLowerCase() === "/payroll/absent",
    title: "Absent Deductions",
    parent: "Payroll",
    parentHref: "/payroll/basicsalary",
    description: "Review employee absence records and payroll deduction impact.",
  },
  {
    match: (p) => p.toLowerCase() === "/payroll/earlyout",
    title: "Early Out",
    parent: "Payroll",
    parentHref: "/payroll/basicsalary",
    description: "Manage early departure records and applicable deductions.",
  },
  {
    match: (p) => p.toLowerCase() === "/payroll/earlyin",
    title: "Early In",
    parent: "Payroll",
    parentHref: "/payroll/basicsalary",
    description: "Manage early arrival allowances and incentive calculations.",
  },
  // Paysheet & Reports
  {
    match: (p) => p.toLowerCase() === "/paysheet/overtime-payments",
    title: "OT Payments",
    parent: "Paysheet",
    parentHref: "/Paysheet",
    description: "Review and record separate overtime payments.",
  },
  {
    match: (p) => p.toLowerCase() === "/paysheet",
    title: "Paysheet",
    description: "Generate, review, and export monthly employee salary sheets and payslips.",
  },
  {
    match: (p) => p.toLowerCase() === "/report",
    title: "Reports",
    description: "Access payroll, attendance, statutory, and employee analytical reports.",
  },
  {
    match: (p) => p.toLowerCase().startsWith("/report/") || p.toLowerCase() === "/cash-withdrawal-report" || p.toLowerCase().startsWith("/reports/"),
    title: null, // resolved dynamically below
    parent: "Reports",
    parentHref: "/Report",
    description: "Filter, inspect, and export detailed report data.",
  },
  // Payroll Setup
  {
    match: (p) => p.toLowerCase() === "/payrollsetup",
    title: "Payroll System Setup",
    description: "Configure organization structure, pay components, shifts, and payroll rules.",
  },
  {
    match: (p) => p.toLowerCase() === "/payrollsetup/allowance-rule",
    title: "Allowances",
    parent: "Payroll",
    parentHref: "/payroll/basicsalary",
    description: "Configure and manage employee allowance rules and assignments.",
  },
  {
    match: (p) => p.toLowerCase() === "/payrollsetup/salary-cycles",
    title: "Salary Cycles",
    parent: "Payroll System Setup",
    parentHref: "/payrollsetup",
    description: "Define and manage payroll periods and salary processing cycles.",
  },
  {
    match: (p) => p.toLowerCase() === "/custom-fields",
    title: "Employee Custom Fields",
    parent: "Payroll System Setup",
    parentHref: "/payrollsetup",
    description: "Create and manage custom profile fields for employee records.",
  },
  // Settings & Backup
  {
    match: (p) => p.toLowerCase() === "/companysetting",
    title: "Company Setting",
    description: "Manage company profile, branding, payroll preferences, and system policies.",
  },
  {
    match: (p) => p.toLowerCase() === "/license-management",
    title: "System Setting",
    description: "Manage system license, global configuration, and superadmin controls.",
  },
  {
    match: (p) => p.toLowerCase() === "/manual-backup",
    title: "Backup History",
    description: "Create manual database backups and manage backup archive history.",
  },
];

function humanizePathSegment(segment) {
  return String(segment || "Dashboard")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function getPageMeta(pathname) {
  const cleanPath = pathname || "/";
  const found = ROUTE_META.find((entry) => entry.match(cleanPath));
  if (found) {
    const title = found.title || humanizePathSegment(cleanPath.split("/").filter(Boolean).pop());
    return {
      title,
      description: found.description || "",
      parent: found.parent || null,
      parentHref: found.parentHref || null,
    };
  }

  const segments = cleanPath.split("/").filter(Boolean);
  const last = segments[segments.length - 1] || "Dashboard";
  return {
    title: humanizePathSegment(last),
    description: "",
    parent: null,
    parentHref: null,
  };
}

const PageHeaderStateContext = createContext(null);
const PageHeaderSetterContext = createContext(null);

export function PageHeaderProvider({ children }) {
  const [override, setOverride] = useState(null);
  return (
    <PageHeaderSetterContext.Provider value={setOverride}>
      <PageHeaderStateContext.Provider value={override}>
        {children}
      </PageHeaderStateContext.Provider>
    </PageHeaderSetterContext.Provider>
  );
}

/**
 * Allows any page to customize the unified top page header (e.g. inject right-side
 * tab controls, action buttons, or override title/description) without rendering a
 * duplicate header card.
 */
export function usePageHeader(config, deps = []) {
  const setOverride = useContext(PageHeaderSetterContext);
  useEffect(() => {
    if (!setOverride) return undefined;
    setOverride(config || null);
    return () => setOverride(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setOverride, ...deps]);
}

export function AppPageHeader() {
  const location = useLocation();
  const override = useContext(PageHeaderStateContext);
  const routeMeta = useMemo(() => getPageMeta(location.pathname), [location.pathname]);

  const lowerPath = (location.pathname || "").toLowerCase();
  const isHiddenRoute =
    lowerPath === "/" ||
    lowerPath.startsWith("/user/permission") ||
    lowerPath.startsWith("/report/") ||
    lowerPath.startsWith("/reports/") ||
    lowerPath === "/cash-withdrawal-report";

  if (override?.hidden || (isHiddenRoute && !override)) return null;

  const title = override?.title || routeMeta.title;
  const description = override?.description !== undefined ? override.description : routeMeta.description;
  const parent = override?.parent !== undefined ? override.parent : routeMeta.parent;
  const parentHref = override?.parentHref !== undefined ? override.parentHref : routeMeta.parentHref;
  const badge = override?.badge || null;
  const actions = override?.actions || null;

  return (
    <header className="mb-4 rounded-xl border border-slate-200/80 border-l-[3px] border-l-blue-600 bg-white px-5 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-400 mb-1">
            <Link
              to="/"
              className="inline-flex items-center hover:text-blue-600 transition-colors"
              aria-label="Dashboard"
            >
              <Home className="h-3.5 w-3.5" />
            </Link>
            {parent && (
              <>
                <ChevronRight className="h-3 w-3 text-slate-300 shrink-0" />
                {parentHref ? (
                  <Link
                    to={parentHref}
                    className="hover:text-blue-600 transition-colors"
                  >
                    {parent}
                  </Link>
                ) : (
                  <span>{parent}</span>
                )}
              </>
            )}
            <ChevronRight className="h-3 w-3 text-slate-300 shrink-0" />
            <span className="text-slate-600 truncate">{title}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold tracking-tight text-slate-900 truncate">
              {title}
            </h1>
            {badge}
          </div>

          {description && (
            <p className="mt-0.5 text-xs text-slate-500">
              {description}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}
