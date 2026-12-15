import React, { useRef, useState, useEffect, useMemo } from "react";
import { useReactToPrint } from "react-to-print";
import { Button } from "components/ui/Button";
import { Printer, ArrowLeft, FileSpreadsheet, SlidersHorizontal } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";
import XLSX from "xlsx-js-style";
import ReportFilter from "components/ReportFilter";
import { useTableSort, SortableTh } from "utils/useTableSort";

import usePermissions from "hooks/usePermissions";

// ---------- Mobile card view helpers (phones only; tables are used from md up and for printing) ----------
const LIGHT_TONES = {
  "": "bg-white",
  blue: "bg-blue-50 text-blue-700",
  emerald: "bg-emerald-50 text-emerald-700",
  net: "bg-indigo-50 text-indigo-700",
};
const DARK_TONES = {
  "": "bg-slate-900",
  blue: "bg-blue-900",
  emerald: "bg-emerald-600",
  net: "bg-indigo-700",
};

const OVERVIEW_SORT_OPTIONS = [
  { key: "epf_no", label: "EPF No" },
  { key: "employee_name", label: "Name" },
  { key: "epfSalary", label: "EPF Salary" },
  { key: "absDays", label: "Abs Ded (days)" },
  { key: "absAmount", label: "Abs Ded (amount)" },
  { key: "epfSalaryNet", label: "EPF Salary Net" },
  { key: "epf12", label: "EPF 12%" },
  { key: "etf3", label: "ETF 3%" },
  { key: "epf8", label: "EPF 8%" },
  { key: "totalDeduction", label: "Total" },
  { key: "bookBalanceSalary", label: "Book" },
];
const EPF_SORT_OPTIONS = [
  { key: "employee_name", label: "Name" },
  { key: "nic", label: "National ID" },
  { key: "epf_no", label: "Member No" },
  { key: "totalContribution", label: "Total contribution" },
  { key: "employerEPF", label: "Employer contribution" },
  { key: "employeeEPF", label: "Employee contribution" },
  { key: "contributionBase", label: "Total earnings" },
];
const ETF_SORT_OPTIONS = [
  { key: "employee_id", label: "Emp No" },
  { key: "epf_no", label: "EPF No" },
  { key: "employee_name", label: "Name" },
  { key: "worked_days", label: "Working Days" },
  { key: "employeeETF", label: "ETF 3%" },
  { key: "position", label: "Designation" },
  { key: "nic", label: "NIC" },
];

