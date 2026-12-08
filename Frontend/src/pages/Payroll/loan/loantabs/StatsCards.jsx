import { Users, Hourglass, CheckCircle, TrendingUp } from "lucide-react";

export default function StatsCards({ pendingCount, totalLoans, totalAmount, activeLoans }) {
  const stats = [
    {
      label: "Total Loans",
      value: totalLoans || 0,
      change: "All loans counted",
      icon: Users,
      accent: "border-l-blue-600",
      iconBg: "bg-blue-50 text-blue-600",
      pill: "bg-blue-50 text-blue-700",
    },
    {
      label: "Pending Approval",
      value: pendingCount || 0,
      change: "Awaiting approval",
      icon: Hourglass,
      accent: "border-l-amber-500",
      iconBg: "bg-amber-50 text-amber-600",
      pill: "bg-amber-50 text-amber-700",
    },
    {
      label: "Approved Loans",
      value: activeLoans || 0,
      change: "Active & approved",
      icon: CheckCircle,
      accent: "border-l-emerald-500",
      iconBg: "bg-emerald-50 text-emerald-600",
      pill: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Total Amount Outstanding",
      value: `Rs. ${(Number(totalAmount) || 0).toLocaleString()}`,
      change: "Balance due",
      icon: TrendingUp,
      accent: "border-l-violet-600",
      iconBg: "bg-violet-50 text-violet-600",
      pill: "bg-violet-50 text-violet-700",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {stats.map((stat) => (
        <div
          key={stat.label}
          className={`group rounded-xl border border-slate-200/80 border-l-[3px] ${stat.accent} bg-white px-4 py-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-all duration-200 hover:shadow-md hover:border-slate-300/80`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-800 truncate">
                {stat.label}
              </p>
              <h3 className="mt-1.5 text-xl font-extrabold tracking-tight text-slate-950 tabular-nums truncate">
                {stat.value}
              </h3>
            </div>
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${stat.iconBg}`}
            >
              <stat.icon className="h-4 w-4" />
            </div>
          </div>

          <div className="mt-2.5 flex items-center">
            <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${stat.pill}`}>
              {stat.change}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
