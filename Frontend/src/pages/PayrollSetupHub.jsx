import React, { useMemo, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { usePageHeader } from "components/AppPageHeader";
import {
  ArrowRight,
  Banknote,
  Building2,
  CalendarDays,
  CalendarRange,
  Clock3,
  FileMinus2,
  Landmark,
  Layers,
  Percent,
  Search,
  Settings2,
  SlidersHorizontal,
  Tags,
  UserRound,
  UserRoundCog,
  UsersRound,
  WalletCards,
  X,
} from "lucide-react";
import { useAuth } from "context/AuthContext";

const setupItems = [
  {
    category: "Organisation",
    title: "Branch",
    description: "Branches, facilities and locations.",
    path: "/payrollsetup/branch",
    permission: "branch.view",
    icon: Landmark,
    color: "blue",
    tag: "Locations",
  },
  {
    category: "Organisation",
    title: "Department",
    description: "Departments & operational divisions.",
    path: "/payrollsetup/department",
    permission: "department.view",
    icon: Building2,
    color: "indigo",
    tag: "Units",
  },
  {
    category: "Organisation",
    title: "Designation",
    description: "Employee roles & job designations.",
    path: "/payrollsetup/designation",
    permission: "designation.view",
    icon: UserRoundCog,
    color: "violet",
    tag: "Roles",
  },
  {
    category: "Organisation",
    title: "Employee Type",
    description: "Employment & worker classifications.",
    path: "/payrollsetup/employee-type",
    permission: "employee_type.view",
    icon: UsersRound,
    color: "sky",
    tag: "Employment",
  },
  {
    category: "Organisation",
    title: "Employee Custom Fields",
    description: "Custom profile fields & metadata.",
    path: "/custom-fields",
    permission: "custom_fields.view",
    icon: Tags,
    color: "cyan",
    tag: "Data",
  },
  {
    category: "Working Time",
    title: "Shift Management",
    description: "Work shifts, timings & schedules.",
    path: "/payrollsetup/shift",
    permission: "shift.view",
    icon: Clock3,
    color: "blue",
    tag: "Schedules",
  },
  {
    category: "Working Time",
    title: "Holiday Type",
    description: "Public, poya and holiday types.",
    path: "/payrollsetup/holiday-type",
    permission: "holiday_type.view",
    icon: CalendarDays,
    color: "amber",
    tag: "Calendar",
  },
  {
    category: "Working Time",
    title: "Leave Type",
    description: "Leave quotas, policies & accruals.",
    path: "/payrollsetup/leave-type",
    permission: "leave_type.view",
    icon: CalendarRange,
    color: "emerald",
    tag: "Policy",
  },
  {
    category: "Working Time",
    title: "Overtime Settings",
    description: "Normal, weekend & holiday OT rates.",
    path: "/payrollsetup/overtimesettings",
    permission: "overtime_setting.view",
    icon: Clock3,
    color: "orange",
    tag: "Rates",
  },
  {
    category: "Working Time",
    title: "Salary Cycles",
    description: "Monthly & semi-monthly cycles.",
    path: "/payrollsetup/salary-cycles",
    permission: "system_setting.view",
    icon: CalendarRange,
    color: "indigo",
    tag: "Cycles",
  },
  {
    category: "Payroll Rules",
    title: "Deduction Type",
    description: "Statutory & voluntary deductions.",
    path: "/payrollsetup/deduction-option",
    permission: "deduction_option.view",
    icon: FileMinus2,
    color: "rose",
    tag: "Deductions",
  },
  {
    category: "Payroll Rules",
    title: "Loan Type",
    description: "Employee loan categories & limits.",
    path: "/payrollsetup/loan-option",
    permission: "loan_option.view",
    icon: WalletCards,
    color: "violet",
    tag: "Loans",
  },
  {
    category: "Payroll Rules",
    title: "Commission Type",
    description: "Performance & sales commissions.",
    path: "/payrollsetup/commission-type",
    permission: "commission_type.view",
    icon: Banknote,
    color: "teal",
    tag: "Earnings",
  },
  {
    category: "Payroll Rules",
    title: "Incentive Types",
    description: "Productivity & attendance incentives.",
    path: "/payrollsetup/incentive-types",
    permission: "incentive_types.view",
    icon: Percent,
    color: "purple",
    tag: "Bonuses",
  },
  {
    category: "Payroll Rules",
    title: "Advance Type",
    description: "Salary advance limits & recovery.",
    path: "/payrollsetup/advance-option",
    permission: "advance_option.view",
    icon: Banknote,
    color: "amber",
    tag: "Advances",
  },
  {
    category: "Payroll Rules",
    title: "Payment Method",
    description: "Bank transfer, cash and cheques.",
    path: "/payrollsetup/payment-method",
    permission: "payment_method.view",
    icon: Settings2,
    color: "blue",
    tag: "Banking",
  },
  {
    category: "Payroll Rules",
    title: "Late Deduction",
    description: "Late arrival penalties & tiers.",
    path: "/payrollsetup/latededuction",
    permission: "late_deduction.view",
    icon: FileMinus2,
    color: "rose",
    tag: "Attendance",
  },
  {
    category: "Payroll Rules",
    title: "Early Out Deduction",
    description: "Early departure penalties & rates.",
    path: "/payrollsetup/earlyoutdeduction",
    permission: "early_out_deduction.view",
    icon: FileMinus2,
    color: "rose",
    tag: "Attendance",
  },
  {
    category: "Payroll Rules",
    title: "Early In Allowance",
    description: "Early shift arrival allowances.",
    path: "/payrollsetup/earlyinallowance",
    permission: "early_in_allowance.view",
    icon: UserRound,
    color: "emerald",
    tag: "Rewards",
  },
];

const categoryMeta = {
  Organisation: {
    icon: Building2,
    label: "Organisation",
    subtitle: "Structure, branches, departments and classifications",
    badge: "bg-blue-50 text-blue-700 border-blue-200/80",
    gradient: "from-blue-600 to-indigo-600",
  },
  "Working Time": {
    icon: Clock3,
    label: "Working Time",
    subtitle: "Shifts, weekend policies, holidays and cycles",
    badge: "bg-amber-50 text-amber-700 border-amber-200/80",
    gradient: "from-amber-500 to-orange-500",
  },
  "Payroll Rules": {
    icon: SlidersHorizontal,
    label: "Payroll Rules",
    subtitle: "Allowances, deductions, loans, incentives and rates",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    gradient: "from-emerald-600 to-teal-600",
  },
};

const palette = {
  blue: {
    icon: "bg-blue-50 text-blue-600 border-blue-200/80 group-hover:bg-blue-600 group-hover:text-white group-hover:border-blue-600",
    tag: "bg-blue-50 text-blue-700 border-blue-100",
  },
  indigo: {
    icon: "bg-indigo-50 text-indigo-600 border-indigo-200/80 group-hover:bg-indigo-600 group-hover:text-white group-hover:border-indigo-600",
    tag: "bg-indigo-50 text-indigo-700 border-indigo-100",
  },
  violet: {
    icon: "bg-violet-50 text-violet-600 border-violet-200/80 group-hover:bg-violet-600 group-hover:text-white group-hover:border-violet-600",
    tag: "bg-violet-50 text-violet-700 border-violet-100",
  },
  sky: {
    icon: "bg-sky-50 text-sky-600 border-sky-200/80 group-hover:bg-sky-600 group-hover:text-white group-hover:border-sky-600",
    tag: "bg-sky-50 text-sky-700 border-sky-100",
  },
  cyan: {
    icon: "bg-cyan-50 text-cyan-600 border-cyan-200/80 group-hover:bg-cyan-600 group-hover:text-white group-hover:border-cyan-600",
    tag: "bg-cyan-50 text-cyan-700 border-cyan-100",
  },
  amber: {
    icon: "bg-amber-50 text-amber-600 border-amber-200/80 group-hover:bg-amber-600 group-hover:text-white group-hover:border-amber-600",
    tag: "bg-amber-50 text-amber-700 border-amber-100",
  },
  emerald: {
    icon: "bg-emerald-50 text-emerald-600 border-emerald-200/80 group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-600",
    tag: "bg-emerald-50 text-emerald-700 border-emerald-100",
  },
  orange: {
    icon: "bg-orange-50 text-orange-600 border-orange-200/80 group-hover:bg-orange-600 group-hover:text-white group-hover:border-orange-600",
    tag: "bg-orange-50 text-orange-700 border-orange-100",
  },
  rose: {
    icon: "bg-rose-50 text-rose-600 border-rose-200/80 group-hover:bg-rose-600 group-hover:text-white group-hover:border-rose-600",
    tag: "bg-rose-50 text-rose-700 border-rose-100",
  },
  teal: {
    icon: "bg-teal-50 text-teal-600 border-teal-200/80 group-hover:bg-teal-600 group-hover:text-white group-hover:border-teal-600",
    tag: "bg-teal-50 text-teal-700 border-teal-100",
  },
  purple: {
    icon: "bg-purple-50 text-purple-600 border-purple-200/80 group-hover:bg-purple-600 group-hover:text-white group-hover:border-purple-600",
    tag: "bg-purple-50 text-purple-700 border-purple-100",
  },
};

export default function PayrollSetupHub() {
  const navigate = useNavigate();
  const { hasPermission, loading } = useAuth();
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All Setup");

  const visibleItems = useMemo(
    () => setupItems.filter((item) => hasPermission(item.permission)),
    [hasPermission]
  );

  const categories = [
    { name: "All Setup", icon: Layers },
    { name: "Organisation", icon: Building2 },
    { name: "Working Time", icon: Clock3 },
    { name: "Payroll Rules", icon: SlidersHorizontal },
  ];

  const term = search.trim().toLowerCase();
  const filteredItems = visibleItems.filter(
    (item) =>
      (activeCategory === "All Setup" || item.category === activeCategory) &&
      (!term ||
        `${item.title} ${item.description} ${item.tag || ""}`
          .toLowerCase()
          .includes(term))
  );

  const groups = ["Organisation", "Working Time", "Payroll Rules"]
    .map((category) => ({
      category,
      items: filteredItems.filter((item) => item.category === category),
    }))
    .filter((group) => group.items.length);

  usePageHeader(
    {
      badge: (
        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 border border-blue-200/60">
          {visibleItems.length} options
        </span>
      ),
      actions: (
        <div className="relative w-full sm:w-[280px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search setup options..."
            className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/70 pl-9 pr-8 text-xs font-medium text-slate-800 placeholder-slate-400 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
    [search, visibleItems.length]
  );

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-[1520px] space-y-5">
        <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm">
          {/* Filter Navigation Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {categories.map(({ name, icon: TabIcon }) => {
                const count =
                  name === "All Setup"
                    ? visibleItems.length
                    : visibleItems.filter((item) => item.category === name).length;
                const isActive = activeCategory === name;

                return (
                  <button
                    key={name}
                    onClick={() => setActiveCategory(name)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      isActive
                        ? "bg-slate-900 text-white shadow-xs"
                        : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
                    }`}
                  >
                    <TabIcon className={`h-3.5 w-3.5 ${isActive ? "text-blue-300" : "text-slate-400"}`} />
                    <span>{name}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                        isActive ? "bg-white/20 text-white" : "bg-white text-slate-600"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="text-[11px] font-medium text-slate-400">
              Showing <span className="font-semibold text-slate-700">{filteredItems.length}</span> of {visibleItems.length}
            </div>
          </div>
        </div>

        {/* ================= CONTENT SECTIONS ================= */}
        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-12 text-center text-xs text-slate-500">
            Loading payroll configurations…
          </div>
        ) : groups.length ? (
          <div className="space-y-6">
            {groups.map(({ category, items }) => {
              const meta = categoryMeta[category] || {};
              const CategoryIcon = meta.icon || Layers;

              return (
                <section key={category} className="space-y-2.5">
                  {/* Category Header */}
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className={`flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-tr ${meta.gradient} text-white shadow-xs`}>
                        <CategoryIcon className="h-3.5 w-3.5" />
                      </span>
                      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        {category}
                      </h2>
                      <span className="text-[11px] text-slate-400">• {meta.subtitle}</span>
                    </div>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-500 shadow-xs ring-1 ring-slate-200/80">
                      {items.length} {items.length === 1 ? "option" : "options"}
                    </span>
                  </div>

                  {/* Compact 4-column Grid */}
                  <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                    {items.map((item) => {
                      const Icon = item.icon;
                      const style = palette[item.color] || palette.blue;

                      return (
                        <Link
                          key={item.path}
                          to={item.path}
                          className="group relative flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 text-left shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md hover:shadow-blue-500/10 cursor-pointer"
                        >
                          {/* Compact Icon */}
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${style.icon}`}
                          >
                            <Icon className="h-4 w-4 transition-transform group-hover:scale-110" />
                          </span>

                          {/* Content */}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <h3 className="truncate text-xs sm:text-sm font-bold text-slate-800 transition-colors group-hover:text-blue-600">
                                {item.title}
                              </h3>
                              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600" />
                            </div>
                            <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                              {item.description}
                            </p>
                            <div className="mt-1.5 flex items-center gap-1.5">
                              <span className={`inline-block rounded px-1.5 py-0.2 text-[9px] font-bold uppercase tracking-wider border ${style.tag}`}>
                                {item.tag}
                              </span>
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          /* ================= EMPTY STATE ================= */
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <Search className="h-6 w-6 text-slate-400" />
            <h3 className="mt-2 text-sm font-bold text-slate-700">No matching setup options</h3>
            <p className="text-xs text-slate-500">
              No results for "{search}".
            </p>
            <button
              onClick={() => {
                setSearch("");
                setActiveCategory("All Setup");
              }}
              className="mt-3 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-600"
            >
              Reset Filters
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