const MobileCardList = ({
  rows,
  idOf,
  titleOf,
  subtitleOf,
  fields,
  totals,
  sortOptions,
  sortConfig,
  onSort,
  selectedIds,
  onToggle,
  onSelectAll,
  allSelected,
}) => (
  <div className="lg:hidden print:hidden">
    {/* Sort bar */}
    <div className="flex items-center gap-2 mb-3">
      <select
        className="flex-1 min-w-0 h-9 px-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
        value={sortConfig.key}
        onChange={(e) => onSort(e.target.value)}
        aria-label="Sort by"
      >
        {sortOptions.map(o => <option key={o.key} value={o.key}>Sort: {o.label}</option>)}
      </select>
      <button
        type="button"
        onClick={() => onSort(sortConfig.key)}
        className="h-9 w-9 shrink-0 border border-slate-200 rounded-lg text-sm font-bold text-slate-700 bg-white"
        aria-label="Toggle sort direction"
      >
        {sortConfig.direction === "desc" ? "↓" : "↑"}
      </button>
    </div>

    <div className="flex items-center justify-between mb-3 text-[11px] font-bold text-slate-500 uppercase">
      <span>{rows.length} record{rows.length === 1 ? "" : "s"}</span>
      {onSelectAll && (
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" className="h-4 w-4" checked={allSelected} onChange={(e) => onSelectAll(e.target.checked)} />
          Select all
        </label>
      )}
    </div>

    {rows.length === 0 && (
      <p className="py-10 text-center text-sm text-slate-400">No records for the selected filters.</p>
    )}

    <div className="space-y-3">
      {rows.map((emp, idx) => {
        const id = idOf(emp);
        const checked = !!selectedIds && selectedIds.includes(id);
        return (
          <div
            key={id}
            className={`rounded-lg border bg-white shadow-sm overflow-hidden ${checked ? "border-indigo-500 ring-1 ring-indigo-500" : "border-slate-200"}`}
          >
            <div className="flex items-start gap-3 px-3 py-2.5 bg-slate-50 border-b border-slate-200">
              {onToggle && (
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer"
                  checked={checked}
                  onChange={() => onToggle(id)}
                  aria-label="Select employee"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase text-slate-900 break-words">{titleOf(emp)}</p>
                <p className="text-[10px] font-mono text-slate-500">{subtitleOf(emp)}</p>
              </div>
              <span className="text-[10px] font-medium text-slate-400">#{idx + 1}</span>
            </div>
            <dl className="grid grid-cols-2 gap-px bg-slate-200">
              {fields(emp).map(f => (
                <div key={f.key} className={`px-3 py-2 min-w-0 ${LIGHT_TONES[f.tone || ""]} ${f.span2 ? "col-span-2" : ""}`}>
                  <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">{f.label}</dt>
                  <dd className={`text-xs tabular-nums break-words ${f.tone === "net" ? "font-black text-sm" : "font-semibold"}`}>{f.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        );
      })}
    </div>

    {rows.length > 0 && (
      <div className="mt-4 rounded-lg overflow-hidden border border-slate-700 bg-black text-white">
        <p className="px-3 py-2 text-[11px] font-black uppercase tracking-wider">Grand Totals</p>
        <dl className="grid grid-cols-2 gap-px bg-slate-700">
          {totals.map(f => (
            <div key={f.key} className={`px-3 py-2 min-w-0 ${DARK_TONES[f.tone || ""]} ${f.span2 ? "col-span-2" : ""}`}>
              <dt className="text-[9px] uppercase font-bold text-slate-300 truncate">{f.label}</dt>
              <dd className="text-xs font-bold tabular-nums">{f.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    )}
  </div>
);

const EpfEtfReport = () => {
  const navigate = useNavigate();
  const printRef = useRef();
  const overviewPrintRef = useRef();

  const { permissions } = usePermissions();
  const userRole = localStorage.getItem("userRole");

  const hasEpfTab = userRole === "superadmin" || permissions.includes("reports_epf.manage");
  const hasEtfTab = userRole === "superadmin" || permissions.includes("reports_etf.manage");
  const hasBothTabs = hasEpfTab && hasEtfTab;

  const canViewEpf = userRole === "superadmin" || permissions.includes("reports_epf.view");
  const canViewEtf = userRole === "superadmin" || permissions.includes("reports_etf.view");

  const [activeTab, setActiveTab] = useState(hasBothTabs ? "overview" : (hasEpfTab ? "epf" : (hasEtfTab ? "etf" : "")));

  useEffect(() => {
    if (activeTab === "" || (!hasBothTabs && activeTab === "overview") || (!hasEpfTab && activeTab === "epf") || (!hasEtfTab && activeTab === "etf")) {
      if (hasBothTabs) setActiveTab("overview");
      else if (hasEpfTab) setActiveTab("epf");
      else if (hasEtfTab) setActiveTab("etf");
    }
  }, [hasBothTabs, hasEpfTab, hasEtfTab, activeTab]);
  const [reportType, setReportType] = useState("epf");

  const [selectedEmployeesEPF, setSelectedEmployeesEPF] = useState([]);
  const [selectedEmployeesETF, setSelectedEmployeesETF] = useState([]);

  const [epfData, setEpfData] = useState([]);
  const [etfData, setEtfData] = useState([]);

  const [companySettings, setCompanySettings] = useState({
    name: "",
    address: "",
    salary_start_day: null,
    salary_end_day: null
  });
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  const [displayMonth, setDisplayMonth] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [paymentMethodId, setPaymentMethodId] = useState("");
  const [salaryTypeId, setSalaryTypeId] = useState("");
  const [epfChequeNo, setEpfChequeNo] = useState("");
  const [epfBankBranch, setEpfBankBranch] = useState("");

  // Mobile / tablet: filter panel is collapsed by default
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    const fetchBaseData = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const config = { headers: { Authorization: `Bearer ${token}` } };
        const [periodRes, branchRes, deptRes, payRes, settingsRes] = await Promise.all([
          axios.get("/company/salary-period-current"),
          axios.get("/branches?feature=epf_etf", config),
          axios.get("/departments", config),
          axios.get("/payment-method", config),
          axios.get("/company-settings")
        ]);

        if (periodRes.data.data) {
          setFromDate(periodRes.data.data.period_start);
          setToDate(periodRes.data.data.period_end);
        }
        setBranches(Array.isArray(branchRes.data) ? branchRes.data : branchRes.data.data || []);
        setDepartments(Array.isArray(deptRes.data) ? deptRes.data : deptRes.data.data || []);
        setPaymentMethods(Array.isArray(payRes.data) ? payRes.data : payRes.data.data || []);
        setCompanySettings(prev => ({ ...prev, ...settingsRes.data }));
        setSettingsLoaded(true);
      } catch (err) {
        console.error("Initialization Error:", err);
        setSettingsLoaded(true);
      }
    };
    fetchBaseData();
  }, []);

  const selectedLabels = useMemo(() => {
    const branch = branches.find(b => b.id.toString() === branchId.toString())?.name || "ALL BRANCHES";
    const dept = departments.find(d => d.id.toString() === departmentId.toString())?.name || "ALL DEPARTMENTS";
    const payMethod = paymentMethods.find(p => p.id.toString() === paymentMethodId.toString())?.name || "ALL METHODS";
    const salaryType = salaryTypeId || "ALL TYPES";
    return { branch, dept, payMethod, salaryType };
  }, [branchId, departmentId, paymentMethodId, salaryTypeId, branches, departments, paymentMethods]);

  useEffect(() => {
    if (settingsLoaded && fromDate && companySettings.salary_start_day && companySettings.salary_end_day) {
      const d = new Date(fromDate);
      const day = d.getDate();
      let month = d.getMonth();
      let year = d.getFullYear();

      const sDay = Number(companySettings.salary_start_day);
      const eDay = Number(companySettings.salary_end_day);

      if (sDay > eDay) {
        if (day >= sDay) month += 1;
      }

      const displayDate = new Date(year, month, 1);
      setDisplayMonth(displayDate.toLocaleString('default', { month: 'long', year: 'numeric' }).toUpperCase());
    }
  }, [settingsLoaded, fromDate, companySettings.salary_start_day, companySettings.salary_end_day]);

  // Fetch EPF Data
  useEffect(() => {
    const fetchEPFData = async () => {
      try {
        const res = await axios.get("/epf/monthly", {
          params: {
            dateFrom: fromDate || null,
            dateTo: toDate || null,
            search: searchTerm || null,
            branch_id: branchId || null,
            department_id: departmentId || null,
            payment_method_id: paymentMethodId || null,
            salary_type: salaryTypeId || null,
            type: reportType
          }
        });
        setEpfData(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        setEpfData([]);
      }
    };
    fetchEPFData();
  }, [fromDate, toDate, searchTerm, branchId, departmentId, paymentMethodId, salaryTypeId, reportType]);

  // Fetch ETF Data
  useEffect(() => {
    const fetchETFData = async () => {
      try {
        const res = await axios.get("/pay", {
          params: {
            dateFrom: fromDate || null,
            dateTo: toDate || null,
            search: searchTerm || null,
            branch_id: branchId || null,
            department_id: departmentId || null,
            payment_method_id: paymentMethodId || null,
            salary_type: salaryTypeId || null,
          }
        });
        setEtfData(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        setEtfData([]);
      }
    };
    fetchETFData();
  }, [fromDate, toDate, searchTerm, branchId, departmentId, paymentMethodId, salaryTypeId]);

  const safeNum = v => Number(v) || 0;
  const formatCur = a => safeNum(a).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const formatEarnings = value => value == null || value === "" ? "—" : formatCur(value);
  const getFirstNameInitials = (n) => !n ? "" : n.split(" ").filter(Boolean).map(p => p[0].toUpperCase()).join(".");
  const epfEmployeeName = (emp) => [emp.last_name, getFirstNameInitials(emp.first_name)].filter(Boolean).join(' ') || '-';

  const filteredEpfDataRaw = useMemo(() => {
    const dataWithAmount = epfData.filter(e => safeNum(e.employeeEPF) > 0 || safeNum(e.employerEPF) > 0 || safeNum(e.totalContribution) > 0);
    return selectedEmployeesEPF.length ? dataWithAmount.filter(e => selectedEmployeesEPF.includes(e.employee_id)) : dataWithAmount;
  }, [selectedEmployeesEPF, epfData]);

  const filteredEtfDataRaw = useMemo(() => {
    const dataWithAmount = etfData.filter(e => safeNum(e.employeeETF) > 0);
    return selectedEmployeesETF.length ? dataWithAmount.filter(e => selectedEmployeesETF.includes(e.employee_id)) : dataWithAmount;
  }, [selectedEmployeesETF, etfData]);

  const valueGettersEPF = useMemo(() => ({
    employee_id: (emp) => safeNum(emp.employee_id),
    epf_no: (emp) => emp.epf_no || '',
    employee_name: (emp) => epfEmployeeName(emp),
    worked_days: (emp) => safeNum(emp.worked_days),
    employeeEPF: (emp) => safeNum(emp.employeeEPF),
    employerEPF: (emp) => safeNum(emp.employerEPF),
    totalContribution: (emp) => safeNum(emp.totalContribution),
    position: (emp) => emp.position || "",
    nic: (emp) => emp.nic || "",
    contributionBase: (emp) => emp.contributionBase == null ? -1 : safeNum(emp.contributionBase),
  }), []);

  const valueGettersETF = useMemo(() => ({
    employee_id: (emp) => safeNum(emp.employee_id),
    epf_no: (emp) => safeNum(emp.epf_no),
    employee_name: (emp) => `${getFirstNameInitials(emp.first_name)}.${emp.last_name}`,
    worked_days: (emp) => safeNum(emp.worked_days),
    employeeETF: (emp) => safeNum(emp.employeeETF),
    position: (emp) => emp.position || "",
    nic: (emp) => emp.nic || "",
  }), []);

  const { sortedData: filteredEpfData, sortConfig: sortConfigEPF, handleSort: handleSortEPF } = useTableSort(filteredEpfDataRaw, "employee_id", "asc", valueGettersEPF);
  const { sortedData: filteredEtfData, sortConfig: sortConfigETF, handleSort: handleSortETF } = useTableSort(filteredEtfDataRaw, "employee_id", "asc", valueGettersETF);

  const totalsEPF = useMemo(() => ({
    empEPF: filteredEpfData.reduce((s, e) => s + safeNum(e.employeeEPF), 0),
    erEPF: filteredEpfData.reduce((s, e) => s + safeNum(e.employerEPF), 0),
    total: filteredEpfData.reduce((s, e) => s + safeNum(e.totalContribution), 0),
    days: filteredEpfData.reduce((s, e) => s + safeNum(e.worked_days), 0),
    earnings: filteredEpfData.some(e => e.contributionBase == null || e.contributionBase === '') ? null : filteredEpfData.reduce((s, e) => s + safeNum(e.contributionBase), 0)
  }), [filteredEpfData]);

  const totalsETF = useMemo(() => ({
    totalETF: filteredEtfData.reduce((s, e) => s + safeNum(e.employeeETF), 0),
    days: filteredEtfData.reduce((s, e) => s + safeNum(e.worked_days), 0)
  }), [filteredEtfData]);

  // OVERVIEW DATA CALCULATION
  const overviewDataRaw = useMemo(() => {
    return epfData.map((emp) => {
      const etfMatch = etfData.find(e => e.employee_id === emp.employee_id);

      const employeeEPFRaw = safeNum(emp.employeeEPF);
      const epfSalary = safeNum(emp.epf_salary ?? emp.basic_salary) || (employeeEPFRaw > 0 ? employeeEPFRaw / 0.08 : 0);
      const absDays = safeNum(emp.absent_days ?? emp.absence_days);
      const absAmount = safeNum(emp.absent_amount ?? emp.absence_deduction);

      const epfSalaryNet = epfSalary - absAmount;
      const epf12 = safeNum(emp.employerEPF);
      const epf8 = safeNum(emp.employeeEPF);
      const etf3 = safeNum(etfMatch?.employeeETF);

      const totalDeduction = epf8 + absAmount;
      const bookBalanceSalary = epfSalaryNet - epf8;

      return {
        ...emp,
        epfSalary,
        absDays,
        absAmount,
        epfSalaryNet,
        epf12,
        epf8,
        etf3,
        totalDeduction,
        bookBalanceSalary,
      };
    }).filter(e => e.epf8 > 0 || e.epf12 > 0 || e.etf3 > 0);
  }, [epfData, etfData]);

  const valueGettersOverview = useMemo(() => ({
    epf_no: (emp) => safeNum(emp.epf_no),
    employee_name: (emp) => `${getFirstNameInitials(emp.first_name)}.${emp.last_name}`,
    epfSalary: (emp) => safeNum(emp.epfSalary),
    absDays: (emp) => safeNum(emp.absDays),
    absAmount: (emp) => safeNum(emp.absAmount),
    epfSalaryNet: (emp) => safeNum(emp.epfSalaryNet),
    epf12: (emp) => safeNum(emp.epf12),
    etf3: (emp) => safeNum(emp.etf3),
    epf8: (emp) => safeNum(emp.epf8),
    totalDeduction: (emp) => safeNum(emp.totalDeduction),
    bookBalanceSalary: (emp) => safeNum(emp.bookBalanceSalary),
  }), []);

  const { sortedData: overviewData, sortConfig: sortConfigOverview, handleSort: handleSortOverview } = useTableSort(overviewDataRaw, "epf_no", "asc", valueGettersOverview);

  const overviewTotals = useMemo(() => ({
    epfSalary: overviewData.reduce((s, e) => s + e.epfSalary, 0),
    absAmount: overviewData.reduce((s, e) => s + e.absAmount, 0),
    epfSalaryNet: overviewData.reduce((s, e) => s + e.epfSalaryNet, 0),
    epf12: overviewData.reduce((s, e) => s + e.epf12, 0),
    etf3: overviewData.reduce((s, e) => s + e.etf3, 0),
    epf8: overviewData.reduce((s, e) => s + e.epf8, 0),
    totalDeduction: overviewData.reduce((s, e) => s + e.totalDeduction, 0),
    bookBalanceSalary: overviewData.reduce((s, e) => s + e.bookBalanceSalary, 0),
  }), [overviewData]);

  const handlePrint = useReactToPrint({ contentRef: printRef });
  const handlePrintOverview = useReactToPrint({ contentRef: overviewPrintRef });

  const handleExportExcelOverview = () => {
    if (overviewData.length === 0) return alert("No data to export!");
    const companyName = companySettings.name?.toUpperCase() || "COMPANY NAME";

    const borderBottom = { border: { bottom: { style: "thin", color: { rgb: "000000" } } } };

    const headerInfo = [
      [{ v: companyName, s: { font: { bold: true, sz: 14 }, alignment: { horizontal: "center" }, ...borderBottom } }],
      [{ v: "EPF CONTRIBUTION REPORT", s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" }, ...borderBottom } }],
      [{ v: `Month: ${displayMonth}`, s: { font: { italic: true }, alignment: { horizontal: "center" }, ...borderBottom } }],
      [{ v: `Branch: ${selectedLabels.branch} | Dept: ${selectedLabels.dept} | Salary: ${selectedLabels.salaryType} | Payment Method: ${selectedLabels.payMethod} | Type: EPF`, s: { alignment: { horizontal: "center" }, ...borderBottom } }],
      [],
    ];

    const excelRows = overviewData.map((emp, idx) => ({
      "S/L": idx + 1,
      "EPF No": emp.epf_no || "-",
      "Name": `${getFirstNameInitials(emp.first_name)}.${emp.last_name}`,
      "EPF Salary": emp.epfSalary,
      "Abs Ded In days": emp.absDays,
      "Abs Ded In Amount": emp.absAmount,
      "EPF Salary Net": emp.epfSalaryNet,
      "EPF 12%": emp.epf12,
      "ETF 3%": emp.etf3,
      "EPF 8%": emp.epf8,
      "Total": emp.totalDeduction,
      "Book": emp.bookBalanceSalary,
    }));

    const grandTotalRow = {
      "S/L": "GRAND TOTALS", "EPF No": "", "Name": "",
      "EPF Salary": overviewTotals.epfSalary,
      "Abs Ded In days": "",
      "Abs Ded In Amount": overviewTotals.absAmount,
      "EPF Salary Net": overviewTotals.epfSalaryNet,
      "EPF 12%": overviewTotals.epf12,
      "ETF 3%": overviewTotals.etf3,
      "EPF 8%": overviewTotals.epf8,
      "Total": overviewTotals.totalDeduction,
      "Book": overviewTotals.bookBalanceSalary,
    };

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet(headerInfo);
    worksheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 11 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: 11 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 11 } }, { s: { r: 3, c: 0 }, e: { r: 3, c: 11 } },
    ];
    XLSX.utils.sheet_add_json(worksheet, excelRows, { origin: "A5", skipHeader: false });
    XLSX.utils.sheet_add_json(worksheet, [grandTotalRow], { origin: -1, skipHeader: true });
    worksheet["!cols"] = [
      { wch: 6 }, { wch: 10 }, { wch: 25 }, { wch: 12 }, { wch: 10 }, { wch: 12 },
      { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 14 }, { wch: 16 },
    ];

    const range = XLSX.utils.decode_range(worksheet["!ref"]);
    for (let C = range.s.c; C <= range.e.c; ++C) {
      const headerCell = XLSX.utils.encode_cell({ r: 4, c: C });
      if (worksheet[headerCell]) worksheet[headerCell].s = { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "334155" } }, alignment: { horizontal: "center" } };
      const totalCell = XLSX.utils.encode_cell({ r: range.e.r, c: C });
      if (worksheet[totalCell]) worksheet[totalCell].s = { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "0F172A" } } };
    }
    XLSX.utils.book_append_sheet(workbook, worksheet, "Salary Report");
    XLSX.writeFile(workbook, `Salary_Report_${displayMonth.replace(/\s+/g, '_')}.xlsx`);
  };

  const handleExportExcelEPF = () => {
    if (filteredEpfData.length === 0) return alert("No data to export!");
    const companyName = companySettings.name?.toUpperCase() || "COMPANY NAME";
    const headerInfo = [
      [{ v: companyName, s: { font: { bold: true, sz: 14 }, alignment: { horizontal: "center" } } }],
      [{ v: "EPF CONTRIBUTION REPORT", s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" } } }],
      [{ v: `Month: ${displayMonth}`, s: { font: { italic: true }, alignment: { horizontal: "center" } } }],
      [{ v: `Branch: ${selectedLabels.branch} | Dept: ${selectedLabels.dept} | Salary: ${selectedLabels.salaryType} | Payment Method: ${selectedLabels.payMethod} | Type: ${reportType.toUpperCase()}`, s: { alignment: { horizontal: "center" } } }],
      [{ v: `Cheque No: ${epfChequeNo || '-'} | Bank and Branch: ${epfBankBranch || '-'}` }],
      [],
    ];

    const excelRows = filteredEpfData.map((emp, idx) => ({
      "No": idx + 1,
      "Employee's Name": epfEmployeeName(emp),
      "National ID No": emp.nic || "-",
      "Member No": emp.epf_no || "-",
      "Contribution Total": safeNum(emp.totalContribution),
      "Employer": safeNum(emp.employerEPF),
      "Employee": safeNum(emp.employeeEPF),
      "Total Earnings (Rs)": emp.contributionBase == null || emp.contributionBase === '' ? '—' : safeNum(emp.contributionBase),
    }));

    const grandTotalRow = {
      "No": "TOTAL", "Employee's Name": "", "National ID No": "", "Member No": "",
      "Contribution Total": totalsEPF.total, "Employer": totalsEPF.erEPF, "Employee": totalsEPF.empEPF,
      "Total Earnings (Rs)": totalsEPF.earnings == null ? '—' : totalsEPF.earnings,
    };

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet(headerInfo);
    worksheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 7 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 7 } }, { s: { r: 3, c: 0 }, e: { r: 3, c: 7 } },
      { s: { r: 4, c: 0 }, e: { r: 4, c: 7 } },
    ];
    XLSX.utils.sheet_add_json(worksheet, excelRows, { origin: "A7", skipHeader: false });
    XLSX.utils.sheet_add_json(worksheet, [grandTotalRow], { origin: -1, skipHeader: true });
    worksheet["!cols"] = [{ wch: 8 }, { wch: 30 }, { wch: 18 }, { wch: 13 }, { wch: 19 }, { wch: 17 }, { wch: 17 }, { wch: 20 }];

    const range = XLSX.utils.decode_range(worksheet["!ref"]);
    for (let C = range.s.c; C <= range.e.c; ++C) {
      const headerCell = XLSX.utils.encode_cell({ r: 6, c: C });
      if (worksheet[headerCell]) worksheet[headerCell].s = { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "334155" } }, alignment: { horizontal: "center" } };
      const totalCell = XLSX.utils.encode_cell({ r: range.e.r, c: C });
      if (worksheet[totalCell]) worksheet[totalCell].s = { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: C === 7 ? "312E81" : "0F172A" } }, alignment: { horizontal: C > 4 ? "right" : "center" } };
    }
    XLSX.utils.book_append_sheet(workbook, worksheet, "EPF Report");
    XLSX.writeFile(workbook, `EPF_Report_${displayMonth.replace(/\s+/g, '_')}.xlsx`);
  };

  const handleExportExcelETF = () => {
    if (filteredEtfData.length === 0) return alert("No data to export!");
    const companyName = companySettings.name?.toUpperCase() || "COMPANY NAME";
    const headerInfo = [
      [{ v: companyName, s: { font: { bold: true, sz: 14 }, alignment: { horizontal: "center" } } }],
      [{ v: "ETF CONTRIBUTION REPORT (3%)", s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" } } }],
      [{ v: `Month: ${displayMonth}`, s: { font: { italic: true }, alignment: { horizontal: "center" } } }],
      [{ v: `Branch: ${selectedLabels.branch} | Dept: ${selectedLabels.dept} | Salary: ${selectedLabels.salaryType} | Payment: ${selectedLabels.payMethod}`, s: { alignment: { horizontal: "center" } } }],
      [],
    ];

    const excelRows = filteredEtfData.map((emp, idx) => ({
      "#": idx + 1, "Emp No": emp.employee_id, "EPF No": emp.epf_no || "-", "Employee Name": `${getFirstNameInitials(emp.first_name)}.${emp.last_name}`,
      "Working Days/ Shifts": safeNum(emp.worked_days), "ETF 3%": safeNum(emp.employeeETF), "Designation": emp.position || "-", "NIC": emp.nic || "-",
    }));

    const grandTotalRow = {
      "#": "GRAND TOTAL", "Emp No": "", "EPF No": "", "Employee Name": "", "Working Days/ Shifts": totalsETF.days,
      "ETF 3%": totalsETF.totalETF, "Designation": "", "NIC": "",
    };

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet(headerInfo);
    worksheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 7 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 7 } }, { s: { r: 3, c: 0 }, e: { r: 3, c: 7 } },
    ];
    XLSX.utils.sheet_add_json(worksheet, excelRows, { origin: "A6", skipHeader: false });
    XLSX.utils.sheet_add_json(worksheet, [grandTotalRow], { origin: -1, skipHeader: true });
    worksheet["!cols"] = [{ wch: 6 }, { wch: 10 }, { wch: 10 }, { wch: 25 }, { wch: 12 }, { wch: 15 }, { wch: 20 }, { wch: 18 }];

    const range = XLSX.utils.decode_range(worksheet["!ref"]);
    for (let C = range.s.c; C <= range.e.c; ++C) {
      const headerCell = XLSX.utils.encode_cell({ r: 5, c: C });
      if (worksheet[headerCell]) worksheet[headerCell].s = { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "334155" } }, alignment: { horizontal: "center" } };
      const totalCell = XLSX.utils.encode_cell({ r: range.e.r, c: C });
      if (worksheet[totalCell]) worksheet[totalCell].s = { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: C === 5 ? "059669" : "0F172A" } }, alignment: { horizontal: C === 5 ? "right" : "center" } };
    }
    XLSX.utils.book_append_sheet(workbook, worksheet, "ETF Report");
    XLSX.writeFile(workbook, `ETF_Report_${displayMonth.replace(/\s+/g, '_')}.xlsx`);
  };

  const handleExportExcel = () => {
    if (activeTab === "overview") handleExportExcelOverview();
    else if (activeTab === "epf") handleExportExcelEPF();
    else if (activeTab === "etf") handleExportExcelETF();
    else {
      handleExportExcelEPF();
      handleExportExcelETF();
    }
  };

  const handlePrintActive = () => {
    if (activeTab === "overview") handlePrintOverview();
    else handlePrint();
  };

  // Shared classes
  const tabBtn = (name) =>
    `flex-1 sm:flex-none px-3 sm:px-6 py-2 text-[11px] sm:text-xs font-black uppercase rounded-lg transition-all whitespace-nowrap ${activeTab === name ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`;
  const typeBtn = (name) =>
    `px-3 sm:px-4 py-1.5 text-[10px] font-black uppercase rounded-lg transition-all whitespace-nowrap ${reportType === name ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`;
  const reportShell = "bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden mb-10";
  const reportBody = "p-3 sm:p-6 lg:p-10 print:p-10 bg-white md:min-h-[1000px] print:min-h-0 text-[11px]";
  const companyHeader = "flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 border-b-2 border-black pb-4";
  const labelsRow = "grid grid-cols-1 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap gap-x-6 gap-y-2 mb-6 text-[10px] uppercase font-bold text-slate-700 border-b pb-4";
  const labelItem = "flex flex-col sm:flex-row sm:gap-2";
  const tableScroll = "hidden lg:block print:block overflow-x-auto print:overflow-visible";
  const permBox = "flex flex-col items-center justify-center text-center p-6 sm:p-12 bg-white rounded-xl shadow-sm border border-slate-200 mt-6 mb-10";

  return (
    <div className="min-h-screen bg-[#f1f5f9] font-sans antialiased">
      {/* Toolbar + filters (same pattern as the Monthly Salary sheet). Sticky only from md up. */}
      <div className="no-print bg-white border-b md:sticky md:top-0 z-50 shadow-sm">
        <div className="w-full px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Button onClick={() => navigate(-1)} variant="ghost" size="icon" className="h-9 w-9 shrink-0 border rounded-md">
              <ArrowLeft size={18} className="text-slate-600" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black tracking-tight text-slate-900 uppercase truncate">EPF & ETF Report</h1>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">Payroll Management System</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            {activeTab === "epf" && (
              <div className="flex bg-slate-100 p-1 rounded-xl">
                <button onClick={() => setReportType("epf")} className={typeBtn("epf")}>EPF Staff</button>
                <button onClick={() => setReportType("non_epf")} className={typeBtn("non_epf")}>Non-EPF</button>
              </div>
            )}
            {/* Filters toggle: phones & tablets only */}
            <Button
              onClick={() => setShowFilters(v => !v)}
              variant="outline"
              className="lg:hidden h-9 px-3 text-[12px] font-bold gap-2"
              aria-expanded={showFilters}
            >
              <SlidersHorizontal size={16} />
              <span className="hidden sm:inline">FILTERS</span>
            </Button>
            <Button onClick={handleExportExcel} variant="outline" className="h-9 px-3 sm:px-4 text-emerald-600 border-emerald-600 hover:bg-emerald-50 text-[12px] font-bold gap-2" aria-label="Export Excel">
              <FileSpreadsheet size={16} /> <span className="hidden sm:inline">EXPORT EXCEL</span>
            </Button>
            <Button onClick={handlePrintActive} className="h-9 px-3 sm:px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-[12px] font-bold gap-2" aria-label="Print">
              <Printer size={16} /> <span className="hidden sm:inline">PRINT</span>
            </Button>
          </div>
        </div>

        {/* Filters */}
        <div
          className={`${showFilters ? "block" : "hidden"} lg:block report-filter-bar w-full px-3 sm:px-6 py-2.5 bg-white border-t border-slate-100`}
        >
          <ReportFilter
            branches={branches} departments={departments} selectedBranch={branchId}
            selectedDepartment={departmentId} paymentMethods={paymentMethods}
            selectedPaymentMethod={paymentMethodId} onPaymentMethodChange={setPaymentMethodId}
            fromDate={fromDate} toDate={toDate}
            onBranchChange={setBranchId} onDepartmentChange={setDepartmentId}
            onFromDateChange={setFromDate} onToDateChange={setToDate}
            searchTerm={searchTerm} onSearchChange={setSearchTerm}
            selectedSalaryType={salaryTypeId} onSalaryTypeChange={setSalaryTypeId}
          />
        </div>
      </div>

      <main className="max-w-[1600px] mx-auto p-3 sm:p-6 space-y-4">
        {/* TABS: full width on phones, compact on larger screens */}
        <div className="flex bg-slate-200 p-1 rounded-xl w-full sm:w-max max-w-full overflow-x-auto no-print">
          {hasBothTabs && <button onClick={() => setActiveTab("overview")} className={tabBtn("overview")}>Overview</button>}
          {hasEpfTab && <button onClick={() => setActiveTab("epf")} className={tabBtn("epf")}>EPF Report</button>}
          {hasEtfTab && <button onClick={() => setActiveTab("etf")} className={tabBtn("etf")}>ETF Report</button>}
        </div>

        {/* OVERVIEW TAB — SALARY REPORT matching the paper template */}
        {activeTab === "overview" && (
          (canViewEpf && canViewEtf) ? (
            <div className={reportShell}>
              <div ref={overviewPrintRef} className={reportBody}>
                <div className="mb-6">
                  <div className={companyHeader}>
                    <div className="min-w-0">
                      <h2 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tighter uppercase break-words">{companySettings.name}</h2>
                      <p className="font-bold text-slate-500 text-xs break-words">{companySettings.address}</p>
                    </div>
                    <div className="sm:text-right uppercase">
                      <span className="inline-block bg-black text-white px-3 py-1 font-black text-[10px]">SALARY REPORT</span>
                      <p className="mt-2 font-black text-slate-900">SALARIES FOR THE MONTH OF {displayMonth}</p>
                    </div>
                  </div>
                </div>

                {/* Mobile cards */}
                <MobileCardList
                  rows={overviewData}
                  idOf={(e) => e.employee_id}
                  titleOf={(e) => `${getFirstNameInitials(e.first_name)}.${e.last_name}`}
                  subtitleOf={(e) => `EPF No: ${e.epf_no || "-"}`}
                  sortOptions={OVERVIEW_SORT_OPTIONS}
                  sortConfig={sortConfigOverview}
                  onSort={handleSortOverview}
                  fields={(e) => [
                    { key: "sal", label: "EPF Salary", value: formatCur(e.epfSalary) },
                    { key: "ad", label: "Abs Ded (days)", value: e.absDays || 0 },
                    { key: "aa", label: "Abs Ded (amount)", value: formatCur(e.absAmount) },
                    { key: "net", label: "EPF Salary Net", value: formatCur(e.epfSalaryNet) },
                    { key: "e12", label: "EPF 12%", value: formatCur(e.epf12) },
                    { key: "t3", label: "ETF 3%", value: formatCur(e.etf3) },
                    { key: "e8", label: "EPF 8%", value: formatCur(e.epf8) },
                    { key: "tot", label: "Total", value: formatCur(e.totalDeduction) },
                    { key: "book", label: "Book", value: formatCur(e.bookBalanceSalary), tone: "net", span2: true },
                  ]}
                  totals={[
                    { key: "sal", label: "EPF Salary", value: formatCur(overviewTotals.epfSalary) },
                    { key: "aa", label: "Abs Ded (amount)", value: formatCur(overviewTotals.absAmount) },
                    { key: "net", label: "EPF Salary Net", value: formatCur(overviewTotals.epfSalaryNet) },
                    { key: "e12", label: "EPF 12%", value: formatCur(overviewTotals.epf12) },
                    { key: "t3", label: "ETF 3%", value: formatCur(overviewTotals.etf3) },
                    { key: "e8", label: "EPF 8%", value: formatCur(overviewTotals.epf8) },
                    { key: "tot", label: "Total", value: formatCur(overviewTotals.totalDeduction) },
                    { key: "book", label: "Book", value: formatCur(overviewTotals.bookBalanceSalary), tone: "net" },
                  ]}
                />

                {/* Table (md and up, and print) */}
                <div className={tableScroll}>
                  <table className="w-full min-w-[1000px] print:min-w-0 border-collapse border border-black">
                    <thead>
                      {/* Column header row 1 */}
                      <tr className="bg-white text-slate-900 font-black uppercase text-center">
                        <th rowSpan={2} className="border border-black p-1 w-10">S/L</th>
                        <SortableTh sortKey="epf_no" currentSortKey={sortConfigOverview.key} currentDirection={sortConfigOverview.direction} onSort={handleSortOverview} align="center" rowSpan={2} className="border border-black p-1 w-16 text-center">EPF No</SortableTh>
                        <SortableTh sortKey="employee_name" currentSortKey={sortConfigOverview.key} currentDirection={sortConfigOverview.direction} onSort={handleSortOverview} align="left" rowSpan={2} className="border border-black p-1 text-left">Name</SortableTh>
                        <SortableTh sortKey="epfSalary" currentSortKey={sortConfigOverview.key} currentDirection={sortConfigOverview.direction} onSort={handleSortOverview} align="center" className="border border-black p-1">EPF</SortableTh>
                        <th colSpan={2} className="border border-black p-1">Abs Ded</th>
                        <SortableTh sortKey="epfSalaryNet" currentSortKey={sortConfigOverview.key} currentDirection={sortConfigOverview.direction} onSort={handleSortOverview} align="center" className="border border-black p-1">EPF Salary</SortableTh>
                        <th rowSpan={2} className="border border-black p-1 w-6"></th>
                        <SortableTh sortKey="epf12" currentSortKey={sortConfigOverview.key} currentDirection={sortConfigOverview.direction} onSort={handleSortOverview} align="center" rowSpan={2} className="border border-black p-1">EPF 12%</SortableTh>
                        <SortableTh sortKey="etf3" currentSortKey={sortConfigOverview.key} currentDirection={sortConfigOverview.direction} onSort={handleSortOverview} align="center" rowSpan={2} className="border border-black p-1">ETF 3%</SortableTh>
                        <SortableTh sortKey="epf8" currentSortKey={sortConfigOverview.key} currentDirection={sortConfigOverview.direction} onSort={handleSortOverview} align="center" rowSpan={2} className="border border-black p-1">EPF 8%</SortableTh>
                        <SortableTh sortKey="totalDeduction" currentSortKey={sortConfigOverview.key} currentDirection={sortConfigOverview.direction} onSort={handleSortOverview} align="center" rowSpan={2} className="border border-black p-1">Total</SortableTh>
                        <SortableTh sortKey="bookBalanceSalary" currentSortKey={sortConfigOverview.key} currentDirection={sortConfigOverview.direction} onSort={handleSortOverview} align="center" rowSpan={2} className="border border-black p-1">Book</SortableTh>
                      </tr>
                      {/* Column header row 2 — only the 4 sub-headers under the non-rowspan columns above */}
                      <tr className="bg-white text-slate-900 font-black uppercase text-center">
                        <SortableTh sortKey="epfSalary" currentSortKey={sortConfigOverview.key} currentDirection={sortConfigOverview.direction} onSort={handleSortOverview} align="center" className="border border-black p-1">Salary</SortableTh>
                        <SortableTh sortKey="absDays" currentSortKey={sortConfigOverview.key} currentDirection={sortConfigOverview.direction} onSort={handleSortOverview} align="center" className="border border-black p-1">In days</SortableTh>
                        <SortableTh sortKey="absAmount" currentSortKey={sortConfigOverview.key} currentDirection={sortConfigOverview.direction} onSort={handleSortOverview} align="center" className="border border-black p-1">In Amount</SortableTh>
                        <SortableTh sortKey="epfSalaryNet" currentSortKey={sortConfigOverview.key} currentDirection={sortConfigOverview.direction} onSort={handleSortOverview} align="center" className="border border-black p-1">Net</SortableTh>
                      </tr>
                    </thead>
                    <tbody>
                      {overviewData.map((emp, idx) => (
                        <tr key={emp.employee_id} className="font-bold text-slate-800 hover:bg-slate-50">
                          <td className="border border-black p-1 text-center text-slate-400">{idx + 1}</td>
                          <td className="border border-black p-1 text-center">{emp.epf_no || "-"}</td>
                          <td className="border border-black p-1 uppercase">{getFirstNameInitials(emp.first_name)}.{emp.last_name}</td>
                          <td className="border border-black p-1 text-right font-mono">{formatCur(emp.epfSalary)}</td>
                          <td className="border border-black p-1 text-center">{emp.absDays || 0}</td>
                          <td className="border border-black p-1 text-right font-mono">{formatCur(emp.absAmount)}</td>
                          <td className="border border-black p-1 text-right font-mono">{formatCur(emp.epfSalaryNet)}</td>
                          <td className="border border-black p-1"></td>
                          <td className="border border-black p-1 text-right font-mono">{formatCur(emp.epf12)}</td>
                          <td className="border border-black p-1 text-right font-mono">{formatCur(emp.etf3)}</td>
                          <td className="border border-black p-1 text-right font-mono">{formatCur(emp.epf8)}</td>
                          <td className="border border-black p-1 text-right font-mono">{formatCur(emp.totalDeduction)}</td>
                          <td className="border border-black p-1 text-right font-mono bg-slate-50">{formatCur(emp.bookBalanceSalary)}</td>
                        </tr>
                      ))}
                      <tr className="bg-black text-white font-black">
                        <td colSpan={3} className="p-2 text-right uppercase tracking-widest text-xs">Grand Totals</td>
                        <td className="p-1 text-right font-mono border-l border-slate-700">{formatCur(overviewTotals.epfSalary)}</td>
                        <td className="p-1 border-l border-slate-700"></td>
                        <td className="p-1 text-right font-mono border-l border-slate-700">{formatCur(overviewTotals.absAmount)}</td>
                        <td className="p-1 text-right font-mono border-l border-slate-700">{formatCur(overviewTotals.epfSalaryNet)}</td>
                        <td className="p-1 border-l border-slate-700"></td>
                        <td className="p-1 text-right font-mono border-l border-slate-700">{formatCur(overviewTotals.epf12)}</td>
                        <td className="p-1 text-right font-mono border-l border-slate-700">{formatCur(overviewTotals.etf3)}</td>
                        <td className="p-1 text-right font-mono border-l border-slate-700">{formatCur(overviewTotals.epf8)}</td>
                        <td className="p-1 text-right font-mono border-l border-slate-700">{formatCur(overviewTotals.totalDeduction)}</td>
                        <td className="p-1 text-right font-mono border-l border-slate-700">{formatCur(overviewTotals.bookBalanceSalary)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className={permBox}>
              <h3 className="text-lg font-bold text-slate-700">View Permission Required</h3>
              <p className="text-slate-500 mt-2">You need View permission for both EPF and ETF to see the Overview Report.</p>
            </div>
          )
        )}

        {/* EPF TAB CONTENT */}
        {activeTab === "epf" && (
          canViewEpf ? (
            <div className={reportShell}>
              <div ref={printRef} className={reportBody}>
                <div className="mb-6">
                  <div className={companyHeader}>
                    <div className="min-w-0">
                      <h2 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tighter uppercase break-words">{companySettings.name}</h2>
                      <p className="font-bold text-slate-500 text-xs break-words">{companySettings.address}</p>
                    </div>
                    <div className="sm:text-right uppercase">
                      <span className="inline-block bg-black text-white px-3 py-1 font-black text-[10px]">EPF REPORT</span>
                      <p className="mt-2 font-black text-slate-900">MONTH: {displayMonth}</p>
                    </div>
                  </div>
                  <div className={`${labelsRow} pt-4`}>
                    <div className={labelItem}><span>Branch:</span><span className="text-black break-words">{selectedLabels.branch}</span></div>
                    <div className={labelItem}><span>Department:</span><span className="text-black break-words">{selectedLabels.dept}</span></div>
                    <div className={labelItem}><span>Salary:</span><span className="text-black break-words">{selectedLabels.salaryType}</span></div>
                    <div className={labelItem}><span>Payment:</span><span className="text-black break-words">{selectedLabels.payMethod}</span></div>
                    <div className={labelItem}><span>Type:</span><span className="text-black break-words">{reportType.replace('_', ' ')}</span></div>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs text-slate-700">
                    <label>Cheque No: <input aria-label="Cheque number" value={epfChequeNo} onChange={e => setEpfChequeNo(e.target.value)} className="print:hidden ml-1 rounded border border-slate-300 px-2 py-1" placeholder="Optional" /><span className="hidden print:inline"> {epfChequeNo || '—'}</span></label>
                    <label>Bank and Branch: <input aria-label="Bank and branch" value={epfBankBranch} onChange={e => setEpfBankBranch(e.target.value)} className="print:hidden ml-1 rounded border border-slate-300 px-2 py-1" placeholder="Optional" /><span className="hidden print:inline"> {epfBankBranch || '—'}</span></label>
                  </div>
                  <p className="mt-2 text-[10px] text-slate-500">Total earnings show the recorded EPF contribution base. Cheque details are for this report only and are not saved.</p>
                  {totalsEPF.earnings == null && <p className="mt-1 text-xs text-amber-700">Earnings unavailable for one or more records; total earnings cannot be calculated.</p>}
                </div>

                {/* Mobile cards */}
                <MobileCardList
                  rows={filteredEpfData}
                  idOf={(e) => e.employee_id}
                  titleOf={epfEmployeeName}
                  subtitleOf={(e) => `Member No: ${e.epf_no || "-"}`}
                  sortOptions={EPF_SORT_OPTIONS}
                  sortConfig={sortConfigEPF}
                  onSort={handleSortEPF}
                  selectedIds={selectedEmployeesEPF}
                  onToggle={(id) => setSelectedEmployeesEPF(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id])}
                  onSelectAll={(checked) => setSelectedEmployeesEPF(checked ? epfData.map(x => x.employee_id) : [])}
                  allSelected={epfData.length > 0 && selectedEmployeesEPF.length === epfData.length}
                  fields={(e) => [
                    { key: "nic", label: "National ID No", value: e.nic || "-" },
                    { key: "member", label: "Member No", value: e.epf_no || "-" },
                    { key: "total", label: "Total Contribution", value: formatCur(e.totalContribution), tone: "blue" },
                    { key: "employer", label: "Employer Contribution", value: formatCur(e.employerEPF) },
                    { key: "employee", label: "Employee Contribution", value: formatCur(e.employeeEPF) },
                    { key: "earnings", label: "Total Earnings (Rs)", value: formatEarnings(e.contributionBase), tone: "net" },
                  ]}
                  totals={[
                    { key: "total", label: "Total Contribution", value: formatCur(totalsEPF.total), tone: "blue" },
                    { key: "employer", label: "Employer Contribution", value: formatCur(totalsEPF.erEPF) },
                    { key: "employee", label: "Employee Contribution", value: formatCur(totalsEPF.empEPF) },
                    { key: "earnings", label: "Total Earnings (Rs)", value: formatEarnings(totalsEPF.earnings), tone: "net" },
                  ]}
                />

                {/* Table (md and up, and print) */}
                <div className={tableScroll}>
                  <table className="w-full min-w-[900px] print:min-w-0 border-collapse border border-black">
                    <thead>
                      <tr className="bg-white text-slate-900 font-black uppercase tracking-tighter">
                        <th rowSpan={2} className="border border-black p-2 w-8 text-center print:hidden">
                          <input type="checkbox" className="accent-black" onChange={(e) => setSelectedEmployeesEPF(e.target.checked ? epfData.map(x => x.employee_id) : [])} />
                        </th>
                        <th rowSpan={2} className="border border-black p-2 w-8 text-center">No</th>
                        <SortableTh rowSpan={2} sortKey="employee_name" currentSortKey={sortConfigEPF.key} currentDirection={sortConfigEPF.direction} onSort={handleSortEPF} align="left" className="border border-black p-2 text-left">Employee's Name</SortableTh>
                        <SortableTh rowSpan={2} sortKey="nic" currentSortKey={sortConfigEPF.key} currentDirection={sortConfigEPF.direction} onSort={handleSortEPF} align="left" className="border border-black p-2 text-left">National ID No</SortableTh>
                        <SortableTh rowSpan={2} sortKey="epf_no" currentSortKey={sortConfigEPF.key} currentDirection={sortConfigEPF.direction} onSort={handleSortEPF} align="center" className="border border-black p-2 text-center">Member No</SortableTh>
                        <th colSpan={3} className="border border-black p-2 text-center">Contribution</th>
                        <SortableTh rowSpan={2} sortKey="contributionBase" currentSortKey={sortConfigEPF.key} currentDirection={sortConfigEPF.direction} onSort={handleSortEPF} align="right" className="border border-black p-2 text-right">Total Earnings (Rs)</SortableTh>
                      </tr>
                      <tr className="bg-white text-slate-900 font-black uppercase">
                        <SortableTh sortKey="totalContribution" currentSortKey={sortConfigEPF.key} currentDirection={sortConfigEPF.direction} onSort={handleSortEPF} align="right" className="border border-black p-2 text-right">Total</SortableTh>
                        <SortableTh sortKey="employerEPF" currentSortKey={sortConfigEPF.key} currentDirection={sortConfigEPF.direction} onSort={handleSortEPF} align="right" className="border border-black p-2 text-right">Employer</SortableTh>
                        <SortableTh sortKey="employeeEPF" currentSortKey={sortConfigEPF.key} currentDirection={sortConfigEPF.direction} onSort={handleSortEPF} align="right" className="border border-black p-2 text-right">Employee</SortableTh>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEpfData.map((emp, idx) => (
                        <tr key={emp.employee_id} className="font-bold text-slate-800 hover:bg-slate-50">
                          <td className="border border-black p-2 text-center print:hidden">
                            <input type="checkbox" className="accent-black" checked={selectedEmployeesEPF.includes(emp.employee_id)}
                              onChange={() => setSelectedEmployeesEPF(prev => prev.includes(emp.employee_id) ? prev.filter(i => i !== emp.employee_id) : [...prev, emp.employee_id])} />
                          </td>
                          <td className="border border-black p-2 text-center text-slate-400">{idx + 1}</td>
                          <td className="border border-black p-2 uppercase">{epfEmployeeName(emp)}</td>
                          <td className="border border-black p-2 font-mono uppercase">{emp.nic || '—'}</td>
                          <td className="border border-black p-2 text-center">{emp.epf_no || '—'}</td>
                          <td className="border border-black p-2 text-right font-mono">{formatCur(emp.totalContribution)}</td>
                          <td className="border border-black p-2 text-right font-mono">{formatCur(emp.employerEPF)}</td>
                          <td className="border border-black p-2 text-right font-mono">{formatCur(emp.employeeEPF)}</td>
                          <td className="border border-black p-2 text-right font-mono">{formatEarnings(emp.contributionBase)}</td>
                        </tr>
                      ))}
                      <tr className="bg-white text-black font-black border border-black">
                        <td colSpan={5} className="print:hidden p-3 text-right uppercase tracking-widest text-xs">Total</td>
                        <td colSpan={4} className="hidden print:table-cell p-3 text-right uppercase tracking-widest text-xs">Total</td>
                        <td className="p-2 text-right font-mono border-l border-black">{formatCur(totalsEPF.total)}</td>
                        <td className="p-2 text-right font-mono border-l border-black">{formatCur(totalsEPF.erEPF)}</td>
                        <td className="p-2 text-right font-mono border-l border-black">{formatCur(totalsEPF.empEPF)}</td>
                        <td className="p-2 text-right font-mono border-l border-black">{formatEarnings(totalsEPF.earnings)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="hidden print:grid grid-cols-3 gap-12 mt-20">
                  <div className="text-center"><div className="border-b border-black mb-2" /><p className="text-[9px] font-black uppercase">Prepared By</p></div>
                  <div className="text-center"><div className="border-b border-black mb-2" /><p className="text-[9px] font-black uppercase">Verified By</p></div>
                  <div className="text-center"><div className="border-b border-black mb-2" /><p className="text-[9px] font-black uppercase">Managing Director</p></div>
                </div>
              </div>
            </div>
          ) : (
            <div className={permBox}>
              <h3 className="text-lg font-bold text-slate-700">View Permission Required</h3>
              <p className="text-slate-500 mt-2">You have Manage permission, but you need View permission to see the EPF Report data.</p>
            </div>
          )
        )}

        {/* ETF TAB CONTENT */}
        {activeTab === "etf" && (
          canViewEtf ? (
            <div className={reportShell}>
              <div ref={printRef} className={reportBody}>
                <div className="mb-6">
                  <div className={companyHeader}>
                    <div className="min-w-0">
                      <h2 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tighter uppercase break-words">{companySettings.name}</h2>
                      <p className="font-bold text-slate-500 text-xs break-words">{companySettings.address}</p>
                    </div>
                    <div className="sm:text-right uppercase">
                      <span className="inline-block bg-black text-white px-3 py-1 font-black text-[10px]">ETF REPORT (3%)</span>
                      <p className="mt-2 font-black text-slate-900">MONTH: {displayMonth}</p>
                    </div>
                  </div>
                  <div className={`${labelsRow} pt-4`}>
                    <div className={labelItem}><span>Branch:</span><span className="text-black break-words">{selectedLabels.branch}</span></div>
                    <div className={labelItem}><span>Department:</span><span className="text-black break-words">{selectedLabels.dept}</span></div>
                    <div className={labelItem}><span>Salary:</span><span className="text-black break-words">{selectedLabels.salaryType}</span></div>
                    <div className={labelItem}><span>Payment:</span><span className="text-black break-words">{selectedLabels.payMethod}</span></div>
                  </div>
                </div>

                {/* Mobile cards */}
                <MobileCardList
                  rows={filteredEtfData}
                  idOf={(e) => e.employee_id}
                  titleOf={(e) => `${getFirstNameInitials(e.first_name)}.${e.last_name}`}
                  subtitleOf={(e) => `Emp No: ${e.employee_id} · EPF No: ${e.epf_no || "-"}`}
                  sortOptions={ETF_SORT_OPTIONS}
                  sortConfig={sortConfigETF}
                  onSort={handleSortETF}
                  selectedIds={selectedEmployeesETF}
                  onToggle={(id) => setSelectedEmployeesETF(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id])}
                  onSelectAll={(checked) => setSelectedEmployeesETF(checked ? etfData.map(x => x.employee_id) : [])}
                  allSelected={etfData.length > 0 && selectedEmployeesETF.length === etfData.length}
                  fields={(e) => [
                    { key: "days", label: "Working Days/ Shifts", value: e.worked_days },
                    { key: "etf", label: "ETF 3%", value: formatCur(e.employeeETF), tone: "emerald" },
                    { key: "pos", label: "Designation", value: e.position || "-" },
                    { key: "nic", label: "NIC", value: e.nic || "-" },
                  ]}
                  totals={[
                    { key: "days", label: "Working Days", value: totalsETF.days },
                    { key: "etf", label: "ETF 3%", value: formatCur(totalsETF.totalETF), tone: "emerald" },
                  ]}
                />

                {/* Table (md and up, and print) */}
                <div className={tableScroll}>
                  <table className="w-full min-w-[800px] print:min-w-0 border-collapse border border-black">
                    <thead>
                      <tr className="bg-slate-50 text-slate-900 font-black uppercase tracking-tighter">
                        <th className="border border-black p-2 w-8 text-center no-print">
                          <input type="checkbox" onChange={(e) => setSelectedEmployeesETF(e.target.checked ? etfData.map(x => x.employee_id) : [])} />
                        </th>
                        <th className="border border-black p-2 w-8 text-center">#</th>
                        <SortableTh sortKey="employee_id" currentSortKey={sortConfigETF.key} currentDirection={sortConfigETF.direction} onSort={handleSortETF} align="center" className="border border-black p-2 w-12 text-center">Emp No</SortableTh>
                        <SortableTh sortKey="epf_no" currentSortKey={sortConfigETF.key} currentDirection={sortConfigETF.direction} onSort={handleSortETF} align="center" className="border border-black p-2 w-12 text-center">EPF No</SortableTh>
                        <SortableTh sortKey="employee_name" currentSortKey={sortConfigETF.key} currentDirection={sortConfigETF.direction} onSort={handleSortETF} align="left" className="border border-black p-2 text-left">Employee Name</SortableTh>
                        <SortableTh sortKey="worked_days" currentSortKey={sortConfigETF.key} currentDirection={sortConfigETF.direction} onSort={handleSortETF} align="center" className="border border-black p-2 text-center">Working Days/ Shifts</SortableTh>
                        <SortableTh sortKey="employeeETF" currentSortKey={sortConfigETF.key} currentDirection={sortConfigETF.direction} onSort={handleSortETF} align="right" className="border border-black p-2 text-right bg-emerald-50 text-emerald-700">ETF 3%</SortableTh>
                        <SortableTh sortKey="position" currentSortKey={sortConfigETF.key} currentDirection={sortConfigETF.direction} onSort={handleSortETF} align="left" className="border border-black p-2 text-left">Designation</SortableTh>
                        <SortableTh sortKey="nic" currentSortKey={sortConfigETF.key} currentDirection={sortConfigETF.direction} onSort={handleSortETF} align="right" className="border border-black p-2 text-right">NIC</SortableTh>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEtfData.map((emp, idx) => (
                        <tr key={emp.employee_id} className="font-bold text-slate-800 hover:bg-slate-50">
                          <td className="border border-black p-2 text-center no-print">
                            <input type="checkbox" checked={selectedEmployeesETF.includes(emp.employee_id)}
                              onChange={() => setSelectedEmployeesETF(prev => prev.includes(emp.employee_id) ? prev.filter(i => i !== emp.employee_id) : [...prev, emp.employee_id])} />
                          </td>
                          <td className="border border-black p-2 text-center text-slate-400">{idx + 1}</td>
                          <td className="border border-black p-2 text-center">{emp.employee_id}</td>
                          <td className="border border-black p-2 text-center">{emp.epf_no || "-"}</td>
                          <td className="border border-black p-2 uppercase">{getFirstNameInitials(emp.first_name)}.{emp.last_name}</td>
                          <td className="border border-black p-2 text-center">{emp.worked_days}</td>
                          <td className="border border-black p-2 text-right font-mono text-emerald-700">{formatCur(emp.employeeETF)}</td>
                          <td className="border border-black p-2">{emp.position}</td>
                          <td className="border border-black p-2 text-right font-mono uppercase">{emp.nic}</td>
                        </tr>
                      ))}
                      <tr className="bg-black text-white font-black">
                        <td colSpan={5} className="p-3 text-right uppercase tracking-widest text-xs">Grand Totals</td>
                        <td className="p-2 text-center font-mono border-l border-slate-700">{totalsETF.days}</td>
                        <td className="p-2 text-right font-mono bg-emerald-600 border-l border-slate-700">{formatCur(totalsETF.totalETF)}</td>
                        <td colSpan={2} className="p-2"></td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="hidden print:grid grid-cols-3 gap-12 mt-20">
                  <div className="text-center"><div className="border-b border-black mb-2" /><p className="text-[9px] font-black uppercase">Prepared By</p></div>
                  <div className="text-center"><div className="border-b border-black mb-2" /><p className="text-[9px] font-black uppercase">Verified By</p></div>
                  <div className="text-center"><div className="border-b border-black mb-2" /><p className="text-[9px] font-black uppercase">Approved By</p></div>
                </div>
              </div>
            </div>
          ) : (
            <div className={permBox}>
              <h3 className="text-lg font-bold text-slate-700">View Permission Required</h3>
              <p className="text-slate-500 mt-2">You have Manage permission, but you need View permission to see the ETF Report data.</p>
            </div>
          )
        )}

      </main>
    </div>
  );
};

export default EpfEtfReport;
