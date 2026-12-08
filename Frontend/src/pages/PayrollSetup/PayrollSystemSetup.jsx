import React, { useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "context/AuthContext";
import {
  Building2,
  Building,
  Award,
  Users,
  Sliders,
  Clock,
  CalendarCheck,
  CalendarDays,
  Gift,
  TrendingUp,
  CreditCard,
  FileMinus,
  Landmark,
  Banknote,
  Hourglass,
  AlarmClockOff,
  LogOut,
  Sparkles,
  Search,
  ArrowRight,
  ShieldCheck,
  Lock,
  Layers,
  Sparkle,
  Settings2,
  CheckCircle2,
  Compass,
} from "lucide-react";

// Full catalog of all Payroll System Setup modules grouped by Category
export const SETUP_CATEGORIES = [
  {
    id: "organization",
    name: "Organization & Structure",
    shortName: "Organization",
    description: "Manage core business entities, job hierarchies, work sites, and employee profiling attributes.",
    accent: "blue",
    badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
    headerGradient: "from-blue-600 to-indigo-600",
    iconBg: "bg-blue-100 text-blue-600 group-hover:bg-blue-600 group-hover:text-white",
    items: [
      {
        id: "branch",
        title: "Branch Management",
        description: "Configure company branches, office locations, regional work facilities, and site addresses.",
        href: "/payrollsetup/branch",
        permission: "branch.view",
        icon: Building2,
        tags: ["Offices", "Locations", "Sites", "Addresses"],
      },
      {
        id: "department",
        title: "Department Setup",
        description: "Organize functional departments, divisions, reporting units, and corporate cost centers.",
        href: "/payrollsetup/department",
        permission: "department.view",
        icon: Building,
        tags: ["Divisions", "Teams", "Units", "Cost Centers"],
      },
      {
        id: "designation",
        title: "Designations & Roles",
        description: "Maintain official job titles, corporate ranks, seniority ladders, and role positions.",
        href: "/payrollsetup/designation",
        permission: "designation.view",
        icon: Award,
        tags: ["Job Titles", "Ranks", "Positions", "Seniority"],
      },
      {
        id: "employee-type",
        title: "Employee Types",
        description: "Set up employment classifications including permanent, probation, contract, trainee, and intern.",
        href: "/payrollsetup/employee-type",
        permission: "employee_type.view",
        icon: Users,
        tags: ["Permanent", "Contract", "Probation", "Intern"],
      },
      {
        id: "custom-fields",
        title: "Custom Profile Fields",
        description: "Add dynamic form attributes, custom metadata, and specialized fields to employee records.",
        href: "/custom-fields",
        permission: "custom_fields.view",
        icon: Sliders,
        tags: ["Metadata", "Dynamic Fields", "Attributes", "Profile"],
      },
    ],
  },
  {
    id: "attendance-shifts",
    name: "Attendance & Shifts",
    shortName: "Attendance & Shifts",
    description: "Define shift timings, scheduling windows, holiday calendars, and leave entitlement types.",
    accent: "emerald",
    badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
    headerGradient: "from-emerald-600 to-teal-600",
    iconBg: "bg-emerald-100 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white",
    items: [
      {
        id: "shift",
        title: "Shift Management",
        description: "Configure working shifts, start/end hours, check-in buffer windows, and rotational parameters.",
        href: "/payrollsetup/shift",
        permission: "shift.view",
        icon: Clock,
        tags: ["Work Hours", "Rosters", "Windows", "Buffers"],
      },
      {
        id: "leave-type",
        title: "Leave Types & Quotas",
        description: "Set up annual, casual, medical, maternity, and unpaid leave policies and annual entitlement caps.",
        href: "/payrollsetup/leave-type",
        permission: "leave_type.view",
        icon: CalendarCheck,
        tags: ["Annual", "Medical", "Casual", "Entitlements"],
      },
      {
        id: "holiday-type",
        title: "Holiday Calendars",
        description: "Manage statutory holidays, public holidays, mercantile days, and special company off days.",
        href: "/payrollsetup/holiday-type",
        permission: "holiday_type.view",
        icon: CalendarDays,
        tags: ["Statutory", "Mercantile", "Public", "Off Days"],
      },
    ],
  },
  {
    id: "salary-allowances",
    name: "Salary & Allowances",
    shortName: "Salary & Allowances",
    description: "Manage earnings structures, allowance rules, performance incentives, and payment methods.",
    accent: "violet",
    badgeColor: "bg-violet-50 text-violet-700 border-violet-200",
    headerGradient: "from-violet-600 to-purple-600",
    iconBg: "bg-violet-100 text-violet-600 group-hover:bg-violet-600 group-hover:text-white",
    items: [
      {
        id: "incentive-types",
        title: "Incentive Schemes",
        description: "Define performance incentives, bonus multipliers, project rewards, and monthly criteria.",
        href: "/payrollsetup/incentive-types",
        permission: "incentive_types.view",
        icon: Gift,
        tags: ["Bonuses", "Performance", "KPIs", "Rewards"],
      },
      {
        id: "commission-type",
        title: "Commission Formulas",
        description: "Configure sales commission tiers, target percentages, milestone thresholds, and payout criteria.",
        href: "/payrollsetup/commission-type",
        permission: "commission_type.view",
        icon: TrendingUp,
        tags: ["Sales Tiers", "Percentages", "Milestones", "Payouts"],
      },
      {
        id: "payment-method",
        title: "Payment Methods",
        description: "Configure payroll disbursement channels including direct bank transfer, cash, and company cheque.",
        href: "/payrollsetup/payment-method",
        permission: "payment_method.view",
        icon: CreditCard,
        tags: ["Bank Transfer", "Cheque", "Cash", "Disbursement"],
      },
    ],
  },
  {
    id: "deductions-loans",
    name: "Deductions & Financials",
    shortName: "Deductions & Loans",
    description: "Configure voluntary and statutory deductions, staff loan schemes, and salary advance rules.",
    accent: "amber",
    badgeColor: "bg-amber-50 text-amber-700 border-amber-200",
    headerGradient: "from-amber-600 to-orange-600",
    iconBg: "bg-amber-100 text-amber-600 group-hover:bg-amber-600 group-hover:text-white",
    items: [
      {
        id: "deduction-option",
        title: "Deduction Options",
        description: "Manage standard deductions, union dues, welfare funds, and payroll salary reductions.",
        href: "/payrollsetup/deduction-option",
        permission: "deduction_option.view",
        icon: FileMinus,
        tags: ["Welfare", "Union Dues", "Voluntary", "Reductions"],
      },
      {
        id: "loan-option",
        title: "Loan Types & Plans",
        description: "Define staff loan schemes, interest calculation models, installment limits, and maximum ceilings.",
        href: "/payrollsetup/loan-option",
        permission: "loan_option.view",
        icon: Landmark,
        tags: ["Staff Loans", "Interest", "Installments", "Ceilings"],
      },
      {
        id: "advance-option",
        title: "Salary Advance Rules",
        description: "Configure mid-month salary advance eligibility caps, approval rules, and recovery schedules.",
        href: "/payrollsetup/advance-option",
        permission: "advance_option.view",
        icon: Banknote,
        tags: ["Mid-Month", "Emergency", "Thresholds", "Recovery"],
      },
    ],
  },
  {
    id: "time-policies",
    name: "Time Policies & Penalties",
    shortName: "Time & Penalties",
    description: "Set up overtime rate multipliers, late arrival penalties, early exit cuts, and early in bonuses.",
    accent: "rose",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200",
    headerGradient: "from-rose-600 to-pink-600",
    iconBg: "bg-rose-100 text-rose-600 group-hover:bg-rose-600 group-hover:text-white",
    items: [
      {
        id: "overtime-settings",
        title: "OverTime Settings",
        description: "Define 1.5x, 2.0x, 3.0x hourly OT multipliers, qualifying thresholds, and statutory caps.",
        href: "/payrollsetup/overtimesettings",
        permission: "overtime_setting.view",
        icon: Hourglass,
        tags: ["Multipliers", "Normal OT", "Double OT", "Caps"],
      },
      {
        id: "late-deduction",
        title: "Late Arrival Deductions",
        description: "Set arrival grace minutes, tiered penalty slabs, and salary deduction equations for tardiness.",
        href: "/payrollsetup/latededuction",
        permission: "late_deduction.view",
        icon: AlarmClockOff,
        tags: ["Grace Minutes", "Slabs", "Tardiness", "Salary Cuts"],
      },
      {
        id: "early-out-deduction",
        title: "Early Out Deductions",
        description: "Enforce early departure deduction rules, threshold limits, and half-day wage penalty triggers.",
        href: "/payrollsetup/earlyoutdeduction",
        permission: "early_out_deduction.view",
        icon: LogOut,
        tags: ["Early Exit", "Half-Day Trigger", "Hourly Cuts", "Penalties"],
      },
      {
        id: "early-in-allowance",
        title: "Early In Allowance",
        description: "Reward employees arriving before scheduled shifts with early-in attendance bonus incentives.",
        href: "/payrollsetup/earlyinallowance",
        permission: "early_in_allowance.view",
        icon: Sparkles,
        tags: ["Punctuality", "Early Arrival", "Bonus", "Incentives"],
      },
    ],
  },
];

export default function PayrollSystemSetup() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");

  // Flattened list of all items with category metadata
  const allItems = useMemo(() => {
    return SETUP_CATEGORIES.flatMap((cat) =>
      cat.items.map((item) => ({
        ...item,
        categoryId: cat.id,
        categoryName: cat.name,
        categoryAccent: cat.accent,
      }))
    );
  }, []);

  // Filter items based on active search and active category tab
  const filteredCategories = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return SETUP_CATEGORIES.map((cat) => {
      // Category tab filter
      if (selectedCategory !== "all" && cat.id !== selectedCategory) {
        return null;
      }

      // Filter items in this category
      const matchedItems = cat.items.filter((item) => {
        if (!query) return true;
        const inTitle = item.title.toLowerCase().includes(query);
        const inDesc = item.description.toLowerCase().includes(query);
        const inTags = item.tags.some((t) => t.toLowerCase().includes(query));
        const inCat = cat.name.toLowerCase().includes(query);
        return inTitle || inDesc || inTags || inCat;
      });

      if (matchedItems.length === 0) return null;

      return {
        ...cat,
        items: matchedItems,
      };
    }).filter(Boolean);
  }, [searchQuery, selectedCategory]);

  const totalVisibleItems = useMemo(() => {
    return filteredCategories.reduce((acc, cat) => acc + cat.items.length, 0);
  }, [filteredCategories]);

  const accessibleItemsCount = useMemo(() => {
    return allItems.filter((item) => hasPermission(item.permission)).length;
  }, [allItems, hasPermission]);

  return (
    <div className="min-h-screen bg-slate-50/70 p-3 sm:p-5 lg:p-6 space-y-6 animate-fadeIn">
      {/* ── Compact Header Bar with Blue Gradient ── */}
      <div className="relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-900 text-white p-4 sm:px-6 sm:py-4 rounded-xl border border-slate-800 shadow-md">
        {/* Subtle decorative glow */}
        <div className="absolute -top-12 -right-12 w-48 h-48 bg-blue-500/15 rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-white/10 text-blue-300 flex items-center justify-center shrink-0 border border-white/15 backdrop-blur-sm">
            <Settings2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                Payroll System Setup
              </h1>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30">
                {allItems.length} Modules
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Manage organization, shift calendars, salary rules, and time policies.
            </p>
          </div>
        </div>

        {/* Compact Search Bar with Glassmorphic styling */}
        <div className="relative z-10 w-full sm:w-80 shrink-0">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search setup modules..."
            className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm rounded-lg bg-white/10 border border-white/20 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white/15 transition shadow-inner"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-300 hover:text-white px-1"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {/* ── Category Filter Pills ── */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setSelectedCategory("all")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 ${
            selectedCategory === "all"
              ? "bg-slate-900 text-white shadow-md shadow-slate-900/20"
              : "bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-slate-200"
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>All Modules</span>
          <span
            className={`text-xs px-1.5 py-0.5 rounded-full ${
              selectedCategory === "all"
                ? "bg-white/20 text-white"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {allItems.length}
          </span>
        </button>

        {SETUP_CATEGORIES.map((cat) => {
          const isActive = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 ${
                isActive
                  ? "bg-blue-600 text-white shadow-md shadow-blue-600/20"
                  : "bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-slate-200"
              }`}
            >
              <span>{cat.shortName}</span>
              <span
                className={`text-xs px-1.5 py-0.5 rounded-full ${
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {cat.items.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* ── Results Summary when Filtering ── */}
      {searchQuery && (
        <div className="flex items-center justify-between text-xs sm:text-sm text-slate-600 px-1">
          <p>
            Found <span className="font-bold text-slate-900">{totalVisibleItems}</span> matching modules for &ldquo;{searchQuery}&rdquo;
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="text-blue-600 hover:underline font-medium"
          >
            Reset filter
          </button>
        </div>
      )}

      {/* ── No Results State ── */}
      {filteredCategories.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-md mx-auto shadow-sm space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
            <Search className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-slate-800">No matching setup modules found</h3>
          <p className="text-sm text-slate-500">
            We couldn&apos;t find any modules matching &ldquo;{searchQuery}&rdquo;. Try another search term or reset the filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setSelectedCategory("all");
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition"
          >
            Clear Search & View All
          </button>
        </div>
      )}

      {/* ── Categorized Cards Grid ── */}
      <div className="space-y-10">
        {filteredCategories.map((category) => (
          <section key={category.id} className="space-y-4">
            {/* Category Section Header */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-3 h-8 rounded-full bg-gradient-to-b ${category.headerGradient}`}
                />
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
                    {category.name}
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                      {category.items.length} {category.items.length === 1 ? "module" : "modules"}
                    </span>
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    {category.description}
                  </p>
                </div>
              </div>
            </div>

            {/* Category Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {category.items.map((item) => {
                const IconComponent = item.icon;
                const canAccessItem = hasPermission(item.permission);

                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      if (canAccessItem) {
                        navigate(item.href);
                      }
                    }}
                    role="button"
                    tabIndex={canAccessItem ? 0 : -1}
                    onKeyDown={(e) => {
                      if (canAccessItem && (e.key === "Enter" || e.key === " ")) {
                        navigate(item.href);
                      }
                    }}
                    className={`group relative flex flex-col justify-between bg-white rounded-2xl border p-5 transition-all duration-200 select-none ${
                      canAccessItem
                        ? "cursor-pointer border-slate-200/90 shadow-sm hover:shadow-xl hover:-translate-y-1 hover:border-blue-400"
                        : "cursor-not-allowed border-slate-200 bg-slate-50/70 opacity-70"
                    }`}
                  >
                    <div>
                      {/* Card Header: Icon + Status */}
                      <div className="flex items-start justify-between gap-3 mb-4">
                        <div
                          className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all duration-300 shadow-sm ${
                            canAccessItem
                              ? category.iconBg
                              : "bg-slate-200 text-slate-400"
                          }`}
                        >
                          <IconComponent className="w-6 h-6" />
                        </div>

                        {canAccessItem ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Active</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                            <Lock className="w-3 h-3 text-amber-600" />
                            <span>Restricted</span>
                          </span>
                        )}
                      </div>

                      {/* Card Title & Description */}
                      <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-600 transition-colors duration-200">
                        {item.title}
                      </h3>

                      <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed line-clamp-3">
                        {item.description}
                      </p>

                      {/* Feature Tags */}
                      <div className="flex flex-wrap gap-1.5 mt-4">
                        {item.tags.map((tag, tIdx) => (
                          <span
                            key={tIdx}
                            className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200/70"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Card Footer: Action Link */}
                    <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
                      {canAccessItem ? (
                        <>
                          <span className="text-xs font-semibold text-slate-500 group-hover:text-blue-600 transition-colors">
                            Configure module
                          </span>
                          <div className="w-7 h-7 rounded-lg bg-slate-50 group-hover:bg-blue-600 group-hover:text-white text-slate-400 flex items-center justify-center transition-all duration-200">
                            <ArrowRight className="w-4 h-4 transform group-hover:translate-x-0.5 transition-transform" />
                          </div>
                        </>
                      ) : (
                        <span className="text-xs text-amber-600 font-medium flex items-center gap-1">
                          <Lock className="w-3.5 h-3.5" />
                          <span>Requires permission</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
