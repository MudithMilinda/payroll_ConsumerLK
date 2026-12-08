import * as React from "react";

import { cn } from "lib/utils";
import { formatCompanyDate } from "utils/dateFormat";

const Input = React.forwardRef(({ className, type, ...props }, ref) => {
  const [datePickerActive, setDatePickerActive] = React.useState(false);
  const [, refreshDateFormat] = React.useState(0);
  const isDateInput = type === "date";
  const { value, defaultValue, onFocus, onBlur, onClick, ...inputProps } = props;

  React.useEffect(() => {
    if (!isDateInput) return undefined;
    const refresh = () => refreshDateFormat((current) => current + 1);
    window.addEventListener("company-date-format-changed", refresh);
    return () => window.removeEventListener("company-date-format-changed", refresh);
  }, [isDateInput]);

  const displayValue = value ?? defaultValue ?? "";

  return (
    <input
      // Native date controls always render their own YYYY-MM-DD value. Show a
      // formatted text value when idle, then use the native date picker while
      // editing so existing forms still submit their ISO values unchanged.
      type={isDateInput && !datePickerActive ? "text" : type}
      value={isDateInput ? (datePickerActive ? displayValue : (displayValue ? formatCompanyDate(displayValue) : "")) : value}
      defaultValue={isDateInput ? undefined : defaultValue}
      onFocus={(event) => {
        if (isDateInput) setDatePickerActive(true);
        onFocus?.(event);
      }}
      onClick={(event) => {
        if (isDateInput) setDatePickerActive(true);
        onClick?.(event);
      }}
      onBlur={(event) => {
        if (isDateInput) setDatePickerActive(false);
        onBlur?.(event);
      }}
      readOnly={isDateInput && !datePickerActive ? true : inputProps.readOnly}
      className={cn(
        "flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[13px] text-slate-800 shadow-[0_1px_2px_0_rgba(15,23,42,0.03)] transition-colors file:border-0 file:bg-transparent file:text-xs file:font-medium file:text-slate-700 placeholder:text-slate-400 focus-visible:outline-none focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/15 disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      ref={ref}
      {...inputProps}
    />
  );
});

Input.displayName = "Input";

export { Input };
