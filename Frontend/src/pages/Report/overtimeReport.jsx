import React, { useRef, useState, useEffect, useMemo } from "react";
import { useReactToPrint } from "react-to-print";
import { Button } from "components/ui/Button";
import { Printer, ArrowLeft, FileText, ChevronLeft, ChevronRight, FileSpreadsheet, SlidersHorizontal } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";
import XLSX from "xlsx-js-style";
import Filter from "components/Filter";
import { ColumnSelector } from "components/ui/ColumnSelector";
import { useTableSort, SortableTh } from "utils/useTableSort";

// Small label/value block used by the mobile cards
const Field = ({ label, children, className = "" }) => (
  <div className={`min-w-0 ${className}`}>
    <p className="text-xs text-slate-500">{label}</p>
    {children}
  </div>
);

const OvertimeReport = () => {
  const navigate = useNavigate();
  const printRef = useRef();
  const printReadyResolveRef = useRef(null);

  const allColumns = [
    { key: "index", label: "#", defaultVisible: true, wch: 6 },
    { key: "epfNo", label: "EPF/ID", defaultVisible: true, wch: 12 },
    { key: "name", label: "Employee Name & Details", defaultVisible: true, wch: 25 },
    { key: "deptBranch", label: "Dept & Branch", defaultVisible: true, wch: 20 },
    { key: "date", label: "Date", defaultVisible: true, wch: 15 },
    { key: "overtimeType", label: "OT Type", defaultVisible: true, wch: 12 },
    { key: "dayType", label: "Day Type", defaultVisible: true, wch: 12 },
    { key: "rate", label: "Rate", defaultVisible: true, wch: 12 },
    { key: "otHours", label: "OT Hours", defaultVisible: true, wch: 10 },
    { key: "amount", label: "Amount (LKR)", defaultVisible: true, wch: 15 },
    { key: "status", label: "Status", defaultVisible: true, wch: 12 },
    { key: "paymentStatus", label: "Payment Status", defaultVisible: true, wch: 20 }
  ];

  const [visibleColumnKeys, setVisibleColumnKeys] = useState(() => {
    const saved = localStorage.getItem("visible_cols_overtime");
    if (!saved) return allColumns.filter(c => c.defaultVisible !== false).map(c => c.key);
    const keys = JSON.parse(saved);
    if (!localStorage.getItem("overtime_payment_status_column_v1")) return [...new Set([...keys, "paymentStatus"])];
    return keys;
  });

  useEffect(() => {
    localStorage.setItem("visible_cols_overtime", JSON.stringify(visibleColumnKeys));
    localStorage.setItem("overtime_payment_status_column_v1", "1");
  }, [visibleColumnKeys]);

  const currentMonthNum = new Date().getMonth() + 1;
  const [selectedRecords, setSelectedRecords] = useState([]);
  const [companySettings, setCompanySettings] = useState({ name: "COMPANY NAME", address: "123 Business St" });
  const [overtimeData, setOvertimeData] = useState([]);
  const [error, setError] = useState(null);
  const [month, setMonth] = useState(currentMonthNum);
  const [year, setYear] = useState(new Date().getFullYear());
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [salaryPeriod, setSalaryPeriod] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [overtimeType, setOvertimeType] = useState("");
  const [overtimeTypes, setOvertimeTypes] = useState([]);
  const [dayType, setDayType] = useState("");
  const [salaryType, setSalaryType] = useState("");
  const [isPrinting, setIsPrinting] = useState(false);

  const [reportView, setReportView] = useState("details");
  const [selectedMatrixEmployees, setSelectedMatrixEmployees] = useState([]);
  const [matrixNameSort, setMatrixNameSort] = useState("asc");
  // Mobile / tablet: filter strip is collapsed by default
  const [showFilters, setShowFilters] = useState(false);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  // --- 1. Initial Data Fetch ---
  useEffect(() => {
    const fetchBaseData = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const config = { headers: { Authorization: `Bearer ${token}` } };

        const [settingsRes, branchRes, deptRes, periodRes] = await Promise.all([
          axios.get("/company-settings", config),
          axios.get("/branches?feature=overtime", config),
          axios.get("/departments", config),
          axios.get(`/company/salary-period/${month}/${year}`, config)
        ]);

        setCompanySettings(settingsRes.data.data || settingsRes.data);
        setBranches(branchRes.data.data || branchRes.data);
        setDepartments(deptRes.data.data || deptRes.data);

        const periodData = periodRes.data.data;
        setSalaryPeriod(periodData);
        if (periodData) {
          setFromDate(periodData.period_start);
          setToDate(periodData.period_end);
        }
      } catch (err) {
        console.error("Initialization Error:", err);
        setError("Failed to initialize report data.");
      }
    };
    fetchBaseData();
  }, [month, year]);

  // --- 2. Fetch Overtime Data ---
  useEffect(() => {
    const fetchData = async () => {
      if (!month || !year) return;

      try {
        const token = localStorage.getItem("authToken");
        const config = {
          headers: { Authorization: `Bearer ${token}` },
          params: {
            month,
            year,
            branch_id: branchId || null,
            department_id: departmentId || null,
            overtime_type: overtimeType || null,
            day_type: dayType || null,
            salary_type: salaryType || null,
            dateFrom: fromDate || null,
            dateTo: toDate || null,
            search: searchTerm || null
          }
        };

        const otRes = await axios.get("/overtime-report/monthly", config);
        const data = Array.isArray(otRes.data) ? otRes.data : [];
        setOvertimeData(data);

        if (data.length > 0) {
          const types = [...new Set(data.map(ot => ot.overtime_type))].filter(Boolean);
          setOvertimeTypes(prev => [...new Set([...prev, ...types])]);
        }

        setCurrentPage(1);
      } catch (err) {
        console.error("Fetch Data Error:", err);
        setError("Failed to load overtime records.");
        setOvertimeData([]);
      }
    };
    fetchData();
  }, [month, year, branchId, departmentId, overtimeType, dayType, salaryType, fromDate, toDate, searchTerm]);

  // Value Getters for sorting
  const valueGettersOvertime = useMemo(() => ({
    epfNo: (ot) => ot.epfNo || "",
    name: (ot) => ot.name || "",
    deptBranch: (ot) => `${ot.department || ""} ${ot.branch || ""}`,
    date: (ot) => ot.date ? new Date(ot.date).getTime() : 0,
    overtimeType: (ot) => ot.overtime_type || "",
    dayType: (ot) => ot.dayType || "",
    rate: (ot) => Number(ot.rate || 0),
    otHours: (ot) => Number(ot.ot_hours || 0),
    amount: (ot) => Number(ot.amount || 0),
    status: (ot) => ot.status || "",
    paymentStatus: (ot) => ot.paymentStatus || ""
  }), []);

  // Use the table sort hook
  const { sortedData: sortedOvertimeData, sortConfig, handleSort } = useTableSort(overtimeData, "date", "asc", valueGettersOvertime);

  // Pagination Logic on sorted data
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = sortedOvertimeData.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(sortedOvertimeData.length / itemsPerPage);

  // The screen table is paginated, but a printed report must contain every
  // filtered record (or every selected record), not only the visible page.
  // Wait for React to render that full data set before react-to-print clones it.
  useEffect(() => {
    if (isPrinting && printReadyResolveRef.current) {
      printReadyResolveRef.current();
    }
  }, [isPrinting]);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `OT_Report_${year}_${month}`,
    onBeforePrint: () => new Promise((resolve) => {
      printReadyResolveRef.current = resolve;
      setIsPrinting(true);
    }),
    onAfterPrint: () => {
      printReadyResolveRef.current = null;
      setIsPrinting(false);
    },
    onPrintError: () => {
      printReadyResolveRef.current = null;
      setIsPrinting(false);
      setError("Unable to prepare the report for printing.");
    },
    pageStyle: `
      @page { size: landscape; margin: 10mm; }
      @media print {
        thead { display: table-header-group; }
        tfoot { display: table-footer-group; }
        tr { break-inside: avoid; page-break-inside: avoid; }
      }
    `,
  });

  const currentPeriod = fromDate && toDate ? `${fromDate} to ${toDate}` : `${new Date(year, month - 1).toLocaleString("en-US", { month: "long" })} ${year}`;

  // Checkbox Logic
  const handleSelectRecord = (id) => {
    setSelectedRecords(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleSelectAll = () => {
    setSelectedRecords(selectedRecords.length === sortedOvertimeData.length ? [] : sortedOvertimeData.map(e => e.id));
  };

  // Data to Display or Export (based on selection from sorted data)
  const filteredData = selectedRecords.length ? sortedOvertimeData.filter(e => selectedRecords.includes(e.id)) : sortedOvertimeData;
  const tableItems = isPrinting ? filteredData : currentItems;

  const totalOTHrs = filteredData.reduce((s, e) => s + Number(e.ot_hours || 0), 0);
  const totalAmount = filteredData.reduce((s, e) => s + Number(e.amount || 0), 0);

  const show = (key) => visibleColumnKeys.includes(key);
  const fmtMoney = (v) => Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2 });
  const fmtHoursCell = (hrs) => {
    const val = Number(hrs || 0);
    return val > 0 ? val.toFixed(2).padStart(5, "0") : "-";
  };

  // --- Date Matrix (Calendar) View Data ---
  const matrixDays = useMemo(() => {
    const pad2 = (n) => String(n).padStart(2, "0");
    const toDateStr = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const start = fromDate
      ? new Date(`${fromDate}T00:00:00`)
      : new Date(year, month - 1, 1);
    const end = toDate
      ? new Date(`${toDate}T00:00:00`)
      : new Date(year, month, 0);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return [];

    const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    const days = [];
    const cursor = new Date(start);
    while (cursor <= end) {
      days.push({
        date: toDateStr(cursor),
        day: pad2(cursor.getDate()),
        weekday: WEEKDAYS[cursor.getDay()],
        isWeekend: cursor.getDay() === 0 || cursor.getDay() === 6,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    return days;
  }, [fromDate, toDate, month, year]);

  const matrixEmployees = useMemo(() => {
    const grouped = new Map();
    sortedOvertimeData.forEach((ot) => {
      const key = String(ot.employee_id);
      const dateKey = ot.date ? String(ot.date).split("T")[0] : null;
      const hrs = Number(ot.ot_hours || 0);
      const amt = Number(ot.amount || 0);

      if (!grouped.has(key)) {
        grouped.set(key, {
          id: key,
          employeeId: ot.employeeId,
          epfNo: ot.epfNo,
          name: ot.name || "Unknown Employee",
          department: ot.department || "-",
          branch: ot.branch || "-",
          dailyHours: {},
          totalHours: 0,
          totalAmount: 0,
        });
      }
      const emp = grouped.get(key);
      if (dateKey) {
        emp.dailyHours[dateKey] = (emp.dailyHours[dateKey] || 0) + hrs;
      }
      emp.totalHours += hrs;
      emp.totalAmount += amt;
    });

    const list = Array.from(grouped.values());
    list.sort((a, b) => {
      const cmp = a.name.localeCompare(b.name);
      return matrixNameSort === "desc" ? -cmp : cmp;
    });
    return list;
  }, [sortedOvertimeData, matrixNameSort]);

  const activeMatrixEmployees = useMemo(() => {
    return selectedMatrixEmployees.length > 0
      ? matrixEmployees.filter((e) => selectedMatrixEmployees.includes(e.id))
      : matrixEmployees;
  }, [matrixEmployees, selectedMatrixEmployees]);

  const matrixTotalPages = Math.ceil(matrixEmployees.length / itemsPerPage);
  const pagedMatrixEmployees = matrixEmployees.slice(indexOfFirstItem, indexOfLastItem);
  const displayedMatrixEmployees = isPrinting ? activeMatrixEmployees : pagedMatrixEmployees;

  const matrixDateTotals = useMemo(() => {
    const totals = {};
    matrixDays.forEach((d) => {
      totals[d.date] = 0;
    });
    activeMatrixEmployees.forEach((emp) => {
      matrixDays.forEach((d) => {
        totals[d.date] += emp.dailyHours[d.date] || 0;
      });
    });
    return totals;
  }, [activeMatrixEmployees, matrixDays]);

  const matrixGrandTotalHours = useMemo(
    () => activeMatrixEmployees.reduce((sum, emp) => sum + emp.totalHours, 0),
    [activeMatrixEmployees]
  );

  const handleSelectMatrixEmployee = (id) => {
    setSelectedMatrixEmployees((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectAllMatrixEmployees = () => {
    setSelectedMatrixEmployees(
      selectedMatrixEmployees.length === matrixEmployees.length
        ? []
        : matrixEmployees.map((e) => e.id)
    );
  };

  // Sort options for the mobile sort bar (table headers are hidden on phones)
  const sortOptions = allColumns.filter(c => c.key !== "index" && show(c.key));

  const handleExportMatrixExcel = () => {
    if (activeMatrixEmployees.length === 0 || matrixDays.length === 0) {
      alert("No data to export!");
      return;
    }

    const companyName = companySettings.name?.toUpperCase() || "COMPANY NAME";
    const displayMonth = new Date(year, month - 1).toLocaleString("en-US", { month: "long", year: "numeric" });

    const headerInfo = [
      [{ v: companyName, s: { font: { bold: true, sz: 14 }, alignment: { horizontal: "center" } } }],
      [{ v: "OVERTIME REPORT - DATE MATRIX", s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" } } }],
      [{ v: `Period: ${currentPeriod}`, s: { font: { italic: true }, alignment: { horizontal: "center" } } }],
      [],
    ];

    const headers = [
      "#",
      "Employee Name",
      ...matrixDays.map((d) => `${d.weekday} ${d.day}`),
      "Total Hours",
    ];

    const dataRows = activeMatrixEmployees.map((emp, idx) => [
      idx + 1,
      emp.name,
      ...matrixDays.map((d) => {
        const val = emp.dailyHours[d.date] || 0;
        return val > 0 ? Number(val.toFixed(2)) : "-";
      }),
      Number(emp.totalHours.toFixed(2)),
    ]);

    const totalRow = [
      "",
      "GRAND TOTAL",
      ...matrixDays.map((d) => {
        const val = matrixDateTotals[d.date] || 0;
        return val > 0 ? Number(val.toFixed(2)) : "-";
      }),
      Number(matrixGrandTotalHours.toFixed(2)),
    ];

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([...headerInfo, headers, ...dataRows, totalRow]);

    const lastColIndex = headers.length - 1;
    worksheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: lastColIndex } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: lastColIndex } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: lastColIndex } },
    ];

    worksheet["!cols"] = [
      { wch: 5 },
      { wch: 28 },
      ...matrixDays.map(() => ({ wch: 9 })),
      { wch: 12 },
    ];

    const headerRowIdx = 4;
    const firstDataRowIdx = 5;
    const totalRowIdx = firstDataRowIdx + dataRows.length;

    for (let C = 0; C <= lastColIndex; C++) {
      const hCell = XLSX.utils.encode_cell({ r: headerRowIdx, c: C });
      if (worksheet[hCell]) {
        worksheet[hCell].s = {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "334155" } },
          alignment: { horizontal: C === 1 ? "left" : "center" },
          border: { top: { style: "thin" }, bottom: { style: "thin" } },
        };
      }

      const tCell = XLSX.utils.encode_cell({ r: totalRowIdx, c: C });
      if (worksheet[tCell]) {
        worksheet[tCell].s = {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "0F172A" } },
          alignment: { horizontal: C === 1 ? "left" : "right" },
          numFmt: C >= 2 ? "0.00" : undefined,
        };
      }
    }

    for (let R = firstDataRowIdx; R < totalRowIdx; R++) {
      for (let C = 2; C <= lastColIndex; C++) {
        const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
        const cell = worksheet[cellRef];
        if (cell) {
          const val = Number(cell.v || 0);
          const isPositive = val > 0 && C < lastColIndex;
          cell.s = {
            font: {
              bold: isPositive || C === lastColIndex,
              color: { rgb: isPositive ? "BE123C" : "334155" },
            },
            fill: isPositive ? { fgColor: { rgb: "FFE4E6" } } : undefined,
            alignment: { horizontal: "right" },
            numFmt: "0.00",
          };
        }
      }
    }

    XLSX.utils.book_append_sheet(workbook, worksheet, "OT Date Matrix");
    XLSX.writeFile(workbook, `OT_Matrix_Report_${displayMonth.replace(/\s+/g, "_")}.xlsx`);
  };

  const handleExportExcel = () => {
    if (reportView === "matrix") {
      handleExportMatrixExcel();
      return;
    }
    if (filteredData.length === 0) {
      alert("No data to export!");
      return;
    }

    const companyName = companySettings.name?.toUpperCase() || "COMPANY NAME";
    const displayMonth = new Date(year, month - 1).toLocaleString("en-US", { month: "long", year: "numeric" });

    const activeCols = [];
    if (visibleColumnKeys.includes("index")) activeCols.push({ key: "index", label: "#", wch: 6 });
    if (visibleColumnKeys.includes("epfNo")) activeCols.push({ key: "epfNo", label: "EPF No", wch: 12 });
    if (visibleColumnKeys.includes("name")) {
      activeCols.push({ key: "name", label: "Name", wch: 25 });
      activeCols.push({ key: "salaryType", label: "Salary Type", wch: 15 });
    }
    if (visibleColumnKeys.includes("deptBranch")) {
      activeCols.push({ key: "department", label: "Department", wch: 25 });
      activeCols.push({ key: "branch", label: "Branch", wch: 15 });
    }
    if (visibleColumnKeys.includes("date")) activeCols.push({ key: "date", label: "Date", wch: 15 });
    if (visibleColumnKeys.includes("overtimeType")) activeCols.push({ key: "overtimeType", label: "OT Type", wch: 12 });
    if (visibleColumnKeys.includes("dayType")) activeCols.push({ key: "dayType", label: "Day Type", wch: 12 });
    if (visibleColumnKeys.includes("rate")) activeCols.push({ key: "rate", label: "Rate (LKR)", wch: 12 });
    if (visibleColumnKeys.includes("otHours")) activeCols.push({ key: "otHours", label: "OT Hours", wch: 10 });
    if (visibleColumnKeys.includes("amount")) activeCols.push({ key: "amount", label: "Amount (LKR)", wch: 15 });
    if (visibleColumnKeys.includes("status")) activeCols.push({ key: "status", label: "Status", wch: 12 });
    if (visibleColumnKeys.includes("paymentStatus")) activeCols.push({ key: "paymentStatus", label: "Payment Status", wch: 20 });

    // 1. Setup Header Info (Rows 1-4)
    const headerInfo = [
      [{ v: companyName, s: { font: { bold: true, sz: 14 }, alignment: { horizontal: "center" } } }],
      [{ v: "OVERTIME REPORT", s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" } } }],
      [{ v: `Period: ${currentPeriod}`, s: { font: { italic: true }, alignment: { horizontal: "center" } } }],
      [], // Spacer
    ];

    // 2. Map the actual OT data
    const excelRows = filteredData.map((ot, idx) => {
      const row = {};
      activeCols.forEach(col => {
        if (col.key === "index") row[col.label] = idx + 1;
        else if (col.key === "epfNo") row[col.label] = ot.epfNo || "-";
        else if (col.key === "name") row[col.label] = ot.name || "-";
        else if (col.key === "salaryType") row[col.label] = ot.salary_type || "-";
        else if (col.key === "department") row[col.label] = ot.department || "-";
        else if (col.key === "branch") row[col.label] = ot.branch || "-";
        else if (col.key === "date") row[col.label] = ot.date ? ot.date.split('T')[0] : "-";
        else if (col.key === "overtimeType") row[col.label] = ot.overtime_type || "-";
        else if (col.key === "dayType") row[col.label] = ot.dayType || "-";
        else if (col.key === "rate") row[col.label] = Number(ot.rate || 0);
        else if (col.key === "otHours") row[col.label] = Number(ot.ot_hours || 0);
        else if (col.key === "amount") row[col.label] = Number(ot.amount || 0);
        else if (col.key === "status") row[col.label] = ot.status || "Pending";
        else if (col.key === "paymentStatus") row[col.label] = ot.paymentStatus || "Not applicable";
      });
      return row;
    });

    // 3. Create Workbook and Worksheet
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet(headerInfo);

    // 4. Merge Header Cells
    const lastColIndex = activeCols.length - 1;
    worksheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: lastColIndex } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: lastColIndex } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: lastColIndex } },
    ];

    // 5. Add Table Data starting at row 6 (Index 5)
    XLSX.utils.sheet_add_json(worksheet, excelRows, { origin: "A6", skipHeader: false });

    // 6. Add Grand Total Row at the bottom
    const range = XLSX.utils.decode_range(worksheet["!ref"]);
    const totalRowIndex = range.e.r + 1;

    const grandTotalRow = {};
    activeCols.forEach((col, cIdx) => {
      if (cIdx === 0) {
        grandTotalRow[col.label] = "GRAND TOTAL";
      } else if (col.key === "otHours") {
        grandTotalRow[col.label] = totalOTHrs;
      } else if (col.key === "amount") {
        grandTotalRow[col.label] = totalAmount;
      } else {
        grandTotalRow[col.label] = "";
      }
    });
    XLSX.utils.sheet_add_json(worksheet, [grandTotalRow], { origin: -1, skipHeader: true });

    // 7. Column Widths
    worksheet["!cols"] = activeCols.map(c => ({ wch: c.wch }));

    // 8. Apply Styles
    for (let C = 0; C <= lastColIndex; C++) {
      // Header Style (Row 6)
      const headerCell = XLSX.utils.encode_cell({ r: 5, c: C });
      if (worksheet[headerCell]) {
        worksheet[headerCell].s = {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "334155" } },
          alignment: { horizontal: "center" },
          border: { top: { style: "thin" }, bottom: { style: "thin" } }
        };
      }

      // Total Row Style
      const totalCell = XLSX.utils.encode_cell({ r: totalRowIndex, c: C });
      if (worksheet[totalCell]) {
        const activeColKey = activeCols[C]?.key;
        worksheet[totalCell].s = {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "0F172A" } },
          alignment: { horizontal: (activeColKey === "rate" || activeColKey === "otHours" || activeColKey === "amount") ? "right" : "left" }
        };
      }
    }

    XLSX.utils.book_append_sheet(workbook, worksheet, "Overtime Report");
    XLSX.writeFile(workbook, `OT_Report_${displayMonth.replace(/\s+/g, '_')}.xlsx`);
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "-";
    return dateStr.split('T')[0];
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <style>{`@media print { .ot-report-table-wrap { overflow: visible !important; border: none !important; } }`}</style>
      {/* Toolbar + filters (same pattern as the Monthly Salary sheet). Sticky only from md up. */}
      <div className="no-print bg-white border-b md:sticky md:top-0 z-50 shadow-sm">
        <div className="w-full px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Button onClick={() => navigate(-1)} variant="ghost" size="icon" className="h-9 w-9 shrink-0 border rounded-md">
              <ArrowLeft size={18} className="text-slate-600" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black tracking-tight text-slate-900 uppercase truncate">Overtime Master Report</h1>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">Payroll Management System</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            {/* Report View Toggle */}
            <div className="flex rounded-md border border-slate-200 p-0.5 bg-slate-50 h-9 items-center">
              <button
                type="button"
                onClick={() => { setReportView("details"); setCurrentPage(1); }}
                className={`px-2.5 py-1 text-[11px] font-bold rounded transition-colors ${reportView === "details" ? "bg-indigo-600 text-white" : "text-slate-600 hover:text-slate-900"}`}
              >
                DETAILS
              </button>
              <button
                type="button"
                onClick={() => { setReportView("matrix"); setCurrentPage(1); }}
                className={`px-2.5 py-1 text-[11px] font-bold rounded transition-colors ${reportView === "matrix" ? "bg-indigo-600 text-white" : "text-slate-600 hover:text-slate-900"}`}
              >
                DATE MATRIX
              </button>
            </div>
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
            {reportView === "details" && (
              <ColumnSelector columns={allColumns} visibleKeys={visibleColumnKeys} onChange={setVisibleColumnKeys} />
            )}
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
          className={`${showFilters ? "block" : "hidden"} lg:block report-filter-bar w-full px-3 sm:px-6 py-2.5 bg-white border-t border-slate-100`}
        >
          <Filter
            branches={branches} departments={departments} selectedBranch={branchId}
            selectedDepartment={departmentId} fromDate={fromDate} toDate={toDate}
            searchTerm={searchTerm} selectedOvertimeType={overtimeType} overtimeTypes={overtimeTypes}
            selectedDayType={dayType} selectedSalaryType={salaryType}
            onBranchChange={setBranchId} onDepartmentChange={setDepartmentId}
            onFromDateChange={setFromDate} onToDateChange={setToDate} onSearchChange={setSearchTerm}
            onOvertimeTypeChange={setOvertimeType} onDayTypeChange={setDayType} onSalaryTypeChange={setSalaryType}
          />
        </div>
      </div>

      <main className="max-w-[1600px] mx-auto p-3 sm:p-6 space-y-4">
        {/* PRINTABLE AREA */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden mb-10">
          <div ref={printRef} className="p-3 sm:p-6 lg:p-10 print:p-10 bg-white md:min-h-[1000px] print:min-h-0 text-[11px]">

            {/* Company Header */}
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 border-b-2 border-slate-900 pb-4 mb-6">
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tighter break-words">{companySettings.name}</h1>
                <p className="text-[10px] uppercase font-bold text-slate-500 max-w-xs leading-tight break-words">{companySettings.address}</p>
              </div>
              <div className="sm:text-right">
                <div className="inline-block bg-slate-900 text-white px-3 py-1 text-xs font-bold uppercase tracking-widest mb-2 italic">OT MASTER REPORT</div>
                <p className="text-[10px] font-bold uppercase">Period: <span className="text-indigo-600">{currentPeriod}</span></p>
              </div>
            </div>

            {reportView === "matrix" ? (
              <>
                <div className="ot-report-table-wrap overflow-x-auto print:overflow-visible border border-slate-200 rounded-md">
                  <table className="w-max min-w-full border-collapse text-[11px] print:text-[8px]">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 border-b border-slate-300">
                        <th className="sticky left-0 z-30 bg-slate-100 px-2.5 py-2 border-r border-slate-200 text-center w-10 font-semibold">#</th>
                        <th className="sticky left-10 z-30 bg-slate-100 px-3 py-2 border-r border-slate-300 text-left min-w-[220px] font-semibold">
                          <div className="flex items-center justify-between gap-2">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                className="no-print h-3.5 w-3.5"
                                checked={selectedMatrixEmployees.length === matrixEmployees.length && matrixEmployees.length > 0}
                                onChange={handleSelectAllMatrixEmployees}
                              />
                              <span>Employee Name</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => setMatrixNameSort((s) => (s === "asc" ? "desc" : "asc"))}
                              className="no-print text-slate-400 hover:text-slate-700 text-xs font-bold"
                              title="Sort by Employee Name"
                            >
                              {matrixNameSort === "asc" ? "↑" : "↓"}
                            </button>
                          </div>
                        </th>
                        {matrixDays.map((d) => (
                          <th
                            key={d.date}
                            className={`px-1 py-1 border-r border-slate-200 text-center w-[38px] min-w-[38px] max-w-[38px] font-semibold ${d.isWeekend ? "bg-slate-200/60" : ""}`}
                          >
                            <div className="text-[8px] font-bold uppercase text-slate-500 leading-tight">{d.weekday}</div>
                            <div className="text-[10px] font-bold text-slate-800 leading-tight">{d.day}</div>
                          </th>
                        ))}
                        <th className="px-2 py-1.5 bg-slate-200/80 text-right font-bold uppercase text-[10px] min-w-[60px]">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayedMatrixEmployees.length > 0 && matrixDays.length > 0 ? (
                        displayedMatrixEmployees.map((emp, idx) => {
                          const rowNumber = isPrinting ? idx + 1 : indexOfFirstItem + idx + 1;
                          const checked = selectedMatrixEmployees.includes(emp.id);
                          return (
                            <tr key={emp.id} className="border-b border-slate-200 hover:bg-slate-50/80">
                              <td className="sticky left-0 z-10 bg-white px-2 py-1.5 border-r border-slate-200 text-center font-mono text-slate-500">
                                {rowNumber}
                              </td>
                              <td className="sticky left-10 z-10 bg-white px-3 py-1.5 border-r border-slate-300 font-medium text-slate-900">
                                <label className="flex items-center gap-2 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    className="no-print h-3.5 w-3.5 shrink-0"
                                    checked={checked}
                                    onChange={() => handleSelectMatrixEmployee(emp.id)}
                                  />
                                  <span className="truncate max-w-[200px]" title={`${emp.name} (${emp.employeeId})`}>
                                    {emp.name}
                                  </span>
                                </label>
                              </td>
                              {matrixDays.map((d) => {
                                const hrs = emp.dailyHours[d.date] || 0;
                                const hasOt = hrs > 0;
                                return (
                                  <td
                                    key={d.date}
                                    title={`${emp.name} · ${d.date}: ${hasOt ? fmtHoursCell(hrs) + " hrs" : "0.00 hrs"}`}
                                    className={`px-1 py-1.5 border-r border-slate-200 text-center font-mono text-[10px] w-[38px] min-w-[38px] max-w-[38px] ${
                                      hasOt
                                        ? "bg-rose-100/80 text-rose-700 font-bold"
                                        : d.isWeekend
                                          ? "bg-slate-50 text-slate-400"
                                          : "text-slate-400"
                                    }`}
                                  >
                                    {fmtHoursCell(hrs)}
                                  </td>
                                );
                              })}
                              <td className="px-2 py-1.5 bg-slate-50 text-right font-mono font-bold text-slate-900">
                                {fmtHoursCell(emp.totalHours)}
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={matrixDays.length + 3} className="p-10 text-center text-slate-400 font-bold uppercase italic">
                            No Overtime Records Found
                          </td>
                        </tr>
                      )}
                    </tbody>
                    {activeMatrixEmployees.length > 0 && matrixDays.length > 0 && (
                      <tfoot>
                        <tr className="bg-slate-900 text-white font-bold text-[10px]">
                          <td className="sticky left-0 z-10 bg-slate-900 px-2 py-1.5 border-r border-slate-700"></td>
                          <td className="sticky left-10 z-10 bg-slate-900 px-3 py-1.5 border-r border-slate-700 uppercase tracking-wider">
                            Grand Total ({activeMatrixEmployees.length} employees)
                          </td>
                          {matrixDays.map((d) => {
                            const dayTotal = matrixDateTotals[d.date] || 0;
                            return (
                              <td
                                key={d.date}
                                className={`px-1 py-1.5 border-r border-slate-700 text-center font-mono text-[10px] w-[38px] min-w-[38px] max-w-[38px] ${
                                  dayTotal > 0 ? "text-amber-300" : "text-slate-400"
                                }`}
                              >
                                {fmtHoursCell(dayTotal)}
                              </td>
                            );
                          })}
                          <td className="px-2 py-1.5 text-right font-mono text-emerald-400">
                            {fmtHoursCell(matrixGrandTotalHours)}
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>

                {/* Matrix Pagination */}
                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center no-print border-t pt-4 bg-slate-50 p-3 rounded">
                  <span className="text-[10px] text-slate-500 font-bold uppercase">
                    Showing {matrixEmployees.length === 0 ? 0 : indexOfFirstItem + 1} to {Math.min(indexOfLastItem, matrixEmployees.length)} of {matrixEmployees.length} employees
                  </span>
                  <div className="flex items-center justify-between sm:justify-end gap-2">
                    <Button disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)} variant="outline" size="sm" className="h-9 w-9 sm:h-8 sm:w-8 p-0" aria-label="Previous page"><ChevronLeft size={16} /></Button>
                    <div className="flex items-center px-3 font-bold text-xs">{currentPage} / {matrixTotalPages || 1}</div>
                    <Button disabled={currentPage >= matrixTotalPages} onClick={() => setCurrentPage(p => p + 1)} variant="outline" size="sm" className="h-9 w-9 sm:h-8 sm:w-8 p-0" aria-label="Next page"><ChevronRight size={16} /></Button>
                  </div>
                </div>
              </>
            ) : (
              <>
            {/* ===== MOBILE: card view (below md only; never printed) ===== */}
            <div className="lg:hidden print:hidden flex flex-col gap-4">
              {/* Sort + select-all bar */}
              <div className="flex items-center gap-2">
                <select
                  className="flex-1 min-w-0 h-9 px-2 bg-white border border-slate-200 rounded-md text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  value={sortConfig.key}
                  onChange={(e) => handleSort(e.target.value)}
                  aria-label="Sort by"
                >
                  {sortOptions.map(c => <option key={c.key} value={c.key}>Sort: {c.label}</option>)}
                </select>
                <button
                  type="button"
                  onClick={() => handleSort(sortConfig.key)}
                  className="h-9 w-9 shrink-0 border border-slate-200 rounded-md text-sm font-bold text-slate-700 bg-white"
                  aria-label="Toggle sort direction"
                >
                  {sortConfig.direction === "desc" ? "↓" : "↑"}
                </button>
              </div>
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
                <span>{sortedOvertimeData.length} record{sortedOvertimeData.length === 1 ? "" : "s"}</span>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={selectedRecords.length === sortedOvertimeData.length && sortedOvertimeData.length > 0}
                    onChange={handleSelectAll}
                  />
                  Select all
                </label>
              </div>

              {currentItems.length > 0 ? currentItems.map((ot, idx) => {
                const checked = selectedRecords.includes(ot.id);
                return (
                  <div
                    key={ot.id}
                    className={`border rounded-md p-4 space-y-3 bg-white shadow-sm ${checked ? "border-indigo-500 ring-1 ring-indigo-500" : "border-slate-200"}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-3 min-w-0">
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4 shrink-0 cursor-pointer"
                          checked={checked}
                          onChange={() => handleSelectRecord(ot.id)}
                          aria-label={`Select ${ot.name}`}
                        />
                        <div className="min-w-0">
                          {show("name") && <p className="font-bold text-sm uppercase text-slate-900 break-words">{ot.name}</p>}
                          <p className="text-xs text-slate-500 break-words">
                            {show("epfNo") && <>{ot.epfNo || ot.employeeId}</>}
                            {show("name") && <>{show("epfNo") ? " · " : ""}{ot.salary_type}{ot.staffTypeName ? ` · ${ot.staffTypeName}` : ""}</>}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        {show("status") && (
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${ot.status === 'Approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                            {ot.status || 'Pending'}
                          </span>
                        )}
                        {show("index") && <span className="block text-[10px] font-medium text-slate-400 mt-1">#{indexOfFirstItem + idx + 1}</span>}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {show("date") && <Field label="Date"><p className="font-medium text-sm font-mono">{formatDate(ot.date)}</p></Field>}
                      {show("overtimeType") && <Field label="OT Type"><p className="font-medium text-sm uppercase text-indigo-600 break-words">{ot.overtime_type || "-"}</p></Field>}
                      {show("dayType") && <Field label="Day Type"><p className="font-medium text-sm uppercase break-words">{ot.dayType || "-"}</p></Field>}
                      {show("rate") && <Field label="Rate"><p className="font-medium text-sm font-mono">{fmtMoney(ot.rate)}</p></Field>}
                      {show("otHours") && <Field label="OT Hours"><p className="font-bold text-sm font-mono text-blue-700">{Number(ot.ot_hours || 0).toFixed(2)}</p></Field>}
                      {show("amount") && <Field label="Amount (LKR)"><p className="font-bold text-sm font-mono">{fmtMoney(ot.amount)}</p></Field>}
                      {show("paymentStatus") && <Field label="Payment Status"><p className="font-medium text-sm">{ot.paymentStatus || "Not applicable"}</p></Field>}
                      {show("deptBranch") && (
                        <>
                          <Field label="Department"><p className="font-medium text-sm break-words">{ot.department || "-"}</p></Field>
                          <Field label="Branch"><p className="font-medium text-sm break-words">{ot.branch || "-"}</p></Field>
                        </>
                      )}
                    </div>
                  </div>
                );
              }) : (
                <div className="text-center py-10 text-slate-400 font-bold uppercase italic text-xs">No Records Found</div>
              )}

              {/* Grand total card */}
              {filteredData.length > 0 && (
                <div className="rounded-md border border-slate-700 bg-slate-900 text-white p-4 space-y-2">
                  <p className="text-[11px] font-black uppercase tracking-wider">Grand Total ({filteredData.length} records)</p>
                  <div className="grid grid-cols-2 gap-2">
                    {show("otHours") && (
                      <div>
                        <p className="text-xs text-slate-400">OT Hours</p>
                        <p className="font-bold text-sm font-mono">{totalOTHrs.toFixed(2)}</p>
                      </div>
                    )}
                    {show("amount") && (
                      <div>
                        <p className="text-xs text-slate-400">Amount (LKR)</p>
                        <p className="font-black text-sm font-mono text-emerald-400">{fmtMoney(totalAmount)}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* ===== TABLET / DESKTOP / PRINT: table with horizontal scroll ===== */}
            <div className="ot-report-table-wrap hidden lg:block print:block overflow-x-auto print:overflow-visible border rounded-md">
              <table className="w-full min-w-[1000px] print:min-w-0 border-collapse border border-slate-300 text-[10px]">
                <thead>
                  <tr className="bg-slate-100 uppercase font-bold text-slate-700">
                    <th className="p-2 border border-slate-300 no-print text-center w-8">
                      <input type="checkbox" checked={selectedRecords.length === sortedOvertimeData.length && sortedOvertimeData.length > 0} onChange={handleSelectAll} />
                    </th>
                    {visibleColumnKeys.includes("index") && <th className="p-2 border border-slate-300 text-center w-10">#</th>}

                    {visibleColumnKeys.includes("epfNo") && (
                      <SortableTh sortKey="epfNo" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="p-2 border border-slate-300 text-center w-14">EPF/ID</SortableTh>
                    )}
                    {visibleColumnKeys.includes("name") && (
                      <SortableTh sortKey="name" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="left" className="p-2 border border-slate-300 text-left">Employee Name & Details</SortableTh>
                    )}
                    {visibleColumnKeys.includes("deptBranch") && (
                      <SortableTh sortKey="deptBranch" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="left" className="p-2 border border-slate-300 text-left">Dept & Branch</SortableTh>
                    )}
                    {visibleColumnKeys.includes("date") && (
                      <SortableTh sortKey="date" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="p-2 border border-slate-300 text-center">Date</SortableTh>
                    )}
                    {visibleColumnKeys.includes("overtimeType") && (
                      <SortableTh sortKey="overtimeType" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="p-2 border border-slate-300 text-center">OT Type</SortableTh>
                    )}
                    {visibleColumnKeys.includes("dayType") && (
                      <SortableTh sortKey="dayType" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="p-2 border border-slate-300 text-center">Day Type</SortableTh>
                    )}
                    {visibleColumnKeys.includes("rate") && (
                      <SortableTh sortKey="rate" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" className="p-2 border border-slate-300 text-right">Rate</SortableTh>
                    )}
                    {visibleColumnKeys.includes("otHours") && (
                      <SortableTh sortKey="otHours" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" className="p-2 border border-slate-300 text-right">OT Hours</SortableTh>
                    )}
                    {visibleColumnKeys.includes("amount") && (
                      <SortableTh sortKey="amount" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" className="p-2 border border-slate-300 text-right">Amount (LKR)</SortableTh>
                    )}
                    {visibleColumnKeys.includes("status") && (
                      <SortableTh sortKey="status" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="p-2 border border-slate-300 text-center">Status</SortableTh>
                    )}
                    {visibleColumnKeys.includes("paymentStatus") && (
                      <SortableTh sortKey="paymentStatus" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="p-2 border border-slate-300 text-center">Payment Status</SortableTh>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {tableItems.length > 0 ? tableItems.map((ot, idx) => (
                    <tr key={ot.id} className="hover:bg-slate-50 border-b border-slate-200">
                      <td className="p-2 border border-slate-300 no-print text-center">
                        <input type="checkbox" checked={selectedRecords.includes(ot.id)} onChange={() => handleSelectRecord(ot.id)} />
                      </td>
                      {visibleColumnKeys.includes("index") && (
                        <td className="p-2 border border-slate-300 text-center font-mono">
                          {isPrinting ? idx + 1 : indexOfFirstItem + idx + 1}
                        </td>
                      )}
                      {visibleColumnKeys.includes("epfNo") && (
                        <td className="p-2 border border-slate-300 text-center font-bold">
                          <div className="text-slate-900">{ot.epfNo || "-"}</div>
                          <div className="text-[7px] text-slate-400">ID: {ot.employeeId}</div>
                        </td>
                      )}
                      {visibleColumnKeys.includes("name") && (
                        <td className="p-2 border border-slate-300 leading-tight">
                          <div className="font-bold text-slate-900 uppercase">{ot.name}</div>
                          <div className="text-[8px] text-indigo-500 font-bold uppercase">
                            {ot.salary_type} <span className="text-slate-300 mx-1">|</span> {ot.staffTypeName || "N/A"}
                          </div>
                        </td>
                      )}
                      {visibleColumnKeys.includes("deptBranch") && (
                        <td className="p-2 border border-slate-300 text-left">
                          <div className="font-bold text-[9px] uppercase">{ot.department}</div>
                          <div className="text-[8px] text-slate-500 uppercase">{ot.branch}</div>
                        </td>
                      )}
                      {visibleColumnKeys.includes("date") && (
                        <td className="p-2 border border-slate-300 text-center font-mono">{formatDate(ot.date)}</td>
                      )}
                      {visibleColumnKeys.includes("overtimeType") && (
                        <td className="p-2 border border-slate-300 text-center uppercase font-medium text-[9px] text-indigo-600">{ot.overtime_type}</td>
                      )}
                      {visibleColumnKeys.includes("dayType") && (
                        <td className="p-2 border border-slate-300 text-center uppercase font-bold text-[9px] text-slate-700">{ot.dayType}</td>
                      )}
                      {visibleColumnKeys.includes("rate") && (
                        <td className="p-2 border border-slate-300 text-right font-mono font-bold text-slate-600">{fmtMoney(ot.rate)}</td>
                      )}
                      {visibleColumnKeys.includes("otHours") && (
                        <td className="p-2 border border-slate-300 text-right font-mono font-bold text-blue-700">{Number(ot.ot_hours || 0).toFixed(2)}</td>
                      )}
                      {visibleColumnKeys.includes("amount") && (
                        <td className="p-2 border border-slate-300 text-right font-mono font-bold">
                          {fmtMoney(ot.amount)}
                        </td>
                      )}
                      {visibleColumnKeys.includes("status") && (
                        <td className="p-2 border border-slate-300 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[8px] font-bold uppercase ${ot.status === 'Approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                            {ot.status || 'Pending'}
                          </span>
                        </td>
                      )}
                      {visibleColumnKeys.includes("paymentStatus") && <td className="p-2 border border-slate-300 text-center font-semibold">{ot.paymentStatus || "Not applicable"}</td>}
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan={(() => {
                        let count = 1; // start with checkbox
                        allColumns.forEach(c => {
                          if (visibleColumnKeys.includes(c.key)) count++;
                        });
                        return count;
                      })()} className="p-10 text-center text-slate-400 font-bold uppercase italic">
                        No Records Found
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="text-[10px] font-black uppercase">
                  <tr className="bg-slate-900 text-white">
                    <td colSpan={(() => {
                      let count = 1; // start with row checkbox column
                      const keysBefore = ["index", "epfNo", "name", "deptBranch", "date", "overtimeType", "dayType", "rate"];
                      keysBefore.forEach(k => {
                        if (visibleColumnKeys.includes(k)) count++;
                      });
                      return count;
                    })()} className="p-2 text-right tracking-widest border border-slate-900">GRAND TOTAL</td>
                    {visibleColumnKeys.includes("otHours") && (
                      <td className="p-2 text-right border border-slate-700 font-mono">{totalOTHrs.toFixed(2)}</td>
                    )}
                    {visibleColumnKeys.includes("amount") && (
                      <td className="p-2 text-right border border-slate-700 font-mono text-emerald-400">
                        {fmtMoney(totalAmount)}
                      </td>
                    )}
                    {visibleColumnKeys.includes("status") && (
                      <td className="p-2 border border-slate-900"></td>
                    )}
                    {visibleColumnKeys.includes("paymentStatus") && <td className="p-2 border border-slate-900"></td>}
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Pagination UI - Only visible on screen; stacks on phones */}
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center no-print border-t pt-4 bg-slate-50 p-3 rounded">
              <span className="text-[10px] text-slate-500 font-bold uppercase">
                Showing {sortedOvertimeData.length === 0 ? 0 : indexOfFirstItem + 1} to {Math.min(indexOfLastItem, sortedOvertimeData.length)} of {sortedOvertimeData.length} records
              </span>
              <div className="flex items-center justify-between sm:justify-end gap-2">
                <Button disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)} variant="outline" size="sm" className="h-9 w-9 sm:h-8 sm:w-8 p-0" aria-label="Previous page"><ChevronLeft size={16} /></Button>
                <div className="flex items-center px-3 font-bold text-xs">{currentPage} / {totalPages || 1}</div>
                <Button disabled={currentPage >= totalPages} onClick={() => setCurrentPage(p => p + 1)} variant="outline" size="sm" className="h-9 w-9 sm:h-8 sm:w-8 p-0" aria-label="Next page"><ChevronRight size={16} /></Button>
              </div>
            </div>
              </>
            )}

            {/* Footer Signatures */}
            <div className="mt-12 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-6 px-0 sm:px-4 print:flex-row print:justify-between print:items-center">
              <div className="text-center">
                <div className="w-40 max-w-full mx-auto border-b border-slate-900 mb-1"></div>
                <p className="text-[9px] font-bold uppercase">Prepared By</p>
              </div>
              <div className="text-center text-[9px] font-medium text-slate-400 italic order-last sm:order-none print:order-none">
                <FileText size={12} className="inline mr-1" />
                Computer Generated Report - {new Date().toLocaleString()}
              </div>
              <div className="text-center">
                <div className="w-40 max-w-full mx-auto border-b border-slate-900 mb-1"></div>
                <p className="text-[9px] font-bold uppercase">Authorized Signature</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default OvertimeReport;
