import React from "react";

function CustomButton({ label, onClick, color, className, disabled = false }) {
  const baseStyles =
    "h-9 px-4 py-2 text-sm font-medium text-white rounded-lg shadow-sm active:scale-[.98] transition-all inline-flex justify-center items-center text-center";
  const colorStyles = {
    blue: "bg-slate-900 hover:bg-slate-800",
    green: "bg-slate-900 hover:bg-slate-800",
    red: "bg-red-600 hover:bg-red-700",
    gray: "bg-slate-900 hover:bg-slate-800",
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`${baseStyles} ${colorStyles[color] || "bg-slate-900 hover:bg-slate-800"} ${disabled ? "cursor-not-allowed opacity-60" : ""} ${className || ""}`}
    >
      {label}
    </button>
  );
}
export default CustomButton;
