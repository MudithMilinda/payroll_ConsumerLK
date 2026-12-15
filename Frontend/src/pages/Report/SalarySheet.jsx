import React, { useRef, useState, useEffect, useMemo } from "react";

import { useReactToPrint } from "react-to-print";
import { Button } from "components/ui/Button";
import { Printer, ArrowLeft, FileSpreadsheet, SlidersHorizontal } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";
import ReportFilter from "components/ReportFilter";
import XLSX from "xlsx-js-style";
import { ColumnSelector } from "components/ui/ColumnSelector";
import { useTableSort, SortableTh } from "utils/useTableSort";

// Tone classes for the mobile card view (light = employee cards, dark = grand-total card)
const LIGHT_TONES = {
  "": "bg-white",
  allow: "bg-emerald-50",
  gross: "bg-slate-100",
  tax: "bg-yellow-50",
  ded: "bg-red-50",
  net: "bg-indigo-50 text-indigo-700",
};
const DARK_TONES = {
  "": "bg-slate-900",
  allow: "bg-emerald-900",
  gross: "bg-slate-800",
  tax: "bg-yellow-800",
  ded: "bg-red-900",
  net: "bg-indigo-950",
};

const salaryPaymentStatus = (status) => String(status || '').trim().toLowerCase() === 'paid' ? 'Paid' : 'Unpaid';
const paymentStatusColor = (status) => salaryPaymentStatus(status) === 'Paid' ? 'text-green-700' : 'text-red-700';

