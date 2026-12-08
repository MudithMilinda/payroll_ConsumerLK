import React, { useRef, useState, useEffect, useMemo } from "react";
import { useReactToPrint } from "react-to-print";
import { Button } from "components/ui/Button";
import {
  Printer,
  ArrowLeft,
  Calendar,
  FileText,
  FileSpreadsheet,
  SlidersHorizontal,
  Package,
  UserCheck,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";
import XLSX from "xlsx-js-style";
import ReportFilter from "components/ReportFilter";
import { ColumnSelector } from "components/ui/ColumnSelector";
import { useTableSort, SortableTh } from "utils/useTableSort";

const getAssignmentStatus = (item) => {
  if (!item.return_date) return "assigned";
  if (/^\[REPLACE\]/i.test(String(item.note || "").trim())) return "replaced";
  return "returned";
};

const statusBadgeClass = (status) => {
  if (status === "assigned") return "bg-blue-50 text-blue-700 border-blue-200";
  if (status === "replaced") return "bg-amber-50 text-amber-700 border-amber-200";
  if (status === "returned") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  return "bg-slate-100 text-slate-700 border-slate-200";
};

const AssetReport = () => {
  const navigate = useNavigate();
  const printRef = useRef();

  const [activeTab, setActiveTab] = useState("assignments"); // "assignments" | "inventory"

  const assignmentColumns = useMemo(
    () => [
      { key: "index", label: "#", defaultVisible: true, wch: 6 },
      { key: "empId", label: "Emp ID", defaultVisible: true, wch: 12 },
      { key: "employee", label: "Employee Name", defaultVisible: true, wch: 22 },
      { key: "branch", label: "Branch", defaultVisible: true, wch: 15 },
      { key: "department", label: "Department", defaultVisible: true, wch: 16 },
      { key: "code", label: "Asset Code", defaultVisible: true, wch: 14 },
      { key: "item", label: "Asset Name", defaultVisible: true, wch: 22 },
      { key: "category", label: "Category", defaultVisible: true, wch: 16 },
      { key: "qty", label: "Qty", defaultVisible: true, wch: 7 },
      { key: "issueDate", label: "Issue Date", defaultVisible: true, wch: 12 },
      { key: "returnDate", label: "Return Date", defaultVisible: true, wch: 12 },
      { key: "status", label: "Status", defaultVisible: true, wch: 12 },
      { key: "deduction", label: "Deduction (LKR)", defaultVisible: true, wch: 15 },
    ],
    []
  );

  const inventoryColumns = useMemo(
    () => [
      { key: "index", label: "#", defaultVisible: true, wch: 6 },
      { key: "code", label: "Asset Code", defaultVisible: true, wch: 15 },
      { key: "item", label: "Asset Name", defaultVisible: true, wch: 24 },
      { key: "category", label: "Category", defaultVisible: true, wch: 18 },
      { key: "totalQty", label: "Total Qty", defaultVisible: true, wch: 10 },
      { key: "assignedQty", label: "Assigned", defaultVisible: true, wch: 10 },
      { key: "availableQty", label: "Available", defaultVisible: true, wch: 10 },
      { key: "status", label: "Status", defaultVisible: true, wch: 14 },
      { key: "description", label: "Description", defaultVisible: true, wch: 26 },
    ],
    []
  );

  const [visibleAssignCols, setVisibleAssignCols] = useState(() => {
    const saved = localStorage.getItem("visible_cols_asset_assignments");
    return saved ? JSON.parse(saved) : assignmentColumns.map((c) => c.key);
  });

  const [visibleInvCols, setVisibleInvCols] = useState(() => {
    const saved = localStorage.getItem("visible_cols_asset_inventory");
    return saved ? JSON.parse(saved) : inventoryColumns.map((c) => c.key);
  });

  useEffect(() => {
    localStorage.setItem("visible_cols_asset_assignments", JSON.stringify(visibleAssignCols));
  }, [visibleAssignCols]);

  useEffect(() => {
    localStorage.setItem("visible_cols_asset_inventory", JSON.stringify(visibleInvCols));
  }, [visibleInvCols]);

  const [companySettings, setCompanySettings] = useState({
    name: "COMPANY NAME",
    address: "Address",
  });
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [historyData, setHistoryData] = useState([]);
  const [inventoryData, setInventoryData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [assignmentStatus, setAssignmentStatus] = useState(""); // "" | "assigned" | "returned" | "replaced"
  const [selectedIds, setSelectedIds] = useState([]);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    const fetchAll = async () => {
      setLoading(true);
      setError(null);
      try {
        const token = localStorage.getItem("authToken");
        const headers = { Authorization: `Bearer ${token}` };
        const [branchRes, deptRes, settingsRes, catRes, histRes, invRes] = await Promise.all([
          axios.get("/branches?feature=inventory_assignments", { headers }).catch(() => ({ data: [] })),
          axios.get("/departments", { headers }).catch(() => ({ data: [] })),
          axios.get("/company-settings").catch(() => ({ data: null })),
          axios.get("/assets/categories", { headers }).catch(() => ({ data: [] })),
          axios.get("/assets/history", { headers }).catch(() => ({ data: [] })),
          axios.get("/assets", { headers }).catch(() => ({ data: [] })),
        ]);

        setBranches(Array.isArray(branchRes.data) ? branchRes.data : branchRes.data?.data || []);
        setDepartments(Array.isArray(deptRes.data) ? deptRes.data : deptRes.data?.data || []);
        if (settingsRes.data) setCompanySettings(settingsRes.data);
        setCategories(Array.isArray(catRes.data) ? catRes.data : []);
        setHistoryData(Array.isArray(histRes.data) ? histRes.data : []);
        setInventoryData(Array.isArray(invRes.data) ? invRes.data : []);
      } catch (err) {
        console.error("Asset report load error:", err);
        setError("Failed to load asset report data.");
      } finally {
        setLoading(false);
      }
    };
    fetchAll();
  }, []);

  const categoryOptions = useMemo(() => {
    const map = new Map();
    categories.forEach((c) => {
      const name = String(c.category_name || c.name || "").trim();
      if (name) map.set(name.toLowerCase(), { value: name, label: name });
    });
    inventoryData.forEach((a) => {
      const name = String(a.category_name || "").trim();
      if (name && !map.has(name.toLowerCase())) {
        map.set(name.toLowerCase(), { value: name, label: name });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [categories, inventoryData]);

  // Enrich & aggregate inventory rows (since /assets joins active assignments and can have multiple rows per asset)
  const aggregatedInventory = useMemo(() => {
    const map = new Map();
    inventoryData.forEach((row) => {
      const existing = map.get(row.id);
      const assignedPiece = row.assignment_id ? Number(row.assigned_qty || 1) : 0;
      if (!existing) {
        const totalQty = Number(row.total_qty ?? row.qty ?? 1);
        map.set(row.id, {
          id: row.id,
          asset_code: row.asset_code || "-",
          item_name: row.item_name || "-",
          category_name: row.category_name || "-",
          totalQty,
          assignedQty: assignedPiece,
          availableQty: Math.max(0, totalQty - assignedPiece),
          current_status: row.current_status || (totalQty - assignedPiece > 0 ? "Available" : "Assigned"),
          description: row.description || "",
        });
      } else {
        existing.assignedQty += assignedPiece;
        existing.availableQty = Math.max(0, existing.totalQty - existing.assignedQty);
      }
    });
    return Array.from(map.values());
  }, [inventoryData]);

  const enrichedHistory = useMemo(
    () =>
      historyData.map((row) => {
        const catName =
          row.category_name && row.category_name !== "-"
            ? row.category_name
            : categories.find((c) => String(c.id) === String(row.category_id))?.category_name || "-";
        const bName =
          row.branch_name && row.branch_name !== "-"
            ? row.branch_name
            : branches.find((b) => String(b.id) === String(row.branch_id))?.name || "-";
        const dName =
          row.department && row.department !== "N/A"
            ? row.department
            : departments.find((d) => String(d.id) === String(row.department_id))?.name || "-";
        return {
          ...row,
          categoryName: catName,
          branchName: bName,
          departmentName: dName,
          statusKey: getAssignmentStatus(row),
          qtyNum: Number(row.qty || 1),
          deductionNum: Number(row.deduction_amount || 0),
        };
      }),
    [historyData, categories, branches, departments]
  );

  const filteredAssignments = useMemo(
    () =>
      enrichedHistory.filter((item) => {
        if (fromDate && item.issue_date && item.issue_date < fromDate) return false;
        if (toDate && item.issue_date && item.issue_date > toDate) return false;
        if (branchId && String(item.branch_id) !== String(branchId)) return false;
        if (departmentId && String(item.department_id) !== String(departmentId)) return false;
        if (
          selectedCategory &&
          String(item.categoryName || "").toLowerCase() !== selectedCategory.toLowerCase()
        ) {
          return false;
        }
        if (assignmentStatus && item.statusKey !== assignmentStatus) return false;
        if (searchTerm) {
          const q = searchTerm.toLowerCase();
          if (
            !String(item.employee_name || "").toLowerCase().includes(q) &&
            !String(item.display_employee_id || "").toLowerCase().includes(q) &&
            !String(item.item_name || "").toLowerCase().includes(q) &&
            !String(item.asset_code || "").toLowerCase().includes(q) &&
            !String(item.categoryName || "").toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      }),
    [enrichedHistory, fromDate, toDate, branchId, departmentId, selectedCategory, assignmentStatus, searchTerm]
  );

  const filteredInventory = useMemo(
    () =>
      aggregatedInventory.filter((item) => {
        if (
          selectedCategory &&
          String(item.category_name || "").toLowerCase() !== selectedCategory.toLowerCase()
        ) {
          return false;
        }
        if (searchTerm) {
          const q = searchTerm.toLowerCase();
          if (
            !String(item.item_name || "").toLowerCase().includes(q) &&
            !String(item.asset_code || "").toLowerCase().includes(q) &&
            !String(item.category_name || "").toLowerCase().includes(q) &&
            !String(item.description || "").toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      }),
    [aggregatedInventory, selectedCategory, searchTerm]
  );

  const {
    sortedData: sortedAssignments,
    sortConfig: assignSortConfig,
    handleSort: handleAssignSort,
  } = useTableSort(filteredAssignments, "issueDate", "desc", {
    empId: (i) => i.display_employee_id,
    employee: (i) => i.employee_name,
    branch: (i) => i.branchName,
    department: (i) => i.departmentName,
    code: (i) => i.asset_code,
    item: (i) => i.item_name,
    category: (i) => i.categoryName,
    qty: (i) => i.qtyNum,
    issueDate: (i) => i.issue_date || "",
    returnDate: (i) => i.return_date || "",
    status: (i) => i.statusKey,
    deduction: (i) => i.deductionNum,
  });

  const {
    sortedData: sortedInventory,
    sortConfig: invSortConfig,
    handleSort: handleInvSort,
  } = useTableSort(filteredInventory, "item", "asc", {
    code: (i) => i.asset_code,
    item: (i) => i.item_name,
    category: (i) => i.category_name,
    totalQty: (i) => i.totalQty,
    assignedQty: (i) => i.assignedQty,
    availableQty: (i) => i.availableQty,
    status: (i) => i.current_status,
    description: (i) => i.description,
  });

  const activeRows = activeTab === "assignments" ? filteredAssignments : filteredInventory;
  const selectedOrAllRows = selectedIds.length
    ? activeRows.filter((r) => selectedIds.includes(r.id))
    : activeRows;

  const totalAssignQty =
    activeTab === "assignments"
      ? selectedOrAllRows.reduce((s, r) => s + (r.qtyNum || 0), 0)
      : 0;
  const totalDeduction =
    activeTab === "assignments"
      ? selectedOrAllRows.reduce((s, r) => s + (r.deductionNum || 0), 0)
      : 0;
  const totalStockQty =
    activeTab === "inventory"
      ? selectedOrAllRows.reduce((s, r) => s + (r.totalQty || 0), 0)
      : 0;
  const totalAssignedStock =
    activeTab === "inventory"
      ? selectedOrAllRows.reduce((s, r) => s + (r.assignedQty || 0), 0)
      : 0;
  const totalAvailableStock =
    activeTab === "inventory"
      ? selectedOrAllRows.reduce((s, r) => s + (r.availableQty || 0), 0)
      : 0;

  const selectedBranchName = branches.find((b) => String(b.id) === String(branchId))?.name;
  const selectedDeptName = departments.find((d) => String(d.id) === String(departmentId))?.name;

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Asset_${activeTab === "assignments" ? "Assignments" : "Inventory"}_Report`,
  });

  const allSelected = activeRows.length > 0 && selectedIds.length === activeRows.length;
  const handleSelectAll = () => {
    setSelectedIds(allSelected ? [] : activeRows.map((r) => r.id));
  };
  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const formatMoney = (val) =>
    Number(val || 0).toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const showA = (key) => visibleAssignCols.includes(key);
  const showI = (key) => visibleInvCols.includes(key);

  const exportToExcel = () => {
    if (selectedOrAllRows.length === 0) {
      alert("No data to export!");
      return;
    }

    const isAssign = activeTab === "assignments";
    const cols = (isAssign ? assignmentColumns : inventoryColumns).filter((c) =>
      isAssign ? showA(c.key) : showI(c.key)
    );

    const filterParts = [];
    if (isAssign && (fromDate || toDate)) {
      filterParts.push(`PERIOD: ${fromDate || "ANY"} TO ${toDate || "ANY"}`);
    }
    if (isAssign && selectedBranchName) filterParts.push(`BRANCH: ${selectedBranchName.toUpperCase()}`);
    if (isAssign && selectedDeptName) filterParts.push(`DEPT: ${selectedDeptName.toUpperCase()}`);
    if (selectedCategory) filterParts.push(`CATEGORY: ${selectedCategory.toUpperCase()}`);
    if (isAssign && assignmentStatus) filterParts.push(`STATUS: ${assignmentStatus.toUpperCase()}`);
    const filterLine = filterParts.length ? filterParts.join(" | ") : "ALL RECORDS";

    const header = [
      [
        {
          v: (companySettings.name || "COMPANY NAME").toUpperCase(),
          s: { font: { bold: true, sz: 16 }, alignment: { horizontal: "center" } },
        },
      ],
      [
        {
          v: isAssign ? "ASSET ASSIGNMENT & HISTORY REPORT" : "ASSET INVENTORY STOCK REPORT",
          s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" } },
        },
      ],
      [
        {
          v: filterLine,
          s: { font: { italic: true, sz: 10 }, alignment: { horizontal: "center" } },
        },
      ],
      [
        {
          v: `Report Generated: ${new Date().toLocaleDateString()}`,
          s: { font: { sz: 9 }, alignment: { horizontal: "center" } },
        },
      ],
      [],
      cols.map((col) => ({
        v: col.label,
        s: {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: isAssign ? "2563EB" : "0F172A" } },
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

    const rows = selectedOrAllRows.map((item, idx) => {
      const cells = cols.map((col) => {
        if (col.key === "index") return idx + 1;
        if (isAssign) {
          if (col.key === "empId") return item.display_employee_id || "-";
          if (col.key === "employee") return item.employee_name || "-";
          if (col.key === "branch") return item.branchName;
          if (col.key === "department") return item.departmentName;
          if (col.key === "code") return item.asset_code || "-";
          if (col.key === "item") return item.item_name || "-";
          if (col.key === "category") return item.categoryName;
          if (col.key === "qty") return item.qtyNum;
          if (col.key === "issueDate") return item.issue_date || "-";
          if (col.key === "returnDate") return item.return_date || "-";
          if (col.key === "status") return item.statusKey.toUpperCase();
          if (col.key === "deduction") return item.deductionNum;
        } else {
          if (col.key === "code") return item.asset_code;
          if (col.key === "item") return item.item_name;
          if (col.key === "category") return item.category_name;
          if (col.key === "totalQty") return item.totalQty;
          if (col.key === "assignedQty") return item.assignedQty;
          if (col.key === "availableQty") return item.availableQty;
          if (col.key === "status") return item.current_status;
          if (col.key === "description") return item.description || "-";
        }
        return "";
      });
      return cells.map((cell) => ({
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

    const footerRow = cols.map((col, i) => {
      if (i === 0) return `TOTAL (${selectedOrAllRows.length})`;
      if (isAssign && col.key === "qty") return totalAssignQty;
      if (isAssign && col.key === "deduction") return totalDeduction;
      if (!isAssign && col.key === "totalQty") return totalStockQty;
      if (!isAssign && col.key === "assignedQty") return totalAssignedStock;
      if (!isAssign && col.key === "availableQty") return totalAvailableStock;
      return "";
    });

    const footer = [
      footerRow.map((val) => ({
        v: val,
        s: {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "0F172A" } },
          alignment: { horizontal: typeof val === "number" ? "right" : "left" },
          border: { top: { style: "medium" } },
        },
      })),
    ];

    const ws = XLSX.utils.aoa_to_sheet([...header, ...rows, ...footer]);
    ws["!cols"] = cols.map((c) => ({ wch: c.wch }));
    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: cols.length - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: cols.length - 1 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: cols.length - 1 } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: cols.length - 1 } },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, isAssign ? "AssetAssignments" : "AssetInventory");
    XLSX.writeFile(
      wb,
      `Asset_${isAssign ? "Assignments" : "Inventory"}_Report_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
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
                Asset Master Report
              </h1>
              <p className="text-[10px] font-bold text-slate-400 truncate">
                PAYROLL &amp; INVENTORY MANAGEMENT SYSTEM
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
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
            <ColumnSelector
              columns={activeTab === "assignments" ? assignmentColumns : inventoryColumns}
              visibleKeys={activeTab === "assignments" ? visibleAssignCols : visibleInvCols}
              onChange={activeTab === "assignments" ? setVisibleAssignCols : setVisibleInvCols}
            />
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
        {/* REPORT MODE TABS */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center bg-white border border-slate-200/90 p-1 rounded-xl shadow-sm gap-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab("assignments");
                setSelectedIds([]);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === "assignments"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              Assigned Assets &amp; History ({filteredAssignments.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("inventory");
                setSelectedIds([]);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === "inventory"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              Master Inventory Stock ({filteredInventory.length})
            </button>
          </div>

          {activeTab === "assignments" && (
            <div className="inline-flex items-center bg-white border border-slate-200/90 p-0.5 rounded-lg gap-0.5">
              {[
                { key: "", label: "All" },
                { key: "assigned", label: "Assigned" },
                { key: "returned", label: "Returned" },
                { key: "replaced", label: "Replaced" },
              ].map((st) => (
                <button
                  key={st.key || "all"}
                  type="button"
                  onClick={() => {
                    setAssignmentStatus(st.key);
                    setSelectedIds([]);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11.5px] font-semibold transition-all cursor-pointer ${
                    assignmentStatus === st.key
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          )}
        </div>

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
              setSelectedIds([]);
            }}
            onDepartmentChange={(v) => {
              setDepartmentId(v);
              setSelectedIds([]);
            }}
            onFromDateChange={setFromDate}
            onToDateChange={setToDate}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            hideDateRange={activeTab === "inventory"}
            typeOptions={categoryOptions}
            selectedType={selectedCategory}
            onTypeChange={(v) => {
              setSelectedCategory(v);
              setSelectedIds([]);
            }}
            typeFilterLabel="Asset Category"
            typeAllLabel="All Categories"
            typePlaceholder="Select Category"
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
                  {activeTab === "assignments" && (fromDate || toDate)
                    ? `Issue Period: ${fromDate || "Any"} to ${toDate || "Any"}`
                    : "All Active & Historical Records"}
                  {activeTab === "assignments" && selectedBranchName ? ` · Branch: ${selectedBranchName}` : ""}
                  {activeTab === "assignments" && selectedDeptName ? ` · Dept: ${selectedDeptName}` : ""}
                  {selectedCategory ? ` · Category: ${selectedCategory}` : ""}
                  {activeTab === "assignments" && assignmentStatus ? ` · Status: ${assignmentStatus}` : ""}
                </p>
              </div>
              <div className="sm:text-right uppercase italic">
                <div className="inline-block bg-slate-900 text-white px-3 sm:px-4 py-1 text-[10px] font-black tracking-widest">
                  {activeTab === "assignments"
                    ? "Asset Assignment Ledger"
                    : "Asset Inventory Stock Ledger"}
                </div>
                <p className="text-[9px] font-bold mt-2 text-slate-400">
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
                Loading asset report…
              </div>
            ) : activeTab === "assignments" ? (
              sortedAssignments.length > 0 ? (
                <div className="overflow-x-auto print-scroll">
                  <table className="w-full min-w-[960px] print:min-w-0 text-left border-collapse">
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
                        {showA("index") && <th className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center">#</th>}
                        {showA("empId") && <SortableTh sortKey="empId" currentSortKey={assignSortConfig.key} currentDirection={assignSortConfig.direction} onSort={handleAssignSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Emp ID</SortableTh>}
                        {showA("employee") && <SortableTh sortKey="employee" currentSortKey={assignSortConfig.key} currentDirection={assignSortConfig.direction} onSort={handleAssignSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Employee</SortableTh>}
                        {showA("branch") && <SortableTh sortKey="branch" currentSortKey={assignSortConfig.key} currentDirection={assignSortConfig.direction} onSort={handleAssignSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Branch</SortableTh>}
                        {showA("department") && <SortableTh sortKey="department" currentSortKey={assignSortConfig.key} currentDirection={assignSortConfig.direction} onSort={handleAssignSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Department</SortableTh>}
                        {showA("code") && <SortableTh sortKey="code" currentSortKey={assignSortConfig.key} currentDirection={assignSortConfig.direction} onSort={handleAssignSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Code</SortableTh>}
                        {showA("item") && <SortableTh sortKey="item" currentSortKey={assignSortConfig.key} currentDirection={assignSortConfig.direction} onSort={handleAssignSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Asset Name</SortableTh>}
                        {showA("category") && <SortableTh sortKey="category" currentSortKey={assignSortConfig.key} currentDirection={assignSortConfig.direction} onSort={handleAssignSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Category</SortableTh>}
                        {showA("qty") && <SortableTh sortKey="qty" currentSortKey={assignSortConfig.key} currentDirection={assignSortConfig.direction} onSort={handleAssignSort} align="right" className="p-3 text-[10px] font-bold uppercase text-slate-500 text-right">Qty</SortableTh>}
                        {showA("issueDate") && <SortableTh sortKey="issueDate" currentSortKey={assignSortConfig.key} currentDirection={assignSortConfig.direction} onSort={handleAssignSort} className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center"><Calendar size={12} className="inline mr-1" />Issued</SortableTh>}
                        {showA("returnDate") && <SortableTh sortKey="returnDate" currentSortKey={assignSortConfig.key} currentDirection={assignSortConfig.direction} onSort={handleAssignSort} className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center">Returned</SortableTh>}
                        {showA("status") && <SortableTh sortKey="status" currentSortKey={assignSortConfig.key} currentDirection={assignSortConfig.direction} onSort={handleAssignSort} className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center">Status</SortableTh>}
                        {showA("deduction") && <SortableTh sortKey="deduction" currentSortKey={assignSortConfig.key} currentDirection={assignSortConfig.direction} onSort={handleAssignSort} align="right" className="p-3 text-[10px] font-bold uppercase text-slate-500 text-right">Deduction</SortableTh>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortedAssignments.map((item, idx) => (
                        <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="p-3 text-center no-print">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(item.id)}
                              onChange={() => handleSelectRow(item.id)}
                              className="rounded border-slate-300"
                            />
                          </td>
                          {showA("index") && <td className="p-3 text-[11px] font-mono font-bold text-slate-600 text-center">{idx + 1}</td>}
                          {showA("empId") && <td className="p-3 text-[11px] font-mono font-bold text-slate-600">{item.display_employee_id || "-"}</td>}
                          {showA("employee") && <td className="p-3 text-[12px] font-bold text-slate-900 uppercase">{item.employee_name}</td>}
                          {showA("branch") && <td className="p-3 text-[10px] font-medium text-slate-600 uppercase">{item.branchName}</td>}
                          {showA("department") && <td className="p-3 text-[10px] font-medium text-slate-600 uppercase">{item.departmentName}</td>}
                          {showA("code") && <td className="p-3 text-[11px] font-mono text-slate-700">{item.asset_code || "-"}</td>}
                          {showA("item") && <td className="p-3 text-[11.5px] font-semibold text-slate-900">{item.item_name}</td>}
                          {showA("category") && <td className="p-3 text-[11px] font-semibold text-blue-700">{item.categoryName}</td>}
                          {showA("qty") && <td className="p-3 text-[11.5px] font-bold text-slate-900 text-right font-mono">{item.qtyNum}</td>}
                          {showA("issueDate") && <td className="p-3 text-[11px] font-mono text-slate-600 text-center">{item.issue_date || "-"}</td>}
                          {showA("returnDate") && <td className="p-3 text-[11px] font-mono text-slate-600 text-center">{item.return_date || "-"}</td>}
                          {showA("status") && (
                            <td className="p-3 text-center">
                              <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusBadgeClass(item.statusKey)}`}>
                                {item.statusKey}
                              </span>
                            </td>
                          )}
                          {showA("deduction") && <td className="p-3 text-[11.5px] font-bold text-slate-900 text-right font-mono">{formatMoney(item.deductionNum)}</td>}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-900 text-white font-bold">
                        <td className="p-3 no-print" />
                        <td
                          colSpan={Math.max(
                            1,
                            ["index", "empId", "employee", "branch", "department", "code", "item", "category"].filter(showA).length
                          )}
                          className="p-3 text-[11px] uppercase tracking-wider"
                        >
                          Grand Total ({selectedOrAllRows.length} assignments)
                        </td>
                        {showA("qty") && <td className="p-3 text-[12px] text-right font-mono">{totalAssignQty}</td>}
                        {showA("issueDate") && <td />}
                        {showA("returnDate") && <td />}
                        {showA("status") && <td />}
                        {showA("deduction") && <td className="p-3 text-[12px] text-right font-mono">{formatMoney(totalDeduction)}</td>}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              ) : (
                <div className="text-center py-12 sm:py-20 border-2 border-dashed border-slate-200 rounded-xl">
                  <p className="text-slate-400 font-bold px-4">
                    No asset assignment records found for the selected filters.
                  </p>
                </div>
              )
            ) : sortedInventory.length > 0 ? (
              <div className="overflow-x-auto print-scroll">
                <table className="w-full min-w-[820px] print:min-w-0 text-left border-collapse">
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
                      {showI("index") && <th className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center">#</th>}
                      {showI("code") && <SortableTh sortKey="code" currentSortKey={invSortConfig.key} currentDirection={invSortConfig.direction} onSort={handleInvSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Asset Code</SortableTh>}
                      {showI("item") && <SortableTh sortKey="item" currentSortKey={invSortConfig.key} currentDirection={invSortConfig.direction} onSort={handleInvSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Asset Name</SortableTh>}
                      {showI("category") && <SortableTh sortKey="category" currentSortKey={invSortConfig.key} currentDirection={invSortConfig.direction} onSort={handleInvSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Category</SortableTh>}
                      {showI("totalQty") && <SortableTh sortKey="totalQty" currentSortKey={invSortConfig.key} currentDirection={invSortConfig.direction} onSort={handleInvSort} align="right" className="p-3 text-[10px] font-bold uppercase text-slate-500 text-right">Total Qty</SortableTh>}
                      {showI("assignedQty") && <SortableTh sortKey="assignedQty" currentSortKey={invSortConfig.key} currentDirection={invSortConfig.direction} onSort={handleInvSort} align="right" className="p-3 text-[10px] font-bold uppercase text-slate-500 text-right">Assigned</SortableTh>}
                      {showI("availableQty") && <SortableTh sortKey="availableQty" currentSortKey={invSortConfig.key} currentDirection={invSortConfig.direction} onSort={handleInvSort} align="right" className="p-3 text-[10px] font-bold uppercase text-slate-500 text-right">Available</SortableTh>}
                      {showI("status") && <SortableTh sortKey="status" currentSortKey={invSortConfig.key} currentDirection={invSortConfig.direction} onSort={handleInvSort} className="p-3 text-[10px] font-bold uppercase text-slate-500 text-center">Status</SortableTh>}
                      {showI("description") && <SortableTh sortKey="description" currentSortKey={invSortConfig.key} currentDirection={invSortConfig.direction} onSort={handleInvSort} className="p-3 text-[10px] font-bold uppercase text-slate-500">Description</SortableTh>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sortedInventory.map((item, idx) => (
                      <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="p-3 text-center no-print">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(item.id)}
                            onChange={() => handleSelectRow(item.id)}
                            className="rounded border-slate-300"
                          />
                        </td>
                        {showI("index") && <td className="p-3 text-[11px] font-mono font-bold text-slate-600 text-center">{idx + 1}</td>}
                        {showI("code") && <td className="p-3 text-[11px] font-mono font-bold text-slate-700">{item.asset_code}</td>}
                        {showI("item") && <td className="p-3 text-[12px] font-bold text-slate-900">{item.item_name}</td>}
                        {showI("category") && <td className="p-3 text-[11px] font-semibold text-blue-700">{item.category_name}</td>}
                        {showI("totalQty") && <td className="p-3 text-[11.5px] font-bold text-slate-900 text-right font-mono">{item.totalQty}</td>}
                        {showI("assignedQty") && <td className="p-3 text-[11.5px] font-bold text-blue-700 text-right font-mono">{item.assignedQty}</td>}
                        {showI("availableQty") && <td className="p-3 text-[11.5px] font-bold text-emerald-700 text-right font-mono">{item.availableQty}</td>}
                        {showI("status") && (
                          <td className="p-3 text-center">
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border bg-slate-100 text-slate-700 border-slate-200">
                              {item.current_status}
                            </span>
                          </td>
                        )}
                        {showI("description") && <td className="p-3 text-[11px] text-slate-500 max-w-[220px] truncate print:max-w-none print:whitespace-normal">{item.description || "—"}</td>}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-900 text-white font-bold">
                      <td className="p-3 no-print" />
                      <td
                        colSpan={Math.max(1, ["index", "code", "item", "category"].filter(showI).length)}
                        className="p-3 text-[11px] uppercase tracking-wider"
                      >
                        Grand Total ({selectedOrAllRows.length} items)
                      </td>
                      {showI("totalQty") && <td className="p-3 text-[12px] text-right font-mono">{totalStockQty}</td>}
                      {showI("assignedQty") && <td className="p-3 text-[12px] text-right font-mono">{totalAssignedStock}</td>}
                      {showI("availableQty") && <td className="p-3 text-[12px] text-right font-mono">{totalAvailableStock}</td>}
                      {showI("status") && <td />}
                      {showI("description") && <td />}
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <div className="text-center py-12 sm:py-20 border-2 border-dashed border-slate-200 rounded-xl">
                <p className="text-slate-400 font-bold px-4">
                  No inventory assets found for the selected filters.
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default AssetReport;
