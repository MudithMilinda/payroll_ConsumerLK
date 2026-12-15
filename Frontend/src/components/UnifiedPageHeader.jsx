import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ChevronRight, Home } from "lucide-react";

const PageHeaderContext = createContext({
  actions: null,
  setActions: () => {},
});

export function PageHeaderProvider({ children }) {
  const [actions, setActions] = useState(null);
  const value = useMemo(() => ({ actions, setActions }), [actions]);
  return (
    <PageHeaderContext.Provider value={value}>
      {children}
    </PageHeaderContext.Provider>
  );
}

/**
 * Allows any page to inject right-side controls (e.g., segmented tabs or action buttons)
 * into the unified page header card rendered by Layout.
 */
export function usePageHeaderActions(node) {
  const { setActions } = useContext(PageHeaderContext);
  useEffect(() => {
    setActions(node);
    return () => setActions(null);
  }, [node, setActions]);
}

const ROUTE_META = [
  {
    match: (p) => p === "/",
    title: "Dashboard",
    description: "Overview of workforce metrics, attendance trends, and payroll activity.",
    crumbs: [{ label: "Dashboard" }],
  },
  // User & Permissions
  {
    match: (p) => p === "/user",
    title: "User Management",
    description: "Manage system accounts, roles, and access status across your organization.",
    crumbs: [{ label: "User" }],
  },
  {
    match: (p) => p === "/user/create-user",
    title: "Create User",
    description: "Add a new user account and assign role permissions.",
    crumbs: [{ label: "User", to: "/user" }, { label: "Create User" }],
  },
  {
    match: (p) => p === "/user/edit-user",
    title: "Edit User",
    description: "Update user account details and assigned role settings.",
    crumbs: [{ label: "User", to: "/user" }, { label: "Edit User" }],
  },
  {
    match: (p) => p === "/user/permission",
    title: "Permission Rules",
    description: "Configure role-based module access and action permissions.",
    crumbs: [{ label: "User", to: "/user" }, { label: "Permission Rules" }],
  },
  {
    match: (p) => p.startsWith("/user/permission/user"),
    title: "User Page Permissions",
    description: "Manage granular page and feature permissions for an individual user.",
    crumbs: [{ label: "User", to: "/user" }, { label: "Page Permissions" }],
  },
  {
    match: (p) => p === "/profile",
    title: "User Profile",
    description: "View and update your personal account information and password.",
    crumbs: [{ label: "Profile" }],
  },
  // Activity Logs
  {
    match: (p) => p === "/activity-logs",
    title: "Activity Logs",
    description: "Monitor audit history, record changes, and active user sessions across the system.",
    crumbs: [{ label: "Activity Logs" }],
  },
  // Employees
  {
    match: (p) => p === "/employee/management",
    title: "Employee Management",
    description: "View, onboard, and maintain employee records and employment details.",
    crumbs: [{ label: "Employee" }, { label: "Management" }],
  },
  {
    match: (p) => p === "/employee/create",
    title: "Create Employee",
    description: "Register a new employee profile with personal, job, and payroll details.",
    crumbs: [{ label: "Employee", to: "/employee/management" }, { label: "Create Employee" }],
  },
  {
    match: (p) => p === "/employee/view",
    title: "Employee Details",
    description: "Inspect full employee profile, compensation, and assigned documents.",
    crumbs: [{ label: "Employee", to: "/employee/management" }, { label: "View Employee" }],
  },
  {
    match: (p) => p.startsWith("/employee/360"),
    title: "Employee 360° Profile",
    description: "Comprehensive view of employee attendance, payroll history, assets, and records.",
    crumbs: [{ label: "Employee", to: "/employee/management" }, { label: "360° Profile" }],
  },
  {
    match: (p) => p === "/employee/promotion",
    title: "Employee Promotion",
    description: "Track and manage employee promotions, designation updates, and increments.",
    crumbs: [{ label: "Employee", to: "/employee/management" }, { label: "Promotion" }],
  },
  // Asset Inventory
  {
    match: (p) => p.startsWith("/inventory"),
    title: "Asset Inventory",
    description: "Track company assets, categories, assignments, returns, and replacements.",
    crumbs: [{ label: "Asset Inventory" }],
  },
  // Attendance & Leave
  {
    match: (p) => p === "/attendance/management",
    title: "Attendance Management",
    description: "Review daily check-ins, punch logs, shift adherence, and attendance adjustments.",
    crumbs: [{ label: "Attendance" }, { label: "Management" }],
  },
  {
    match: (p) => p === "/attendance/leave",
    title: "Leave Management",
    description: "Review, approve, or manage employee leave applications and balances.",
    crumbs: [{ label: "Attendance", to: "/attendance/management" }, { label: "Leave Management" }],
  },
  {
    match: (p) => p === "/attendance/leave/create-leave",
    title: "Create Leave",
    description: "Submit a new employee leave entry and specify leave duration.",
    crumbs: [{ label: "Leave Management", to: "/attendance/leave" }, { label: "Create Leave" }],
  },
  {
    match: (p) => p === "/attendance/leave/edit-leave",
    title: "Edit Leave",
    description: "Modify leave dates, type, or approval details for an existing request.",
    crumbs: [{ label: "Leave Management", to: "/attendance/leave" }, { label: "Edit Leave" }],
  },
  // Payroll
  {
    match: (p) => p === "/payroll/basicsalary",
    title: "Basic Salary",
    description: "Configure and review employee base salary structures and updates.",
    crumbs: [{ label: "Payroll" }, { label: "Basic Salary" }],
  },
  {
    match: (p) => p === "/payroll/epf-etf",
    title: "EPF & ETF",
    description: "Manage statutory EPF and ETF contribution settings and employee schedules.",
    crumbs: [{ label: "Payroll" }, { label: "EPF & ETF" }],
  },
  {
    match: (p) => p === "/payroll/deduction",
    title: "Deductions",
    description: "Manage recurring and one-time payroll deductions for employees.",
    crumbs: [{ label: "Payroll" }, { label: "Deductions" }],
  },
  {
    match: (p) => p === "/payroll/commission",
    title: "Commission",
    description: "Record and manage employee sales or performance-based commissions.",
    crumbs: [{ label: "Payroll" }, { label: "Commission" }],
  },
  {
    match: (p) => p === "/payroll/loan",
    title: "Loans",
    description: "Track employee loan disbursements, installment plans, and balances.",
    crumbs: [{ label: "Payroll" }, { label: "Loans" }],
  },
  {
    match: (p) => p === "/payroll/loan/create-loan",
    title: "Create Loan",
    description: "Issue a new employee loan and configure repayment installments.",
    crumbs: [{ label: "Loans", to: "/payroll/loan" }, { label: "Create Loan" }],
  },
  {
    match: (p) => p === "/payroll/overtime",
    title: "Overtime",
    description: "Review calculated overtime hours, rates, and payroll adjustments.",
    crumbs: [{ label: "Payroll" }, { label: "Overtime" }],
  },
  {
    match: (p) => p === "/payroll/advance",
    title: "Advance Payment",
    description: "Record and manage employee salary advances and recovery entries.",
    crumbs: [{ label: "Payroll" }, { label: "Advance Payment" }],
  },
  {
    match: (p) => p.toLowerCase() === "/payroll/late",
    title: "Late Attendance",
    description: "Review late arrival records and applicable payroll deductions.",
    crumbs: [{ label: "Payroll" }, { label: "Late" }],
  },
  {
    match: (p) => p.toLowerCase() === "/payroll/absent",
    title: "Absent",
    description: "Review employee absence records and no-pay payroll calculations.",
    crumbs: [{ label: "Payroll" }, { label: "Absent" }],
  },
  {
    match: (p) => p.toLowerCase() === "/payroll/lateabsent",
    title: "Late & Absent",
    description: "Review combined late arrival and absence payroll impacts.",
    crumbs: [{ label: "Payroll" }, { label: "Late & Absent" }],
  },
  {
    match: (p) => p.toLowerCase() === "/payroll/earlyout",
    title: "Early Out",
    description: "Review early departure records and associated deduction rules.",
    crumbs: [{ label: "Payroll" }, { label: "Early Out" }],
  },
  {
    match: (p) => p.toLowerCase() === "/payroll/earlyin",
    title: "Early In",
    description: "Review early check-in records and applicable allowance calculations.",
    crumbs: [{ label: "Payroll" }, { label: "Early In" }],
  },
  // Paysheet
  {
    match: (p) => p.toLowerCase() === "/paysheet/overtime-payments",
    title: "OT Payments",
    description: "Review and record separate overtime payments.",
    crumbs: [{ label: "Paysheet", to: "/Paysheet" }, { label: "OT Payments" }],
  },
  {
    match: (p) => p.toLowerCase() === "/paysheet",
    title: "Paysheet",
    description: "Generate, review, and finalize monthly salary sheets and payslips.",
    crumbs: [{ label: "Paysheet" }],
  },
  // Reports
  {
    match: (p) => p.toLowerCase() === "/report",
    title: "Reports",
    description: "Access payroll, attendance, statutory, and employee analytical reports.",
    crumbs: [{ label: "Reports" }],
  },
  {
    match: (p) => p.toLowerCase().startsWith("/report/") || p.toLowerCase().startsWith("/reports/") || p === "/cash-withdrawal-report",
    title: null, // Derived cleanly from slug
    description: "Filter, preview, and export detailed report data.",
    crumbs: [{ label: "Reports", to: "/Report" }],
    isReportSubpage: true,
  },
  // Payroll System Setup
  {
    match: (p) => p === "/payrollsetup",
    title: "Payroll System Setup",
    description: "Configure organizational structure, shift schedules, and payroll calculation rules.",
    crumbs: [{ label: "Payroll System Setup" }],
  },
  {
    match: (p) => p === "/payrollsetup/allowance-rule",
    title: "Allowances",
    description: "Configure employee allowance rules, eligibility, and payout amounts.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Allowances" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/branch",
    title: "Branch",
    description: "Manage company branches and operating locations.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Branch" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/department",
    title: "Department",
    description: "Organize and maintain company departments.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Department" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/designation",
    title: "Designation",
    description: "Define job titles and designations across departments.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Designation" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/employee-type",
    title: "Employee Type",
    description: "Manage employment classifications such as permanent, contract, or casual.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Employee Type" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/holiday-type",
    title: "Holiday Type",
    description: "Configure public, mercantile, and company holiday calendars.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Holiday Type" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/deduction-option",
    title: "Deduction Type",
    description: "Manage standard payroll deduction categories and options.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Deduction Type" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/shift" || p === "/payrollsetup/shift/employee-schedule" || p === "/employee_schedules",
    title: "Shift Management",
    description: "Define work shifts, grace periods, and employee shift schedules.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Shift Management" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/loan-option",
    title: "Loan Type",
    description: "Configure available employee loan types and terms.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Loan Type" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/commission-type",
    title: "Commission Type",
    description: "Manage commission categories used in payroll calculations.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Commission Type" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/incentive-types",
    title: "Incentive Types",
    description: "Configure incentive categories and payout structures.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Incentive Types" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/advance-option",
    title: "Advance Type",
    description: "Manage salary advance categories and policies.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Advance Type" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/payment-method",
    title: "Payment Method",
    description: "Configure salary disbursement methods such as bank transfer or cash.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Payment Method" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/leave-type",
    title: "Leave Type",
    description: "Define annual, medical, casual, and custom leave entitlements.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Leave Type" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/overtimesettings",
    title: "Overtime Settings",
    description: "Configure overtime multipliers, thresholds, and calculation rules.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Overtime Settings" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/salary-cycles",
    title: "Salary Cycles",
    description: "Configure payroll cut-off dates and salary processing cycles.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Salary Cycles" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/latededuction",
    title: "Late Deduction",
    description: "Configure automated deduction rules for late arrivals.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Late Deduction" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/earlyoutdeduction",
    title: "Early Out Deduction",
    description: "Configure automated deduction rules for early departures.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Early Out Deduction" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/payrollsetup/earlyinallowance",
    title: "Early In Allowance",
    description: "Configure allowance rules for qualifying early arrivals.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Early In Allowance" }],
    isSetupSubpage: true,
  },
  {
    match: (p) => p === "/custom-fields",
    title: "Employee Custom Fields",
    description: "Define additional custom attributes stored on employee profiles.",
    crumbs: [{ label: "Payroll System Setup", to: "/payrollsetup" }, { label: "Employee Custom Fields" }],
    isSetupSubpage: true,
  },
  // Settings & Backup
  {
    match: (p) => p === "/companysetting",
    title: "Company Setting",
    description: "Manage organization profile, branding, date formats, and company preferences.",
    crumbs: [{ label: "Company Setting" }],
  },
  {
    match: (p) => p === "/license-management",
    title: "System Setting",
    description: "Manage system license, platform configuration, and superadmin controls.",
    crumbs: [{ label: "System Setting" }],
  },
  {
    match: (p) => p === "/manual-backup",
    title: "Backup History",
    description: "Create, download, and review manual database backup snapshots.",
    crumbs: [{ label: "Backup History" }],
  },
];