const SalarySheet = () => {
  const navigate = useNavigate();
  const printRef = useRef();

  const [companySettings, setCompanySettings] = useState({});
  const [paysheetData, setPaysheetData] = useState([]);

  // Month Picker
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));

  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [paymentMethods, setPaymentMethods] = useState([]);

  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [paymentMethodId, setPaymentMethodId] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [epfStatus, setEpfStatus] = useState("");
  const [selectedEmployees, setSelectedEmployees] = useState([]);
  const [salaryTypeId, setSalaryTypeId] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");

  // Mobile / tablet: filters are collapsed by default
  const [showFilters, setShowFilters] = useState(false);

  const allAllowanceKeys = useMemo(() => Array.from(new Set(paysheetData.flatMap(emp =>
    emp.allowances ? (Array.isArray(emp.allowances) ? emp.allowances.map(a => a.type) : Object.keys(emp.allowances)) : []
  ))), [paysheetData]);

  const allDeductionKeys = useMemo(() => Array.from(new Set(paysheetData.flatMap(emp =>
    emp.deductions ? (Array.isArray(emp.deductions) ? emp.deductions.map(a => a.type) : Object.keys(emp.deductions)) : []
  ))), [paysheetData]);

  const allColumns = useMemo(() => {
    const cols = [
      { key: "index", label: "#", defaultVisible: true },
      { key: "empId", label: "ID", defaultVisible: true },
      { key: "name", label: "Employee Name", defaultVisible: true },
      { key: "basic", label: "Basic", defaultVisible: true }
    ];

    allAllowanceKeys.forEach(k => {
      cols.push({ key: `allowance_${k}`, label: `Allowance: ${k}`, defaultVisible: true });
    });
    if (allAllowanceKeys.length > 0) {
      cols.push({ key: "totalAllowances", label: "Total Allowances", defaultVisible: true });
    }

    cols.push({ key: "gross", label: "Gross", defaultVisible: true });
    cols.push({ key: "tax", label: "Tax", defaultVisible: true });

    allDeductionKeys.forEach(k => {
      cols.push({ key: `deduction_${k}`, label: `Deduction: ${k}`, defaultVisible: true });
    });
    if (allDeductionKeys.length > 0) {
      cols.push({ key: "totalDeductions", label: "Total Deductions", defaultVisible: true });
    }

    cols.push({ key: "net", label: "Net Pay", defaultVisible: true });
    cols.push({ key: "paymentStatus", label: "Payment Status", defaultVisible: true });

    return cols;
  }, [allAllowanceKeys, allDeductionKeys, companySettings.is_tax]);

  const [visibleColumnKeys, setVisibleColumnKeys] = useState([]);

  useEffect(() => {
    const saved = localStorage.getItem("visible_cols_salary_sheet");
    if (saved) {
      try {
        const savedKeys = JSON.parse(saved);
        const currentKeys = allColumns.map(c => c.key);
        const validSaved = savedKeys.filter(k => currentKeys.includes(k));
        const newKeys = currentKeys.filter(k => !savedKeys.includes(k));
        setVisibleColumnKeys([...validSaved, ...newKeys]);
      } catch (e) {
        setVisibleColumnKeys(allColumns.map(c => c.key));
      }
    } else if (allColumns.length > 0) {
      setVisibleColumnKeys(allColumns.map(c => c.key));
    }
  }, [allColumns]);

  useEffect(() => {
    if (visibleColumnKeys.length > 0) {
      localStorage.setItem("visible_cols_salary_sheet", JSON.stringify(visibleColumnKeys));
    }
  }, [visibleColumnKeys]);

  const dateRange = useMemo(() => {
    if (!selectedMonth) return { start: "", end: "" };
    const [year, month] = selectedMonth.split("-");
    const start = `${selectedMonth}-01`;
    const end = new Date(year, month, 0).toISOString().slice(0, 10);
    return { start, end };
  }, [selectedMonth]);

  // Config Fetch
  useEffect(() => {
    const fetchConfigs = async () => {
      const token = localStorage.getItem("authToken");
      const headers = { Authorization: `Bearer ${token}` };
      try {
        const [branchRes, deptRes, payRes] = await Promise.all([
          axios.get("/branches?feature=reports_monthly_salary", { headers }),
          axios.get("/departments", { headers }),
          axios.get("/payment-method", { headers })
        ]);
        setBranches(Array.isArray(branchRes.data) ? branchRes.data : branchRes.data.data || []);
        setDepartments(Array.isArray(deptRes.data) ? deptRes.data : deptRes.data.data || []);
        setPaymentMethods(Array.isArray(payRes.data) ? payRes.data : payRes.data.data || []);
      } catch (err) { console.error(err); }
    };
    fetchConfigs();
  }, []);

  // Data Fetching logic in SalarySheet.js
  useEffect(() => {
    const fetchPaysheet = async () => {
      try {
        const res = await axios.get("/paysheet", {
          params: {
            branch_id: branchId || undefined,
            department_id: departmentId || undefined,
            payment_method_id: paymentMethodId || undefined,
            salary_type: salaryTypeId || undefined,
            status: paymentStatus || undefined,
            from_date: dateRange.start,
            search: searchTerm || undefined,

            epf_status: epfStatus !== "" ? Number(epfStatus) : undefined,
          },
        });
        setPaysheetData(Array.isArray(res.data?.employees) ? res.data.employees : []);
        setCompanySettings(res.data?.companySettings || {});
      } catch (err) {
        console.error("Failed to load data.");
      }
    };

    if (dateRange.start) fetchPaysheet();
  }, [branchId, departmentId, paymentMethodId, salaryTypeId, paymentStatus, dateRange.start, searchTerm, epfStatus]);

  // Logic: Labels and Totals
  const selectedLabels = useMemo(() => {
    const branch = branches.find(b => b.id.toString() === branchId.toString())?.name || "ALL BRANCHES";
    const dept = departments.find(d => d.id.toString() === departmentId.toString())?.name || "ALL DEPARTMENTS";
    const payMethod = paymentMethods.find(p => p.id.toString() === paymentMethodId.toString())?.name || "ALL METHODS";

    let epf = "ALL STATUS";
    if (epfStatus === "1") epf = "EPF REGISTERED";
    else if (epfStatus === "0") epf = "NON-EPF";

    const salaryType = salaryTypeId || "ALL TYPES";
    const payStatus = paymentStatus ? (paymentStatus === "Paid" ? "PAID SALARY" : "UNPAID SALARY") : "ALL STATUS";

    return { branch, dept, payMethod, epf, salaryType, payStatus };
  }, [branchId, departmentId, paymentMethodId, epfStatus, salaryTypeId, paymentStatus, branches, departments, paymentMethods]);

  const periodDisplay = useMemo(() => {
    if (!selectedMonth) return "";
    const [yearStr, monthStr] = selectedMonth.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr);
    const displayMonthName = new Date(selectedMonth).toLocaleString('default', { month: 'long', year: 'numeric' });

    if (companySettings.salary_start_day && companySettings.salary_end_day) {
      const sDay = Number(companySettings.salary_start_day);
      const eDay = Number(companySettings.salary_end_day);

      if (sDay > eDay) {
        let prevMonth = month - 1;
        let prevYear = year;
        if (prevMonth === 0) {
          prevMonth = 12;
          prevYear -= 1;
        }
        const startMonthStr = new Date(prevYear, prevMonth - 1).toLocaleString('default', { month: 'short' });
        const endMonthStr = new Date(year, month - 1).toLocaleString('default', { month: 'short' });
        return `Period: ${sDay} ${startMonthStr} ${prevYear} - ${eDay} ${endMonthStr} ${year}`;
      } else {
        const monthName = new Date(year, month - 1).toLocaleString('default', { month: 'short' });
        return `Period: ${sDay} ${monthName} - ${eDay} ${monthName} ${year}`;
      }
    }
    return `Month: ${displayMonthName}`;
  }, [selectedMonth, companySettings.salary_start_day, companySettings.salary_end_day]);

  const currentViewData = useMemo(() => {
    return selectedEmployees.length > 0 ? paysheetData.filter(e => selectedEmployees.includes(e.id)) : paysheetData;
  }, [selectedEmployees, paysheetData]);

  const getAmount = (objOrArr, key) => {
    if (!objOrArr) return 0;
    if (Array.isArray(objOrArr)) {
      return objOrArr
        .filter(i => i.type === key)
        .reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
    }
    return Number(objOrArr[key]) || 0;
  };

  // Sri Lanka APIT (Annual Progressive Income Tax) Calculation
  const calculateTax = (grossSalary) => {
    if (!companySettings.is_tax) return 0;

    const salary = Number(grossSalary) || 0;

    if (salary <= 150000) {
      return 0; // Relief from Tax
    } else if (salary <= 233333) {
      return Math.max(0, (salary * 0.06) - 9000);
    } else if (salary <= 275000) {
      return Math.max(0, (salary * 0.18) - 37000);
    } else if (salary <= 316667) {
      return Math.max(0, (salary * 0.24) - 53500);
    } else if (salary <= 358333) {
      return Math.max(0, (salary * 0.30) - 72500);
    } else {
      return Math.max(0, (salary * 0.36) - 94000);
    }
  };

  const calculateEmpTotals = (emp) => {
    const totalAllowances = allAllowanceKeys.reduce((s, k) => s + getAmount(emp.allowances, k), 0);
    const totalDeductions = allDeductionKeys.reduce((s, k) => s + getAmount(emp.deductions, k), 0);
    const basic = Number(emp.basicSalary) || 0;
    const gross = basic + totalAllowances;
    const backendTax = Number(emp.taxAmount) || 0;
    const tax = backendTax > 0 ? backendTax : calculateTax(gross);
    return {
      totalAllowances,
      totalDeductions,
      gross,
      tax,
      totalDeductionsWithTax: totalDeductions + tax,
      net: gross - tax - totalDeductions,
      basic
    };
  };

  const sortValueGetters = useMemo(() => {
    const getters = {
      empId: (emp) => emp.employeeCode,
      name: (emp) => emp.name,
      basic: (emp) => calculateEmpTotals(emp).basic,
      totalAllowances: (emp) => calculateEmpTotals(emp).totalAllowances,
      gross: (emp) => calculateEmpTotals(emp).gross,
      tax: (emp) => calculateEmpTotals(emp).tax,
      totalDeductions: (emp) => calculateEmpTotals(emp).totalDeductionsWithTax,
      net: (emp) => calculateEmpTotals(emp).net,
      paymentStatus: (emp) => salaryPaymentStatus(emp.status),
    };

    allAllowanceKeys.forEach((key) => {
      getters[`allowance_${key}`] = (emp) => getAmount(emp.allowances, key);
    });
    allDeductionKeys.forEach((key) => {
      getters[`deduction_${key}`] = (emp) => getAmount(emp.deductions, key);
    });

    return getters;
  }, [allAllowanceKeys, allDeductionKeys]);

  const {
    sortedData: sortedCurrentViewData,
    sortConfig,
    handleSort,
  } = useTableSort(currentViewData, "name", "asc", sortValueGetters);

  const formatCurrency = (val) => Number(val || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const handlePrint = useReactToPrint({ contentRef: printRef });

  // ---------- Visible-column helpers (shared by table, cards and export) ----------
  const show = (key) => visibleColumnKeys.includes(key);
  const visibleAllowances = allAllowanceKeys.filter(k => show(`allowance_${k}`));
  const isTotalAllowancesVisible = show("totalAllowances") && allAllowanceKeys.length > 0;
  const visibleDeductions = allDeductionKeys.filter(k => show(`deduction_${k}`));
  const isTotalDeductionsVisible = show("totalDeductions") && allDeductionKeys.length > 0;
  const allowanceSpanCount = visibleAllowances.length + (isTotalAllowancesVisible ? 1 : 0);
  const deductionSpanCount = visibleDeductions.length + (isTotalDeductionsVisible ? 1 : 0);

  // Builds the list of amount cells for the mobile card view (employee card or grand total card)
  const buildItems = (v) => {
    const items = [];
    if (show("basic")) items.push({ key: "basic", label: "Basic", value: v.basic, tone: "" });
    visibleAllowances.forEach(k => items.push({ key: `a_${k}`, label: k, value: v.allowance(k), tone: "" }));
    if (isTotalAllowancesVisible) items.push({ key: "ta", label: "Total Allowances", value: v.totalAllowances, tone: "allow" });
    if (show("gross")) items.push({ key: "gross", label: "Gross", value: v.gross, tone: "gross" });
    if (show("tax")) items.push({ key: "tax", label: "Tax", value: v.tax, tone: "tax" });
    visibleDeductions.forEach(k => items.push({ key: `d_${k}`, label: k, value: v.deduction(k), tone: "" }));
    if (isTotalDeductionsVisible) items.push({ key: "td", label: "Total Deductions", value: v.totalDeductions, tone: "ded" });
    if (show("net")) items.push({ key: "net", label: "Net Pay", value: v.net, tone: "net" });
    return items;
  };

  const grandItems = () => {
    const sum = (fn) => currentViewData.reduce((s, e) => s + fn(e), 0);
    return buildItems({
      basic: sum(e => Number(e.basicSalary) || 0),
      allowance: (k) => sum(e => getAmount(e.allowances, k)),
      totalAllowances: sum(e => calculateEmpTotals(e).totalAllowances),
      gross: sum(e => calculateEmpTotals(e).gross),
      tax: sum(e => calculateEmpTotals(e).tax),
      deduction: (k) => sum(e => getAmount(e.deductions, k)),
      totalDeductions: sum(e => calculateEmpTotals(e).totalDeductionsWithTax),
      net: sum(e => calculateEmpTotals(e).net),
    });
  };

  // Sort options for the mobile sort bar (table headers are hidden on mobile)
  const sortOptions = allColumns
    .filter(c => c.key !== "index" && show(c.key))
    .map(c => ({ key: c.key, label: c.label }));

  const handleExportExcel = () => {
    if (currentViewData.length === 0) {
      alert("No data to export!");
      return;
    }

    // 1. Column
    const activeCols = [];
    if (show("index")) activeCols.push({ key: "index", label: "#", wch: 8 });
    if (show("empId")) activeCols.push({ key: "empId", label: "Emp ID", wch: 10 });
    if (show("name")) activeCols.push({ key: "name", label: "Employee Name", wch: 30 });
    if (show("basic")) activeCols.push({ key: "basic", label: "Basic Salary", wch: 15 });

    visibleAllowances.forEach(k => {
      activeCols.push({ key: `allowance_${k}`, label: `Allowance: ${k}`, wch: 15 });
    });
    if (isTotalAllowancesVisible) {
      activeCols.push({ key: "totalAllowances", label: "Total Allowances", wch: 15 });
    }

    if (show("gross")) activeCols.push({ key: "gross", label: "Gross Salary", wch: 15 });
    if (show("tax")) activeCols.push({ key: "tax", label: "Tax", wch: 15 });

    visibleDeductions.forEach(k => {
      activeCols.push({ key: `deduction_${k}`, label: `Deduction: ${k}`, wch: 15 });
    });
    if (isTotalDeductionsVisible) {
      activeCols.push({ key: "totalDeductions", label: "Total Deductions", wch: 15 });
    }

    if (show("net")) activeCols.push({ key: "net", label: "Net Pay", wch: 15 });
    if (show("paymentStatus")) activeCols.push({ key: "paymentStatus", label: "Payment Status", wch: 16 });

    const totalCols = activeCols.length;
    const companyName = companySettings.name?.toUpperCase() || "COMPANY NAME";

    // Header Rows
    const headerInfo = [
      [{ v: companyName, s: { font: { bold: true, sz: 16 }, alignment: { horizontal: "center" } } }],
      [{ v: "SALARY SHEET REPORT", s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" } } }],
      [{ v: periodDisplay, s: { font: { italic: true }, alignment: { horizontal: "center" } } }],
      [{
        v: `Branch: ${selectedLabels.branch} | Dept: ${selectedLabels.dept} | Method: ${selectedLabels.payMethod} | Status: ${selectedLabels.epf} | Salary: ${selectedLabels.salaryType}`,
        s: { alignment: { horizontal: "center" } }
      }],
      [],
    ];

    // 3. Employee Data
    const employeeRows = currentViewData.map((emp, idx) => {
      const t = calculateEmpTotals(emp);
      const row = {};
      activeCols.forEach(col => {
        if (col.key === "index") row[col.label] = idx + 1;
        else if (col.key === "empId") row[col.label] = emp.employeeCode;
        else if (col.key === "name") row[col.label] = emp.name;
        else if (col.key === "basic") row[col.label] = Number(t.basic.toFixed(2));
        else if (col.key.startsWith("allowance_")) {
          const k = col.key.replace("allowance_", "");
          row[col.label] = Number(getAmount(emp.allowances, k).toFixed(2));
        }
        else if (col.key === "totalAllowances") row[col.label] = Number(t.totalAllowances.toFixed(2));
        else if (col.key === "gross") row[col.label] = Number(t.gross.toFixed(2));
        else if (col.key === "tax") row[col.label] = Number(t.tax.toFixed(2));
        else if (col.key.startsWith("deduction_")) {
          const k = col.key.replace("deduction_", "");
          row[col.label] = Number(getAmount(emp.deductions, k).toFixed(2));
        }
        else if (col.key === "totalDeductions") row[col.label] = Number(t.totalDeductionsWithTax.toFixed(2));
        else if (col.key === "net") row[col.label] = Number(t.net.toFixed(2));
        else if (col.key === "paymentStatus") row[col.label] = salaryPaymentStatus(emp.status);
      });
      return row;
    });

    // 4. Grand Total Row
    const grandTotalRow = {};
    activeCols.forEach((col, cIdx) => {
      if (cIdx === 0) {
        grandTotalRow[col.label] = { v: "GRAND TOTAL", s: { font: { bold: true }, fill: { fgColor: { rgb: "F1F5F9" } } } };
      } else if (col.key === "empId") {
        grandTotalRow[col.label] = { v: "", s: { fill: { fgColor: { rgb: "F1F5F9" } } } };
      } else if (col.key === "name") {
        grandTotalRow[col.label] = { v: "", s: { fill: { fgColor: { rgb: "F1F5F9" } } } };
      } else if (col.key === "basic") {
        const sum = currentViewData.reduce((s, e) => s + (Number(e.basicSalary) || 0), 0);
        grandTotalRow[col.label] = { v: Number(sum.toFixed(2)), s: { font: { bold: true }, fill: { fgColor: { rgb: "F1F5F9" } } } };
      } else if (col.key.startsWith("allowance_")) {
        const k = col.key.replace("allowance_", "");
        const sum = currentViewData.reduce((s, e) => s + getAmount(e.allowances, k), 0);
        grandTotalRow[col.label] = { v: Number(sum.toFixed(2)), s: { font: { bold: true }, fill: { fgColor: { rgb: "F1F5F9" } } } };
      } else if (col.key === "totalAllowances") {
        const sum = currentViewData.reduce((s, e) => s + calculateEmpTotals(e).totalAllowances, 0);
        grandTotalRow[col.label] = { v: Number(sum.toFixed(2)), s: { font: { bold: true }, fill: { fgColor: { rgb: "DCFCE7" } } } };
      } else if (col.key === "gross") {
        const sum = currentViewData.reduce((s, e) => s + calculateEmpTotals(e).gross, 0);
        grandTotalRow[col.label] = { v: Number(sum.toFixed(2)), s: { font: { bold: true }, fill: { fgColor: { rgb: "F1F5F9" } } } };
      } else if (col.key === "tax") {
        const sum = currentViewData.reduce((s, e) => s + calculateEmpTotals(e).tax, 0);
        grandTotalRow[col.label] = { v: Number(sum.toFixed(2)), s: { font: { bold: true }, fill: { fgColor: { rgb: "FCD34D" } } } };
      } else if (col.key.startsWith("deduction_")) {
        const k = col.key.replace("deduction_", "");
        const sum = currentViewData.reduce((s, e) => s + getAmount(e.deductions, k), 0);
        grandTotalRow[col.label] = { v: Number(sum.toFixed(2)), s: { font: { bold: true }, fill: { fgColor: { rgb: "F1F5F9" } } } };
      } else if (col.key === "totalDeductions") {
        const sum = currentViewData.reduce((s, e) => s + calculateEmpTotals(e).totalDeductionsWithTax, 0);
        grandTotalRow[col.label] = { v: Number(sum.toFixed(2)), s: { font: { bold: true }, fill: { fgColor: { rgb: "FEE2E2" } } } };
      } else if (col.key === "net") {
        const sum = currentViewData.reduce((s, e) => s + calculateEmpTotals(e).net, 0);
        grandTotalRow[col.label] = { v: Number(sum.toFixed(2)), s: { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "312E81" } } } };
      } else if (col.key === "paymentStatus") {
        grandTotalRow[col.label] = { v: "", s: { fill: { fgColor: { rgb: "F1F5F9" } } } };
      }
    });

    // 5. Workbook and Worksheet
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet(headerInfo);

    // Header merge
    worksheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: totalCols - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: totalCols - 1 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: totalCols - 1 } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: totalCols - 1 } },
    ];

    // Data
    XLSX.utils.sheet_add_json(worksheet, employeeRows, { origin: "A6", skipHeader: false });
    worksheet["!cols"] = activeCols.map(c => ({ wch: c.wch }));

    // Table Header Styling (Excel Row 6)
    const range = XLSX.utils.decode_range(worksheet["!ref"]);
    for (let C = range.s.c; C <= range.e.c; ++C) {
      const cellRef = XLSX.utils.encode_cell({ r: 5, c: C });
      if (!worksheet[cellRef]) continue;
      worksheet[cellRef].s = {
        font: { bold: true, color: { rgb: "FFFFFF" } },
        fill: { fgColor: { rgb: "334155" } },
        alignment: { horizontal: "center", vertical: "center" },
        border: { bottom: { style: "thin", color: { rgb: "000000" } } }
      };
    }

    // Grand Total
    XLSX.utils.sheet_add_json(worksheet, [grandTotalRow], { origin: -1, skipHeader: true });

    // 6.
    XLSX.utils.book_append_sheet(workbook, worksheet, "Salary Sheet");
    XLSX.writeFile(workbook, `SalarySheet_${selectedMonth}.xlsx`);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 5mm; }
          .no-print { display: none !important; }
          .print-scroll { overflow: visible !important; }
          table { width: 100% !important; min-width: 0 !important; border-collapse: collapse !important; font-size: 7pt !important; }
          th, td { border: 1px solid #000 !important; padding: 2px 4px !important; }
          .bg-dark-footer { background-color: #000 !important; color: #fff !important; -webkit-print-color-adjust: exact; }
        }
      `}</style>

      {/* Toolbar (sticky only from md up, so it never eats the whole phone screen) */}
      <div className="no-print bg-white border-b md:sticky md:top-0 z-50 shadow-sm">
        <div className="w-full px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Button onClick={() => navigate(-1)} variant="ghost" size="icon" className="h-9 w-9 shrink-0 border rounded-md">
              <ArrowLeft size={18} className="text-slate-600" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black tracking-tight text-slate-900 uppercase truncate">Salary Sheet Report</h1>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">Payroll Management System</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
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
            <ColumnSelector columns={allColumns} visibleKeys={visibleColumnKeys} onChange={setVisibleColumnKeys} />
            <Button onClick={handleExportExcel} variant="outline" className="h-9 px-3 sm:px-4 text-emerald-600 border-emerald-600 hover:bg-emerald-50 text-[12px] font-bold gap-2" aria-label="Export Excel">
              <FileSpreadsheet size={16} /> <span className="hidden sm:inline">EXPORT EXCEL</span>
            </Button>
            <Button onClick={handlePrint} className="h-9 px-3 sm:px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-[12px] font-bold gap-2" aria-label="Print">
              <Printer size={16} /> <span className="hidden sm:inline">PRINT</span>
            </Button>
          </div>
        </div>

        {/* Filters */}
        <div
          className={`${showFilters ? "flex" : "hidden"} lg:flex flex-wrap items-end gap-2.5 report-filter-bar w-full px-3 sm:px-6 py-2.5 bg-white border-t border-slate-100`}
        >
          <div className="flex flex-col w-[145px]">
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 ml-0.5 leading-none">Select Month</label>
            <input
              type="month"
              className="w-full h-[34px] px-2.5 bg-blue-50/50 border border-blue-200/80 rounded-lg text-[12px] font-semibold text-slate-700"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
            />
          </div>

          <div className="contents">
            <ReportFilter
              branches={branches}
              departments={departments}
              paymentMethods={paymentMethods}
              selectedBranch={branchId}
              selectedDepartment={departmentId}
              selectedPaymentMethod={paymentMethodId}
              selectedSalaryType={salaryTypeId}
              searchTerm={searchTerm}
              onBranchChange={setBranchId}
              onDepartmentChange={setDepartmentId}
              onPaymentMethodChange={setPaymentMethodId}
              onSalaryTypeChange={setSalaryTypeId}
              onSearchChange={setSearchTerm}
              hideDateRange={true}
            />
          </div>

          <div className="flex flex-col w-full lg:w-auto lg:min-w-[150px]">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 ml-0.5">EPF Status</label>
            <select
              className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 transition-all duration-200 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 appearance-none cursor-pointer"
              value={epfStatus}
              onChange={e => setEpfStatus(e.target.value)}
            >
              <option value="">All EPF</option>
              <option value="1">EPF Registered</option>
              <option value="0">Non-EPF</option>
            </select>
          </div>

          <div className="flex flex-col w-full lg:w-auto lg:min-w-[150px]">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 ml-0.5">Payment Status</label>
            <select
              className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 transition-all duration-200 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 appearance-none cursor-pointer"
              value={paymentStatus}
              onChange={e => setPaymentStatus(e.target.value)}
            >
              <option value="">All Status</option>
              <option value="Paid">Paid Salary</option>
              <option value="Pending">Unpaid Salary</option>
            </select>
          </div>
        </div>
      </div>

      {/* Report Content */}
      <div className="p-2 sm:p-4">
        <div ref={printRef} className="bg-white p-3 sm:p-6 shadow-sm border rounded-sm mx-auto w-full max-w-[1450px]">
          {/* Company Header */}
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 border-b-2 border-black pb-4 mb-4">
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-black uppercase break-words">{companySettings.name}</h1>
              <p className="text-[10px] font-bold text-slate-500 break-words">{companySettings.address}</p>
            </div>
            <div className="sm:text-right uppercase">
              <div className="inline-block bg-black text-white px-2 py-1 text-[9px] font-black">Master Payroll</div>
              <p className="text-[9px] font-bold mt-1">{periodDisplay}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap gap-x-6 gap-y-2 mb-6 text-[10px] uppercase font-bold text-slate-700 border-b pb-4">
            <div className="flex flex-col sm:flex-row sm:gap-2"><span>Branch:</span><span className="text-black break-words">{selectedLabels.branch}</span></div>
            <div className="flex flex-col sm:flex-row sm:gap-2"><span>Department:</span><span className="text-black break-words">{selectedLabels.dept}</span></div>
            <div className="flex flex-col sm:flex-row sm:gap-2"><span>Payment:</span><span className="text-black break-words">{selectedLabels.payMethod}</span></div>
            <div className="flex flex-col sm:flex-row sm:gap-2"><span>Salary Type:</span><span className="text-black break-words">{selectedLabels.salaryType}</span></div>
            <div className="flex flex-col sm:flex-row sm:gap-2"><span>EPF Registered:</span><span className="text-black break-words">{selectedLabels.epf}</span></div>
            <div className="flex flex-col sm:flex-row sm:gap-2"><span>Status:</span><span className="text-black break-words">{selectedLabels.payStatus}</span></div>
          </div>

          {/* ================= MOBILE: card view (hidden from md up and when printing) ================= */}
          <div className="md:hidden print:hidden">
            {/* Sort bar */}
            <div className="flex items-center gap-2 mb-3">
              <select
                className="flex-1 min-w-0 h-9 px-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                value={sortConfig.key}
                onChange={(e) => handleSort(e.target.value)}
                aria-label="Sort by"
              >
                {sortOptions.map(o => <option key={o.key} value={o.key}>Sort: {o.label}</option>)}
              </select>
              <button
                type="button"
                onClick={() => handleSort(sortConfig.key)}
                className="h-9 w-9 shrink-0 border border-slate-200 rounded-lg text-sm font-bold text-slate-700 bg-white"
                aria-label="Toggle sort direction"
              >
                {sortConfig.direction === "desc" ? "↓" : "↑"}
              </button>
            </div>

            <div className="flex items-center justify-between mb-3 text-[11px] font-bold text-slate-500 uppercase">
              <span>{currentViewData.length} employee{currentViewData.length === 1 ? "" : "s"}</span>
              {selectedEmployees.length > 0 && (
                <button type="button" onClick={() => setSelectedEmployees([])} className="text-indigo-600 underline">
                  Clear selection ({selectedEmployees.length})
                </button>
              )}
            </div>

            {sortedCurrentViewData.length === 0 && (
              <p className="py-10 text-center text-sm text-slate-400">No records for the selected filters.</p>
            )}

            <div className="space-y-3">
              {sortedCurrentViewData.map((emp, index) => {
                const t = calculateEmpTotals(emp);
                const checked = selectedEmployees.includes(emp.id);
                const items = buildItems({
                  basic: t.basic,
                  allowance: (k) => getAmount(emp.allowances, k),
                  totalAllowances: t.totalAllowances,
                  gross: t.gross,
                  tax: t.tax,
                  deduction: (k) => getAmount(emp.deductions, k),
                  totalDeductions: t.totalDeductionsWithTax,
                  net: t.net,
                });
                return (
                  <div
                    key={emp.id}
                    className={`rounded-lg border bg-white shadow-sm overflow-hidden ${checked ? "border-indigo-500 ring-1 ring-indigo-500" : "border-slate-200"}`}
                  >
                    <div className="flex items-start gap-3 px-3 py-2.5 bg-slate-50 border-b border-slate-200">
                      {show("index") && (
                        <input
                          type="checkbox"
                          className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer"
                          checked={checked}
                          onChange={() =>
                            setSelectedEmployees(prev =>
                              prev.includes(emp.id) ? prev.filter(x => x !== emp.id) : [...prev, emp.id]
                            )
                          }
                          aria-label={`Select ${emp.name}`}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        {show("name") && <p className="text-xs font-bold uppercase text-slate-900 break-words">{emp.name}</p>}
                        {show("empId") && <p className="text-[10px] font-mono text-slate-500">ID: {emp.employeeCode}</p>}
                      </div>
                      {show("index") && <span className="text-[10px] font-medium text-slate-400">#{index + 1}</span>}
                    </div>

                    <dl className="grid grid-cols-2 gap-px bg-slate-200">
                      {items.map(it => (
                        <div key={it.key} className={`px-3 py-2 min-w-0 ${LIGHT_TONES[it.tone]} ${it.tone === "net" ? "col-span-2" : ""}`}>
                          <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">{it.label}</dt>
                          <dd className={`text-xs tabular-nums ${it.tone === "net" ? "font-black text-sm" : "font-semibold"}`}>{formatCurrency(it.value)}</dd>
                        </div>
                      ))}
                      {show("paymentStatus") && <div className="bg-white px-3 py-2"><dt className="text-[9px] uppercase font-bold text-slate-500">Payment Status</dt><dd className={`text-xs font-semibold ${paymentStatusColor(emp.status)}`}>{salaryPaymentStatus(emp.status)}</dd></div>}
                    </dl>
                  </div>
                );
              })}
            </div>

            {/* Grand totals card */}
            {sortedCurrentViewData.length > 0 && (
              <div className="mt-4 rounded-lg overflow-hidden border border-slate-700 bg-black text-white">
                <p className="px-3 py-2 text-[11px] font-black uppercase tracking-wider">Grand Totals</p>
                <dl className="grid grid-cols-2 gap-px bg-slate-700">
                  {grandItems().map(it => (
                    <div key={it.key} className={`px-3 py-2 min-w-0 ${DARK_TONES[it.tone]} ${it.tone === "net" ? "col-span-2" : ""}`}>
                      <dt className="text-[9px] uppercase font-bold text-slate-300 truncate">{it.label}</dt>
                      <dd className="text-xs font-bold tabular-nums">{formatCurrency(it.value)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>

          {/* ================= TABLET / DESKTOP / PRINT: table with horizontal scroll ================= */}
          <div className="hidden md:block print:block overflow-x-auto print-scroll">
            <table className="w-full min-w-[900px] print:min-w-0 border-collapse border border-black">
              <thead className="text-[9px] uppercase font-bold bg-slate-100">
                <tr>
                  {show("index") && <th rowSpan={2} className="border border-black no-print">#</th>}
                  {show("empId") && <SortableTh sortKey="empId" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="left" rowSpan={2} className="border border-black p-1">ID</SortableTh>}
                  {show("name") && <SortableTh sortKey="name" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="left" rowSpan={2} className="border border-black p-1 text-left">Employee Name</SortableTh>}
                  {show("basic") && <SortableTh sortKey="basic" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" rowSpan={2} className="border border-black p-1 text-right">Basic</SortableTh>}
                  {allowanceSpanCount > 0 && <th colSpan={allowanceSpanCount} className="border border-black p-1 text-center bg-emerald-50">Allowances</th>}
                  {show("gross") && <SortableTh sortKey="gross" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" rowSpan={2} className="border border-black p-1 text-right bg-slate-200">Gross</SortableTh>}
                  {show("tax") && <SortableTh sortKey="tax" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" rowSpan={2} className="border border-black p-1 text-right bg-yellow-100">Tax</SortableTh>}
                  {deductionSpanCount > 0 && <th colSpan={deductionSpanCount} className="border border-black p-1 text-center bg-red-50">Deductions</th>}
                  {show("net") && <SortableTh sortKey="net" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" rowSpan={2} className="border border-black p-1 text-right bg-indigo-900 text-white">Net Pay</SortableTh>}
                  {show("paymentStatus") && <SortableTh sortKey="paymentStatus" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" rowSpan={2} className="border border-black p-1 text-center">Payment Status</SortableTh>}
                </tr>
                <tr className="bg-slate-50">
                  {visibleAllowances.map(k => <SortableTh key={k} sortKey={`allowance_${k}`} currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" className="border border-black p-1 text-right">{k}</SortableTh>)}
                  {isTotalAllowancesVisible && <SortableTh sortKey="totalAllowances" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" className="border border-black p-1 text-right font-bold">Total</SortableTh>}
                  {visibleDeductions.map(k => <SortableTh key={k} sortKey={`deduction_${k}`} currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" className="border border-black p-1 text-right">{k}</SortableTh>)}
                  {isTotalDeductionsVisible && <SortableTh sortKey="totalDeductions" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" className="border border-black p-1 text-right font-bold">Total</SortableTh>}
                </tr>
              </thead>
              <tbody className="text-[9px]">
                {sortedCurrentViewData.map((emp, index) => {
                  const t = calculateEmpTotals(emp);
                  return (
                    <tr key={emp.id} className="border border-black hover:bg-slate-50">
                      {show("index") && (
                        <td className="border border-black text-center no-print">
                          <div className="flex items-center justify-center gap-2 px-1">
                            <span className="text-slate-400 font-medium min-w-[12px]">{index + 1}</span>
                            <input
                              type="checkbox"
                              className="cursor-pointer"
                              checked={selectedEmployees.includes(emp.id)}
                              onChange={() => {
                                setSelectedEmployees(prev =>
                                  prev.includes(emp.id) ? prev.filter(x => x !== emp.id) : [...prev, emp.id]
                                );
                              }}
                            />
                          </div>
                        </td>
                      )}

                      {show("empId") && <td className="border border-black p-1 text-center font-mono">{emp.employeeCode}</td>}
                      {show("name") && <td className="border border-black p-1 uppercase font-bold">{emp.name}</td>}
                      {show("basic") && <td className="border border-black p-1 text-right">{formatCurrency(t.basic)}</td>}
                      {visibleAllowances.map(k => <td key={k} className="border border-black p-1 text-right">{formatCurrency(getAmount(emp.allowances, k))}</td>)}
                      {isTotalAllowancesVisible && <td className="border border-black p-1 text-right font-bold bg-emerald-50">{formatCurrency(t.totalAllowances)}</td>}
                      {show("gross") && <td className="border border-black p-1 text-right font-black bg-slate-100">{formatCurrency(t.gross)}</td>}
                      {show("tax") && <td className="border border-black p-1 text-right font-bold bg-yellow-50">{formatCurrency(t.tax)}</td>}
                      {visibleDeductions.map(k => <td key={k} className="border border-black p-1 text-right">{formatCurrency(getAmount(emp.deductions, k))}</td>)}
                      {isTotalDeductionsVisible && <td className="border border-black p-1 text-right font-bold bg-red-50">{formatCurrency(t.totalDeductionsWithTax)}</td>}
                      {show("net") && <td className="border border-black p-1 text-right font-black bg-indigo-50 text-indigo-700">{formatCurrency(t.net)}</td>}
                      {show("paymentStatus") && <td className={`border border-black p-1 text-center font-semibold ${paymentStatusColor(emp.status)}`}>{salaryPaymentStatus(emp.status)}</td>}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-black text-white font-bold text-[10px] bg-dark-footer">
                <tr>
                  <td colSpan={(() => {
                    let count = 0;
                    if (show("index")) count++;
                    if (show("empId")) count++;
                    if (show("name")) count++;
                    return count;
                  })()} className="p-1 text-right uppercase no-print">Grand Totals</td>
                  <td colSpan={(() => {
                    let count = 0;
                    if (show("empId")) count++;
                    if (show("name")) count++;
                    return count;
                  })()} className="p-1 text-right uppercase hidden print:table-cell">Grand Totals</td>
                  {show("basic") && <td className="p-1 text-right border border-slate-700">{formatCurrency(currentViewData.reduce((s, e) => s + (Number(e.basicSalary) || 0), 0))}</td>}
                  {visibleAllowances.map(k => (
                    <td key={k} className="p-1 text-right border border-slate-700">{formatCurrency(currentViewData.reduce((s, e) => s + getAmount(e.allowances, k), 0))}</td>
                  ))}
                  {isTotalAllowancesVisible && <td className="p-1 text-right border border-slate-700 bg-emerald-900">{formatCurrency(currentViewData.reduce((s, e) => s + calculateEmpTotals(e).totalAllowances, 0))}</td>}
                  {show("gross") && <td className="p-1 text-right border border-slate-700 bg-slate-800">{formatCurrency(currentViewData.reduce((s, e) => s + calculateEmpTotals(e).gross, 0))}</td>}
                  {show("tax") && <td className="p-1 text-right border border-slate-700 bg-yellow-800">{formatCurrency(currentViewData.reduce((s, e) => s + calculateEmpTotals(e).tax, 0))}</td>}
                  {visibleDeductions.map(k => (
                    <td key={k} className="p-1 text-right border border-slate-700">{formatCurrency(currentViewData.reduce((s, e) => s + getAmount(e.deductions, k), 0))}</td>
                  ))}
                  {isTotalDeductionsVisible && <td className="p-1 text-right border border-slate-700 bg-red-900">{formatCurrency(currentViewData.reduce((s, e) => s + calculateEmpTotals(e).totalDeductionsWithTax, 0))}</td>}
                  {show("net") && <td className="p-1 text-right border border-slate-700 bg-indigo-950">{formatCurrency(currentViewData.reduce((s, e) => s + calculateEmpTotals(e).net, 0))}</td>}
                  {show("paymentStatus") && <td className="p-1 border border-slate-700" />}
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Signatures (Only for Print) */}
          <div className="mt-16 hidden print:flex justify-between text-[10px] font-bold uppercase">
            <div className="border-t border-black pt-2 px-12 text-center">Prepared By</div>
            <div className="border-t border-black pt-2 px-12 text-center">Authorized By</div>
          </div>

        </div>
      </div>
    </div>
  );
};

export default SalarySheet;
