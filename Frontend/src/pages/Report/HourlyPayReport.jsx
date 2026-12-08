import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useReactToPrint } from "react-to-print";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronsUpDown,
  Clock,
  FileSpreadsheet,
  FileText,
  Filter,
  MapPin,
  Printer,
  Search,
} from "lucide-react";
import * as XLSX from "xlsx-js-style";
import axios from "api/axios";
import { Button } from "components/ui/Button";
import { ColumnSelector } from "components/ui/ColumnSelector";
import { useTableSort } from "utils/useTableSort";

const today = new Date().toISOString().slice(0, 10);
const monthStart = `${today.slice(0, 8)}01`;
const money = (value) =>
  Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const columns = [
  { key: "number", label: "#", defaultVisible: true },
  { key: "employee_id", label: "Emp ID", defaultVisible: true },
  { key: "employee_name", label: "Employee Name", defaultVisible: true },
  { key: "branch_name", label: "Branch", defaultVisible: false },
  { key: "department_name", label: "Department", defaultVisible: true },
  { key: "work_date", label: "Date", defaultVisible: true },
  { key: "hourly_rate", label: "Hourly Rate (LKR)", defaultVisible: false },
  { key: "worked_hours", label: "Payable Hours", defaultVisible: true },
  { key: "payment", label: "Day Payment (LKR)", defaultVisible: true },
];

