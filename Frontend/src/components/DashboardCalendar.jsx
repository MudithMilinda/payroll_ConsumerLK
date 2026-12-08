import React, { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";

/**
 * DashboardCalendar - A custom styled mini-calendar only for the Dashboard widget.
 * Does NOT affect the main Calendar.jsx or HolidayCalendar.jsx used in other pages.
 */
export function DashboardCalendar({ selected, onSelect }) {
  const [month, setMonth] = useState(new Date());

  return (
    <DayPicker
      mode="single"
      selected={selected}
      onSelect={onSelect}
      month={month}
      onMonthChange={setMonth}
      weekStartsOn={1}
      showOutsideDays
      className="w-full"
      classNames={{
        months: "relative w-full",
        month: "space-y-2 w-full",
        month_caption:
          "flex items-center justify-between px-1 pb-3 border-b border-slate-100",
        caption_label:
          "text-sm font-extrabold text-slate-800 tracking-tight",
        nav: "flex items-center gap-1",
        button_previous:
          "h-7 w-7 rounded-full bg-slate-100 hover:bg-blue-100 hover:text-blue-600 flex items-center justify-center text-slate-500 transition-all cursor-pointer border-none outline-none",
        button_next:
          "h-7 w-7 rounded-full bg-slate-100 hover:bg-blue-100 hover:text-blue-600 flex items-center justify-center text-slate-500 transition-all cursor-pointer border-none outline-none",
        month_grid: "w-full border-collapse mt-3",
        weekdays: "flex items-center justify-between w-full",
        weekday:
          "text-slate-400 text-[10px] font-bold uppercase tracking-wider text-center w-9",
        week: "flex items-center justify-between w-full mt-1",
        day:
          "h-9 w-9 p-0 text-[12px] font-semibold text-slate-700 rounded-full flex items-center justify-center hover:bg-blue-50 hover:text-blue-600 transition-all cursor-pointer border-none outline-none",
        selected:
          "!bg-orange-500 !text-white !font-black !rounded-full shadow-md shadow-orange-400/30 hover:!bg-orange-600",
        today:
          "!bg-orange-500 !text-white !font-black !rounded-full shadow-md shadow-orange-400/30",
        outside:
          "!text-slate-300 !opacity-40 hover:!bg-transparent hover:!text-slate-300 !cursor-default",
        disabled: "!text-slate-300 !opacity-30 !cursor-default",
        hidden: "invisible",
      }}
      formatters={{
        formatCaption: (date) =>
          `${date.toLocaleString("en-US", { month: "long" })}, ${date.getFullYear()}`,
        formatWeekdayName: (date) =>
          date.toLocaleString("en-US", { weekday: "short" }).toUpperCase(),
      }}
      components={{
        Chevron: ({ orientation }) => {
          if (orientation === "left")
            return <ChevronLeft className="h-3.5 w-3.5" />;
          return <ChevronRight className="h-3.5 w-3.5" />;
        },
      }}
    />
  );
}

