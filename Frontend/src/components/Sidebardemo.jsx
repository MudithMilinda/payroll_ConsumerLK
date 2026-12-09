import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import axios from "api/axios";

import {
  IconLayoutDashboard,
  IconUserBolt,
  IconUsersGroup,
  IconCurrencyDollar,
  IconCalendarCheck,
  IconFileAnalytics,
  IconSettings,
  IconTools,
  IconBuildingBank,
  IconBuilding,
  IconIdBadge,
  IconCalendarEvent,
  IconFileMinus,
  IconWallet,
  IconCashBanknote,
  IconClock,
  IconPercentage,
  IconUser,
  IconClipboardList,
  IconCash,
  IconCreditCard,
  IconFileDollar,
  IconTrendingUp,
  IconActivity,
  IconLayoutList,
  IconUserCheck,
  IconDatabaseExport
} from "@tabler/icons-react";
import { CurrencyDollarIcon, MinusCircleIcon, ChartPieIcon, BanknotesIcon, ClockIcon, ArrowRightCircleIcon } from "@heroicons/react/24/outline";

import { Sidebar, SidebarBody, SidebarLink, SidebarSearch } from "./ui/Sidebar";
import { RightSidebar } from "./ui/Rightsidebar";

// sessionStorage key used to cache the last known permissions so a page
// refresh doesn't render the sidebar with an empty permission set while the
// /my-permissions request is still in flight.
const PERMISSIONS_CACHE_KEY = "userPermissions";

