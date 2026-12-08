import React, { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import { Button } from "components/ui/Button";
import { Printer, ArrowLeft, Download, DollarSign, Calendar, FileSpreadsheet, SlidersHorizontal } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";
import XLSX from "xlsx-js-style";
import ReportFilter from "components/ReportFilter";
import { ColumnSelector } from "components/ui/ColumnSelector";
import { useTableSort, SortableTh } from "utils/useTableSort";

const BasicSalaryReport = () => {
  const navigate = useNavigate();
  const printRef = useRef();

  // Static columns. Incentive columns are dynamic (depend on data) and are
  // appended before "total" further down, once loaded.
  const staticColumns = [
    { key: "index", label: "#", defaultVisible: true, wch: 6 },
    { key: "empId", label: "Emp ID", defaultVisible: true, wch: 12 },
    { key: "name", label: "Employee Name", defaultVisible: true, wch: 25 },
    { key: "branch", label: "Branch", defaultVisible: true, wch: 15 },
    { key: "department", label: "Department", defaultVisible: true, wch: 20 },
    { key: "epfNo", label: "EPF No", defaultVisible: true, wch: 15 },
    { key: "salaryType", label: "Salary Type", defaultVisible: true, wch: 15 },
    { key: "effectiveFrom", label: "Effective From", defaultVisible: true, wch: 15 },
    { key: "basicSalary", label: "Basic Salary", defaultVisible: true, wch: 15 },
    { key: "total", label: "Incentive Total", defaultVisible: true, wch: 15 }
  ];

  const [visibleColumnKeys, setVisibleColumnKeys] = useState(() => {
    const saved = localStorage.getItem("visible_cols_basic_salary");
    return saved ? JSON.parse(saved) : staticColumns.filter(c => c.defaultVisible !== false).map(c => c.key);
  });

  useEffect(() => {
    localStorage.setItem("visible_cols_basic_salary", JSON.stringify(visibleColumnKeys));
  }, [visibleColumnKeys]);

  const [selectedRecords, setSelectedRecords] = useState([]);
  const [companySettings, setCompanySettings] = useState({ name: "COMPANY NAME", address: "Address" });
  const [dataList, setDataList] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");

  // Mobile / tablet: filter panel is collapsed by default
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    const fetchBaseData = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const headers = { Authorization: `Bearer ${token}` };
        const [branchRes, deptRes, settingsRes] = await Promise.all([
          axios.get("/branches?feature=basicsalary", { headers }),
          axios.get("/departments", { headers }),
          axios.get("/company-settings")
        ]);

        setBranches(Array.isArray(branchRes.data) ? branchRes.data : branchRes.data.data || []);
        setDepartments(Array.isArray(deptRes.data) ? deptRes.data : deptRes.data.data || []);
        setEmployees([]);
        setCompanySettings(settingsRes.data || companySettings);
      } catch (err) {
        console.error("Initialization Error:", err);
      }
    };
    fetchBaseData();
  }, []);

  // Fetch Report Data
  useEffect(() => {
    const fetchData = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const res = await axios.get("/basicsalary/report/current", {
          headers: { Authorization: `Bearer ${token}` }
        });
        setDataList(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        setError("Failed to load basic salary data.");
        setDataList([]);
      }
    };
    fetchData();
  }, []);

  // Enrich data with employee branch, department, and filter
  const enrichedData = dataList.map(record => {
    const emp = employees.find(e => String(e.employeeId) === String(record.employee_id)) || {};
    const bName = record.branch_name || branches.find(b => String(b.id) === String(record.branch_id || emp.branchId || emp.branch_id))?.name || "-";
    const dName = record.department_name || departments.find(d => String(d.id) === String(record.department_id || emp.departmentId || emp.department_id))?.name || "-";

    return {
      ...record,
      branchId: record.branch_id || emp.branchId || emp.branch_id || "",
      branchName: bName,
      departmentId: record.department_id || emp.departmentId || emp.department_id || "",
      departmentName: dName,
      employeeId: record.employee_id || "N/A",
      name: record.employee_name || `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || "N/A",
      epfNo: record.epfNo || emp.epfNo || "-",
      salaryType: record.salary_type || "Monthly",
    };
  });

  const filteredData = enrichedData.filter(record => {
    let match = true;
    if (branchId && String(record.branchId) !== String(branchId)) match = false;
    if (departmentId && String(record.departmentId) !== String(departmentId)) match = false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      if (
        !String(record.name).toLowerCase().includes(q) &&
        !String(record.employeeId).toLowerCase().includes(q) &&
        !String(record.epfNo).toLowerCase().includes(q)
      ) {
        match = false;
      }
    }
    return match;
  });

  // ---- Incentives helpers ----
  // Each record already carries `incentives: [{ incentive_type_id, incentive_name, amount }, ...]`
  // (attached by the /basicsalary/current API). Build the dynamic list of incentive
  // type names present in the current (filtered) dataset so the report only shows
  // columns for incentive types that are actually in use.
  const incentiveTypeNames = Array.from(
    new Set(
      filteredData.flatMap(r => (r.incentives || []).map(inc => inc.incentive_name))
    )
  ).sort();

  const incentiveKey = (typeName) => `incentive_${typeName}`;

  // Keep the COLUMNS selector list in sync with whatever incentive types are
  // present in the data right now: static columns, with dynamic incentive
  // columns spliced in before the "total" column.
  const columnsForSelector = (() => {
    const cols = [...staticColumns];
    const totalIdx = cols.findIndex(c => c.key === "total");
    const dynamicCols = incentiveTypeNames.map(name => ({
      key: incentiveKey(name),
      label: name,
      wch: 15
    }));
    cols.splice(totalIdx === -1 ? cols.length : totalIdx, 0, ...dynamicCols);
    return cols;
  })();

  // Newly-discovered incentive types default to visible (since state was
  // initialized before the data arrived) — auto-add their keys once.
  useEffect(() => {
    setVisibleColumnKeys(prev => {
      const missing = incentiveTypeNames.map(incentiveKey).filter(k => !prev.includes(k));
      return missing.length ? [...prev, ...missing] : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incentiveTypeNames.join("|")]);

  // Incentive columns actually shown right now, respecting the toggle.
  const visibleIncentiveTypeNames = incentiveTypeNames.filter(name =>
    visibleColumnKeys.includes(incentiveKey(name))
  );

  const getIncentiveAmount = (row, typeName) => {
    const inc = (row.incentives || []).find(i => i.incentive_name === typeName);
    return inc ? Number(inc.amount) || 0 : 0;
  };

  // Totals always include ALL incentive types, regardless of which incentive
  // columns are currently hidden — hiding a column shouldn't change the total.
  const getTotalIncentives = (row) =>
    (row.incentives || []).reduce((sum, i) => sum + (Number(i.amount) || 0), 0);

  const getRowTotal = (row) => (Number(row.basic_salary) || 0) + getTotalIncentives(row);

  const { sortedData, sortConfig, handleSort } = useTableSort(filteredData, "name", "asc", {
    empId: item => item.employeeId,
    name: item => item.name,
    branch: item => item.branchName,
    department: item => item.departmentName,
    epfNo: item => item.epfNo,
    salaryType: item => item.salaryType,
    effectiveFrom: item => item.effective_from,
    basicSalary: item => Number(item.basic_salary) || 0,
    total: item => getRowTotal(item),
    ...Object.fromEntries(incentiveTypeNames.map(name => [incentiveKey(name), item => getIncentiveAmount(item, name)])),
  });

  const renderSortableHeader = (sortKey, label, className, props = {}) => (
    <SortableTh
      sortKey={sortKey}
      currentSortKey={sortConfig.key}
      currentDirection={sortConfig.direction}
      onSort={handleSort}
      className={className}
      {...props}
    >
      {label}
    </SortableTh>
  );

  // Sort options for the mobile sort bar (table headers are hidden on phones)
  const sortOptions = columnsForSelector.filter(c => c.key !== "index" && visibleColumnKeys.includes(c.key));

  const selectedOrAllData = selectedRecords.length
    ? filteredData.filter(r => selectedRecords.includes(r.id))
    : filteredData;

  const totalAmount = selectedOrAllData.reduce((sum, r) => sum + Number(r.basic_salary || 0), 0);
  const totalIncentivesSum = selectedOrAllData.reduce((sum, r) => sum + getTotalIncentives(r), 0);
  const grandTotalWithIncentives = totalAmount + totalIncentivesSum;

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Basic_Salary_Report`,
  });

  const handleSelectRecord = (id) => {
    setSelectedRecords(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleSelectAll = () => {
    setSelectedRecords(selectedRecords.length === filteredData.length ? [] : filteredData.map(e => e.id));
  };

  const formatDate = (dateStr) => (dateStr ? new Date(dateStr).toLocaleDateString("en-CA") : "-");
  const fmt = (v) => Number(v || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const exportToExcel = () => {
    if (selectedOrAllData.length === 0) {
      alert("No data to export!");
      return;
    }

    const reportDate = `Report Generated: ${new Date().toLocaleDateString()}`;

    const activeCols = [];
    if (visibleColumnKeys.includes("index")) activeCols.push({ key: "index", label: "#", wch: 6 });
    if (visibleColumnKeys.includes("empId")) activeCols.push({ key: "empId", label: "Emp ID", wch: 12 });
    if (visibleColumnKeys.includes("name")) activeCols.push({ key: "name", label: "Employee Name", wch: 25 });
    if (visibleColumnKeys.includes("branch")) activeCols.push({ key: "branch", label: "Branch", wch: 15 });
    if (visibleColumnKeys.includes("department")) activeCols.push({ key: "department", label: "Department", wch: 20 });
    if (visibleColumnKeys.includes("epfNo")) activeCols.push({ key: "epfNo", label: "EPF No", wch: 15 });
    if (visibleColumnKeys.includes("salaryType")) activeCols.push({ key: "salaryType", label: "Salary Type", wch: 15 });
    if (visibleColumnKeys.includes("effectiveFrom")) activeCols.push({ key: "effectiveFrom", label: "Effective From", wch: 15 });
    if (visibleColumnKeys.includes("basicSalary")) activeCols.push({ key: "basicSalary", label: "Basic Salary (LKR)", wch: 15 });

    // Dynamic incentive columns, placed right after the standard columns (i.e. after Basic Salary).
    // Only the ones currently toggled visible are exported.
    const incentiveStartIdx = activeCols.length;
    visibleIncentiveTypeNames.forEach((typeName) => {
      activeCols.push({ key: incentiveKey(typeName), label: typeName, wch: 15, isIncentive: true, incentiveName: typeName });
    });
    const incentiveEndIdx = activeCols.length - 1;
    const hasIncentiveCols = visibleIncentiveTypeNames.length > 0;

    // Final Total column = Basic Salary + Incentives (always the full total, even if some incentive columns are hidden)
    if (visibleColumnKeys.includes("total")) {
      activeCols.push({ key: "total", label: "Total (LKR)", wch: 15 });
    }

    const headerFillFor = (col) => (col.key === "total" ? "0F172A" : col.isIncentive ? "059669" : "4F46E5");

    let headerRows;
    if (hasIncentiveCols) {
      // Row 1: grouped "INCENTIVES" header spanning the incentive columns (like the
      // DEDUCTIONS/VEHICLE style grouped header), other columns show their label here
      // and get vertically merged down into row 2.
      const groupRow = activeCols.map((col, i) => {
        if (col.isIncentive) {
          return i === incentiveStartIdx
            ? {
              v: "INCENTIVES",
              s: {
                font: { bold: true, color: { rgb: "FFFFFF" } },
                fill: { fgColor: { rgb: "059669" } }, // Emerald-600
                alignment: { horizontal: "center", vertical: "center" },
                border: { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } }
              }
            }
            : {
              v: "",
              s: {
                fill: { fgColor: { rgb: "059669" } },
                border: { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } }
              }
            };
        }
        return {
          v: col.label,
          s: {
            font: { bold: true, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: headerFillFor(col) } },
            alignment: { horizontal: "center", vertical: "center" },
            border: { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } }
          }
        };
      });

      // Row 2: individual incentive type names under the grouped header
      const subRow = activeCols.map((col) => {
        if (col.isIncentive) {
          return {
            v: col.label,
            s: {
              font: { bold: true, color: { rgb: "FFFFFF" } },
              fill: { fgColor: { rgb: "10B981" } }, // Emerald-500
              alignment: { horizontal: "center", vertical: "center" },
              border: { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } }
            }
          };
        }
        return {
          v: "",
          s: {
            fill: { fgColor: { rgb: headerFillFor(col) } },
            border: { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } }
          }
        };
      });

      headerRows = [groupRow, subRow];
    } else {
      const singleRow = activeCols.map((col) => ({
        v: col.label,
        s: {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: headerFillFor(col) } },
          alignment: { horizontal: "center", vertical: "center" },
          border: { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } }
        }
      }));
      headerRows = [singleRow];
    }

    const header = [
      [
        {
          v: companySettings.name.toUpperCase(),
          s: { font: { bold: true, sz: 16 }, alignment: { horizontal: "center" } }
        }
      ],
      [
        {
          v: "EMPLOYEE BASIC SALARY REPORT",
          s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" } }
        }
      ],
      [
        {
          v: reportDate,
          s: { font: { sz: 9 }, alignment: { horizontal: "center" } }
        }
      ],
      [],
      ...headerRows
    ];

    const groupRowIndex = 4;
    const subRowIndex = 4 + headerRows.length - 1;

    const rows = selectedOrAllData.map((item, idx) => {
      const rowData = [];
      activeCols.forEach(col => {
        if (col.key === "index") rowData.push(idx + 1);
        else if (col.key === "empId") rowData.push(item.employeeId);
        else if (col.key === "name") rowData.push(item.name);
        else if (col.key === "branch") rowData.push(item.branchName);
        else if (col.key === "department") rowData.push(item.departmentName);
        else if (col.key === "epfNo") rowData.push(item.epfNo);
        else if (col.key === "salaryType") rowData.push(item.salaryType);
        else if (col.key === "effectiveFrom") rowData.push(formatDate(item.effective_from));
        else if (col.key === "basicSalary") rowData.push(Number(item.basic_salary) || 0);
        else if (col.isIncentive) rowData.push(getIncentiveAmount(item, col.incentiveName));
        else if (col.key === "total") rowData.push(getRowTotal(item));
      });
      return rowData.map(cell => ({
        v: cell,
        s: {
          alignment: { horizontal: typeof cell === 'number' ? "right" : "left", vertical: "center" },
          border: {
            bottom: { style: "thin", color: { rgb: "E2E8F0" } },
            left: { style: "thin", color: { rgb: "E2E8F0" } },
            right: { style: "thin", color: { rgb: "E2E8F0" } }
          }
        }
      }));
    });

    const footerRow = [];
    activeCols.forEach((col, i) => {
      if (i === 0) {
        footerRow.push("GRAND TOTAL");
      } else if (col.key === "basicSalary") {
        footerRow.push(totalAmount);
      } else if (col.isIncentive) {
        footerRow.push(selectedOrAllData.reduce((sum, r) => sum + getIncentiveAmount(r, col.incentiveName), 0));
      } else if (col.key === "total") {
        footerRow.push(grandTotalWithIncentives);
      } else {
        footerRow.push("");
      }
    });

    const footer = [
      footerRow.map((f, i) => {
        const isNumericVal = activeCols[i]?.key === "basicSalary" || activeCols[i]?.isIncentive || activeCols[i]?.key === "total";
        return {
          v: f,
          s: {
            font: { bold: true, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "0F172A" } }, // Slate-900
            alignment: { horizontal: isNumericVal ? "right" : "left" },
            border: { top: { style: "medium" } }
          }
        };
      })
    ];

    const finalData = [...header, ...rows, ...footer];
    const ws = XLSX.utils.aoa_to_sheet(finalData);

    ws["!cols"] = activeCols.map(c => ({ wch: c.wch }));

    const merges = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: activeCols.length - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: activeCols.length - 1 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: activeCols.length - 1 } }
    ];

    if (hasIncentiveCols) {
      if (incentiveEndIdx > incentiveStartIdx) {
        merges.push({ s: { r: groupRowIndex, c: incentiveStartIdx }, e: { r: groupRowIndex, c: incentiveEndIdx } });
      }
      activeCols.forEach((col, i) => {
        if (!col.isIncentive) {
          merges.push({ s: { r: groupRowIndex, c: i }, e: { r: subRowIndex, c: i } });
        }
      });
    }

    ws["!merges"] = merges;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "BasicSalary");

    XLSX.writeFile(wb, `Basic_Salary_Report.xlsx`);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 10mm; }
          .no-print { display: none !important; }
          .print-scroll { overflow: visible !important; }
          .print-card { border: none !important; box-shadow: none !important; padding: 0 !important; width: 100% !important; }
          table { width: 100% !important; min-width: 0 !important; border-collapse: collapse !important; font-size: 9pt !important; }
          th, td { border: 1px solid #cbd5e1 !important; padding: 6px !important; }
          th { background-color: #f8fafc !important; color: #000 !important; }
        }
      `}</style>

      {/* Toolbar + filters (same pattern as the Monthly Salary sheet). Sticky only from md up. */}
      <div className="no-print bg-white border-b md:sticky md:top-0 z-50 shadow-sm">
        <div className="w-full px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Button onClick={() => navigate(-1)} variant="ghost" size="icon" className="h-9 w-9 shrink-0 border rounded-md">
              <ArrowLeft size={18} className="text-slate-600" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black tracking-tight text-slate-900 uppercase truncate">Basic Salary Report</h1>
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
            <ColumnSelector columns={columnsForSelector} visibleKeys={visibleColumnKeys} onChange={setVisibleColumnKeys} />
            <Button onClick={exportToExcel} variant="outline" className="h-9 px-3 sm:px-4 text-emerald-600 border-emerald-600 hover:bg-emerald-50 text-[12px] font-bold gap-2" aria-label="Export Excel">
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
          <ReportFilter
            branches={branches}
            departments={departments}
            selectedBranch={branchId}
            selectedDepartment={departmentId}
            onBranchChange={setBranchId}
            onDepartmentChange={setDepartmentId}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
          />
        </div>
      </div>

      <main className="max-w-[1600px] mx-auto p-3 sm:p-6 space-y-4">
        {/* PRINTABLE AREA */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden mb-10">
          <div ref={printRef} className="p-3 sm:p-6 lg:p-10 print:p-10 bg-white md:min-h-[1000px] print:min-h-0 text-[11px]">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 border-b-2 border-slate-900 pb-6 mb-6 sm:mb-8">
              <div className="space-y-1 min-w-0">
                <h1 className="text-xl sm:text-3xl font-black uppercase tracking-tighter text-slate-900 break-words">{companySettings.name}</h1>
                <p className="text-xs font-bold text-slate-500 uppercase break-words">{companySettings.address}</p>
              </div>
              <div className="sm:text-right uppercase italic">
                <div className="inline-block bg-slate-900 text-white px-4 py-1 text-[10px] font-black tracking-widest">Basic Salary Report Ledger</div>
                <p className="mt-2 font-black text-slate-900 text-[10px]">CURRENT RECORDS</p>
                <p className="text-[9px] font-bold mt-1 text-slate-400">Date: {new Date().toLocaleDateString()}</p>
              </div>
            </div>

            {filteredData.length > 0 ? (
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
                    <span>{filteredData.length} record{filteredData.length === 1 ? "" : "s"}</span>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-slate-300"
                        checked={selectedRecords.length === filteredData.length}
                        onChange={handleSelectAll}
                      />
                      Select all
                    </label>
                  </div>

                  {sortedData.map((item, idx) => {
                    const checked = selectedRecords.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        className={`border rounded-md p-4 space-y-3 bg-white shadow-sm ${checked ? "border-indigo-500 ring-1 ring-indigo-500" : "border-slate-200"}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            {visibleColumnKeys.includes("name") && (
                              <p className="text-sm font-bold uppercase text-slate-900 break-words">{item.name}</p>
                            )}
                            {visibleColumnKeys.includes("empId") && (
                              <p className="text-[10px] font-mono text-slate-500">ID: {item.employeeId}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleSelectRecord(item.id)}
                              className="rounded border-slate-300 h-4 w-4 cursor-pointer"
                              aria-label={`Select ${item.name}`}
                            />
                            {visibleColumnKeys.includes("index") && (
                              <span className="text-[10px] font-medium text-slate-400">#{idx + 1}</span>
                            )}
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          {visibleColumnKeys.includes("branch") && (
                            <div className="min-w-0">
                              <p className="text-xs text-muted-foreground">Branch</p>
                              <p className="font-medium text-sm break-words">{item.branchName}</p>
                            </div>
                          )}
                          {visibleColumnKeys.includes("department") && (
                            <div className="min-w-0">
                              <p className="text-xs text-muted-foreground">Department</p>
                              <p className="font-medium text-sm break-words">{item.departmentName}</p>
                            </div>
                          )}
                          {visibleColumnKeys.includes("epfNo") && (
                            <div>
                              <p className="text-xs text-muted-foreground">EPF No</p>
                              <p className="font-medium text-sm font-mono">{item.epfNo}</p>
                            </div>
                          )}
                          {visibleColumnKeys.includes("salaryType") && (
                            <div>
                              <p className="text-xs text-muted-foreground">Salary Type</p>
                              <p className="font-medium text-sm text-indigo-600 uppercase">{item.salaryType}</p>
                            </div>
                          )}
                          {visibleColumnKeys.includes("effectiveFrom") && (
                            <div>
                              <p className="text-xs text-muted-foreground">Effective From</p>
                              <p className="font-medium text-sm font-mono">{formatDate(item.effective_from)}</p>
                            </div>
                          )}
                          {visibleColumnKeys.includes("basicSalary") && (
                            <div>
                              <p className="text-xs text-muted-foreground">Basic Salary</p>
                              <p className="font-bold text-sm font-mono text-slate-900">{fmt(item.basic_salary)}</p>
                            </div>
                          )}
                          {visibleIncentiveTypeNames.map((typeName) => {
                            const amt = getIncentiveAmount(item, typeName);
                            return (
                              <div key={typeName} className="min-w-0">
                                <p className="text-xs text-muted-foreground break-words">{typeName}</p>
                                <p className="font-medium text-sm font-mono text-emerald-700">{amt > 0 ? fmt(amt) : "-"}</p>
                              </div>
                            );
                          })}
                          {visibleColumnKeys.includes("total") && (
                            <div className="col-span-2 border-t pt-2 mt-1">
                              <p className="text-xs text-muted-foreground">Total (Basic + Incentives)</p>
                              <p className="font-bold text-sm font-mono text-indigo-700">{fmt(getRowTotal(item))}</p>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Grand total card (basic, every visible incentive, total) */}
                  <div className="rounded-md border border-slate-700 bg-slate-900 text-white p-4 space-y-2">
                    <p className="text-[11px] font-black uppercase tracking-wider">Grand Total ({selectedOrAllData.length} records)</p>
                    <div className="grid grid-cols-2 gap-2">
                      {visibleColumnKeys.includes("basicSalary") && (
                        <div>
                          <p className="text-xs text-slate-400">Basic Salary</p>
                          <p className="font-bold text-sm font-mono">{fmt(totalAmount)}</p>
                        </div>
                      )}
                      {visibleIncentiveTypeNames.map((typeName) => {
                        const typeTotal = selectedOrAllData.reduce((sum, r) => sum + getIncentiveAmount(r, typeName), 0);
                        return (
                          <div key={typeName} className="min-w-0">
                            <p className="text-xs text-slate-400 break-words">{typeName}</p>
                            <p className="font-bold text-sm font-mono text-emerald-300">{fmt(typeTotal)}</p>
                          </div>
                        );
                      })}
                      {visibleColumnKeys.includes("total") && (
                        <div className="col-span-2 border-t border-slate-700 pt-2 mt-1">
                          <p className="text-xs text-slate-400">Grand Total</p>
                          <p className="font-black text-base font-mono text-emerald-300">{fmt(grandTotalWithIncentives)}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* ===== TABLET / DESKTOP / PRINT: table with horizontal scroll ===== */}
                <div className="hidden lg:block print:block overflow-x-auto print-scroll">
                  <table className="w-full min-w-[1000px] print:min-w-0 text-left border-collapse">
                    <thead>
                      {visibleIncentiveTypeNames.length > 0 ? (
                        <>
                          <tr className="bg-slate-50 border-y border-slate-200">
                            <th className="p-3 text-center no-print w-10" rowSpan={2}>
                              <input type="checkbox" checked={selectedRecords.length === filteredData.length} onChange={handleSelectAll} className="rounded border-slate-300" />
                            </th>
                            {visibleColumnKeys.includes("index") && <th className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center" rowSpan={2}>#</th>}
                            {visibleColumnKeys.includes("empId") && renderSortableHeader("empId", "Emp ID", "p-3 text-[10px] font-bold uppercase text-slate-500", { rowSpan: 2 })}
                            {visibleColumnKeys.includes("name") && renderSortableHeader("name", "Employee Name", "p-3 text-[10px] font-bold uppercase text-slate-500", { rowSpan: 2 })}
                            {visibleColumnKeys.includes("branch") && renderSortableHeader("branch", "Branch", "p-3 text-[10px] font-bold uppercase text-slate-500", { rowSpan: 2 })}
                            {visibleColumnKeys.includes("department") && renderSortableHeader("department", "Department", "p-3 text-[10px] font-bold uppercase text-slate-500", { rowSpan: 2 })}
                            {visibleColumnKeys.includes("epfNo") && renderSortableHeader("epfNo", "EPF No", "p-3 text-[10px] font-bold uppercase text-slate-500", { rowSpan: 2 })}
                            {visibleColumnKeys.includes("salaryType") && renderSortableHeader("salaryType", "Salary Type", "p-3 text-[10px] font-bold uppercase text-slate-500", { rowSpan: 2 })}
                            {visibleColumnKeys.includes("effectiveFrom") && renderSortableHeader("effectiveFrom", "Effective From", "p-3 text-[10px] font-bold uppercase text-slate-500 text-center", { rowSpan: 2 })}
                            {visibleColumnKeys.includes("basicSalary") && renderSortableHeader("basicSalary", "Basic Salary (LKR)", "p-3 text-[10px] font-bold uppercase text-slate-500 text-right", { rowSpan: 2 })}
                            <th colSpan={visibleIncentiveTypeNames.length} className="p-3 text-[10px] font-bold uppercase text-emerald-700 text-center bg-emerald-50 border-x border-emerald-200">
                              Incentives
                            </th>
                            {visibleColumnKeys.includes("total") && renderSortableHeader("total", "Total (LKR)", "p-3 text-[10px] font-bold uppercase text-slate-500 text-right", { rowSpan: 2 })}
                          </tr>
                          <tr className="bg-emerald-50/50 border-b border-slate-200">
                            {visibleIncentiveTypeNames.map(name => (
                              <SortableTh key={name} sortKey={incentiveKey(name)} currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[9px] font-bold uppercase text-emerald-700 text-center border-x border-emerald-100">
                                {name}
                              </SortableTh>
                            ))}
                          </tr>
                        </>
                      ) : (
                        <tr className="bg-slate-50 border-y border-slate-200">
                          <th className="p-3 text-center no-print w-10">
                            <input type="checkbox" checked={selectedRecords.length === filteredData.length} onChange={handleSelectAll} className="rounded border-slate-300" />
                          </th>
                          {visibleColumnKeys.includes("index") && <th className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center">#</th>}
                          {visibleColumnKeys.includes("empId") && renderSortableHeader("empId", "Emp ID", "p-3 text-[10px] font-bold uppercase text-slate-500")}
                          {visibleColumnKeys.includes("name") && renderSortableHeader("name", "Employee Name", "p-3 text-[10px] font-bold uppercase text-slate-500")}
                          {visibleColumnKeys.includes("branch") && renderSortableHeader("branch", "Branch", "p-3 text-[10px] font-bold uppercase text-slate-500")}
                          {visibleColumnKeys.includes("department") && renderSortableHeader("department", "Department", "p-3 text-[10px] font-bold uppercase text-slate-500")}
                          {visibleColumnKeys.includes("epfNo") && renderSortableHeader("epfNo", "EPF No", "p-3 text-[10px] font-bold uppercase text-slate-500")}
                          {visibleColumnKeys.includes("salaryType") && renderSortableHeader("salaryType", "Salary Type", "p-3 text-[10px] font-bold uppercase text-slate-500")}
                          {visibleColumnKeys.includes("effectiveFrom") && renderSortableHeader("effectiveFrom", "Effective From", "p-3 text-[10px] font-bold uppercase text-slate-500 text-center")}
                          {visibleColumnKeys.includes("basicSalary") && renderSortableHeader("basicSalary", "Basic Salary (LKR)", "p-3 text-[10px] font-bold uppercase text-slate-500 text-right")}
                          {visibleColumnKeys.includes("total") && renderSortableHeader("total", "Total (LKR)", "p-3 text-[10px] font-bold uppercase text-slate-500 text-right")}
                        </tr>
                      )}
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortedData.map((item, idx) => (
                        <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="p-3 text-center no-print">
                            <input type="checkbox" checked={selectedRecords.includes(item.id)} onChange={() => handleSelectRecord(item.id)} className="rounded border-slate-300" />
                          </td>
                          {visibleColumnKeys.includes("index") && <td className="p-3 text-[11px] font-mono font-bold text-slate-600 text-center">{idx + 1}</td>}
                          {visibleColumnKeys.includes("empId") && <td className="p-3 text-[11px] font-mono font-bold text-slate-600">{item.employeeId}</td>}
                          {visibleColumnKeys.includes("name") && <td className="p-3 text-[12px] font-bold text-slate-900 uppercase">{item.name}</td>}
                          {visibleColumnKeys.includes("branch") && <td className="p-3 text-[10px] font-medium text-slate-600 uppercase">{item.branchName}</td>}
                          {visibleColumnKeys.includes("department") && <td className="p-3 text-[10px] font-medium text-slate-600 uppercase">{item.departmentName}</td>}
                          {visibleColumnKeys.includes("epfNo") && <td className="p-3 text-[11px] font-mono text-slate-600 uppercase">{item.epfNo}</td>}
                          {visibleColumnKeys.includes("salaryType") && <td className="p-3 text-[11px] font-semibold text-indigo-600 uppercase">{item.salaryType}</td>}
                          {visibleColumnKeys.includes("effectiveFrom") && <td className="p-3 text-[11px] font-mono text-slate-600 text-center">{formatDate(item.effective_from)}</td>}
                          {visibleColumnKeys.includes("basicSalary") && (
                            <td className="p-3 text-[12px] font-bold text-slate-900 text-right font-mono">{fmt(item.basic_salary)}</td>
                          )}
                          {visibleIncentiveTypeNames.map((typeName) => {
                            const amt = getIncentiveAmount(item, typeName);
                            return (
                              <td key={typeName} className="p-3 text-[11px] font-mono text-emerald-700 text-right border-x border-emerald-50">
                                {amt > 0 ? fmt(amt) : "-"}
                              </td>
                            );
                          })}
                          {visibleColumnKeys.includes("total") && (
                            <td className="p-3 text-[12px] font-bold text-indigo-700 text-right font-mono bg-indigo-50/40">{fmt(getRowTotal(item))}</td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-900 text-white font-bold">
                        <td className="p-3 no-print"></td>
                        <td colSpan={visibleColumnKeys.filter(k => k !== "basicSalary" && k !== "index" && k !== "total" && !k.startsWith("incentive_")).length} className="p-3 text-[11px] uppercase tracking-wider">
                          Grand Total ({selectedOrAllData.length} records)
                        </td>
                        {visibleColumnKeys.includes("index") && <td></td>}
                        {visibleColumnKeys.includes("basicSalary") && (
                          <td className="p-3 text-[12px] text-right font-mono">{fmt(totalAmount)}</td>
                        )}
                        {visibleIncentiveTypeNames.map((typeName) => {
                          const typeTotal = selectedOrAllData.reduce((sum, r) => sum + getIncentiveAmount(r, typeName), 0);
                          return (
                            <td key={typeName} className="p-3 text-[11px] text-right font-mono text-emerald-300">{fmt(typeTotal)}</td>
                          );
                        })}
                        {visibleColumnKeys.includes("total") && (
                          <td className="p-3 text-[12px] text-right font-mono bg-emerald-700">{fmt(grandTotalWithIncentives)}</td>
                        )}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            ) : (
              <div className="text-center py-12 sm:py-20 border-2 border-dashed border-slate-200 rounded-xl px-4">
                <p className="text-slate-400 font-bold">No basic salary records found for the selected filters.</p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default BasicSalaryReport;
