import React from "react";
import { Search, MapPin, Building2, Calendar, FileText, Clock, Wallet } from "lucide-react";
import Select from "react-select";

const Filter = ({
  branches = [],
  departments = [],
  selectedBranch,
  selectedDepartment,
  fromDate,
  toDate,
  searchTerm,
  selectedOvertimeType,
  overtimeTypes = [],
  onBranchChange,
  onDepartmentChange,
  onFromDateChange,
  onToDateChange,
  onSearchChange,
  onOvertimeTypeChange,
  selectedDayType,
  onDayTypeChange,
  selectedLoanType,
  loanTypes = [],
  onLoanTypeChange,
}) => {
  const inputStyle = `
    w-full h-[34px] pl-8 pr-2.5
    bg-white border border-slate-200/90
    rounded-lg text-[12.5px] font-medium text-slate-700
    placeholder:text-slate-400 placeholder:font-normal
    transition-all duration-150
    hover:border-blue-300
    focus:outline-none focus:ring-2 focus:ring-blue-500/15 focus:border-blue-600
  `;

  const dateInputStyle = `
    w-full h-[34px] pl-7 pr-2
    bg-blue-50/50 border border-blue-200/80
    rounded-lg text-[12px] font-semibold text-slate-700
    transition-all duration-150
    hover:border-blue-400
    focus:outline-none focus:ring-2 focus:ring-blue-500/15 focus:border-blue-600
  `;

  const labelStyle = "text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 ml-0.5 leading-none";

  const customStyles = {
    control: (base, state) => ({
      ...base,
      height: "34px",
      minHeight: "34px",
      borderRadius: "8px",
      backgroundColor: state.isFocused ? "#ffffff" : "#f8fafc",
      borderColor: state.isFocused ? "#2563eb" : "#e2e8f0",
      boxShadow: state.isFocused ? "0 0 0 2px rgba(37, 99, 235, 0.14)" : "none",
      "&:hover": {
        borderColor: state.isFocused ? "#2563eb" : "#93c5fd",
        backgroundColor: "#ffffff",
      },
      fontSize: "12.5px",
      fontWeight: "500",
      color: "#1e293b",
      cursor: "pointer",
    }),
    valueContainer: (base) => ({
      ...base,
      padding: "0 4px 0 28px",
      height: "32px",
    }),
    input: (base) => ({
      ...base,
      margin: 0,
      padding: 0,
      fontSize: "12.5px",
    }),
    singleValue: (base) => ({
      ...base,
      color: "#1e293b",
      fontWeight: "600",
      fontSize: "12.5px",
    }),
    placeholder: (base) => ({
      ...base,
      color: "#94a3b8",
      fontWeight: "400",
      fontSize: "12px",
    }),
    option: (base, state) => ({
      ...base,
      fontSize: "12.5px",
      padding: "6px 10px",
      backgroundColor: state.isSelected ? "#2563eb" : state.isFocused ? "#eff6ff" : "white",
      color: state.isSelected ? "white" : "#1e293b",
      fontWeight: state.isSelected ? "600" : "500",
      cursor: "pointer",
      "&:active": {
        backgroundColor: "#2563eb",
      },
    }),
    menu: (base) => ({
      ...base,
      zIndex: 100,
      marginTop: "4px",
      borderRadius: "10px",
      border: "1px solid #e2e8f0",
      overflow: "hidden",
      boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.12), 0 4px 10px -4px rgba(15, 23, 42, 0.06)",
    }),
    indicatorSeparator: () => ({ display: "none" }),
    dropdownIndicator: (base) => ({
      ...base,
      padding: "0 6px",
      color: "#94a3b8",
      "&:hover": { color: "#2563eb" },
    }),
  };

  return (
    <div className="flex flex-wrap items-end gap-2.5">
      {/* Search Employee */}
      <div className="flex flex-col flex-1 min-w-[180px] max-w-[260px]">
        <label className={labelStyle}>Search</label>
        <div className="relative group">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600 transition-colors" size={14} />
          <input
            type="text"
            placeholder="Name, ID, NIC or EPF..."
            value={searchTerm}
            onChange={(e) => onSearchChange?.(e.target.value)}
            className={inputStyle}
          />
        </div>
      </div>

      {/* From Date */}
      <div className="flex flex-col w-[140px]">
        <label className={labelStyle}>From Date</label>
        <div className="relative group">
          <Calendar className="absolute left-2 top-1/2 -translate-y-1/2 text-blue-500 pointer-events-none" size={13} />
          <input
            type="date"
            value={fromDate}
            onChange={(e) => onFromDateChange?.(e.target.value)}
            className={dateInputStyle}
          />
        </div>
      </div>

      {/* To Date */}
      <div className="flex flex-col w-[140px]">
        <label className={labelStyle}>To Date</label>
        <div className="relative group">
          <Calendar className="absolute left-2 top-1/2 -translate-y-1/2 text-blue-500 pointer-events-none" size={13} />
          <input
            type="date"
            value={toDate}
            onChange={(e) => onToDateChange?.(e.target.value)}
            className={dateInputStyle}
          />
        </div>
      </div>

      {/* Branch */}
      <div className="flex flex-col flex-1 min-w-[150px] max-w-[210px]">
        <label className={labelStyle}>Branch</label>
        <div className="relative group">
          <MapPin className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600 z-10 pointer-events-none" size={14} />
          <Select
            options={[{ value: "", label: "All Branches" }, ...branches.map((b) => ({ value: b.id, label: b.name }))]}
            value={[{ value: "", label: "All Branches" }, ...branches.map((b) => ({ value: b.id, label: b.name }))].find((opt) => opt.value == selectedBranch)}
            onChange={(opt) => onBranchChange?.(opt.value)}
            styles={customStyles}
            placeholder="All Branches"
            isSearchable
          />
        </div>
      </div>

      {/* Department */}
      <div className="flex flex-col flex-1 min-w-[155px] max-w-[210px]">
        <label className={labelStyle}>Department</label>
        <div className="relative group">
          <Building2 className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600 z-10 pointer-events-none" size={14} />
          <Select
            options={[{ value: "", label: "All Departments" }, ...departments.map((d) => ({ value: d.id, label: d.name }))]}
            value={[{ value: "", label: "All Departments" }, ...departments.map((d) => ({ value: d.id, label: d.name }))].find((opt) => opt.value == selectedDepartment)}
            onChange={(opt) => onDepartmentChange?.(opt.value)}
            styles={customStyles}
            placeholder="All Departments"
            isSearchable
          />
        </div>
      </div>

      {/* Overtime Type */}
      {onOvertimeTypeChange && (
        <div className="flex flex-col flex-1 min-w-[150px] max-w-[200px]">
          <label className={labelStyle}>Overtime Type</label>
          <div className="relative group">
            <Clock className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600 z-10 pointer-events-none" size={14} />
            <Select
              options={[{ value: "", label: "All OT Types" }, ...overtimeTypes.map((type) => ({ value: type, label: type }))]}
              value={[{ value: "", label: "All OT Types" }, ...overtimeTypes.map((type) => ({ value: type, label: type }))].find((opt) => opt.value == selectedOvertimeType)}
              onChange={(opt) => onOvertimeTypeChange(opt.value)}
              styles={customStyles}
              placeholder="All OT Types"
              isSearchable
            />
          </div>
        </div>
      )}

      {/* Day Type */}
      {onDayTypeChange && (
        <div className="flex flex-col flex-1 min-w-[140px] max-w-[185px]">
          <label className={labelStyle}>Day Type</label>
          <div className="relative group">
            <FileText className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600 z-10 pointer-events-none" size={14} />
            <Select
              options={[
                { value: "", label: "All Day Types" },
                { value: "normal", label: "Normal" },
                { value: "sunday", label: "Sunday" },
                { value: "holiday", label: "Holiday" },
              ]}
              value={[
                { value: "", label: "All Day Types" },
                { value: "normal", label: "Normal" },
                { value: "sunday", label: "Sunday" },
                { value: "holiday", label: "Holiday" },
              ].find((opt) => opt.value == selectedDayType)}
              onChange={(opt) => onDayTypeChange(opt.value)}
              styles={customStyles}
              placeholder="All Day Types"
              isSearchable
            />
          </div>
        </div>
      )}

      {/* Loan Type */}
      {onLoanTypeChange && (
        <div className="flex flex-col flex-1 min-w-[155px] max-w-[210px]">
          <label className={labelStyle}>Loan Type</label>
          <div className="relative group">
            <Wallet className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600 z-10 pointer-events-none" size={14} />
            <Select
              options={[{ value: "", label: "All Loan Types" }, ...loanTypes.map((lt) => ({ value: lt.id, label: lt.name }))]}
              value={[{ value: "", label: "All Loan Types" }, ...loanTypes.map((lt) => ({ value: lt.id, label: lt.name }))].find((opt) => opt.value == selectedLoanType)}
              onChange={(opt) => onLoanTypeChange(opt.value)}
              styles={customStyles}
              placeholder="All Loan Types"
              isSearchable
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default Filter;