export function SidebarDemo({ onLinkClick }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [active, setActive] = useState("Dashboard");
  const [activeSubItem, setActiveSubItem] = useState(null);
  const [rightPanelItems, setRightPanelItems] = useState(null);

  // Seed permissions from sessionStorage (if we have a cached copy from a
  // previous load) instead of starting from []. This is what removes the
  // "flash" where the sidebar links briefly disappear/reappear on refresh.
  const [permissions, setPermissions] = useState(() => {
    try {
      const cached = sessionStorage.getItem(PERMISSIONS_CACHE_KEY);
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });

  const [logo, setLogo] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  // Keep permission rules hidden until the organization mode has loaded.
  const [permissionMode, setPermissionMode] = useState(() => localStorage.getItem("permissionManagementMode"));

  const role = (localStorage.getItem("userRole") || "").toLowerCase();
  const isSuperAdmin = role === "superadmin";

  useEffect(() => {
    const token = localStorage.getItem('authToken');
    axios.get("/company", {
      headers: {
        Authorization: `Bearer ${token}`
      }
    })
      .then((res) => {
        const logoUrl = res.data?.data?.logo;
        if (logoUrl) {
          setLogo(logoUrl);
        }
      })
      .catch((err) => console.error("Error loading company logo", err));

    axios.get("/company", { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => {
        const mode = String(res.data?.data?.permission_management_mode || "").toLowerCase() === "role" ? "role" : "user";
        localStorage.setItem("permissionManagementMode", mode);
        setPermissionMode(mode);
      })
      .catch(() => setPermissionMode(localStorage.getItem("permissionManagementMode") || "user"));

    const fetchPermissions = async () => {
      const token = localStorage.getItem('authToken');
      try {
        const response = await axios.get('/my-permissions', {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        const perms = Array.isArray(response.data?.permissions) ? response.data.permissions : [];
        setPermissions(perms);
        try {
          sessionStorage.setItem(PERMISSIONS_CACHE_KEY, JSON.stringify(perms));
        } catch (e) {
          // storage full/unavailable — non-critical, ignore
        }
      } catch (err) {
        console.error('Failed to fetch permissions', err);
        // Do NOT reset to [] here. If the request fails (or is just slow)
        // we keep whatever we had (cached or previously fetched) instead of
        // blanking out the sidebar.
      }
    };

    fetchPermissions();
  }, []);

  useEffect(() => {
    const syncPermissionMode = () => setPermissionMode(localStorage.getItem("permissionManagementMode") || "user");
    window.addEventListener("permission-management-mode-changed", syncPermissionMode);
    return () => window.removeEventListener("permission-management-mode-changed", syncPermissionMode);
  }, []);

  // A user who has either View or Manage access should be able to find and
  // open the page in the sidebar. Manage remains the highest access level.
  const canAccess = useCallback((permissionKey) => {
    if (isSuperAdmin) return true;
    if (!permissionKey) return false;

    // A few pages (for example EPF & ETF) can be opened with either of two
    // module permissions.
    if (Array.isArray(permissionKey)) {
      return permissionKey.some((permission) => canAccess(permission));
    }
    // Manual Backup is intentionally an action-only module: a user needs its
    // View grant to see the page, without being given a broad Manage grant.
    if (permissionKey === "manual_backup.view") {
      return permissions.includes("manual_backup.view");
    }

    if (permissionKey === "permission_rules.access") {
      return permissionMode === "role" && (role === "admin" || role === "superadmin");
    }

    // Activity Logs is a built-in administrator page, not an assignable
    // page/role permission.
    if (permissionKey === "activity_logs.view") {
      return role === "admin" || role === "superadmin";
    }

    // Attendance Management is a real page link under the Attendance parent.
    // Show it only when the role can both see the menu (Manage) and open the
    // page/API (View).
    if (permissionKey === "attendance.view") {
      return (
        permissions.includes("attendance.manage") ||
        permissions.includes("attendance.view")
      );
    }

    // Leave Management is restricted to approvers. The permission screen's
    // "Approve / Reject" switch stores `leave.approve` (and older roles may
    // still have `leave.reject`).
    if (permissionKey === "leave.view") {
      return (
        permissions.includes("leave.approve") ||
        permissions.includes("leave.reject")
      );
    }

    // The Asset workspace is available when at least one related module can
    // be viewed or managed.
    if (permissionKey === "inventory.manage") {
      return [
        "inventory",
        "inventory_categories",
        "inventory_assignments",
        "inventory_return",
        "inventory_replace",
      ].some(
        (module) =>
          permissions.includes(`${module}.view`) ||
          permissions.includes(`${module}.manage`)
      );
    }
    const mod = permissionKey.split('.')[0];
    return (
      permissions.includes(permissionKey) ||
      permissions.includes(`${mod}.view`) ||
      permissions.includes(`${mod}.manage`)
    );
  }, [permissions, isSuperAdmin, permissionMode, role]);

  const PayRoll = useMemo(() => [
    { label: "Basic Salary", href: "/payroll/basicsalary", icon: <CurrencyDollarIcon className="w-4 h-4" />, permission: "basicsalary.view" },
    { label: "EPF & ETF", href: "/payroll/epf-etf", icon: <ChartPieIcon className="w-4 h-4" />, permission: "epf_etf.view" },
    { label: "Allowances", href: "/payrollsetup/allowance-rule", icon: <IconCash className="w-4 h-4" />, permission: "allowance_rule.view" },
    { label: "Deduction", href: "/payroll/deduction", icon: <MinusCircleIcon className="w-4 h-4" />, permission: "deduction.view" },
    { label: "Commission", href: "/payroll/commission", icon: <ChartPieIcon className="w-4 h-4" />, permission: "commission.view" },
    { label: "Loan", href: "/payroll/loan", icon: <BanknotesIcon className="w-4 h-4" />, permission: "loan.view" },
    { label: "Overtime", href: "/payroll/overtime", icon: <ClockIcon className="w-4 h-4" />, permission: "overtime.view" },
    { label: "Advance Payment", href: "/payroll/advance", icon: <ArrowRightCircleIcon className="w-4 h-4" />, permission: "advance.view" },
    { label: "Late", href: "/payroll/Late", icon: <ArrowRightCircleIcon className="w-4 h-4" />, permission: "late.view" },
    { label: "Absent", href: "/payroll/Absent", icon: <ArrowRightCircleIcon className="w-4 h-4" />, permission: "absent.view" },
    { label: "Early Out", href: "/payroll/EarlyOut", icon: <ArrowRightCircleIcon className="w-4 h-4" />, permission: "early_out.view" },
    { label: "Early In", href: "/payroll/EarlyIn", icon: <ArrowRightCircleIcon className="w-4 h-4" />, permission: "early_in.view" },
  ], []);

  const employeeSubItems = useMemo(() => [
    { label: "Employee Management", href: "/employee/management", icon: <IconUsersGroup className="w-4 h-4" />, permission: "employee.view" },
    { label: "Employee 360° Profile", href: "/employee/360", icon: <IconUserCheck className="w-4 h-4" />, permission: "employee_360.view" },
    { label: "Employee Promotion", href: "/employee/promotion", icon: <IconTrendingUp className="w-4 h-4" />, permission: "employee_promotion.view" },
  ], []);

  const attendanceSubItems = useMemo(() => [
    { label: "Attendance Management", href: "/attendance/management", icon: <IconCalendarCheck className="w-4 h-4" />, permission: "attendance.view" },
    { label: "Leave Management", href: "/attendance/leave", icon: <IconClipboardList className="w-4 h-4" />, permission: "leave.view" },
  ], []);

  const paysheetSubItems = useMemo(() => [
    { label: "Paysheet", href: "/Paysheet", icon: <IconCurrencyDollar className="w-4 h-4" />, permission: "salary_sheet.view" },
    { label: "OT Payments", href: "/paysheet/overtime-payments", icon: <ClockIcon className="w-4 h-4" />, permission: "overtime_payments.view" },
  ], []);

  const userSubItems = useMemo(() => [
    { label: "User Management", href: "/user", icon: <IconUserBolt className="w-4 h-4" />, permission: "user.view" },
    ...(permissionMode === "role" ? [{ label: "Permission Rules", href: "/user/permission", icon: <IconTools className="w-4 h-4" />, permission: "permission_rules.access" }] : []),
  ], [permissionMode]);

  const hrmSubItems = useMemo(() => [
    { label: "Branch", href: "/payrollsetup/branch", icon: <IconBuildingBank className="w-4 h-4" />, permission: "branch.view" },
    { label: "Department", href: "/payrollsetup/department", icon: <IconBuilding className="w-4 h-4" />, permission: "department.view" },
    { label: "Designation", href: "/payrollsetup/designation", icon: <IconIdBadge className="w-4 h-4" />, permission: "designation.view" },
    { label: "Employee Type", href: "/payrollsetup/employee-type", icon: <IconUser className="w-4 h-4" />, permission: "employee_type.view" },
    { label: "Holiday Type", href: "/payrollsetup/holiday-type", icon: <IconCalendarEvent className="w-4 h-4" />, permission: "holiday_type.view" },
    { label: "Deduction Type", href: "/payrollsetup/deduction-option", icon: <IconFileMinus className="w-4 h-4" />, permission: "deduction_option.view" },
    { label: "Shift Management", href: "/payrollsetup/shift", icon: <IconClock className="w-4 h-4" />, permission: "shift.view" },
    { label: "Loan Type", href: "/payrollsetup/loan-option", icon: <IconWallet className="w-4 h-4" />, permission: "loan_option.view" },
    { label: "Commission Type", href: "/payrollsetup/commission-type", icon: <IconFileDollar className="w-4 h-4" />, permission: "commission_type.view" },
    { label: "Incentive Types", href: "/payrollsetup/incentive-types", icon: <IconPercentage className="w-4 h-4" />, permission: "incentive_types.view" },
    { label: "Advance Type", href: "/payrollsetup/advance-option", icon: <IconCashBanknote className="w-4 h-4" />, permission: "advance_option.view" },
    { label: "Payment Method", href: "/payrollsetup/payment-method", icon: <IconCreditCard className="w-4 h-4" />, permission: "payment_method.view" },
    { label: "Leave Type", href: "/payrollsetup/leave-type", icon: <IconCalendarEvent className="w-4 h-4" />, permission: "leave_type.view" },
    { label: "OverTime Settings", href: "/payrollsetup/overtimesettings", icon: <IconClock className="w-4 h-4" />, permission: "overtime_setting.view" },
    { label: "Salary Cycles", href: "/payrollsetup/salary-cycles", icon: <IconCalendarEvent className="w-4 h-4" />, permission: "system_setting.view" },
    { label: "Late deduction", href: "/payrollsetup/latededuction", icon: <IconPercentage className="w-4 h-4" />, permission: "late_deduction.view" },
    { label: "Early Out Deduction", href: "/payrollsetup/earlyoutdeduction", icon: <IconPercentage className="w-4 h-4" />, permission: "early_out_deduction.view" },
    { label: "Early In Allowance", href: "/payrollsetup/earlyinallowance", icon: <IconPercentage className="w-4 h-4" />, permission: "early_in_allowance.view" },
    { label: "Employee Custom Fields", href: "/custom-fields", icon: <IconLayoutList className="w-4 h-4" />, permission: "custom_fields.view" },
  ], []);

  // Memoised so permittedLinks does not recompute on every single render.
  // Reports is now a plain single link (no submenu), same as the first file's style.
  const links = useMemo(() => [
    { label: "Dashboard", href: "/", icon: <IconLayoutDashboard className="w-5 h-5" />, permission: "dashboard.view" },
    { label: "User", href: "/user", icon: <IconUserBolt className="w-5 h-5" />, permission: "user.view" },
    { label: "Active Logs", href: "/activity-logs", icon: <IconActivity className="w-5 h-5" />, superadminOnly: true },
    { label: "Employee", href: "/employee/management", icon: <IconUsersGroup className="w-5 h-5" />, permission: "employee.view" },
    { label: "Asset Inventory", href: "/inventory/assets", icon: <IconTools className="w-5 h-5" />, permission: "inventory.manage" },
    { label: "Attendance", href: "/attendance/management", icon: <IconCalendarCheck className="w-5 h-5" />, permission: "attendance.view" },
    { label: "Payroll", href: "/payroll/basicsalary", icon: <IconCurrencyDollar className="w-5 h-5" />, permission: "basicsalary.view" },
    { label: "Paysheet", href: "/Paysheet", icon: <IconCurrencyDollar className="w-5 h-5" />, permission: "salary_sheet.view" },
    // There is no `reports.view` umbrella permission.  The Reports hub is
    // available whenever the user has access to at least one individual
    // report, matching the route and the cards inside the hub.
    { label: "Reports", href: "/Report", icon: <IconFileAnalytics className="w-5 h-5" />, permission: [
      "reports_employee.view", "reports_employee.manage",
      "reports_attendance.view", "reports_attendance.manage",
      "reports_fingerprint.view", "reports_fingerprint.manage",
      "reports_leave.view", "reports_leave.manage",
      "reports_employee_schedule.view", "reports_employee_schedule.manage",
      "reports_employee_promotion.view", "reports_employee_promotion.manage",
      "reports_epf.view", "reports_epf.manage", "reports_etf.view", "reports_etf.manage",
      "reports_loan.view", "reports_loan.manage",
      "reports_loan_installments.view", "reports_loan_installments.manage",
      "reports_overtime.view", "reports_overtime.manage",
      "reports_allowance.view", "reports_allowance.manage",
      "reports_monthly_salary.view", "reports_monthly_salary.manage",
      "reports_basicsalary.view", "reports_basicsalary.manage",
      "reports_deduction.view", "reports_deduction.manage",
      "reports_commission.view", "reports_commission.manage",
      "reports_advance.view", "reports_advance.manage",
    ] },

    { label: "Payroll System setup", href: "/payrollsetup", icon: <IconTools className="w-5 h-5" />, permission: [
      "branch.view", "department.view", "designation.view", "employee_type.view",
      "shift.view", "employee_schedule.view", "holiday_type.view", "deduction_option.view", "loan_option.view",
      "commission_type.view", "incentive_types.view", "advance_option.view",
      "payment_method.view", "leave_type.view", "overtime_setting.view",
      "late_deduction.view", "early_out_deduction.view", "early_in_allowance.view",
      "custom_fields.view", "allowance_rule.view"
    ] },

    { label: "Company Setting", href: "/companysetting", icon: <IconSettings className="w-5 h-5" />, permission: "system_setting.view" },
    { label: "System Setting", href: "/license-management", icon: <IconSettings className="w-5 h-5" />, superadminOnly: true },
    { label: "Backup History", href: "/manual-backup", icon: <IconDatabaseExport className="w-5 h-5" />, permission: "manual_backup.view" },
  ], []);

  const subItemsFor = useCallback((label) => {
    if (label === "User") return userSubItems;
    if (label === "Employee") return employeeSubItems;
    if (label === "Payroll") return PayRoll;
    if (label === "Paysheet") return paysheetSubItems;
    if (label === "Attendance") return attendanceSubItems;
    if (label === "Payroll System setup") return hrmSubItems;
    return null;
  }, [userSubItems, employeeSubItems, PayRoll, attendanceSubItems, hrmSubItems, paysheetSubItems]);

  const permittedLinks = useMemo(() => {
    if (isSuperAdmin) return links;

    return links.reduce((acc, link) => {
      if (link.superadminOnly) return acc;
      const subs = subItemsFor(link.label);

      if (subs) {
        // A parent menu is visible when at least one of its children is
        // (Manage-gated, per canAccess).
        const permittedSubs = subs.filter((sub) => canAccess(sub.permission));
        if (permittedSubs.length > 0) {
          // Land on a child the role can actually open — Manage alone can
          // make a submenu entry visible without also granting that child's
          // own View permission (e.g. Branch: Manage on, View off).
          const openable =
            permittedSubs.find((sub) => permissions.includes(sub.permission)) ||
            permittedSubs[0];
          acc.push({ ...link, href: link.label === "Payroll System setup" ? "/payrollsetup" : openable.href });
        }
      } else if (canAccess(link.permission)) {
        acc.push(link);
      }
      return acc;
    }, []);
  }, [links, subItemsFor, canAccess, isSuperAdmin, permissions]);

  const allSearchableItems = useMemo(() => [
    ...permittedLinks,
    ...userSubItems.filter((i) => canAccess(i.permission)).map((item) => ({ ...item, parent: 'User' })),
    ...employeeSubItems.filter((i) => canAccess(i.permission)).map((item) => ({ ...item, parent: 'Employee' })),
    ...PayRoll.filter((i) => canAccess(i.permission)).map((item) => ({ ...item, parent: 'Payroll' })),
    ...paysheetSubItems.filter((i) => canAccess(i.permission)).map((item) => ({ ...item, parent: 'Paysheet' })),
    ...attendanceSubItems.filter((i) => canAccess(i.permission)).map((item) => ({ ...item, parent: 'Attendance' })),
    ...hrmSubItems.filter((i) => canAccess(i.permission)).map((item) => ({ ...item, parent: 'Payroll System setup' })),
  ], [canAccess, permittedLinks, userSubItems, employeeSubItems, PayRoll, attendanceSubItems, hrmSubItems, paysheetSubItems]);

  useEffect(() => {
    const currentPath = location.pathname;
    let matchedParent = null;
    let matchedSub = null;

    for (const link of links) {
      if (link.href === currentPath) {
        matchedParent = link;
      }
      const subs = subItemsFor(link.label);
      if (subs) {
        const subMatch = subs.find(s => s.href === currentPath);
        if (subMatch) {
          matchedParent = link;
          matchedSub = subMatch;
        }
      }
    }

    // User-wise permission management is opened for a particular user
    // (`/user/permission/user?userId=…`). It is not itself a submenu link,
    // so resolve it back to the User workspace after a browser refresh.
    if (!matchedParent && currentPath.startsWith("/user/permission/user")) {
      matchedParent = links.find((link) => link.label === "User") || null;
      matchedSub = userSubItems.find((item) => item.label === "User Management") || null;
    }

    if (matchedParent) {
      setActive(matchedParent.label);
      setRightPanelItems(matchedParent.label === "Payroll System setup" ? null : subItemsFor(matchedParent.label));
      if (matchedSub) {
        setActiveSubItem(matchedSub.label);
      } else {
        setActiveSubItem(null);
      }
    }
  }, [location.pathname, links, subItemsFor, userSubItems]);

  const filteredLinks = useMemo(() => {
    if (!searchTerm.trim()) return permittedLinks;
    const term = searchTerm.toLowerCase();
    return allSearchableItems.filter((item) =>
      item.label.toLowerCase().includes(term) ||
      (item.parent && item.parent.toLowerCase().includes(term))
    );
  }, [searchTerm, permittedLinks, allSearchableItems]);

  // Right panel always shows only the children this user is allowed to open.
  const visibleRightPanelItems = useMemo(() => {
    if (!rightPanelItems) return null;
    return rightPanelItems.filter((item) => canAccess(item.permission));
  }, [rightPanelItems, canAccess]);

  const handleLinkClick = (link, e) => {
    // If clicked with Ctrl / Cmd (Mac) / Shift or middle mouse button:
    // Let native browser open the link in a new tab!
    if (e && (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1)) {
      return;
    }

    // A result picked from search that belongs to a parent (e.g. "Loan" under
    // "Payroll") is a real page, so it is treated as a leaf link.
    const isSearchSubItem = Boolean(link.parent);

    // Does this main link open a sub-menu the user is allowed to see?
    const subs = isSearchSubItem ? null : subItemsFor(link.label);
    const hasVisibleSubs = link.label === "Payroll System setup" ? false :
      Boolean(subs) && subs.some((sub) => canAccess(sub.permission));

    if (isSearchSubItem) {
      setActive(link.parent);
      setActiveSubItem(link.label);
      setRightPanelItems(link.parent === "Payroll System setup" ? null : subItemsFor(link.parent));
    } else {
      setActive(link.label);
      setActiveSubItem(null);
      setRightPanelItems(link.label === "Payroll System setup" ? null : subItemsFor(link.label));
    }

    if (searchTerm) setSearchTerm("");

    // On mobile, onLinkClick hides the whole sidebar drawer.
    // - Main link WITH a sub-menu: keep the drawer open so the right panel
    //   shows straight away (user then picks a sub item).
    // - Any other link (no sub-menu / search result page): close the drawer.
    if (!hasVisibleSubs && onLinkClick) onLinkClick();

    const destination = link.label === "Payroll System setup" ? "/payrollsetup" : link.href;
    if (destination && destination !== "#") {
      navigate(destination);
    }
  };

  const handleSubItemClick = (subItem, e) => {
    if (e && (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1)) {
      return;
    }
    setActiveSubItem(subItem.label);
    // A sub item is a real page, so close the mobile drawer now.
    if (onLinkClick) onLinkClick();
  };

  return (
    <div className="relative flex h-full group/sidebar ">
      <Sidebar>
        <SidebarBody>
          {/* Logo Section - Fixed at top */}
          <div className="flex flex-col items-center w-full px-3 transition-all duration-300 shrink-0">
            <div className="flex items-center justify-center w-full py-4 mb-3 border-b border-slate-800/80">
              <div className="w-11 h-11 flex items-center justify-center shrink-0 overflow-hidden rounded-xl bg-white shadow-sm border border-slate-700/40 transition-all duration-300 group-hover/sidebar:scale-105">
                <img
                  src={logo || "/default-logo.png"}
                  alt="Company Logo"
                  className="object-contain w-full h-full p-1"
                />
              </div>
            </div>
          </div>

          <SidebarSearch searchTerm={searchTerm} onSearchChange={setSearchTerm} />

          {/* Links Section - Scrollable */}
          <div className="flex flex-col gap-2 w-full overflow-y-auto no-scrollbar pb-6 flex-1">
            {filteredLinks.map((link, index) => (
              <div key={index}>
                <SidebarLink
                  link={link}
                  isActive={active === link.label}
                  onClick={(e) => handleLinkClick(link, e)}
                />
              </div>
            ))}
          </div>
        </SidebarBody>
      </Sidebar>

      {visibleRightPanelItems && visibleRightPanelItems.length > 0 && (
        <RightSidebar
          items={visibleRightPanelItems}
          activeSubItem={activeSubItem}
          roomy={active === "Payroll System setup"}
          onSubItemClick={handleSubItemClick}
          onClose={() => {
            setRightPanelItems(null);
            setActiveSubItem(null);
          }}
        />
      )}
    </div>
  );
}