function humanizeSlug(slug) {
  return String(slug || "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]+/g, " ")
    .replace(/\bepf\b/gi, "EPF")
    .replace(/\betf\b/gi, "ETF")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function resolvePageMeta(pathname) {
  const cleanPath = (pathname || "/").replace(/\/+$/, "") || "/";
  const found = ROUTE_META.find((entry) => entry.match(cleanPath));

  if (found) {
    if (found.isReportSubpage) {
      const lastSeg = cleanPath.split("/").filter(Boolean).pop() || "Report";
      const label = humanizeSlug(lastSeg);
      return {
        title: label,
        description: found.description,
        crumbs: [...found.crumbs, { label }],
        isReportSubpage: true,
      };
    }
    return found;
  }

  const segments = cleanPath.split("/").filter(Boolean);
  const title = humanizeSlug(segments[segments.length - 1] || "Dashboard");
  return {
    title,
    description: "Manage and review records in this section.",
    crumbs: [{ label: title }],
  };
}

export default function UnifiedPageHeader() {
  const location = useLocation();
  const { actions } = useContext(PageHeaderContext);
  const meta = resolvePageMeta(location.pathname);

  return (
    <div className="mb-4 rounded-xl border border-slate-200/80 bg-white px-5 py-4 shadow-sm flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400 mb-1">
          <Link
            to="/"
            className="inline-flex items-center text-slate-400 hover:text-blue-600 transition-colors"
            aria-label="Dashboard"
          >
            <Home className="h-3.5 w-3.5" />
          </Link>
          {meta.crumbs.map((crumb, idx) => {
            const isLast = idx === meta.crumbs.length - 1;
            return (
              <React.Fragment key={`${crumb.label}-${idx}`}>
                <ChevronRight className="h-3 w-3 text-slate-300 shrink-0" />
                {crumb.to && !isLast ? (
                  <Link
                    to={crumb.to}
                    className="font-medium text-slate-500 hover:text-blue-600 transition-colors"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span className={isLast ? "font-medium text-slate-600" : "text-slate-500"}>
                    {crumb.label}
                  </span>
                )}
              </React.Fragment>
            );
          })}
        </nav>

        <h1 className="text-xl font-bold tracking-tight text-slate-900 truncate">
          {meta.title}
        </h1>
        {meta.description && (
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            {meta.description}
          </p>
        )}
      </div>

      {(actions || meta.isSetupSubpage || meta.isReportSubpage) && (
        <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
          {actions}
          {!actions && meta.isSetupSubpage && (
            <Link
              to="/payrollsetup"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 hover:text-slate-900 border border-slate-200 transition-all active:scale-95"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Setup Modules</span>
            </Link>
          )}
          {!actions && meta.isReportSubpage && (
            <Link
              to="/Report"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 hover:text-slate-900 border border-slate-200 transition-all active:scale-95"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Reports</span>
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
