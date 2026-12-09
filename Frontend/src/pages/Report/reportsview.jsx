import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";
import { usePageHeader } from "components/AppPageHeader";
import {
  Search,
  ChevronRight,
  Users,
  DollarSign,
  Calendar,
  BarChart3,
  Clock,
  Building,
  FileSpreadsheet,
  LayoutGrid,
  Fingerprint,
  X,
  Star,
} from "lucide-react";

import usePermissions from "hooks/usePermissions";

const CATEGORY_ACCENT = {
  payroll: {
    border: "border-l-blue-600",
    icon: "bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white",
    pill: "bg-blue-50 text-blue-700",
  },
  employee: {
    border: "border-l-emerald-500",
    icon: "bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white",
    pill: "bg-emerald-50 text-emerald-700",
  },
  attendance: {
    border: "border-l-amber-500",
    icon: "bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white",
    pill: "bg-amber-50 text-amber-700",
  },
  loan: {
    border: "border-l-violet-600",
    icon: "bg-violet-50 text-violet-600 group-hover:bg-violet-600 group-hover:text-white",
    pill: "bg-violet-50 text-violet-700",
  },
};

const Reports = () => {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const { permissions } = usePermissions();

  const userRole = localStorage.getItem("userRole");
  const favStorageKey = `favorite_reports_${localStorage.getItem("userId") || localStorage.getItem("userEmail") || "default"}`;
  const [favoriteIds, setFavoriteIds] = useState(() => {
    try {
      const saved = localStorage.getItem(favStorageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(favStorageKey, JSON.stringify(favoriteIds));
    } catch {
      // ignore storage errors
    }
  }, [favStorageKey, favoriteIds]);

  useEffect(() => {
    let mounted = true;
    const loadFavorites = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const res = await axios.get("/report-favorites", {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (mounted && Array.isArray(res.data?.favoriteIds)) {
          setFavoriteIds(res.data.favoriteIds);
        }
      } catch (err) {
        console.error("Failed to load favorite reports:", err);
      }
    };
    loadFavorites();
    return () => {
      mounted = false;
    };
  }, []);

  const toggleFavorite = async (e, reportId) => {
    e.stopPropagation();
    const prevFavorites = favoriteIds;
    setFavoriteIds((prev) =>
      prev.includes(reportId) ? prev.filter((id) => id !== reportId) : [...prev, reportId]
    );
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.post(
        "/report-favorites/toggle",
        { reportId },
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      if (Array.isArray(res.data?.favoriteIds)) {
        setFavoriteIds(res.data.favoriteIds);
      }
    } catch (err) {
      console.error("Failed to save favorite report:", err);
      setFavoriteIds(prevFavorites);
    }
  };

  const hasPerm = (key) => userRole === "superadmin" || permissions.includes(`${key}.manage`) || permissions.includes(`${key}.view`);

  const reports = [
    { id: 1, title: "Monthly Salary Summary", description: "Complete salary breakdown for all employees", category: "payroll", icon: <DollarSign />, link: "/Report/salarysheet", permKey: "reports_basicsalary" },
    { id: 2, title: "EPF & ETF Report", description: "Employee Provident and Trust Fund contributions summary", category: "payroll", icon: <FileSpreadsheet />, link: "/Report/epfreport", permKeys: ["reports_epf", "reports_etf"] },
    { id: 26, title: "C Report", description: "Compare earnings and EPF contributions from a selected month to the current month", category: "payroll", icon: <FileSpreadsheet />, link: "/Report/c-report", permKey: "reports_epf" },
    { id: 4, title: "Overtime Report", description: "Employee overtime hours and payments", category: "payroll", icon: <Clock />, link: "/Report/overtimeReport", permKey: "reports_overtime" },
    { id: 12, title: "Allowance Report", description: "Monthly employee allowance allocation breakdown", category: "payroll", icon: <DollarSign />, link: "/Report/allowanceReport", permKey: "reports_allowance" },
    { id: 13, title: "Deduction Report", description: "Monthly employee deduction details summary", category: "payroll", icon: <FileSpreadsheet />, link: "/Report/deductionReport", permKey: "reports_deduction" },
    { id: 14, title: "Commission Report", description: "Employee commission payments breakdown", category: "payroll", icon: <BarChart3 />, link: "/Report/commissionReport", permKey: "reports_commission" },
    { id: 15, title: "Advance Report", description: "Details of salary advance payments and repayments", category: "payroll", icon: <Clock />, link: "/Report/advanceReport", permKey: "reports_advance" },
    { id: 16, title: "Basic Salary Report", description: "Current basic salaries of all employees", category: "payroll", icon: <DollarSign />, link: "/Report/basicSalaryReport", permKey: "reports_basicsalary" },
    { id: 20, title: "Hourly Pay Report", description: "Worked hours, hourly rates, and calculated basic salary", category: "payroll", icon: <Clock />, link: "/Report/hourlyPayReport", permKey: "reports_basicsalary" },
    { id: 5, title: "Employee Master List", description: "Complete employee database with details", category: "employee", icon: <Users />, link: "/Report/employeesreport", permKey: "reports_employee" },
    { id: 17, title: "Employee Promotion Report", description: "Employee promotion history with designation, department, branch and salary changes", category: "employee", icon: <FileSpreadsheet />, link: "/Report/employeePromotionReport", permKey: "reports_employee_promotion" },
    { id: 25, title: "Asset Report", description: "Employee assigned assets, return/replace history, and master inventory stock", category: "employee", icon: <FileSpreadsheet />, link: "/Report/assetReport", permKeys: ["inventory", "inventory_assignments", "reports_employee"] },
    { id: 6, title: "Loan Report", description: "Loan borrowed amount with repayment schedule", category: "loan", icon: <Building />, link: "/Report/loanReport", permKey: "reports_loan" },
    { id: 7, title: "Employee Loan Installments Summary", description: "Loan repayment schedule and interest", category: "loan", icon: <DollarSign />, link: "/Report/loanInstallmentsReport", permKey: "reports_loan_installments" },
    { id: 19, title: "Monthly Loan Installment Payments", description: "Loan installments paid by employees in a selected month", category: "loan", icon: <FileSpreadsheet />, link: "/Report/monthlyLoanInstallmentReport", permKey: "reports_loan_installments" },
    { id: 9, title: "Leave Report", description: "Employee leave applications and balances", category: "attendance", icon: <Calendar />, link: "/Report/leaveReport", permKey: "reports_leave" },
    { id: 10, title: "Attendance Report", description: "Daily & Monthly attendance by Salary Type, Shift, etc.", category: "attendance", icon: <Calendar />, link: "/Report/attendanceReport", permKey: "reports_attendance" },
    { id: 11, title: "Employee Shift Schedules", description: "All assigned shift schedules for employees", category: "attendance", icon: <Calendar />, link: "/Report/employeeSchedulesReport", permKey: "reports_employee_schedule" },
    { id: 18, title: "Fingerprint Machine Logs", description: "Raw check-in and check-out logs from fingerprint machines", category: "attendance", icon: <Fingerprint />, link: "/Report/fingerprintReport", permKey: "reports_fingerprint" },
    { id: 21, title: "Early Out Report", description: "Employee early departures by date range, branch, and department", category: "attendance", icon: <Clock />, link: "/Report/earlyOutReport", permKeys: ["early_out", "reports_attendance"] },
    { id: 22, title: "Early In Report", description: "Employee early arrivals by date range, branch, and department", category: "attendance", icon: <Clock />, link: "/Report/earlyInReport", permKeys: ["early_in", "reports_attendance"] },
    { id: 23, title: "Late Arrival Report", description: "Employee late arrivals and deductions by date range, branch, and department", category: "attendance", icon: <Clock />, link: "/Report/lateReport", permKeys: ["late", "reports_attendance"] },
    { id: 24, title: "Absent Report", description: "Employee absent days and deductions by date range, branch, and department", category: "attendance", icon: <Calendar />, link: "/Report/absentReport", permKeys: ["absent", "reports_attendance"] },
  ].filter(r => r.permKeys ? r.permKeys.some(key => hasPerm(key)) : hasPerm(r.permKey));

  const categories = [
    { id: "all", name: "All Reports", icon: <LayoutGrid className="w-3.5 h-3.5" /> },
    { id: "favorites", name: "Favorites", icon: <Star className="w-3.5 h-3.5" /> },
    { id: "payroll", name: "Payroll", icon: <DollarSign className="w-3.5 h-3.5" /> },
    { id: "employee", name: "Employee", icon: <Users className="w-3.5 h-3.5" /> },
    { id: "attendance", name: "Attendance", icon: <Calendar className="w-3.5 h-3.5" /> },
    { id: "loan", name: "Loans", icon: <Building className="w-3.5 h-3.5" /> },
  ];

  const matchesSearch = (r) =>
    r.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.description.toLowerCase().includes(searchTerm.toLowerCase());

  const favoriteReports = reports.filter((r) => favoriteIds.includes(r.id) && matchesSearch(r));

  const filteredReports = reports.filter((r) => {
    const matchCat =
      selectedCategory === "all" ||
      (selectedCategory === "favorites" ? favoriteIds.includes(r.id) : r.category === selectedCategory);
    return matchCat && matchesSearch(r);
  });

  usePageHeader(
    {
      badge: (
        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 border border-blue-200/60">
          {reports.length} reports
        </span>
      ),
      actions: (
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-500" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by report name..."
            className="h-9 w-full rounded-lg pl-9 pr-8 text-xs font-medium outline-none transition"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
    [searchTerm, reports.length]
  );

  return (
    <div className="space-y-5">
      {/* Category Filter Tabs */}
      <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => {
            const count =
              cat.id === "all"
                ? reports.length
                : cat.id === "favorites"
                  ? reports.filter((r) => favoriteIds.includes(r.id)).length
                  : reports.filter((r) => r.category === cat.id).length;
            const isActive = selectedCategory === cat.id;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  isActive
                    ? "bg-blue-600 text-white shadow-sm shadow-blue-600/20"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {cat.icon}
                <span>{cat.name}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    isActive ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Pinned Favorite Reports at the Top */}
      {selectedCategory === "all" && favoriteReports.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 px-1">
            <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Favorite Reports ({favoriteReports.length})
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {favoriteReports.map((report) => {
              const accent = CATEGORY_ACCENT[report.category] || CATEGORY_ACCENT.payroll;
              return (
                <div
                  key={`fav-${report.id}`}
                  onClick={() => report.link && navigate(report.link)}
                  className={`group rounded-xl border border-amber-200/90 border-l-[3px] ${accent.border} bg-amber-50/20 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-md hover:border-amber-300 transition-all cursor-pointer flex items-start gap-3.5`}
                >
                  <div className={`h-10 w-10 rounded-lg flex items-center justify-center shrink-0 transition-colors ${accent.icon}`}>
                    {React.cloneElement(report.icon, { size: 20, strokeWidth: 2 })}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 group-hover:text-blue-600 transition-colors leading-snug">
                        {report.title}
                      </h3>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => toggleFavorite(e, report.id)}
                          title="Remove from favorites"
                          aria-label={`Remove ${report.title} from favorites`}
                          className="p-1 rounded-md hover:bg-amber-100/80 transition-colors"
                        >
                          <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                        </button>
                        <ChevronRight
                          className="text-slate-300 group-hover:text-blue-600 transform group-hover:translate-x-0.5 transition-all"
                          size={16}
                        />
                      </div>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {report.description}
                    </p>
                    <div className="mt-2.5">
                      <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${accent.pill}`}>
                        {report.category}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Reports Grid */}
      {selectedCategory === "all" && favoriteReports.length > 0 && filteredReports.length > 0 && (
        <div className="flex items-center gap-2 px-1 pt-1">
          <LayoutGrid className="h-4 w-4 text-slate-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            All Reports ({filteredReports.length})
          </h2>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredReports.map((report) => {
          const accent = CATEGORY_ACCENT[report.category] || CATEGORY_ACCENT.payroll;
          const isFav = favoriteIds.includes(report.id);
          return (
            <div
              key={report.id}
              onClick={() => report.link && navigate(report.link)}
              className={`group rounded-xl border border-slate-200/80 border-l-[3px] ${accent.border} bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-md hover:border-slate-300/90 transition-all cursor-pointer flex items-start gap-3.5`}
            >
              <div className={`h-10 w-10 rounded-lg flex items-center justify-center shrink-0 transition-colors ${accent.icon}`}>
                {React.cloneElement(report.icon, { size: 20, strokeWidth: 2 })}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 group-hover:text-blue-600 transition-colors leading-snug">
                    {report.title}
                  </h3>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => toggleFavorite(e, report.id)}
                      title={isFav ? "Remove from favorites" : "Add to favorites"}
                      aria-label={isFav ? `Remove ${report.title} from favorites` : `Add ${report.title} to favorites`}
                      className="p-1 rounded-md hover:bg-slate-100 transition-colors"
                    >
                      <Star
                        className={`h-4 w-4 transition-colors ${
                          isFav ? "fill-amber-400 text-amber-500" : "text-slate-300 hover:text-amber-500"
                        }`}
                      />
                    </button>
                    <ChevronRight
                      className="text-slate-300 group-hover:text-blue-600 transform group-hover:translate-x-0.5 transition-all"
                      size={16}
                    />
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-500 line-clamp-2 leading-relaxed">
                  {report.description}
                </p>

                <div className="mt-2.5">
                  <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${accent.pill}`}>
                    {report.category}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Empty State */}
      {filteredReports.length === 0 && (
        <div className="text-center py-16 bg-white border border-dashed border-slate-200 rounded-xl">
          <p className="text-sm font-semibold text-slate-500">No reports found in this category.</p>
        </div>
      )}
    </div>
  );
};

export default Reports;
