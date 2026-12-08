import React from "react";
import { Link, useLocation } from "react-router-dom";
import { Clock, UsersRound } from "lucide-react";

export default function ShiftManagementTabs({ rightContent = null }) {
  const { pathname } = useLocation();
  const isEmployeeSchedule = pathname === "/payrollsetup/shift/employee-schedule";

  const tabs = [
    { label: "Shift Types", to: "/payrollsetup/shift", icon: Clock, active: !isEmployeeSchedule },
    { label: "Employee Schedule", to: "/payrollsetup/shift/employee-schedule", icon: UsersRound, active: isEmployeeSchedule },
  ];

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
      <nav aria-label="Shift management sections" className="flex gap-1 overflow-x-auto">
        {tabs.map(({ label, to, icon: Icon, active }) => (
          <Link
            key={to}
            to={to}
            className={`flex min-w-max items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
              active ? "bg-indigo-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        ))}
      </nav>
      {rightContent && (
        <div className="flex flex-wrap items-center justify-end gap-2 shrink-0 px-1">
          {rightContent}
        </div>
      )}
    </div>
  );
}
