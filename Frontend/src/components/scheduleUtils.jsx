import React from "react";
import {
  IconSun,
  IconMoon,
  IconSunrise,
  IconSettings,
} from "@tabler/icons-react";

// ── Color helpers ─────────────────────────────────────────────
export const shiftColors = {
  morning: "bg-amber-100 text-amber-800 border-amber-200",
  night: "bg-indigo-100 text-indigo-800 border-indigo-200",
  early: "bg-orange-100 text-orange-800 border-orange-200",
  default: "bg-slate-100 text-slate-700 border-slate-200",
};

export const statusColors = {
  Active: "bg-emerald-100 text-emerald-700 border-emerald-200",
  Expired: "bg-red-100 text-red-600 border-red-200",
  Upcoming: "bg-blue-100 text-blue-700 border-blue-200",
  Inactive: "bg-slate-100 text-slate-700 border-slate-200",
};

// ── Date utilities ────────────────────────────────────────────
/**
 * Converts any date value (Date object, ISO string, M/D/YY slash string,
 * YYYY-MM-DD string, or Excel serial number) to "YYYY-MM-DD" string.
 * Returns "" if the value cannot be parsed.
 */
export const toDateString = (value) => {
  if (!value && value !== 0) return "";

  // JS Date object (from XLSX cellDates:true)
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    const yyyy = value.getFullYear();
    const mm = String(value.getMonth() + 1).padStart(2, "0");
    const dd = String(value.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  // Excel serial number (numeric) — fallback when cellDates not applied
  if (typeof value === "number") {
    // Excel epoch starts 1 Jan 1900 (with leap-year bug: serial 60 skipped)
    const excelEpoch = new Date(1899, 11, 30); // 30 Dec 1899
    const d = new Date(excelEpoch.getTime() + value * 86400000);
    if (!Number.isNaN(d.getTime())) {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      return `${yyyy}-${mm}-${dd}`;
    }
    return "";
  }

  const text = String(value).trim();
  if (!text) return "";

  // ISO with time component: "2025-06-06T00:00:00"
  if (text.includes("T")) {
    const parsed = new Date(text);
    if (!Number.isNaN(parsed.getTime())) {
      const yyyy = parsed.getFullYear();
      const mm = String(parsed.getMonth() + 1).padStart(2, "0");
      const dd = String(parsed.getDate()).padStart(2, "0");
      return `${yyyy}-${mm}-${dd}`;
    }
    return text.slice(0, 10);
  }

  // Already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);

  // Slash formats: M/D/YY · M/D/YYYY · YYYY/MM/DD · DD/MM/YYYY
  if (text.includes("/")) {
    const parts = text.split("/").map(Number);
    if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
      let [a, b, c] = parts;
      if (a > 31) {
        // YYYY/MM/DD
        return `${a}-${String(b).padStart(2, "0")}-${String(c).padStart(2, "0")}`;
      }
      // M/D/YY or M/D/YYYY
      let year = c;
      if (year < 100) year += year >= 50 ? 1900 : 2000; // 26 → 2026
      return `${year}-${String(a).padStart(2, "0")}-${String(b).padStart(2, "0")}`;
    }
  }

  // Last resort: native Date.parse
  const fallback = new Date(text);
  if (!Number.isNaN(fallback.getTime())) {
    const yyyy = fallback.getFullYear();
    const mm = String(fallback.getMonth() + 1).padStart(2, "0");
    const dd = String(fallback.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  return "";
};

export const getTodayString = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

export const getScheduleStatus = (schedule) => {
  const start = toDateString(schedule.start_date);
  const end = toDateString(schedule.end_date);
  const today = getTodayString();
  if (!schedule.is_active) return "Inactive";
  if (end && end < today) return "Expired";
  if (start > today) return "Upcoming";
  return "Active";
};

export const getShiftColorClass = (name) => {
  if (!name) return shiftColors.default;
  const label = name.toLowerCase();
  if (label.includes("night")) return shiftColors.night;
  if (label.includes("early")) return shiftColors.early;
  if (label.includes("morning")) return shiftColors.morning;
  return shiftColors.default;
};

export const getShiftIcon = (name) => {
  if (!name) return <IconSettings className="h-3.5 w-3.5" />;
  const label = name.toLowerCase();
  if (label.includes("night")) return <IconMoon className="h-3.5 w-3.5" />;
  if (label.includes("early")) return <IconSunrise className="h-3.5 w-3.5" />;
  if (label.includes("morning")) return <IconSun className="h-3.5 w-3.5" />;
  return <IconSettings className="h-3.5 w-3.5" />;
};

export const formatTime = (value) => (value ? String(value).slice(0, 5) : "");

/**
 * Builds { [employeeId]: { status: "Active", shiftName } } from a flat list
 * of ALL employee_schedules rows (GET /employee-schedules with no
 * employee_id filter). Only employees with a currently Active schedule
 * appear in the map — everyone else is treated as unassigned.
 */
export const buildEmployeeStatusMap = (allSchedules) => {
  const map = {};
  (allSchedules || []).forEach((s) => {
    if (getScheduleStatus(s) === "Active") {
      map[String(s.employee_id)] = {
        status: "Active",
        shiftName: s.shift_name,
      };
    }
  });
  return map;
};