export default function HourlyPayReport() {
  const navigate = useNavigate();
  const printRef = useRef();

  const [mode, setMode] = useState("daily");
  const [dateFrom, setDateFrom] = useState(monthStart);
  const [dateTo, setDateTo] = useState(today);
  const [search, setSearch] = useState("");
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [company, setCompany] = useState({ name: "COMPANY NAME", address: "" });
  const [rows, setRows] = useState([]);
  const [selectedRows, setSelectedRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [visible, setVisible] = useState(() => {
    const saved = localStorage.getItem("visible_cols_hourly_pay");
    return saved ? JSON.parse(saved) : columns.filter((c) => c.defaultVisible).map((c) => c.key);
  });

  const daily = mode === "daily";
  const paymentKey = daily ? "day_payment" : "calculated_basic_salary";
  const shown = (key) => visible.includes(key);
  const visibleCount = columns.filter((c) => visible.includes(c.key)).length;

  const data = useMemo(
    () => rows.map((row) => ({ ...row, payment: Number(row[paymentKey] || 0) })),
    [rows, paymentKey]
  );
  const { sortedData, sortConfig, handleSort } = useTableSort(data, "employee_name", "asc");
  const idFor = (row) => (daily ? row.attendance_id : row.salary_id);
  const selectedData = selectedRows.length
    ? sortedData.filter((row) => selectedRows.includes(idFor(row)))
    : sortedData;
  const totals = selectedData.reduce(
    (total, row) => ({
      hours: total.hours + Number(row.worked_hours || 0),
      payment: total.payment + row.payment,
    }),
    { hours: 0, payment: 0 }
  );

  useEffect(() => {
    localStorage.setItem("visible_cols_hourly_pay", JSON.stringify(visible));
  }, [visible]);

  useEffect(() => {
    Promise.all([axios.get("/branches?feature=reports_basicsalary"), axios.get("/departments"), axios.get("/company-settings")])
      .then(([b, d, c]) => {
        setBranches(Array.isArray(b.data) ? b.data : b.data?.data || []);
        setDepartments(Array.isArray(d.data) ? d.data : d.data?.data || []);
        setCompany(c.data || {});
      })
      .catch(() => {});
  }, []);

  const load = async () => {
    if (!dateFrom || !dateTo) return;
    setLoading(true);
    setError("");
    setSelectedRows([]);
    try {
      const response = await axios.get(
        daily ? "/basicsalary/hourly-report/daily" : "/basicsalary/hourly-report",
        {
          params: {
            dateFrom,
            dateTo,
            search: search || undefined,
            branchId: branchId || undefined,
            departmentId: departmentId || undefined,
          },
        }
      );
      setRows(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      setRows([]);
      setError(err.response?.data?.error || "Failed to load hourly pay report.");
    } finally {
      setLoading(false);
    }
  };

  // Filters auto-apply (no "Apply Filters" button needed)
  useEffect(() => {
    const timer = setTimeout(load, 400);
    return () => clearTimeout(timer);
  }, [mode, dateFrom, dateTo, search, branchId, departmentId]); // eslint-disable-line react-hooks/exhaustive-deps

  const print = useReactToPrint({ contentRef: printRef, documentTitle: `Hourly_Pay_${mode}` });

  const exportExcel = () => {
    const sheet = XLSX.utils.json_to_sheet(
      selectedData.map((row, index) => ({
        "#": index + 1,
        "Emp ID": row.employee_id,
        "Employee Name": row.employee_name,
        Branch: row.branch_name || "-",
        Department: row.department_name || "-",
        Date: row.work_date || "-",
        "Hourly Rate": row.hourly_rate,
        "Payable Hours": row.worked_hours,
        "Payment (LKR)": row.payment,
      }))
    );
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Hourly Pay");
    XLSX.writeFile(book, `hourly-pay-${mode}-${dateFrom}.xlsx`);
  };

  const allSelected = sortedData.length > 0 && selectedRows.length === sortedData.length;
  const toggleAll = () => setSelectedRows(allSelected ? [] : sortedData.map(idFor));
  const toggleRow = (row) =>
    setSelectedRows((items) =>
      items.includes(idFor(row)) ? items.filter((id) => id !== idFor(row)) : [...items, idFor(row)]
    );

  const ledgerTitle = daily ? "HOURLY PAY REPORT LEDGER - DAILY" : "HOURLY PAY REPORT LEDGER - MONTHLY";
  const monthLabel = new Date(`${dateFrom}T00:00:00`)
    .toLocaleString("en-US", { month: "long", year: "numeric" })
    .toUpperCase();

  const Header = ({ field, label, right = false, center = false, icon: Icon }) => {
    if (!shown(field)) return null;
    const active = sortConfig.key === field;
    const SortIcon = active ? (sortConfig.direction === "asc" ? ArrowUp : ArrowDown) : ChevronsUpDown;
    return (
      <th className="p-3 text-[10px] font-extrabold tracking-wide text-slate-500">
        <button
          type="button"
          onClick={() => handleSort(field)}
          className={`no-print-btn flex w-full items-center gap-1.5 ${
            right ? "justify-end" : center ? "justify-center" : "justify-start"
          } hover:text-slate-800`}
        >
          {Icon && <Icon size={12} className="text-slate-400" />}
          <span>{label}</span>
          <SortIcon size={12} className={active ? "text-indigo-600" : "text-slate-300"} />
        </button>
      </th>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <style>{`@media print{.no-print{display:none!important}.print-shell{padding:0!important}.ledger{box-shadow:none!important;border:none!important}.no-print-btn svg{display:none!important}}`}</style>

      {/* Top bar */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white shadow-sm">
        <div className="flex min-h-[68px] flex-wrap items-center justify-between gap-3 px-5 sm:px-9">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h1 className="text-sm font-black uppercase tracking-tight text-slate-900">Hourly Pay Report</h1>
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                Payroll Management System
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="outline"
              className="lg:hidden"
              size="icon"
              onClick={() => setShowFilters((value) => !value)}
            >
              <Filter size={16} />
            </Button>
            <ColumnSelector columns={columns} visibleKeys={visible} onChange={setVisible} />
            <Button
              onClick={exportExcel}
              disabled={!selectedData.length}
              variant="outline"
              className="border-emerald-300 bg-white text-xs font-bold text-emerald-700 hover:bg-emerald-50"
            >
              <FileSpreadsheet size={16} className="mr-2" />
              EXPORT EXCEL
            </Button>
            <Button onClick={print} className="bg-indigo-600 text-xs font-bold shadow-sm hover:bg-indigo-700">
              <Printer size={16} className="mr-2" />
              PRINT
            </Button>
          </div>
        </div>
      </header>

      <main className="print-shell mx-auto max-w-[1600px] p-4 sm:px-8 sm:py-6">
        {/* Daily / Monthly toggle */}
        <div className="no-print mb-5 inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          <button
            onClick={() => setMode("daily")}
            className={`rounded-lg px-5 py-2 text-[11px] font-black uppercase tracking-wider transition-colors ${
              daily ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-50"
            }`}
          >
            Daily
          </button>
          <button
            onClick={() => setMode("monthly")}
            className={`rounded-lg px-5 py-2 text-[11px] font-black uppercase tracking-wider transition-colors ${
              !daily ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-50"
            }`}
          >
            Monthly
          </button>
        </div>

        {/* Filters */}
        <section
          className={`no-print report-filter-bar mb-4 rounded-xl border border-slate-200/90 bg-white px-3 py-2.5 sm:px-4 sm:py-3 shadow-[0_1px_3px_rgba(15,23,42,0.04)] ${
            showFilters ? "block" : "hidden lg:block"
          }`}
        >
          <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
            <FileText size={13} className="text-slate-400" />
            Filters
          </p>

          <div className="flex flex-wrap items-end gap-2.5">
            <label className="report-label w-full sm:w-[240px]">
              Search Employee
              <div className="relative mt-2">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-slate-400"
                  size={16}
                />
                <input
                  className="report-control report-control-icon"
                  placeholder="Name, ID, NIC or EPF No..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </label>
            <DateControl label="From Date" value={dateFrom} setValue={setDateFrom} />
            <DateControl label="To Date" value={dateTo} setValue={setDateTo} />
            <SelectControl
              label="Branch"
              value={branchId}
              setValue={setBranchId}
              empty="All Branches"
              items={branches}
              icon={MapPin}
            />
            <SelectControl
              label="Department"
              value={departmentId}
              setValue={setDepartmentId}
              empty="All Departments"
              items={departments}
              icon={Building2}
            />
          </div>
        </section>

        {error && <p className="no-print mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        {/* Ledger */}
        <section
          ref={printRef}
          className="ledger overflow-hidden rounded-2xl border border-slate-200 bg-white px-4 py-8 shadow-sm sm:px-10 sm:py-12"
        >
          <div className="mb-8 flex flex-col justify-between gap-4 border-b-2 border-slate-900 pb-10 sm:flex-row">
            <div>
              <h2 className="text-2xl font-black uppercase tracking-tighter text-slate-900 sm:text-[32px] sm:leading-none">
                {company.name || "COMPANY NAME"}
              </h2>
              <p className="mt-2 text-[11px] font-bold uppercase text-slate-500">{company.address}</p>
            </div>
            <div className="sm:text-right">
              <span className="inline-block bg-slate-900 px-4 py-1.5 text-[9px] font-black italic tracking-widest text-white">
                {ledgerTitle}
              </span>
              <p className="mt-2.5 text-[9px] font-black uppercase italic text-slate-900">Month: {monthLabel}</p>
              <p className="mt-1 text-[8px] font-bold italic text-slate-400">
                DATE: {new Date().toLocaleDateString()}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-[11px]">
              <thead className="border-y border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="no-print w-10 p-3 text-left">
                    <input type="checkbox" checked={allSelected} onChange={toggleAll} />
                  </th>
                  {shown("number") && <th className="p-3 text-center text-[10px] font-extrabold">#</th>}
                  <Header field="employee_id" label="Emp ID" />
                  <Header field="employee_name" label="Employee Name" />
                  <Header field="branch_name" label="Branch" />
                  <Header field="department_name" label="Department" />
                  <Header field="work_date" label="Date" icon={CalendarDays} center />
                  <Header field="hourly_rate" label="Hourly Rate (LKR)" right />
                  <Header field="worked_hours" label="Payable Hours" icon={Clock} right />
                  <Header field="payment" label={daily ? "Day Payment (LKR)" : "Calculated Pay (LKR)"} right />
                </tr>
              </thead>
              <tbody>
                {sortedData.map((row, index) => (
                  <tr
                    key={idFor(row)}
                    className="border-b border-slate-100 font-semibold text-slate-800 transition-colors hover:bg-slate-50/60"
                  >
                    <td className="no-print p-3">
                      <input
                        type="checkbox"
                        checked={selectedRows.includes(idFor(row))}
                        onChange={() => toggleRow(row)}
                      />
                    </td>
                    {shown("number") && <td className="p-3 text-center text-[10px] font-bold">{index + 1}</td>}
                    {shown("employee_id") && <td className="p-3 text-[10px] font-bold">{row.employee_id}</td>}
                    {shown("employee_name") && (
                      <td className="p-3 text-[11px] font-black uppercase text-slate-900">{row.employee_name}</td>
                    )}
                    {shown("branch_name") && (
                      <td className="p-3 text-[10px] font-bold uppercase">{row.branch_name || "-"}</td>
                    )}
                    {shown("department_name") && (
                      <td className="p-3 text-[10px] font-bold uppercase">{row.department_name || "-"}</td>
                    )}
                    {shown("work_date") && (
                      <td className="p-3 text-center font-mono text-[10px]">{row.work_date || "-"}</td>
                    )}
                    {shown("hourly_rate") && (
                      <td className="p-3 text-right font-mono text-[10px]">{money(row.hourly_rate)}</td>
                    )}
                    {shown("worked_hours") && (
                      <td className="p-3 text-right font-mono text-[10px]">
                        {Number(row.worked_hours || 0).toFixed(2)}
                      </td>
                    )}
                    {shown("payment") && (
                      <td className="p-3 text-right font-mono text-[11px] font-black text-slate-900">
                        {money(row.payment)}
                      </td>
                    )}
                  </tr>
                ))}
                {!loading && !sortedData.length && (
                  <tr>
                    <td className="p-10 text-center text-slate-400" colSpan={visibleCount + 1}>
                      No hourly attendance records found for the selected period.
                    </td>
                  </tr>
                )}
                {loading && (
                  <tr>
                    <td className="p-10 text-center text-slate-400" colSpan={visibleCount + 1}>
                      Loading...
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-5 flex justify-end gap-8 border-t-2 border-slate-900 pt-3 text-xs font-black">
            <span>PAYABLE HOURS: {totals.hours.toFixed(2)}</span>
            <span>TOTAL PAYMENT: {money(totals.payment)}</span>
          </div>
        </section>
      </main>

      <style>{`
        .report-label{display:block;font-size:10px;font-weight:900;text-transform:uppercase;letter-spacing:.06em;color:#64748b}
        .report-control{width:100%;height:40px;border:1px solid #dbe4f0;border-radius:10px;padding:0 .75rem;font-size:13px;font-weight:600;color:#334155;outline:none;background:#fff;transition:border-color .15s ease,box-shadow .15s ease}
        .report-control-icon{padding-left:2.5rem}
        .report-control:focus{border-color:#6366f1;box-shadow:0 0 0 3px #e0e7ff}
        .report-control::placeholder{color:#94a3b8;font-weight:500}
      `}</style>
    </div>
  );
}

function DateControl({ label, value, setValue }) {
  return (
    <label className="report-label w-full sm:w-[180px]">
      {label}
      <div className="relative mt-2">
        <CalendarDays
          className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-slate-400"
          size={16}
        />
        <input
          className="report-control report-control-icon"
          type="date"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </div>
    </label>
  );
}

function SelectControl({ label, value, setValue, empty, items, icon: Icon }) {
  return (
    <label className="report-label w-full sm:w-[200px]">
      {label}
      <div className="relative mt-2">
        {Icon && (
          <Icon
            className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-slate-400"
            size={16}
          />
        )}
        <select
          className="report-control report-control-icon appearance-none pr-9"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        >
          <option value="">{empty}</option>
          {items.map((item) => (
            <option value={item.id} key={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
          size={16}
        />
      </div>
    </label>
  );
}
