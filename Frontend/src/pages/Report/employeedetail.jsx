import React, { useRef, useState, useEffect, useMemo } from "react";
import { useReactToPrint } from "react-to-print";
import { Button } from "components/ui/Button";
import {
  Printer, ArrowLeft, Search, FileText,
  ChevronLeft, ChevronRight, FileSpreadsheet, SlidersHorizontal
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";
import XLSX from "xlsx-js-style";
import { ColumnSelector } from "components/ui/ColumnSelector";
import { useTableSort, SortableTh } from "utils/useTableSort";

const EmployeeDetailReport = () => {
  const navigate = useNavigate();
  const printRef = useRef();

  const allColumns = [
    { key: "index", label: "#", defaultVisible: true, wch: 5 },
    { key: "employeeId", label: "ID", defaultVisible: true, wch: 10 },
    { key: "card_id", label: "Card ID", defaultVisible: true, wch: 12 },
    { key: "name", label: "Full Name", defaultVisible: true, wch: 25 },
    { key: "nic", label: "NIC", defaultVisible: true, wch: 15 },
    { key: "phone", label: "Mobile No", defaultVisible: true, wch: 12 },
    { key: "email", label: "Email", defaultVisible: false, wch: 15 },
    { key: "gender", label: "Gender", defaultVisible: false, wch: 10 },
    { key: "address", label: "Address", defaultVisible: false, wch: 15 },
    { key: "dateOfBirth", label: "Date of Birth", defaultVisible: false, wch: 15 },
    { key: "epfNo", label: "EPF No", defaultVisible: true, wch: 15 },
    { key: "branch", label: "Branch", defaultVisible: true, wch: 15 },
    { key: "department", label: "Department", defaultVisible: true, wch: 18 },
    { key: "designation", label: "Designation", defaultVisible: true, wch: 18 },
    { key: "staffType", label: "Staff Type", defaultVisible: true, wch: 12 },
    { key: "salaryType", label: "Salary Type", defaultVisible: true, wch: 12 },
    { key: "paymentMethod", label: "Payment Method", defaultVisible: false, wch: 15 },
    { key: "bank", label: "Bank Details", defaultVisible: true, wch: 20 },
    { key: "joinDate", label: "Join Date", defaultVisible: true, wch: 15 }
  ];

  const [visibleColumnKeys, setVisibleColumnKeys] = useState(() => {
    const saved = localStorage.getItem("visible_cols_employee_detail");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (!parsed.includes("card_id")) {
          return [...parsed, "card_id"];
        }
        return parsed;
      } catch (e) {
        // fallback
      }
    }
    return allColumns.filter(c => c.defaultVisible !== false).map(c => c.key);
  });

  useEffect(() => {
    localStorage.setItem("visible_cols_employee_detail", JSON.stringify(visibleColumnKeys));
  }, [visibleColumnKeys]);

  const show = (key) => visibleColumnKeys.includes(key);

  // --- State Management ---
  const [employeeData, setEmployeeData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [companySettings, setCompanySettings] = useState({ name: "COMPANY NAME", address: "Company Address" });
  const [meta, setMeta] = useState({ branches: [], departments: [], designations: [], paymentMethods: [], staffTypes: [] });

  // Mobile / tablet: filters are collapsed by default
  const [showFilters, setShowFilters] = useState(false);

  // Filter States (As in Employee Form)
  const [filters, setFilters] = useState({
    branch: "",
    dept: "",
    desig: "",
    payMethod: "",
    epfStatus: "",
    search: "",
    salaryType: "",
    staffType: ""
  });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  // Go back to page 1 whenever the filters change (otherwise you can land on an empty page)
  useEffect(() => {
    setCurrentPage(1);
  }, [filters]);

  // --- Initial Data Fetch ---
  useEffect(() => {
    const fetchAllData = async () => {
      try {
        const token = localStorage.getItem("authToken");
        const config = { headers: { Authorization: `Bearer ${token}` } };

        const [emp, br, dep, des, pay, settings, staff] = await Promise.all([
          axios.get("/employees", config),
          axios.get("/branches", config),
          axios.get("/departments", config),
          axios.get("/designations", config),
          axios.get("/payment-method", config),
          axios.get("/company-settings"),
          axios.get("/employee-type", config)
        ]);

        const reportEmployees = Array.isArray(emp.data) ? emp.data : emp.data.data || [];
        // `/employees` is already restricted by the reports_employee branch
        // rule. Keep the branch picker in the same scope; otherwise it lists
        // every company branch even when its employees cannot appear here.
        const visibleBranchIds = new Set(
          reportEmployees.map((employee) => String(employee.branchId)).filter(Boolean),
        );
        setEmployeeData(reportEmployees);
        setCompanySettings(settings.data || companySettings);
        setMeta({
          branches: (br.data.data || br.data || []).filter((branch) => visibleBranchIds.has(String(branch.id))),
          departments: dep.data.data || dep.data || [],
          designations: des.data.data || des.data || [],
          paymentMethods: pay.data.data || pay.data || [],
          staffTypes: staff.data.data || staff.data || []
        });
      } catch (err) {
        console.error("Error fetching data:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchAllData();
  }, []);

  const formatLocalDate = (dateStr) => {
  if (!dateStr) return "";
  if (typeof dateStr === "string") {
    const datePart = dateStr.split("T")[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(datePart) && !dateStr.includes("T")) {
      return datePart;
    }
  }
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return String(dateStr);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

  const calculateDuration = (joinDate) => {
    if (!joinDate) return "";
    const formatted = formatLocalDate(joinDate);
    if (!formatted) return "";
    const [y, m, d] = formatted.split("-").map(Number);
    const start = new Date(y, m - 1, d);
    const end = new Date();
    if (isNaN(start.getTime())) return "";

    let years = end.getFullYear() - start.getFullYear();
    let months = end.getMonth() - start.getMonth();
    let days = end.getDate() - start.getDate();

    if (days < 0) {
      months -= 1;
      const prevMonth = new Date(end.getFullYear(), end.getMonth(), 0);
      days += prevMonth.getDate();
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }

    if (years < 0) return "Not Joined Yet";
    if (years === 0 && months === 0 && days === 0) return "Joined Today";

    let result = [];
    if (years > 0) result.push(`${years}Y`);
    if (months > 0) result.push(`${months}M`);
    if (days > 0) result.push(`${days}D`);

    return result.join(" ");
  };

  // --- Filter Logic ---
  const filteredData = useMemo(() => {
    return employeeData.filter(emp => {
      const matchBranch = !filters.branch || emp.branchId?.toString() === filters.branch;
      const matchDept = !filters.dept || emp.departmentId?.toString() === filters.dept;
      const matchDesig = !filters.desig || emp.designationId?.toString() === filters.desig;
      const matchPay = !filters.payMethod || emp.paymentMethodId?.toString() === filters.payMethod;
      const matchEpf = filters.epfStatus === "" || emp.epf_active?.toString() === filters.epfStatus;
      const matchSalaryType = !filters.salaryType || emp.salary_type === filters.salaryType;
      const matchStaffType = !filters.staffType || emp.staffTypeId?.toString() === filters.staffType;
      const matchSearch = !filters.search ||
        `${emp.firstName} ${emp.lastName} ${emp.employeeId} ${emp.card_id || ''} ${emp.nic} ${emp.salary_type || ''} ${emp.staffTypeName || ''}`.toLowerCase().includes(filters.search.toLowerCase());

      return matchBranch && matchDept && matchDesig && matchPay && matchEpf && matchSalaryType && matchStaffType && matchSearch;
    });
  }, [filters, employeeData]);

  // --- Value Getters for sorting ---
  const valueGettersEmployee = useMemo(() => ({
    employeeId: (emp) => emp.employeeId || "",
    card_id: (emp) => emp.card_id || "",
    name: (emp) => `${emp.firstName || ""} ${emp.lastName || ""}`,
    nic: (emp) => emp.nic || "",
    phone: (emp) => emp.phone || "",
    email: (emp) => emp.email || "",
    gender: (emp) => emp.gender || "",
    address: (emp) => emp.address || "",
    dateOfBirth: (emp) => emp.dateOfBirth ? new Date(emp.dateOfBirth).getTime() : 0,
    epfNo: (emp) => emp.epfNo || "",
    branch: (emp) => emp.branchName || "",
    department: (emp) => emp.departmentName || "",
    designation: (emp) => emp.designationName || "",
    staffType: (emp) => emp.staffTypeName || "",
    salaryType: (emp) => emp.salary_type || "",
    paymentMethod: (emp) => emp.paymentMethodName || "",
    bank: (emp) => `${emp.bankName || ""} ${emp.accountNumber || ""}`,
    joinDate: (emp) => emp.dateJoined ? new Date(emp.dateJoined).getTime() : 0
  }), []);

  // Use the table sort hook
  const { sortedData, sortConfig, handleSort } = useTableSort(filteredData, "employeeId", "asc", valueGettersEmployee);

  // Labels for Report Header
  const selectedLabels = useMemo(() => {
    const branch = meta.branches.find(b => b.id.toString() === filters.branch)?.name || "ALL BRANCHES";
    const dept = meta.departments.find(d => d.id.toString() === filters.dept)?.name || "ALL DEPARTMENTS";
    const payMethod = meta.paymentMethods.find(p => p.id.toString() === filters.payMethod)?.name || "ALL METHODS";
    const epfStatus = filters.epfStatus === "" ? "ALL EPF STATUS" : filters.epfStatus === "1" ? "EPF ACTIVE" : "NON-EPF";
    const salaryType = filters.salaryType || "ALL SALARY TYPES";
    return { branch, dept, payMethod, epfStatus, salaryType };
  }, [filters, meta]);

  // Pagination Calculations on sorted data
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = sortedData.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.max(1, Math.ceil(sortedData.length / itemsPerPage));

  // Sort options for the mobile sort bar (table headers are hidden on mobile)
  const sortOptions = allColumns
    .filter(c => c.key !== "index" && show(c.key))
    .map(c => ({ key: c.key, label: c.label }));

  // Builds the list of detail cells for one employee card (mobile view)
  const buildCardItems = (emp) => {
    const items = [];
    const add = (key, label, value, wide = false) => {
      if (show(key)) items.push({ key, label, value: value || "-", wide });
    };
    add("nic", "NIC", emp.nic);
    add("card_id", "Card ID", emp.card_id);
    add("phone", "Mobile No", emp.phone);
    add("email", "Email", emp.email, true);
    add("gender", "Gender", emp.gender);
    add("dateOfBirth", "Date of Birth", emp.dateOfBirth?.split("T")[0]);
    add("address", "Address", emp.address, true);
    add("epfNo", "EPF", emp.epf_active ? `EPF${emp.epfNo ? ` - ${emp.epfNo}` : ""}` : "Non-EPF");
    add("branch", "Branch", emp.branchName);
    add("department", "Department", emp.departmentName);
    add("designation", "Designation", emp.designationName);
    add("staffType", "Staff Type", emp.staffTypeName);
    add("salaryType", "Salary Type", emp.salary_type);
    add("paymentMethod", "Payment Method", emp.paymentMethodName);
    add("bank", "Bank Details", emp.bankName ? `${emp.bankName}${emp.accountNumber ? ` - ${emp.accountNumber}` : ""}` : "", true);
    add(
      "joinDate",
      "Join Date",
      emp.dateJoined ? `${formatLocalDate(emp.dateJoined)}${calculateDuration(emp.dateJoined) ? ` (${calculateDuration(emp.dateJoined)})` : ""}` : "",
      true
    );
    return items;
  };

  const handleExportExcel = () => {
    if (sortedData.length === 0) {
      alert("No data to export!");
      return;
    }

    const activeCols = allColumns.filter(c => visibleColumnKeys.includes(c.key));
    const companyName = companySettings.name?.toUpperCase() || "COMPANY NAME";

    // Header Information
    const headerInfo = [
      [{ v: companyName, s: { font: { bold: true, sz: 14 }, alignment: { horizontal: "center" } } }],
      [{ v: "EMPLOYEE MASTER REGISTRY", s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" } } }],
      [{ v: `Branch: ${selectedLabels.branch} | Dept: ${selectedLabels.dept} | Pay Method: ${selectedLabels.payMethod} | EPF: ${selectedLabels.epfStatus} | Salary Type: ${selectedLabels.salaryType}`, s: { alignment: { horizontal: "center" } } }],
      [],
    ];

    // Table Data mapping using sortedData
    const excelRows = sortedData.map((emp, idx) => {
      const row = {};
      activeCols.forEach(col => {
        if (col.key === "index") row[col.label] = idx + 1;
        else if (col.key === "employeeId") row[col.label] = emp.employeeId;
        else if (col.key === "card_id") row[col.label] = emp.card_id || "-";
        else if (col.key === "name") row[col.label] = `${emp.firstName} ${emp.lastName}`;
        else if (col.key === "nic") row[col.label] = emp.nic;
        else if (col.key === "phone") row[col.label] = emp.phone || "-";
        else if (col.key === "gender") row[col.label] = emp.gender || "-";
        else if (col.key === "address") row[col.label] = emp.address || "-";
        else if (col.key === "email") row[col.label] = emp.email || "-";
        else if (col.key === "dateOfBirth") row[col.label] = emp.dateOfBirth ? formatLocalDate(emp.dateOfBirth) : "-";
        else if (col.key === "epfNo") row[col.label] = emp.epfNo || (Number(emp.epf_active) === 1 ? "EPF Active" : "Non-EPF");
        else if (col.key === "branch") row[col.label] = emp.branchName;
        else if (col.key === "department") row[col.label] = emp.departmentName;
        else if (col.key === "designation") row[col.label] = emp.designationName;
        else if (col.key === "staffType") row[col.label] = emp.staffTypeName;
        else if (col.key === "salaryType") row[col.label] = emp.salary_type || "-";
        else if (col.key === "paymentMethod") row[col.label] = emp.paymentMethodName;
        else if (col.key === "bank") row[col.label] = emp.bankName ? `${emp.bankName} - ${emp.accountNumber || ''}` : "-";
        else if (col.key === "joinDate") row[col.label] = emp.dateJoined ? formatLocalDate(emp.dateJoined) : "-";
      });
      return row;
    });

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet(headerInfo);

    const lastColIndex = activeCols.length - 1;
    worksheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: lastColIndex } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: lastColIndex } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: lastColIndex } },
    ];

    // Add JSON data starting from row 5
    XLSX.utils.sheet_add_json(worksheet, excelRows, { origin: "A5", skipHeader: false });
    worksheet["!cols"] = activeCols.map(c => ({ wch: c.wch }));

    // Styling headers (Row 5 - index 4)
    const range = XLSX.utils.decode_range(worksheet["!ref"]);
    for (let C = range.s.c; C <= range.e.c; ++C) {
      const headerCell = XLSX.utils.encode_cell({ r: 4, c: C });
      if (worksheet[headerCell]) {
        worksheet[headerCell].s = {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "334155" } },
          alignment: { horizontal: "center" },
          border: { bottom: { style: "thin", color: { rgb: "000000" } } }
        };
      }
    }

    XLSX.utils.book_append_sheet(workbook, worksheet, "Employees");
    XLSX.writeFile(workbook, `Employee_Registry_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handlePrint = useReactToPrint({ contentRef: printRef });

  if (loading) return <div className="p-10 text-center font-bold text-slate-400 uppercase tracking-widest">Loading Registry...</div>;

  const selectClass =
    "w-full min-w-0 h-10 text-[12px] border rounded-lg px-2 bg-slate-50 outline-none font-medium focus:ring-2 focus:ring-indigo-500";

  return (
    <div className="min-h-screen bg-[#f1f5f9] font-sans antialiased">
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 8mm; }
          .no-print { display: none !important; }
          .print-scroll { overflow: visible !important; }
          table { width: 100% !important; min-width: 0 !important; }
        }
      `}</style>

      {/* Toolbar (sticky only from md up, so it never eats the whole phone screen) */}
      <div className="bg-white border-b border-slate-200 no-print shadow-sm md:sticky md:top-0 z-50">
        <div className="w-full px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Button onClick={() => navigate(-1)} variant="ghost" size="icon" className="rounded-full shrink-0">
              <ArrowLeft className="w-5 h-5 text-slate-600" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-sm font-black uppercase tracking-tight text-slate-800 truncate">Employee Master Registry</h1>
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
              onClick={handleExportExcel}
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

      <main className="max-w-[1500px] mx-auto p-2 sm:p-4 lg:p-6 space-y-4">
        {/* Filters: collapsible grid on mobile/tablet, always visible on desktop */}
        <div
          className={`${showFilters ? "grid" : "hidden"} lg:grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3 bg-white p-3 sm:p-4 rounded-xl border border-slate-200 no-print shadow-sm`}
        >
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input
              className="w-full h-10 pl-9 pr-3 text-[12px] border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="Search..."
              value={filters.search}
              onChange={e => setFilters({ ...filters, search: e.target.value })}
            />
          </div>

          <select className={selectClass} value={filters.branch} onChange={e => setFilters({ ...filters, branch: e.target.value })}>
            <option value="">All Branches</option>
            {meta.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>

          <select className={selectClass} value={filters.dept} onChange={e => setFilters({ ...filters, dept: e.target.value })}>
            <option value="">All Departments</option>
            {meta.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>

          <select className={selectClass} value={filters.desig} onChange={e => setFilters({ ...filters, desig: e.target.value })}>
            <option value="">All Designations</option>
            {meta.designations.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>

          <select className={selectClass} value={filters.payMethod} onChange={e => setFilters({ ...filters, payMethod: e.target.value })}>
            <option value="">Pay Method</option>
            {meta.paymentMethods.map(pm => <option key={pm.id} value={pm.id.toString()}>{pm.name}</option>)}
          </select>

          <select className={`${selectClass} font-black text-indigo-600 uppercase`} value={filters.epfStatus} onChange={e => setFilters({ ...filters, epfStatus: e.target.value })}>
            <option value="">EPF Status</option>
            <option value="1">EPF Active</option>
            <option value="0">Non-EPF</option>
          </select>

          <select className={selectClass} value={filters.salaryType} onChange={e => setFilters({ ...filters, salaryType: e.target.value })}>
            <option value="">All Salary Types</option>
            <option value="Monthly">Monthly</option>
            <option value="Daily">Daily</option>
            <option value="Shift">Shift</option>
            <option value="Hourly">Hourly</option>
            <option value="Hybrid">Hybrid</option>
          </select>
        </div>

        {/* Report Canvas */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden mb-10">
          <div ref={printRef} className="p-3 sm:p-6 lg:p-10 bg-white md:min-h-[600px] lg:min-h-[1000px] text-[11px]">
            <div className="mb-6">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 border-b-2 border-black pb-4">
                <div className="min-w-0">
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tighter uppercase leading-none break-words">{companySettings.name}</h2>
                  <p className="font-bold text-slate-500 text-xs mt-1 break-words">{companySettings.address}</p>
                </div>
                <div className="sm:text-right uppercase">
                  <span className="inline-block bg-black text-white px-3 py-1 font-black text-[10px]">EMPLOYEE MASTER LIST</span>
                  <p className="mt-2 font-black text-slate-900">PRINTED: {new Date().toLocaleDateString()}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap gap-x-6 gap-y-2 mt-4 text-[10px] uppercase font-bold text-slate-700 border-b pb-4">
                <div className="flex flex-col sm:flex-row sm:gap-2"><span>Branch:</span><span className="text-black break-words">{selectedLabels.branch}</span></div>
                <div className="flex flex-col sm:flex-row sm:gap-2"><span>Department:</span><span className="text-black break-words">{selectedLabels.dept}</span></div>
                <div className="flex flex-col sm:flex-row sm:gap-2"><span>Payment:</span><span className="text-black break-words">{selectedLabels.payMethod}</span></div>
                <div className="flex flex-col sm:flex-row sm:gap-2"><span>EPF Status:</span><span className="text-black break-words">{selectedLabels.epfStatus}</span></div>
                <div className="flex flex-col sm:flex-row sm:gap-2"><span>Salary Type:</span><span className="text-black break-words">{selectedLabels.salaryType}</span></div>
              </div>
            </div>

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

              <p className="mb-3 text-[11px] font-bold text-slate-500 uppercase">
                {sortedData.length} employee{sortedData.length === 1 ? "" : "s"}
              </p>

              {currentItems.length === 0 && (
                <p className="py-10 text-center text-sm text-slate-400">No employees for the selected filters.</p>
              )}

              <div className="space-y-3">
                {currentItems.map((emp, idx) => {
                  const items = buildCardItems(emp);
                  return (
                    <div key={emp.employeeId} className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
                      <div className="flex items-start gap-3 px-3 py-2.5 bg-slate-50 border-b border-slate-200">
                        <div className="min-w-0 flex-1">
                          {show("name") && (
                            <p className="text-xs font-black uppercase text-slate-900 break-words">{emp.firstName} {emp.lastName}</p>
                          )}
                          {show("employeeId") && <p className="text-[10px] font-mono font-bold text-slate-500">ID: #{emp.employeeId}</p>}
                        </div>
                        {show("index") && (
                          <span className="text-[10px] font-medium text-slate-400">#{indexOfFirstItem + idx + 1}</span>
                        )}
                      </div>

                      {items.length > 0 && (
                        <dl className="grid grid-cols-2 gap-px bg-slate-200">
                          {items.map(it => (
                            <div key={it.key} className={`px-3 py-2 min-w-0 bg-white ${it.wide ? "col-span-2" : ""}`}>
                              <dt className="text-[9px] uppercase font-bold text-slate-500 truncate">{it.label}</dt>
                              <dd className={`text-xs font-semibold text-slate-800 break-words ${it.key === "email" ? "lowercase" : ""}`}>{it.value}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ================= TABLET / DESKTOP / PRINT: table with horizontal scroll ================= */}
            <div className="hidden lg:block print:block overflow-x-auto print-scroll">
              <table className="w-full min-w-[900px] print:min-w-0 border-collapse border border-black text-[9px]">
                <thead>
                  <tr className="bg-slate-50 text-black font-black uppercase border-b border-black">
                    {show("index") && <th className="border border-black p-1 w-6 text-center">#</th>}

                    {show("employeeId") && (
                      <SortableTh sortKey="employeeId" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-black p-1 w-14 text-center">ID</SortableTh>
                    )}
                    {show("card_id") && (
                      <SortableTh sortKey="card_id" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-black p-1 w-16 text-center">CARD ID</SortableTh>
                    )}
                    {show("name") && (
                      <SortableTh sortKey="name" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="left" className="border border-black p-1 text-left">FULL NAME</SortableTh>
                    )}
                    {show("nic") && (
                      <SortableTh sortKey="nic" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-black p-1 text-center">NIC</SortableTh>
                    )}
                    {show("phone") && (
                      <SortableTh sortKey="phone" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-black p-1 text-center">MOBILE NO</SortableTh>
                    )}
                    {show("email") && (
                      <SortableTh sortKey="email" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-black p-1 text-center">EMAIL</SortableTh>
                    )}
                    {show("gender") && (
                      <SortableTh sortKey="gender" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-black p-1 text-center">GENDER</SortableTh>
                    )}
                    {show("address") && (
                      <SortableTh sortKey="address" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-black p-1 text-center">ADDRESS</SortableTh>
                    )}
                    {show("dateOfBirth") && (
                      <SortableTh sortKey="dateOfBirth" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-black p-1 text-center leading-none">DATE OF BIRTH</SortableTh>
                    )}
                    {show("epfNo") && (
                      <SortableTh sortKey="epfNo" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-black p-1 text-center">EPF NO</SortableTh>
                    )}
                    {show("branch") && (
                      <SortableTh sortKey="branch" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-black p-1 text-center">BRANCH</SortableTh>
                    )}
                    {show("department") && (
                      <SortableTh sortKey="department" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-black p-1 text-center">DEPARTMENT</SortableTh>
                    )}
                    {show("designation") && (
                      <SortableTh sortKey="designation" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-black p-1 text-center">DESIGNATION</SortableTh>
                    )}
                    {show("staffType") && (
                      <SortableTh sortKey="staffType" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-black p-1 text-center whitespace-nowrap">STAFF TYPE</SortableTh>
                    )}
                    {show("salaryType") && (
                      <SortableTh sortKey="salaryType" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-black p-1 text-center whitespace-nowrap">SALARY TYPE</SortableTh>
                    )}
                    {show("paymentMethod") && (
                      <SortableTh sortKey="paymentMethod" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="center" className="border border-black p-1 text-center whitespace-nowrap">PAYMENT METHOD</SortableTh>
                    )}
                    {show("bank") && (
                      <SortableTh sortKey="bank" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="left" className="border border-black p-1 text-left">BANK DETAILS</SortableTh>
                    )}
                    {show("joinDate") && (
                      <SortableTh sortKey="joinDate" currentSortKey={sortConfig.key} currentDirection={sortConfig.direction} onSort={handleSort} align="right" className="border border-black p-1 text-right">JOIN DATE</SortableTh>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {currentItems.map((emp, idx) => (
                    <tr key={emp.employeeId} className="hover:bg-slate-50 font-bold text-slate-800">
                      {show("index") && <td className="border border-black p-1 text-center text-slate-400">{indexOfFirstItem + idx + 1}</td>}
                      {show("employeeId") && <td className="border border-black p-1 text-center font-black">#{emp.employeeId}</td>}
                      {show("card_id") && <td className="border border-black p-1 text-center font-mono font-bold text-slate-700">{emp.card_id || "-"}</td>}
                      {show("name") && (
                        <td className="border border-black p-1 uppercase">
                          <div className="font-black leading-tight text-black">{emp.firstName} {emp.lastName}</div>
                          <div className="text-[8px] text-blue-600 font-bold">{emp.designationName}</div>
                        </td>
                      )}
                      {show("nic") && <td className="border border-black p-1 text-center font-mono">{emp.nic}</td>}
                      {show("phone") && <td className="border border-black p-1 text-center">{emp.phone}</td>}
                      {show("email") && <td className="border border-black p-1 text-center lowercase text-[8px]">{emp.email}</td>}
                      {show("gender") && <td className="border border-black p-1 text-center capitalize">{emp.gender}</td>}
                      {show("address") && <td className="border border-black p-1 text-center max-w-[100px] truncate print:max-w-none print:whitespace-normal">{emp.address}</td>}
                      {show("dateOfBirth") && <td className="border border-black p-1 text-center">{emp.dateOfBirth ? formatLocalDate(emp.dateOfBirth) : "-"}</td>}
                      {show("epfNo") && (
                        <td className="border border-black p-1 text-center">
                          {emp.epf_active ? (
                            <div className="flex flex-col"><span className="text-emerald-600 font-black">EPF</span><span className="text-[8px] text-slate-400">{emp.epfNo}</span></div>
                          ) : <span className="text-rose-500 font-black uppercase">NON</span>}
                        </td>
                      )}
                      {show("branch") && <td className="border border-black p-1 text-center">{emp.branchName}</td>}
                      {show("department") && <td className="border border-black p-1 text-center">{emp.departmentName}</td>}
                      {show("designation") && <td className="border border-black p-1 text-center leading-tight">{emp.designationName}</td>}
                      {show("staffType") && <td className="border border-black p-1 text-center">{emp.staffTypeName || "N/A"}</td>}
                      {show("salaryType") && <td className="border border-black p-1 text-center">{emp.salary_type || "N/A"}</td>}
                      {show("paymentMethod") && <td className="border border-black p-1 text-center capitalize">{emp.paymentMethodName}</td>}
                      {show("bank") && (
                        <td className="border border-black p-1 leading-none uppercase">
                          <div className="font-black">{emp.bankName}</div>
                          <div className="text-blue-700 font-mono">{emp.accountNumber}</div>
                        </td>
                      )}
                      {show("joinDate") && (
                        <td className="border border-black p-1 text-right">
                          <div className="font-mono">{emp.dateJoined ? formatLocalDate(emp.dateJoined) : "-"}</div>
                          {emp.dateJoined && (
                            <div className="text-[8px] text-slate-500 font-bold uppercase mt-0.5">
                              {calculateDuration(emp.dateJoined)}
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="mt-4 flex flex-wrap justify-between items-center gap-2 no-print border-t pt-4">
              <p className="text-[10px] font-bold uppercase text-slate-400">
                {sortedData.length === 0 ? "0 records" : `${indexOfFirstItem + 1}-${Math.min(indexOfLastItem, sortedData.length)} of ${sortedData.length}`}
              </p>
              <div className="flex gap-1 items-center">
                <Button disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)} variant="outline" size="sm" className="h-8 w-8 p-0 border-slate-300" aria-label="Previous page">
                  <ChevronLeft size={16} />
                </Button>
                <div className="px-3 font-black text-xs text-indigo-600">{currentPage} / {totalPages}</div>
                <Button disabled={currentPage === totalPages} onClick={() => setCurrentPage(p => p + 1)} variant="outline" size="sm" className="h-8 w-8 p-0 border-slate-300" aria-label="Next page">
                  <ChevronRight size={16} />
                </Button>
              </div>
            </div>

            {/* Print Footer */}
            <div className="mt-2 text-center text-[9px] font-medium text-slate-400 italic">
              <FileText size={12} className="inline mr-1" />
              Computer Generated Report - {new Date().toLocaleString()}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default EmployeeDetailReport;
