import React, { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import { Button } from "components/ui/Button";
import { Printer, ArrowLeft, DollarSign, Calendar, FileText, FileSpreadsheet, SlidersHorizontal } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";
import XLSX from "xlsx-js-style";
import ReportFilter from "components/ReportFilter";
import { ColumnSelector } from "components/ui/ColumnSelector";
import { useTableSort, SortableTh } from "utils/useTableSort";

const CommissionReport = () => {
  const navigate = useNavigate();
  const printRef = useRef();

  const allColumns = [
    { key: "index", label: "#", defaultVisible: true, wch: 6 },
    { key: "empId", label: "Emp ID", defaultVisible: true, wch: 12 },
    { key: "name", label: "Employee Name", defaultVisible: true, wch: 25 },
    { key: "branch", label: "Branch", defaultVisible: true, wch: 15 },
    { key: "department", label: "Department", defaultVisible: true, wch: 20 },
    { key: "type", label: "Commission Name", defaultVisible: true, wch: 20 },
    { key: "date", label: "Date", defaultVisible: true, wch: 12 },
    { key: "amount", label: "Amount", defaultVisible: true, wch: 15 },
    { key: "description", label: "Description", defaultVisible: true, wch: 25 }
  ];

  const [visibleColumnKeys, setVisibleColumnKeys] = useState(() => {
    const saved = localStorage.getItem("visible_cols_commission");
    return saved ? JSON.parse(saved) : allColumns.filter(c => c.defaultVisible !== false).map(c => c.key);
  });

  useEffect(() => {
    localStorage.setItem("visible_cols_commission", JSON.stringify(visibleColumnKeys));
  }, [visibleColumnKeys]);

  const [selectedRecords, setSelectedRecords] = useState([]);
  const [companySettings, setCompanySettings] = useState({ name: "COMPANY NAME", address: "Address" });
  const [dataList, setDataList] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [commissionTypes, setCommissionTypes] = useState([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [selectedCommissionType, setSelectedCommissionType] = useState("");
  const [displayMonth, setDisplayMonth] = useState("");

  // Mobile / tablet: filters are collapsed by default
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    const fetchBaseData = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const headers = { Authorization: `Bearer ${token}` };
        const [periodRes, branchRes, deptRes, settingsRes, commissionTypeRes] = await Promise.all([
          axios.get("/company/salary-period-current"),
          axios.get("/branches?feature=commission", { headers }),
          axios.get("/departments", { headers }),
          axios.get("/company-settings"),
          axios.get("/commission-type", { headers }).catch(() => ({ data: [] }))
        ]);

        if (periodRes.data.data) {
          setFromDate(periodRes.data.data.period_start);
          setToDate(periodRes.data.data.period_end);
        }
        setBranches(Array.isArray(branchRes.data) ? branchRes.data : branchRes.data.data || []);
        setDepartments(Array.isArray(deptRes.data) ? deptRes.data : deptRes.data.data || []);
        setCommissionTypes(Array.isArray(commissionTypeRes.data) ? commissionTypeRes.data : commissionTypeRes.data?.data || []);
        setEmployees([]);
        setCompanySettings(settingsRes.data || companySettings);
      } catch (err) {
        console.error("Initialization Error:", err);
      }
    };
    fetchBaseData();
  }, []);

  // Date Handling Logic to determine Display Month
  useEffect(() => {
    if (fromDate && companySettings.salary_start_day) {
      const date = new Date(fromDate);
      if (date.getDate() >= Number(companySettings.salary_start_day)) {
        date.setMonth(date.getMonth() + 1);
      }
      setDisplayMonth(date.toLocaleString('default', { month: 'long', year: 'numeric' }).toUpperCase());
    }
  }, [fromDate, companySettings.salary_start_day]);

  // Fetch Report Data
  useEffect(() => {
    const fetchData = async () => {
      if (!fromDate || !toDate) return;
      try {
        const token = localStorage.getItem("authToken");
        const res = await axios.get("/payroll/commission", {
          params: {
            dateFrom: fromDate,
            dateTo: toDate
          },
          headers: { Authorization: `Bearer ${token}` }
        });
        setDataList(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        setError("Failed to load commission data.");
        setDataList([]);
      }
    };
    fetchData();
  }, [fromDate, toDate]);

  // Enrich data with employee branch, department, and filter
  const enrichedData = dataList.map(record => {
    const emp = employees.find(e => String(e.id) === String(record.employee_id)) || {};
    const bName = record.branch_name || branches.find(b => String(b.id) === String(record.branch_id || emp.branchId || emp.branch_id))?.name || "-";
    const dName = record.department_name || departments.find(d => String(d.id) === String(record.department_id || emp.departmentId || emp.department_id))?.name || "-";

    return {
      ...record,
      branchId: record.branch_id || emp.branchId || emp.branch_id || "",
      branchName: bName,
      departmentId: record.department_id || emp.departmentId || emp.department_id || "",
      departmentName: dName,
      employeeId: record.employeeId || emp.employeeId || "N/A",
      name: record.employee_name || emp.name || `${emp.firstname || ""} ${emp.lastname || ""}`.trim() || "N/A"
    };
  });

  const commissionTypeOptions = React.useMemo(() => {
    const map = new Map();
    commissionTypes.forEach((t) => {
      const name = String(t.name || "").trim();
      if (name) map.set(name.toLowerCase(), { value: name, label: name, id: t.id });
    });
    dataList.forEach((r) => {
      const name = String(r.commission_name || "").trim();
      if (name && !map.has(name.toLowerCase())) {
        map.set(name.toLowerCase(), { value: name, label: name, id: r.commission_type_id });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [commissionTypes, dataList]);

  const filteredData = enrichedData.filter(record => {
    let match = true;
    if (branchId && String(record.branchId) !== String(branchId)) match = false;
    if (departmentId && String(record.departmentId) !== String(departmentId)) match = false;
    if (selectedCommissionType) {
      const recType = String(record.commission_name || "").trim().toLowerCase();
      if (recType !== selectedCommissionType.trim().toLowerCase()) match = false;
    }
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      if (
        !String(record.name || "").toLowerCase().includes(q) &&
        !String(record.employeeId || "").toLowerCase().includes(q) &&
        !String(record.commission_name || "").toLowerCase().includes(q)
      ) {
        match = false;
      }
    }
    return match;
  });

  const { sortedData, sortConfig, handleSort } = useTableSort(filteredData, "name", "asc", {
    empId: item => item.employeeId,
    name: item => item.name,
    branch: item => item.branchName,
    department: item => item.departmentName,
    type: item => item.commission_name,
    date: item => item.start_date,
    amount: item => Number(item.amount) || 0,
    description: item => item.description,
  });

  const selectedOrAllData = selectedRecords.length
    ? filteredData.filter(r => selectedRecords.includes(r.id))
    : filteredData;

  const totalAmount = selectedOrAllData.reduce((sum, r) => sum + Number(r.amount || 0), 0);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Commission_Report_${fromDate}_${toDate}`,
  });

  const handleSelectRecord = (id) => {
    setSelectedRecords(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const allSelected = filteredData.length > 0 && selectedRecords.length === filteredData.length;

  const handleSelectAll = () => {
    setSelectedRecords(allSelected ? [] : filteredData.map(e => e.id));
  };

  const formatDate = (dateStr) => (dateStr ? new Date(dateStr).toLocaleDateString("en-CA") : "-");
  const formatMoney = (val) =>
    Number(val || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // ---------- Visible-column helpers (shared by table, cards and footer) ----------
  const show = (key) => visibleColumnKeys.includes(key);

  // Number of visible columns that sit before "amount" (used for the footer label colSpan)
  const leadingVisibleCount = ["index", "empId", "name", "branch", "department", "type", "date"].filter(show).length;

  // Sort options for the mobile sort bar (table headers are hidden on mobile)
  const sortOptions = allColumns
    .filter(c => c.key !== "index" && show(c.key))
    .map(c => ({ key: c.key, label: c.label }));

  const exportToExcel = () => {
    if (selectedOrAllData.length === 0) {
      alert("No data to export!");
      return;
    }

    const periodText = `PERIOD: ${fromDate || "ANY"} TO ${toDate || "ANY"}${selectedCommissionType ? ` | TYPE: ${selectedCommissionType.toUpperCase()}` : ""}`;
    const reportDate = `Report Generated: ${new Date().toLocaleDateString()}`;

    const activeCols = [];
    if (show("index")) activeCols.push({ key: "index", label: "#", wch: 6 });
    if (show("empId")) activeCols.push({ key: "empId", label: "Emp ID", wch: 12 });
    if (show("name")) activeCols.push({ key: "name", label: "Employee Name", wch: 25 });
    if (show("branch")) activeCols.push({ key: "branch", label: "Branch", wch: 15 });
    if (show("department")) activeCols.push({ key: "department", label: "Department", wch: 20 });
    if (show("type")) activeCols.push({ key: "type", label: "Commission Name", wch: 20 });
    if (show("date")) activeCols.push({ key: "date", label: "Date", wch: 12 });
    if (show("amount")) activeCols.push({ key: "amount", label: "Amount (LKR)", wch: 15 });
    if (show("description")) activeCols.push({ key: "description", label: "Description", wch: 25 });

    const header = [
      [
        {
          v: companySettings.name.toUpperCase(),
          s: { font: { bold: true, sz: 16 }, alignment: { horizontal: "center" } }
        }
      ],
      [
        {
          v: "EMPLOYEE COMMISSION MASTER REPORT",
          s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" } }
        }
      ],
      [
        {
          v: periodText,
          s: { font: { italic: true, sz: 10 }, alignment: { horizontal: "center" } }
        }
      ],
      [
        {
          v: reportDate,
          s: { font: { sz: 9 }, alignment: { horizontal: "center" } }
        }
      ],
      [],
      activeCols.map(col => col.label).map(h => ({
        v: h,
        s: {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "059669" } }, // Emerald-600
          alignment: { horizontal: "center", vertical: "center" },
          border: {
            top: { style: "thin" }, bottom: { style: "thin" },
            left: { style: "thin" }, right: { style: "thin" }
          }
        }
      }))
    ];

    const rows = selectedOrAllData.map((item, idx) => {
      const rowData = [];
      activeCols.forEach(col => {
        if (col.key === "index") rowData.push(idx + 1);
        else if (col.key === "empId") rowData.push(item.employeeId);
        else if (col.key === "name") rowData.push(item.name);
        else if (col.key === "branch") rowData.push(item.branchName);
        else if (col.key === "department") rowData.push(item.departmentName);
        else if (col.key === "type") rowData.push(item.commission_name);
        else if (col.key === "date") rowData.push(formatDate(item.start_date));
        else if (col.key === "amount") rowData.push(Number(item.amount) || 0);
        else if (col.key === "description") rowData.push(item.description || "-");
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
      } else if (col.key === "amount") {
        footerRow.push(totalAmount);
      } else {
        footerRow.push("");
      }
    });

    const footer = [
      footerRow.map((f, i) => {
        const isTotalVal = activeCols[i]?.key === "amount";
        return {
          v: f,
          s: {
            font: { bold: true, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "0F172A" } }, // Slate-900
            alignment: { horizontal: isTotalVal ? "right" : "left" },
            border: { top: { style: "medium" } }
          }
        };
      })
    ];

    const finalData = [...header, ...rows, ...footer];
    const ws = XLSX.utils.aoa_to_sheet(finalData);

    ws["!cols"] = activeCols.map(c => ({ wch: c.wch }));
    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: activeCols.length - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: activeCols.length - 1 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: activeCols.length - 1 } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: activeCols.length - 1 } }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Commissions");

    XLSX.writeFile(wb, `Commission_Report_${displayMonth.replace(" ", "_")}.xlsx`);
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

      {/* TOOLBAR (sticky only from md up, so it never eats the whole phone screen) */}
      <div className="no-print bg-white border-b border-slate-200 md:sticky md:top-0 z-50 shadow-sm">
        <div className="w-full px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Button onClick={() => navigate(-1)} variant="ghost" size="icon" className="rounded-full shrink-0">
              <ArrowLeft className="w-5 h-5 text-slate-600" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-sm font-black uppercase tracking-tight text-slate-800 truncate">Commission Master Report</h1>
              <p className="text-[10px] font-bold text-slate-400 truncate">PAYROLL MANAGEMENT SYSTEM</p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Filters toggle: phones & tablets only */}
            <Button
              onClick={() => setShowFilters(v => !v)}
              variant="outline"
              className="lg:hidden h-9 px-3 text-[12px] font-bold gap-2"
              aria-expanded={showFilters}
              aria-label="Toggle filters"
            >
              <SlidersHorizontal size={16} />
              <span className="hidden sm:inline">FILTERS</span>
            </Button>
            <ColumnSelector columns={allColumns} visibleKeys={visibleColumnKeys} onChange={setVisibleColumnKeys} />
            <Button
              onClick={exportToExcel}
              variant="outline"
              className="h-9 px-3 sm:px-4 text-emerald-600 border-emerald-600 hover:bg-emerald-50 text-[12px] font-bold gap-2"
              aria-label="Export Excel"
            >
              <FileSpreadsheet size={16} /> <span className="hidden sm:inline">EXPORT EXCEL</span>
            </Button>
            <Button
              onClick={handlePrint}
              className="h-9 px-3 sm:px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-2"
              aria-label="Print"
            >
              <Printer className="w-4 h-4" /> <span className="hidden sm:inline">PRINT</span>
            </Button>
          </div>
        </div>
      </div>

      <main className="max-w-[1600px] mx-auto p-2 sm:p-4 lg:p-6 space-y-4">
        {/* FILTER SECTION: collapsible on mobile/tablet, always visible on desktop */}
        <div
          className={`${showFilters ? "block" : "hidden"} lg:block bg-white px-3 py-2.5 sm:px-4 sm:py-3 rounded-xl border border-slate-200/90 no-print shadow-[0_1px_3px_rgba(15,23,42,0.04)]`}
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
            onBranchChange={setBranchId}
            onDepartmentChange={setDepartmentId}
            onFromDateChange={setFromDate}
            onToDateChange={setToDate}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            typeOptions={commissionTypeOptions}
            selectedType={selectedCommissionType}
            onTypeChange={(val) => {
              setSelectedCommissionType(val);
              setSelectedRecords([]);
            }}
            typeFilterLabel="Commission Type"
            typeAllLabel="All Commission Types"
            typePlaceholder="Select Commission Type"
          />
        </div>

        {/* PRINTABLE AREA */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden mb-10">
          <div ref={printRef} className="p-3 sm:p-6 lg:p-10 bg-white md:min-h-[600px] lg:min-h-[1000px] text-[11px]">
            {/* Company header */}
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 border-b-2 border-slate-900 pb-4 sm:pb-6 mb-4 sm:mb-8">
              <div className="space-y-1 min-w-0">
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-black uppercase tracking-tighter text-slate-900 break-words">{companySettings.name}</h1>
                <p className="text-xs font-bold text-slate-500 uppercase break-words">{companySettings.address}</p>
              </div>
              <div className="sm:text-right uppercase italic">
                <div className="inline-block bg-slate-900 text-white px-3 sm:px-4 py-1 text-[10px] font-black tracking-widest">Commission Report Ledger</div>
                <p className="mt-2 font-black text-slate-900 text-[10px]">MONTH: {displayMonth}</p>
                {selectedCommissionType && (
                  <p className="font-black text-emerald-700 text-[10px] mt-0.5">TYPE: {selectedCommissionType}</p>
                )}
                <p className="text-[9px] font-bold mt-1 text-slate-400">Date: {new Date().toLocaleDateString()}</p>
              </div>
            </div>

            {error && (
              <p className="no-print mb-4 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-600">{error}</p>
            )}

            {filteredData.length > 0 ? (
              <>
                {/* ================= MOBILE: card view (hidden from md up and when printing) ================= */}
                <div className="lg:hidden print:hidden">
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

                  <div className="flex items-center justify-between gap-2 mb-3 text-[11px] font-bold text-slate-500 uppercase">
                    <span>{filteredData.length} record{filteredData.length === 1 ? "" : "s"}</span>
                    <div className="flex items-center gap-3">
                      <button type="button" onClick={handleSelectAll} className="text-indigo-600 underline">
                        {allSelected ? "Unselect all" : "Select all"}
                      </button>
                      {selectedRecords.length > 0 && !allSelected && (
                        <button type="button" onClick={() => setSelectedRecords([])} className="text-indigo-600 underline">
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
                          className={`rounded-lg border bg-white shadow-sm overflow-hidden ${checked ? "border-indigo-500 ring-1 ring-indigo-500" : "border-slate-200"}`}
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
                              {show("name") && <p className="text-xs font-bold uppercase text-slate-900 break-words">{item.name}</p>}
                              {show("empId") && <p className="text-[10px] font-mono text-slate-500">ID: {item.employeeId}</p>}
                            </div>
                            {show("index") && <span className="text-[10px] font-medium text-slate-400">#{idx + 1}</span>}
                          </div>

                          <dl className="grid grid-cols-2 gap-px bg-slate-200">
                            {show("type") && (
                              <div className="px-3 py-2 min-w-0 bg-white">
                                <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">Commission Name</dt>
                                <dd className="text-xs font-semibold uppercase text-emerald-600 break-words">{item.commission_name || "-"}</dd>
                              </div>
                            )}
                            {show("date") && (
                              <div className="px-3 py-2 min-w-0 bg-white">
                                <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">Date</dt>
                                <dd className="text-xs font-mono text-slate-700">{formatDate(item.start_date)}</dd>
                              </div>
                            )}
                            {show("branch") && (
                              <div className="px-3 py-2 min-w-0 bg-white">
                                <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">Branch</dt>
                                <dd className="text-xs font-medium uppercase text-slate-700 break-words">{item.branchName}</dd>
                              </div>
                            )}
                            {show("department") && (
                              <div className="px-3 py-2 min-w-0 bg-white">
                                <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">Department</dt>
                                <dd className="text-xs font-medium uppercase text-slate-700 break-words">{item.departmentName}</dd>
                              </div>
                            )}
                            {show("description") && (
                              <div className="px-3 py-2 min-w-0 bg-white col-span-2">
                                <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">Description</dt>
                                <dd className="text-xs text-slate-600 break-words">{item.description || "—"}</dd>
                              </div>
                            )}
                            {show("amount") && (
                              <div className="px-3 py-2 min-w-0 bg-emerald-50 col-span-2">
                                <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">Amount (LKR)</dt>
                                <dd className="text-sm font-black tabular-nums text-emerald-700">{formatMoney(item.amount)}</dd>
                              </div>
                            )}
                          </dl>
                        </div>
                      );
                    })}
                  </div>

                  {/* Grand total card */}
                  <div className="mt-4 rounded-lg overflow-hidden border border-slate-700 bg-slate-900 text-white">
                    <div className="px-3 py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-black uppercase tracking-wider">Grand Total</p>
                        <p className="text-[10px] text-slate-300">{selectedOrAllData.length} record{selectedOrAllData.length === 1 ? "" : "s"}</p>
                      </div>
                      <p className="text-sm font-black tabular-nums">{formatMoney(totalAmount)}</p>
                    </div>
                  </div>
                </div>

                {/* ================= TABLET / DESKTOP / PRINT: table with horizontal scroll ================= */}
                <div className="hidden lg:block print:block overflow-x-auto print-scroll">
                  <table className="w-full min-w-[900px] print:min-w-0 text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-y border-slate-200">
                        <th className="p-3 text-center no-print w-10">
                          <input type="checkbox" checked={allSelected} onChange={handleSelectAll} className="rounded border-slate-300" />
                        </th>
                        {show("index") && <th className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center">#</th>}
                        {show("empId") && <SortableTh sortKey="empId" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Emp ID</SortableTh>}
                        {show("name") && <SortableTh sortKey="name" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Employee Name</SortableTh>}
                        {show("branch") && <SortableTh sortKey="branch" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Branch</SortableTh>}
                        {show("department") && <SortableTh sortKey="department" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Department</SortableTh>}
                        {show("type") && <SortableTh sortKey="type" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Commission Name</SortableTh>}
                        {show("date") && <SortableTh sortKey="date" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center"><Calendar size={12} className="inline mr-1" /> Date</SortableTh>}
                        {show("amount") && <SortableTh sortKey="amount" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" className="p-3 text-[10px] font-bold uppercase text-slate-500 text-right"><DollarSign size={12} className="inline mr-1" /> Amount (LKR)</SortableTh>}
                        {show("description") && <SortableTh sortKey="description" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Description</SortableTh>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortedData.map((item, idx) => (
                        <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="p-3 text-center no-print">
                            <input type="checkbox" checked={selectedRecords.includes(item.id)} onChange={() => handleSelectRecord(item.id)} className="rounded border-slate-300" />
                          </td>
                          {show("index") && <td className="p-3 text-[11px] font-mono font-bold text-slate-600 text-center">{idx + 1}</td>}
                          {show("empId") && <td className="p-3 text-[11px] font-mono font-bold text-slate-600">{item.employeeId}</td>}
                          {show("name") && <td className="p-3 text-[12px] font-bold text-slate-900 uppercase">{item.name}</td>}
                          {show("branch") && <td className="p-3 text-[10px] font-medium text-slate-600 uppercase">{item.branchName}</td>}
                          {show("department") && <td className="p-3 text-[10px] font-medium text-slate-600 uppercase">{item.departmentName}</td>}
                          {show("type") && <td className="p-3 text-[11px] font-semibold text-emerald-600 uppercase">{item.commission_name}</td>}
                          {show("date") && <td className="p-3 text-[11px] font-mono text-slate-600 text-center">{formatDate(item.start_date)}</td>}
                          {show("amount") && (
                            <td className="p-3 text-[12px] font-bold text-slate-900 text-right font-mono">
                              {formatMoney(item.amount)}
                            </td>
                          )}
                          {show("description") && <td className="p-3 text-[11px] text-slate-500 max-w-[200px] truncate print:max-w-none print:whitespace-normal">{item.description || "—"}</td>}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-900 text-white font-bold">
                        <td className="p-3 no-print"></td>
                        {leadingVisibleCount > 0 && (
                          <td colSpan={leadingVisibleCount} className="p-3 text-[11px] uppercase tracking-wider">
                            Grand Total ({selectedOrAllData.length} records)
                          </td>
                        )}
                        {show("amount") && (
                          <td className="p-3 text-[12px] text-right font-mono">
                            {formatMoney(totalAmount)}
                          </td>
                        )}
                        {show("description") && <td></td>}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            ) : (
              <div className="text-center py-12 sm:py-20 border-2 border-dashed border-slate-200 rounded-xl">
                <p className="text-slate-400 font-bold px-4">No commission records found for the selected filters.</p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default CommissionReport;
