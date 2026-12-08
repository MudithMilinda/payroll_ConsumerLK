import React, { useRef, useState, useEffect, useMemo } from "react";
import { useReactToPrint } from "react-to-print";
import { Button } from "components/ui/Button";
import {
  Printer,
  ArrowLeft,
  DollarSign,
  Calendar,
  FileText,
  FileSpreadsheet,
  SlidersHorizontal,
  Clock,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";
import XLSX from "xlsx-js-style";
import ReportFilter from "components/ReportFilter";
import { ColumnSelector } from "components/ui/ColumnSelector";
import { useTableSort, SortableTh } from "utils/useTableSort";

const REPORT_CONFIG = {
  early_out: {
    title: "Early Out Master Report",
    ledgerTitle: "Early Out Report Ledger",
    excelTitle: "EMPLOYEE EARLY OUT MASTER REPORT",
    sheetName: "EarlyOut",
    filePrefix: "Early_Out_Report",
    endpoint: "/earlyout/reports/details",
    branchFeature: "early_out",
    storageKey: "visible_cols_early_out",
    metricLabel: "Early Out (Mins)",
    metricUnit: "mins",
    excelHeaderBg: "D97706", // Amber-600
    badgeTextClass: "text-amber-700",
    mobileAmountBg: "bg-amber-50",
    mobileAmountText: "text-amber-700",
    emptyText: "No early out records found for the selected filters.",
  },
  early_in: {
    title: "Early In Master Report",
    ledgerTitle: "Early In Report Ledger",
    excelTitle: "EMPLOYEE EARLY IN MASTER REPORT",
    sheetName: "EarlyIn",
    filePrefix: "Early_In_Report",
    endpoint: "/earlyin/reports/details",
    branchFeature: "early_in",
    storageKey: "visible_cols_early_in",
    metricLabel: "Early In (Mins)",
    metricUnit: "mins",
    excelHeaderBg: "2563EB", // Blue-600
    badgeTextClass: "text-blue-700",
    mobileAmountBg: "bg-blue-50",
    mobileAmountText: "text-blue-700",
    emptyText: "No early in records found for the selected filters.",
  },
  late: {
    title: "Late Arrival Master Report",
    ledgerTitle: "Late Arrival Report Ledger",
    excelTitle: "EMPLOYEE LATE ARRIVAL MASTER REPORT",
    sheetName: "LateArrivals",
    filePrefix: "Late_Report",
    endpoint: "/lateabsent/reports/details",
    extraParams: { type: "late" },
    branchFeature: "late",
    storageKey: "visible_cols_late",
    metricLabel: "Late (Mins)",
    metricUnit: "mins",
    excelHeaderBg: "EA580C", // Orange-600
    badgeTextClass: "text-orange-700",
    mobileAmountBg: "bg-orange-50",
    mobileAmountText: "text-orange-700",
    emptyText: "No late arrival records found for the selected filters.",
  },
  absent: {
    title: "Absent Master Report",
    ledgerTitle: "Absent Report Ledger",
    excelTitle: "EMPLOYEE ABSENT MASTER REPORT",
    sheetName: "AbsentRecords",
    filePrefix: "Absent_Report",
    endpoint: "/lateabsent/reports/details",
    extraParams: { type: "absent" },
    branchFeature: "absent",
    storageKey: "visible_cols_absent",
    metricLabel: "Absent (Days)",
    metricUnit: "days",
    excelHeaderBg: "E11D48", // Rose-600
    badgeTextClass: "text-rose-700",
    mobileAmountBg: "bg-rose-50",
    mobileAmountText: "text-rose-700",
    emptyText: "No absent records found for the selected filters.",
  },
};

const statusPillClass = (status) => {
  const s = String(status || "pending").toLowerCase();
  if (s === "approved") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (s === "rejected") return "bg-rose-50 text-rose-700 border-rose-200";
  return "bg-amber-50 text-amber-700 border-amber-200";
};

const AttendanceExceptionReport = ({ reportType = "late" }) => {
  const config = REPORT_CONFIG[reportType] || REPORT_CONFIG.late;
  const navigate = useNavigate();
  const printRef = useRef();

  const allColumns = useMemo(
    () => [
      { key: "index", label: "#", defaultVisible: true, wch: 6 },
      { key: "empId", label: "Emp ID", defaultVisible: true, wch: 12 },
      { key: "name", label: "Employee Name", defaultVisible: true, wch: 24 },
      { key: "branch", label: "Branch", defaultVisible: true, wch: 16 },
      { key: "department", label: "Department", defaultVisible: true, wch: 18 },
      { key: "date", label: "Date", defaultVisible: true, wch: 12 },
      { key: "value", label: config.metricLabel, defaultVisible: true, wch: 15 },
      { key: "status", label: "Status", defaultVisible: true, wch: 12 },
      { key: "amount", label: "Amount (LKR)", defaultVisible: true, wch: 15 },
    ],
    [config.metricLabel]
  );

  const [visibleColumnKeys, setVisibleColumnKeys] = useState(() => {
    const saved = localStorage.getItem(config.storageKey);
    return saved
      ? JSON.parse(saved)
      : allColumns.filter((c) => c.defaultVisible !== false).map((c) => c.key);
  });

  useEffect(() => {
    const saved = localStorage.getItem(config.storageKey);
    setVisibleColumnKeys(
      saved
        ? JSON.parse(saved)
        : allColumns.filter((c) => c.defaultVisible !== false).map((c) => c.key)
    );
  }, [config.storageKey, allColumns]);

  useEffect(() => {
    localStorage.setItem(config.storageKey, JSON.stringify(visibleColumnKeys));
  }, [config.storageKey, visibleColumnKeys]);

  const [selectedRecords, setSelectedRecords] = useState([]);
  const [companySettings, setCompanySettings] = useState({
    name: "COMPANY NAME",
    address: "Address",
  });
  const [dataList, setDataList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [displayMonth, setDisplayMonth] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [reportView, setReportView] = useState("details");
  const [selectedMatrixEmployees, setSelectedMatrixEmployees] = useState([]);
  const [matrixNameSort, setMatrixNameSort] = useState("asc");

  useEffect(() => {
    const fetchBaseData = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const headers = { Authorization: `Bearer ${token}` };
        const [periodRes, branchRes, deptRes, settingsRes] = await Promise.all([
          axios.get("/company/salary-period-current"),
          axios.get(`/branches?feature=${config.branchFeature}`, { headers }),
          axios.get("/departments", { headers }),
          axios.get("/company-settings"),
        ]);

        if (periodRes.data?.data) {
          setFromDate(periodRes.data.data.period_start);
          setToDate(periodRes.data.data.period_end);
        }
        setBranches(Array.isArray(branchRes.data) ? branchRes.data : branchRes.data?.data || []);
        setDepartments(Array.isArray(deptRes.data) ? deptRes.data : deptRes.data?.data || []);
        if (settingsRes.data) setCompanySettings(settingsRes.data);
      } catch (err) {
        console.error("Initialization Error:", err);
      }
    };
    fetchBaseData();
  }, [config.branchFeature]);

  useEffect(() => {
    if (fromDate && companySettings.salary_start_day) {
      const date = new Date(fromDate);
      if (date.getDate() >= Number(companySettings.salary_start_day)) {
        date.setMonth(date.getMonth() + 1);
      }
      setDisplayMonth(
        date.toLocaleString("default", { month: "long", year: "numeric" }).toUpperCase()
      );
    }
  }, [fromDate, companySettings.salary_start_day]);

  useEffect(() => {
    const fetchData = async () => {
      if (!fromDate || !toDate) return;
      setLoading(true);
      setError(null);
      setSelectedRecords([]);
      setSelectedMatrixEmployees([]);
      try {
        const token = localStorage.getItem("authToken");
        const res = await axios.get(config.endpoint, {
          params: {
            ...(config.extraParams || {}),
            dateFrom: fromDate,
            dateTo: toDate,
          },
          headers: { Authorization: `Bearer ${token}` },
        });
        setDataList(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        console.error(`Failed to load ${reportType} report:`, err);
        setError(`Failed to load ${config.title.toLowerCase()}.`);
        setDataList([]);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [fromDate, toDate, config.endpoint, config.extraParams, config.title, reportType]);

  const enrichedData = useMemo(
    () =>
      dataList.map((record) => {
        const bId = record.branch_id ?? record.branchId ?? "";
        const dId = record.department_id ?? record.departmentId ?? "";
        const bName =
          record.branch_name ||
          branches.find((b) => String(b.id) === String(bId))?.name ||
          "-";
        const dName =
          record.department ||
          record.department_name ||
          departments.find((d) => String(d.id) === String(dId))?.name ||
          "-";

        return {
          ...record,
          branchId: bId,
          branchName: bName,
          departmentId: dId,
          departmentName: dName,
          employeeId: record.employeeId || "N/A",
          name: record.employeeName || record.employee_name || "N/A",
          metricValue: Number(record.deduction_value ?? record.deductionValue ?? 0),
          amountNum: Number(record.amount ?? 0),
          statusText: String(record.status || "pending").toLowerCase(),
        };
      }),
    [dataList, branches, departments]
  );

  const filteredData = useMemo(
    () =>
      enrichedData.filter((record) => {
        if (branchId && String(record.branchId) !== String(branchId)) return false;
        if (departmentId && String(record.departmentId) !== String(departmentId)) return false;
        if (statusFilter && record.statusText !== statusFilter.toLowerCase()) return false;
        if (searchTerm) {
          const q = searchTerm.toLowerCase();
          if (
            !String(record.name || "").toLowerCase().includes(q) &&
            !String(record.employeeId || "").toLowerCase().includes(q) &&
            !String(record.branchName || "").toLowerCase().includes(q) &&
            !String(record.departmentName || "").toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      }),
    [enrichedData, branchId, departmentId, statusFilter, searchTerm]
  );

  const { sortedData, sortConfig, handleSort } = useTableSort(filteredData, "date", "asc", {
    empId: (item) => item.employeeId,
    name: (item) => item.name,
    branch: (item) => item.branchName,
    department: (item) => item.departmentName,
    date: (item) => item.date,
    value: (item) => item.metricValue,
    status: (item) => item.statusText,
    amount: (item) => item.amountNum,
  });

  const selectedOrAllData = selectedRecords.length
    ? filteredData.filter((r) => selectedRecords.includes(r.id))
    : filteredData;

  const totalMetric = selectedOrAllData.reduce((sum, r) => sum + r.metricValue, 0);
  const totalAmount = selectedOrAllData.reduce((sum, r) => sum + r.amountNum, 0);

  const selectedBranchName = branches.find((b) => String(b.id) === String(branchId))?.name;
  const selectedDeptName = departments.find((d) => String(d.id) === String(departmentId))?.name;

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `${config.filePrefix}_${fromDate}_${toDate}`,
  });

  const handleSelectRecord = (id) => {
    setSelectedRecords((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const allSelected =
    filteredData.length > 0 && selectedRecords.length === filteredData.length;

  const handleSelectAll = () => {
    setSelectedRecords(allSelected ? [] : filteredData.map((r) => r.id));
  };

  const formatDate = (dateStr) =>
    dateStr ? String(dateStr).slice(0, 10) : "-";
  const formatMoney = (val) =>
    Number(val || 0).toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const formatMetric = (val) => {
    const n = Number(val || 0);
    return Number.isInteger(n) ? String(n) : n.toFixed(2);
  };
  const formatMinutesAsHHMM = (mins) => {
    const totalMins = Math.round(Number(mins || 0));
    if (totalMins <= 0) return "-";
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    return `${String(h).padStart(2, "0")}.${String(m).padStart(2, "0")}`;
  };
  const fmtMatrixCell = (val) => {
    const n = Number(val || 0);
    if (n <= 0) return "-";
    if (config.metricUnit === "mins") return formatMinutesAsHHMM(n);
    return n.toFixed(2).padStart(5, "0");
  };

  // --- Date Matrix View Data ---
  const matrixDays = useMemo(() => {
    const pad2 = (n) => String(n).padStart(2, "0");
    const toDateStr = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const start = fromDate ? new Date(`${fromDate}T00:00:00`) : null;
    const end = toDate ? new Date(`${toDate}T00:00:00`) : null;
    if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
      return [];
    }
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
  }, [fromDate, toDate]);

  const matrixEmployees = useMemo(() => {
    const grouped = new Map();
    filteredData.forEach((item) => {
      const key = String(item.employee_id ?? item.employeeId ?? item.name);
      const dateKey = item.date ? String(item.date).slice(0, 10) : null;
      const val = Number(item.metricValue || 0);

      if (!grouped.has(key)) {
        grouped.set(key, {
          id: key,
          employeeId: item.employeeId,
          name: item.name || "N/A",
          dailyValues: {},
          totalValue: 0,
        });
      }
      const emp = grouped.get(key);
      if (dateKey) {
        emp.dailyValues[dateKey] = (emp.dailyValues[dateKey] || 0) + val;
      }
      emp.totalValue += val;
    });

    const list = Array.from(grouped.values());
    list.sort((a, b) => {
      const cmp = a.name.localeCompare(b.name);
      return matrixNameSort === "desc" ? -cmp : cmp;
    });
    return list;
  }, [filteredData, matrixNameSort]);

  const activeMatrixEmployees = useMemo(
    () =>
      selectedMatrixEmployees.length > 0
        ? matrixEmployees.filter((e) => selectedMatrixEmployees.includes(e.id))
        : matrixEmployees,
    [matrixEmployees, selectedMatrixEmployees]
  );

  const matrixDateTotals = useMemo(() => {
    const totals = {};
    matrixDays.forEach((d) => {
      totals[d.date] = 0;
    });
    activeMatrixEmployees.forEach((emp) => {
      matrixDays.forEach((d) => {
        totals[d.date] += emp.dailyValues[d.date] || 0;
      });
    });
    return totals;
  }, [activeMatrixEmployees, matrixDays]);

  const matrixGrandTotal = useMemo(
    () => activeMatrixEmployees.reduce((sum, emp) => sum + emp.totalValue, 0),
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

  const show = (key) => visibleColumnKeys.includes(key);

  const leadingBeforeValue = ["index", "empId", "name", "branch", "department", "date"].filter(
    show
  ).length;
  const leadingBeforeAmount = [
    "index",
    "empId",
    "name",
    "branch",
    "department",
    "date",
    "value",
    "status",
  ].filter(show).length;

  const sortOptions = allColumns
    .filter((c) => c.key !== "index" && show(c.key))
    .map((c) => ({ key: c.key, label: c.label }));

  const exportMatrixToExcel = () => {
    if (activeMatrixEmployees.length === 0 || matrixDays.length === 0) {
      alert("No data to export!");
      return;
    }

    const filterParts = [`PERIOD: ${fromDate || "ANY"} TO ${toDate || "ANY"}`];
    if (selectedBranchName) filterParts.push(`BRANCH: ${selectedBranchName.toUpperCase()}`);
    if (selectedDeptName) filterParts.push(`DEPT: ${selectedDeptName.toUpperCase()}`);
    if (statusFilter) filterParts.push(`STATUS: ${statusFilter.toUpperCase()}`);
    const periodText = filterParts.join(" | ");

    const headerInfo = [
      [{ v: (companySettings.name || "COMPANY NAME").toUpperCase(), s: { font: { bold: true, sz: 16 }, alignment: { horizontal: "center" } } }],
      [{ v: `${config.excelTitle} (DATE MATRIX)`, s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" } } }],
      [{ v: periodText, s: { font: { italic: true, sz: 10 }, alignment: { horizontal: "center" } } }],
      [],
    ];

    const headers = [
      "#",
      "Employee Name",
      ...matrixDays.map((d) => `${d.weekday} ${d.day}`),
      `Total (${config.metricUnit})`,
    ];

    const formatExcelMatrixVal = (val) => {
      const n = Number(val || 0);
      if (n <= 0) return "-";
      if (config.metricUnit === "mins") return Number(formatMinutesAsHHMM(n));
      return Number(n.toFixed(2));
    };

    const dataRows = activeMatrixEmployees.map((emp, idx) => [
      idx + 1,
      emp.name,
      ...matrixDays.map((d) => formatExcelMatrixVal(emp.dailyValues[d.date] || 0)),
      formatExcelMatrixVal(emp.totalValue),
    ]);

    const totalRow = [
      "",
      "GRAND TOTAL",
      ...matrixDays.map((d) => formatExcelMatrixVal(matrixDateTotals[d.date] || 0)),
      formatExcelMatrixVal(matrixGrandTotal),
    ];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([...headerInfo, headers, ...dataRows, totalRow]);
    const lastColIndex = headers.length - 1;
    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: lastColIndex } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: lastColIndex } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: lastColIndex } },
    ];
    ws["!cols"] = [
      { wch: 5 },
      { wch: 28 },
      ...matrixDays.map(() => ({ wch: 9 })),
      { wch: 14 },
    ];

    const headerRowIdx = 4;
    const firstDataRowIdx = 5;
    const totalRowIdx = firstDataRowIdx + dataRows.length;

    for (let C = 0; C <= lastColIndex; C++) {
      const hCell = XLSX.utils.encode_cell({ r: headerRowIdx, c: C });
      if (ws[hCell]) {
        ws[hCell].s = {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: config.excelHeaderBg } },
          alignment: { horizontal: C === 1 ? "left" : "center" },
          border: { top: { style: "thin" }, bottom: { style: "thin" } },
        };
      }

      const tCell = XLSX.utils.encode_cell({ r: totalRowIdx, c: C });
      if (ws[tCell]) {
        ws[tCell].s = {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "0F172A" } },
          alignment: { horizontal: C === 1 ? "left" : "right" },
          numFmt: C >= 2 ? (config.metricUnit === "mins" ? "00.00" : "0.00") : undefined,
        };
      }
    }

    for (let R = firstDataRowIdx; R < totalRowIdx; R++) {
      for (let C = 2; C <= lastColIndex; C++) {
        const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
        const cell = ws[cellRef];
        if (cell) {
          const isNumeric = typeof cell.v === "number";
          const isPositive = isNumeric && cell.v > 0 && C < lastColIndex;
          cell.s = {
            font: {
              bold: isPositive || C === lastColIndex,
              color: { rgb: isPositive ? "BE123C" : "334155" },
            },
            fill: isPositive ? { fgColor: { rgb: "FFE4E6" } } : undefined,
            alignment: { horizontal: isNumeric ? "right" : "center" },
            numFmt: isNumeric ? (config.metricUnit === "mins" ? "00.00" : "0.00") : undefined,
          };
        }
      }
    }

    XLSX.utils.book_append_sheet(wb, ws, `${config.sheetName}Matrix`);
    XLSX.writeFile(wb, `${config.filePrefix}_Matrix_${fromDate || "ALL"}_${toDate || "ALL"}.xlsx`);
  };

  const exportToExcel = () => {
    if (reportView === "matrix") {
      exportMatrixToExcel();
      return;
    }
    if (selectedOrAllData.length === 0) {
      alert("No data to export!");
      return;
    }

    const filterParts = [`PERIOD: ${fromDate || "ANY"} TO ${toDate || "ANY"}`];
    if (selectedBranchName) filterParts.push(`BRANCH: ${selectedBranchName.toUpperCase()}`);
    if (selectedDeptName) filterParts.push(`DEPT: ${selectedDeptName.toUpperCase()}`);
    if (statusFilter) filterParts.push(`STATUS: ${statusFilter.toUpperCase()}`);
    const periodText = filterParts.join(" | ");
    const reportDate = `Report Generated: ${new Date().toLocaleDateString()}`;

    const activeCols = allColumns.filter((c) => show(c.key));

    const header = [
      [
        {
          v: (companySettings.name || "COMPANY NAME").toUpperCase(),
          s: { font: { bold: true, sz: 16 }, alignment: { horizontal: "center" } },
        },
      ],
      [
        {
          v: config.excelTitle,
          s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" } },
        },
      ],
      [
        {
          v: periodText,
          s: { font: { italic: true, sz: 10 }, alignment: { horizontal: "center" } },
        },
      ],
      [
        {
          v: reportDate,
          s: { font: { sz: 9 }, alignment: { horizontal: "center" } },
        },
      ],
      [],
      activeCols.map((col) => ({
        v: col.label,
        s: {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: config.excelHeaderBg } },
          alignment: { horizontal: "center", vertical: "center" },
          border: {
            top: { style: "thin" },
            bottom: { style: "thin" },
            left: { style: "thin" },
            right: { style: "thin" },
          },
        },
      })),
    ];

    const rows = selectedOrAllData.map((item, idx) => {
      const rowData = activeCols.map((col) => {
        if (col.key === "index") return idx + 1;
        if (col.key === "empId") return item.employeeId;
        if (col.key === "name") return item.name;
        if (col.key === "branch") return item.branchName;
        if (col.key === "department") return item.departmentName;
        if (col.key === "date") return formatDate(item.date);
        if (col.key === "value") return item.metricValue;
        if (col.key === "status") return item.statusText.toUpperCase();
        if (col.key === "amount") return item.amountNum;
        return "";
      });
      return rowData.map((cell) => ({
        v: cell,
        s: {
          alignment: {
            horizontal: typeof cell === "number" ? "right" : "left",
            vertical: "center",
          },
          border: {
            bottom: { style: "thin", color: { rgb: "E2E8F0" } },
            left: { style: "thin", color: { rgb: "E2E8F0" } },
            right: { style: "thin", color: { rgb: "E2E8F0" } },
          },
        },
      }));
    });

    const footerRow = activeCols.map((col, i) => {
      if (i === 0) return `GRAND TOTAL (${selectedOrAllData.length})`;
      if (col.key === "value") return totalMetric;
      if (col.key === "amount") return totalAmount;
      return "";
    });

    const footer = [
      footerRow.map((f, i) => {
        const isNum = activeCols[i]?.key === "amount" || activeCols[i]?.key === "value";
        return {
          v: f,
          s: {
            font: { bold: true, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "0F172A" } },
            alignment: { horizontal: isNum ? "right" : "left" },
            border: { top: { style: "medium" } },
          },
        };
      }),
    ];

    const finalData = [...header, ...rows, ...footer];
    const ws = XLSX.utils.aoa_to_sheet(finalData);
    ws["!cols"] = activeCols.map((c) => ({ wch: c.wch }));
    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: activeCols.length - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: activeCols.length - 1 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: activeCols.length - 1 } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: activeCols.length - 1 } },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, config.sheetName);
    XLSX.writeFile(wb, `${config.filePrefix}_${fromDate || "ALL"}_${toDate || "ALL"}.xlsx`);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 10mm; }
          .no-print { display: none !important; }
          .print-scroll { overflow: visible !important; }
          table { width: 100% !important; min-width: 0 !important; border-collapse: collapse !important; font-size: 9pt !important; }
          th, td { border: 1px solid #cbd5e1 !important; padding: 6px !important; }
          th { background-color: #f8fafc !important; color: #000 !important; }
        }
      `}</style>

      {/* TOOLBAR */}
      <div className="no-print bg-white border-b border-slate-200 md:sticky md:top-0 z-50 shadow-sm">
        <div className="w-full px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Button
              onClick={() => navigate(-1)}
              variant="ghost"
              size="icon"
              className="rounded-full shrink-0"
            >
              <ArrowLeft className="w-5 h-5 text-slate-600" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-sm font-black uppercase tracking-tight text-slate-800 truncate">
                {config.title}
              </h1>
              <p className="text-[10px] font-bold text-slate-400 truncate">
                PAYROLL MANAGEMENT SYSTEM
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex rounded-md border border-slate-200 p-0.5 bg-slate-50 h-9 items-center">
              <button
                type="button"
                onClick={() => setReportView("details")}
                className={`px-2.5 py-1 text-[11px] font-bold rounded transition-colors ${reportView === "details" ? "bg-indigo-600 text-white" : "text-slate-600 hover:text-slate-900"}`}
              >
                DETAILS
              </button>
              <button
                type="button"
                onClick={() => setReportView("matrix")}
                className={`px-2.5 py-1 text-[11px] font-bold rounded transition-colors ${reportView === "matrix" ? "bg-indigo-600 text-white" : "text-slate-600 hover:text-slate-900"}`}
              >
                DATE MATRIX
              </button>
            </div>
            <Button
              onClick={() => setShowFilters((v) => !v)}
              variant="outline"
              className="lg:hidden h-9 px-3 text-[12px] font-bold gap-2"
              aria-expanded={showFilters}
              aria-label="Toggle filters"
            >
              <SlidersHorizontal size={16} />
              <span className="hidden sm:inline">FILTERS</span>
            </Button>
            {reportView === "details" && (
              <ColumnSelector
                columns={allColumns}
                visibleKeys={visibleColumnKeys}
                onChange={setVisibleColumnKeys}
              />
            )}
            <Button
              onClick={exportToExcel}
              variant="outline"
              className="h-9 px-3 sm:px-4 text-emerald-600 border-emerald-600 hover:bg-emerald-50 text-[12px] font-bold gap-2"
              aria-label="Export Excel"
            >
              <FileSpreadsheet size={16} />
              <span className="hidden sm:inline">EXPORT EXCEL</span>
            </Button>
            <Button
              onClick={handlePrint}
              className="h-9 px-3 sm:px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs gap-2"
              aria-label="Print"
            >
              <Printer className="w-4 h-4" />
              <span className="hidden sm:inline">PRINT</span>
            </Button>
          </div>
        </div>
      </div>

      <main className="max-w-[1600px] mx-auto p-2 sm:p-4 lg:p-6 space-y-4">
        {/* UNIFIED COMPACT FILTER BAR */}
        <div
          className={`${showFilters ? "block" : "hidden"} lg:block report-filter-bar bg-white px-3 py-2.5 sm:px-4 sm:py-3 rounded-xl border border-slate-200/90 no-print shadow-[0_1px_3px_rgba(15,23,42,0.04)]`}
        >
          <div className="flex items-center gap-1.5 mb-2 text-slate-400">
            <FileText size={13} />
            <span className="text-[10px] font-bold uppercase tracking-widest">Filters</span>
          </div>
          <ReportFilter
            branches={branches}
            departments={departments}
            selectedBranch={branchId}
            selectedDepartment={departmentId}
            fromDate={fromDate}
            toDate={toDate}
            onBranchChange={(v) => {
              setBranchId(v);
              setSelectedRecords([]);
            }}
            onDepartmentChange={(v) => {
              setDepartmentId(v);
              setSelectedRecords([]);
            }}
            onFromDateChange={setFromDate}
            onToDateChange={setToDate}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            selectedStatus={statusFilter}
            onStatusChange={(v) => {
              setStatusFilter(v);
              setSelectedRecords([]);
            }}
          />
        </div>

        {/* PRINTABLE AREA */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden mb-10">
          <div
            ref={printRef}
            className="p-3 sm:p-6 lg:p-10 bg-white md:min-h-[600px] lg:min-h-[900px] text-[11px]"
          >
            {/* Company Header */}
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 border-b-2 border-slate-900 pb-4 sm:pb-6 mb-4 sm:mb-8">
              <div className="space-y-1 min-w-0">
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-black uppercase tracking-tighter text-slate-900 break-words">
                  {companySettings.name}
                </h1>
                <p className="text-xs font-bold text-slate-500 uppercase break-words">
                  {companySettings.address}
                </p>
                <p className="text-[10px] font-semibold text-slate-500 uppercase">
                  Period: {fromDate || "-"} to {toDate || "-"}
                  {selectedBranchName ? ` · Branch: ${selectedBranchName}` : ""}
                  {selectedDeptName ? ` · Dept: ${selectedDeptName}` : ""}
                </p>
              </div>
              <div className="sm:text-right uppercase italic">
                <div className="inline-block bg-slate-900 text-white px-3 sm:px-4 py-1 text-[10px] font-black tracking-widest">
                  {config.ledgerTitle}
                </div>
                <p className="mt-2 font-black text-slate-900 text-[10px]">
                  MONTH: {displayMonth || "-"}
                </p>
                <p className="text-[9px] font-bold mt-1 text-slate-400">
                  Date: {new Date().toLocaleDateString()}
                </p>
              </div>
            </div>

            {error && (
              <p className="no-print mb-4 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-600">
                {error}
              </p>
            )}

            {loading ? (
              <div className="text-center py-16 text-slate-400 font-semibold text-xs">
                Loading report data…
              </div>
            ) : reportView === "matrix" ? (
              matrixEmployees.length > 0 && matrixDays.length > 0 ? (
                <div className="overflow-x-auto print-scroll border border-slate-200 rounded-md">
                  <table className="w-max min-w-full border-collapse text-[11px] print:text-[8px]">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 border-b border-slate-300">
                        <th className="sticky left-0 z-30 bg-slate-100 px-2 py-1.5 border-r border-slate-200 text-center w-10 font-semibold">#</th>
                        <th className="sticky left-10 z-30 bg-slate-100 px-3 py-1.5 border-r border-slate-300 text-left min-w-[220px] font-semibold">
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
                        <th className="px-2 py-1.5 bg-slate-200/80 text-right font-bold uppercase text-[10px] min-w-[65px]">
                          Total ({config.metricUnit})
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {matrixEmployees.map((emp, idx) => {
                        const checked = selectedMatrixEmployees.includes(emp.id);
                        return (
                          <tr key={emp.id} className="border-b border-slate-200 hover:bg-slate-50/80">
                            <td className="sticky left-0 z-10 bg-white px-2 py-1.5 border-r border-slate-200 text-center font-mono text-slate-500">
                              {idx + 1}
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
                              const val = emp.dailyValues[d.date] || 0;
                              const hasVal = val > 0;
                              return (
                                <td
                                  key={d.date}
                                  title={`${emp.name} · ${d.date}: ${hasVal ? fmtMatrixCell(val) : "0.00"} ${config.metricUnit}`}
                                  className={`px-1 py-1.5 border-r border-slate-200 text-center font-mono text-[10px] w-[38px] min-w-[38px] max-w-[38px] ${
                                    hasVal
                                      ? "bg-rose-100/80 text-rose-700 font-bold"
                                      : d.isWeekend
                                        ? "bg-slate-50 text-slate-400"
                                        : "text-slate-400"
                                  }`}
                                >
                                  {fmtMatrixCell(val)}
                                </td>
                              );
                            })}
                            <td className="px-2 py-1.5 bg-slate-50 text-right font-mono font-bold text-slate-900">
                              {fmtMatrixCell(emp.totalValue)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-900 text-white font-bold text-[10px]">
                        <td className="sticky left-0 z-10 bg-slate-900 px-2 py-1.5 border-r border-slate-700" />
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
                              {fmtMatrixCell(dayTotal)}
                            </td>
                          );
                        })}
                        <td className="px-2 py-1.5 text-right font-mono text-emerald-400">
                          {fmtMatrixCell(matrixGrandTotal)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              ) : (
                <div className="text-center py-12 sm:py-20 border-2 border-dashed border-slate-200 rounded-xl">
                  <p className="text-slate-400 font-bold px-4">{config.emptyText}</p>
                </div>
              )
            ) : filteredData.length > 0 ? (
              <>
                {/* MOBILE CARD VIEW */}
                <div className="lg:hidden print:hidden">
                  <div className="flex items-center gap-2 mb-3">
                    <select
                      className="flex-1 min-w-0 h-9 px-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700"
                      value={sortConfig.key}
                      onChange={(e) => handleSort(e.target.value)}
                      aria-label="Sort by"
                    >
                      {sortOptions.map((o) => (
                        <option key={o.key} value={o.key}>
                          Sort: {o.label}
                        </option>
                      ))}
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

                  <div className="flex items-center justify-between gap-2 mb-3 text-[11px] font-bold text-slate-500 uppercase">
                    <span>
                      {filteredData.length} record{filteredData.length === 1 ? "" : "s"}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleSelectAll}
                        className="text-blue-600 underline"
                      >
                        {allSelected ? "Unselect all" : "Select all"}
                      </button>
                      {selectedRecords.length > 0 && !allSelected && (
                        <button
                          type="button"
                          onClick={() => setSelectedRecords([])}
                          className="text-blue-600 underline"
                        >
                          Clear ({selectedRecords.length})
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3">
                    {sortedData.map((item, idx) => {
                      const checked = selectedRecords.includes(item.id);
                      return (
                        <div
                          key={item.id}
                          className={`rounded-lg border bg-white shadow-sm overflow-hidden ${
                            checked ? "border-blue-500 ring-1 ring-blue-500" : "border-slate-200"
                          }`}
                        >
                          <div className="flex items-start gap-3 px-3 py-2.5 bg-slate-50 border-b border-slate-200">
                            <input
                              type="checkbox"
                              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300"
                              checked={checked}
                              onChange={() => handleSelectRecord(item.id)}
                              aria-label={`Select ${item.name}`}
                            />
                            <div className="min-w-0 flex-1">
                              {show("name") && (
                                <p className="text-xs font-bold uppercase text-slate-900 break-words">
                                  {item.name}
                                </p>
                              )}
                              {show("empId") && (
                                <p className="text-[10px] font-mono text-slate-500">
                                  ID: {item.employeeId}
                                </p>
                              )}
                            </div>
                            {show("index") && (
                              <span className="text-[10px] font-medium text-slate-400">
                                #{idx + 1}
                              </span>
                            )}
                          </div>

                          <dl className="grid grid-cols-2 gap-px bg-slate-200">
                            {show("date") && (
                              <div className="px-3 py-2 min-w-0 bg-white">
                                <dt className="text-[9px] uppercase font-bold text-slate-500">
                                  Date
                                </dt>
                                <dd className="text-xs font-mono text-slate-700">
                                  {formatDate(item.date)}
                                </dd>
                              </div>
                            )}
                            {show("value") && (
                              <div className="px-3 py-2 min-w-0 bg-white">
                                <dt className="text-[9px] uppercase font-bold text-slate-500">
                                  {config.metricLabel}
                                </dt>
                                <dd className={`text-xs font-bold tabular-nums ${config.badgeTextClass}`}>
                                  {formatMetric(item.metricValue)} {config.metricUnit}
                                </dd>
                              </div>
                            )}
                            {show("branch") && (
                              <div className="px-3 py-2 min-w-0 bg-white">
                                <dt className="text-[9px] uppercase font-bold text-slate-500">
                                  Branch
                                </dt>
                                <dd className="text-xs font-medium uppercase text-slate-700 break-words">
                                  {item.branchName}
                                </dd>
                              </div>
                            )}
                            {show("department") && (
                              <div className="px-3 py-2 min-w-0 bg-white">
                                <dt className="text-[9px] uppercase font-bold text-slate-500">
                                  Department
                                </dt>
                                <dd className="text-xs font-medium uppercase text-slate-700 break-words">
                                  {item.departmentName}
                                </dd>
                              </div>
                            )}
                            {show("status") && (
                              <div className="px-3 py-2 min-w-0 bg-white col-span-2">
                                <dt className="text-[9px] uppercase font-bold text-slate-500">
                                  Status
                                </dt>
                                <dd className="mt-0.5">
                                  <span
                                    className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusPillClass(
                                      item.statusText
                                    )}`}
                                  >
                                    {item.statusText}
                                  </span>
                                </dd>
                              </div>
                            )}
                            {show("amount") && (
                              <div className={`px-3 py-2 min-w-0 col-span-2 ${config.mobileAmountBg}`}>
                                <dt className="text-[9px] uppercase font-bold text-slate-500">
                                  Amount (LKR)
                                </dt>
                                <dd className={`text-sm font-black tabular-nums ${config.mobileAmountText}`}>
                                  {formatMoney(item.amountNum)}
                                </dd>
                              </div>
                            )}
                          </dl>
                        </div>
                      );
                    })}
                  </div>

                  {/* Mobile Grand Total */}
                  <div className="mt-4 rounded-lg overflow-hidden border border-slate-700 bg-slate-900 text-white">
                    <div className="px-3 py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-black uppercase tracking-wider">
                          Grand Total
                        </p>
                        <p className="text-[10px] text-slate-300">
                          {selectedOrAllData.length} record{selectedOrAllData.length === 1 ? "" : "s"} ·{" "}
                          {formatMetric(totalMetric)} {config.metricUnit}
                        </p>
                      </div>
                      <p className="text-sm font-black tabular-nums">
                        {formatMoney(totalAmount)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* DESKTOP / PRINT TABLE */}
                <div className="hidden lg:block print:block overflow-x-auto print-scroll">
                  <table className="w-full min-w-[900px] print:min-w-0 text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-y border-slate-200">
                        <th className="p-3 text-center no-print w-10">
                          <input
                            type="checkbox"
                            checked={allSelected}
                            onChange={handleSelectAll}
                            className="rounded border-slate-300"
                          />
                        </th>
                        {show("index") && (
                          <th className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center">
                            #
                          </th>
                        )}
                        {show("empId") && (
                          <SortableTh
                            sortKey="empId"
                            currentSortKey={sortConfig.key}
                            currentDirection={sortConfig.direction}
                            onSort={handleSort}
                            className="p-3 text-[10px] font-bold uppercase text-slate-500"
                          >
                            Emp ID
                          </SortableTh>
                        )}
                        {show("name") && (
                          <SortableTh
                            sortKey="name"
                            currentSortKey={sortConfig.key}
                            currentDirection={sortConfig.direction}
                            onSort={handleSort}
                            className="p-3 text-[10px] font-bold uppercase text-slate-500"
                          >
                            Employee Name
                          </SortableTh>
                        )}
                        {show("branch") && (
                          <SortableTh
                            sortKey="branch"
                            currentSortKey={sortConfig.key}
                            currentDirection={sortConfig.direction}
                            onSort={handleSort}
                            className="p-3 text-[10px] font-bold uppercase text-slate-500"
                          >
                            Branch
                          </SortableTh>
                        )}
                        {show("department") && (
                          <SortableTh
                            sortKey="department"
                            currentSortKey={sortConfig.key}
                            currentDirection={sortConfig.direction}
                            onSort={handleSort}
                            className="p-3 text-[10px] font-bold uppercase text-slate-500"
                          >
                            Department
                          </SortableTh>
                        )}
                        {show("date") && (
                          <SortableTh
                            sortKey="date"
                            currentSortKey={sortConfig.key}
                            currentDirection={sortConfig.direction}
                            onSort={handleSort}
                            className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center"
                          >
                            <Calendar size={12} className="inline mr-1" /> Date
                          </SortableTh>
                        )}
                        {show("value") && (
                          <SortableTh
                            sortKey="value"
                            currentSortKey={sortConfig.key}
                            currentDirection={sortConfig.direction}
                            onSort={handleSort}
                            align="right"
                            className="p-3 text-[10px] font-bold uppercase text-slate-500 text-right"
                          >
                            <Clock size={12} className="inline mr-1" /> {config.metricLabel}
                          </SortableTh>
                        )}
                        {show("status") && (
                          <SortableTh
                            sortKey="status"
                            currentSortKey={sortConfig.key}
                            currentDirection={sortConfig.direction}
                            onSort={handleSort}
                            className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center"
                          >
                            Status
                          </SortableTh>
                        )}
                        {show("amount") && (
                          <SortableTh
                            sortKey="amount"
                            currentSortKey={sortConfig.key}
                            currentDirection={sortConfig.direction}
                            onSort={handleSort}
                            align="right"
                            className="p-3 text-[10px] font-bold uppercase text-slate-500 text-right"
                          >
                            <DollarSign size={12} className="inline mr-1" /> Amount (LKR)
                          </SortableTh>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortedData.map((item, idx) => (
                        <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="p-3 text-center no-print">
                            <input
                              type="checkbox"
                              checked={selectedRecords.includes(item.id)}
                              onChange={() => handleSelectRecord(item.id)}
                              className="rounded border-slate-300"
                            />
                          </td>
                          {show("index") && (
                            <td className="p-3 text-[11px] font-mono font-bold text-slate-600 text-center">
                              {idx + 1}
                            </td>
                          )}
                          {show("empId") && (
                            <td className="p-3 text-[11px] font-mono font-bold text-slate-600">
                              {item.employeeId}
                            </td>
                          )}
                          {show("name") && (
                            <td className="p-3 text-[12px] font-bold text-slate-900 uppercase">
                              {item.name}
                            </td>
                          )}
                          {show("branch") && (
                            <td className="p-3 text-[10px] font-medium text-slate-600 uppercase">
                              {item.branchName}
                            </td>
                          )}
                          {show("department") && (
                            <td className="p-3 text-[10px] font-medium text-slate-600 uppercase">
                              {item.departmentName}
                            </td>
                          )}
                          {show("date") && (
                            <td className="p-3 text-[11px] font-mono text-slate-600 text-center">
                              {formatDate(item.date)}
                            </td>
                          )}
                          {show("value") && (
                            <td
                              className={`p-3 text-[11.5px] font-bold text-right font-mono ${config.badgeTextClass}`}
                            >
                              {formatMetric(item.metricValue)}
                            </td>
                          )}
                          {show("status") && (
                            <td className="p-3 text-center">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusPillClass(
                                  item.statusText
                                )}`}
                              >
                                {item.statusText}
                              </span>
                            </td>
                          )}
                          {show("amount") && (
                            <td className="p-3 text-[12px] font-bold text-slate-900 text-right font-mono">
                              {formatMoney(item.amountNum)}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-900 text-white font-bold">
                        <td className="p-3 no-print" />
                        {show("value") ? (
                          <>
                            {leadingBeforeValue > 0 && (
                              <td
                                colSpan={leadingBeforeValue}
                                className="p-3 text-[11px] uppercase tracking-wider"
                              >
                                Grand Total ({selectedOrAllData.length} records)
                              </td>
                            )}
                            <td className="p-3 text-[12px] text-right font-mono">
                              {formatMetric(totalMetric)} {config.metricUnit}
                            </td>
                            {show("status") && <td className="p-3" />}
                            {show("amount") && (
                              <td className="p-3 text-[12px] text-right font-mono">
                                {formatMoney(totalAmount)}
                              </td>
                            )}
                          </>
                        ) : (
                          <>
                            {leadingBeforeAmount > 0 && (
                              <td
                                colSpan={leadingBeforeAmount}
                                className="p-3 text-[11px] uppercase tracking-wider"
                              >
                                Grand Total ({selectedOrAllData.length} records)
                              </td>
                            )}
                            {show("amount") && (
                              <td className="p-3 text-[12px] text-right font-mono">
                                {formatMoney(totalAmount)}
                              </td>
                            )}
                          </>
                        )}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            ) : (
              <div className="text-center py-12 sm:py-20 border-2 border-dashed border-slate-200 rounded-xl">
                <p className="text-slate-400 font-bold px-4">{config.emptyText}</p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default AttendanceExceptionReport;
