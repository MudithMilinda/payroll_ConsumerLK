import React from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { SETUP_CATEGORIES } from "./PayrollSystemSetup";
import { usePageHeader } from "components/AppPageHeader";

export default function SetupPageHeader({ title, description, categoryId }) {
  const location = useLocation();

  // Find the category for this page
  const category = SETUP_CATEGORIES.find((c) =>
    categoryId ? c.id === categoryId : c.items.some((i) => i.href === location.pathname)
  );

  usePageHeader(
    {
      title,
      description: description || "Configure and manage payroll system setup options.",
      parent: category ? `Setup / ${category.shortName}` : "Payroll System Setup",
      parentHref: "/payrollsetup",
      badge: category ? (
        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${category.badgeColor}`}>
          {category.shortName}
        </span>
      ) : null,
      actions: (
        <Link
          to="/payrollsetup"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 hover:text-slate-900 border border-slate-200 transition-all active:scale-95"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>All Setup Modules</span>
        </Link>
      ),
    },
    [title, description, category?.id]
  );

  return null;
}
