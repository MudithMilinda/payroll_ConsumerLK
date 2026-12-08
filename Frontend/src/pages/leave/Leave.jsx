import React, { useState, useEffect } from "react";
import axios from "api/axios";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "components/ui/Tabs";
import Breadcrumb from "components/ui/Breadcrumb";
import { confirmAlert } from "react-confirm-alert";
import "react-confirm-alert/src/react-confirm-alert.css";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/Table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/Select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "components/ui/Card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "components/ui/Dialog";
import {
  CheckCircle,
  Search,
  Pencil,
  Trash2,
  FileUp,
  Users,
  RotateCcw,
  Upload,
  Download,
  ArrowRightLeft,
} from "lucide-react";
import * as XLSX from "xlsx";

import CreateLeave from "./create-leave";
import ActionLeave from "./action-leave";
import EditLeave from "./edit-leave";
import ChangeDateLeave from "./change-date";
import LeaveTransferTab from "./LeaveTransferTab";
import { Combobox } from "components/ui/combobox";
import usePermissions from "hooks/usePermissions";
import ImportResultModal from "../../components/ImportLeaveModal";
import { usePageHeader } from "components/AppPageHeader";




// Formats decimal day values cleanly: 3 -> "3", 3.5 -> "3.5"
const formatDays = (val) => {
  if (val === undefined || val === null || val === "") return "-";
  const num = Number(val);
  if (Number.isNaN(num)) return "-";
  return Number.isInteger(num) ? num.toString() : num.toFixed(1);
};


const Leave = () => {
  const params = new URLSearchParams(window.location.search);
  const employeeIdParam = params.get("employeeId");
  const [activeTab, setActiveTab] = useState(employeeIdParam ? "remind" : "records");
  const [remindersEmployeeId, setRemindersEmployeeId] = useState(employeeIdParam || "all");

  const [leaves, setLeaves] = useState([]);
  const [requiresLeaveBranchAccess, setRequiresLeaveBranchAccess] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("10");
  const [currentPage, setCurrentPage] = useState(1);
  const [showAction, setShowAction] = useState(false);
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [editingLeave, setEditingLeave] = useState(null); 
  const [changedate, setChangeDate] = useState(null);

  // ---- Import Excel modal state ----
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isBalanceImportModalOpen, setIsBalanceImportModalOpen] = useState(false);
const balanceFileInputRef = React.useRef(null);
  const fileInputRef = React.useRef(null);
  const [isResultModalOpen, setIsResultModalOpen] = useState(false);
  const [importSummary, setImportSummary] = useState("");
  const [importResults, setImportResults] = useState([]);

  // Set default to current month and year
  const currentMonth = (new Date().getMonth() + 1).toString(); // getMonth() is 0-based, so add 1
  const currentYear = new Date().getFullYear().toString();
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedYear, setSelectedYear] = useState(currentYear);

  const { canCreate, canEdit, canDelete, canApprove, canReject, loading: permissionsLoading } = usePermissions();

  // ---- Generate years for dropdown (e.g., last 10 years from current year) ----
  const years = Array.from({ length: 10 }, (_, i) => currentYear - i);

  // ---- Months for dropdown ----
  const months = [
    { value: "1", label: "January" },
    { value: "2", label: "February" },
    { value: "3", label: "March" },
    { value: "4", label: "April" },
    { value: "5", label: "May" },
    { value: "6", label: "June" },
    { value: "7", label: "July" },
    { value: "8", label: "August" },
    { value: "9", label: "September" },
    { value: "10", label: "October" },
    { value: "11", label: "November" },
    { value: "12", label: "December" },
  ];

  // Reset page on search, entriesPerPage, month, or year change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, entriesPerPage, selectedMonth, selectedYear]);

  //get leave
  const fetchLeaves = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const params = { month: selectedMonth, year: selectedYear };
      const headers = { Authorization: `Bearer ${token}` };
      const access = await axios.get("/my-branch-feature-access?feature=leave", { headers });
      if (access.data?.scoped && !(access.data?.branchIds || []).length) {
        setLeaves([]);
        setRequiresLeaveBranchAccess(true);
        return;
      }
      const res = await axios.get("/leave", {
        headers,
        params
      });
      setLeaves(res.data);
    } catch (err) {
      if (err.response?.data?.code === "LEAVE_BRANCH_ACCESS_REQUIRED") {
        setLeaves([]);
        setRequiresLeaveBranchAccess(true);
        return;
      }
      console.error(err);
      toast.error("Failed to load leave data");
    }
  };

  useEffect(() => {
    fetchLeaves();
  }, [selectedMonth, selectedYear]);

  //edit only status pending and reject
  const handleEditLeave = (leave) => {
    if (!canEdit('leave')) {
      toast.error("You do not have permission to edit leave");
      return;
    }
    if (leave.status === "pending" || leave.status === "rejected") {
      setEditingLeave(leave);
    } else {
      toast.warning("You cannot edit an approved leave.");
    }
  };

  const filtered = leaves.filter((l) => {
    const kw = searchTerm.toLowerCase();
    return (
      (l.employee_name || l.employee_firstname)?.toLowerCase().includes(kw) ||
      l.employeeId?.toLowerCase().includes(kw) ||
      l.leave_type?.toLowerCase().includes(kw) ||
      l.reason?.toLowerCase().includes(kw)
    );
  });

  const sortedFiltered = [...filtered].sort((a, b) => {
    const aTime = new Date(a.applied_on || a.start_date || 0).getTime();
    const bTime = new Date(b.applied_on || b.start_date || 0).getTime();
    if (aTime !== bTime) return bTime - aTime;
    return Number(b.id || 0) - Number(a.id || 0);
  });

  //conformation alert for delete leave data
  const onDelete = (id) => {
    if (!canDelete('leave')) {
      toast.error("You do not have permission to delete leave records");
      return;
    }
    confirmAlert({
      customUI: ({ onClose }) => {
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white rounded-lg shadow-lg w-full max-w-[400px] p-6">
              <h2 className="text-xl font-semibold text-red-600">
                Confirm Deletion
              </h2>
              <p className="text-gray-700 mt-2">
                Are you sure you want to delete this leave? This action cannot be
                undone.
              </p>

              <div className="mt-6 flex flex-col sm:flex-row justify-end gap-3">
                <button
                  onClick={onClose}
                  className="w-full sm:w-auto bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium px-4 py-2 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  onClick={async () => {
                    try {
                      const token = localStorage.getItem("authToken");
                      await axios.delete(`/leave/${id}`, {
                        headers: { Authorization: `Bearer ${token}` },
                      });
                      toast.success("Leave Deleted Successfully");
                      fetchLeaves();
                      onClose();
                    } catch (err) {
                      if (err.response?.status === 403 && err.response?.data?.error) {
                        toast.error(err.response.data.error);
                      } else {
                        toast.error("Delete failed");
                      }
                      onClose();
                    }
                  }}
                  className="w-full sm:w-auto bg-red-600 hover:bg-red-700 text-white font-medium px-4 py-2 rounded-lg"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        );
      },
    });
  };

  const entries = parseInt(entriesPerPage, 10);
  const totalPages = Math.ceil(sortedFiltered.length / entries) || 1;
  const start = (currentPage - 1) * entries;
  const paged = sortedFiltered.slice(start, start + entries);

  const handleApprove = async (id) => {
    if (!canApprove('leave')) {
      toast.error("You do not have permission to approve leave");
      return;
    }
    try {
      const token = localStorage.getItem("authToken");
      await axios.put(`/leave/${id}/status`, {
        status: "approved",
      }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Leave approved");
      fetchLeaves();
      setShowAction(false);
    } catch (err) {
      if (err.response?.status === 403 && (err.response?.data?.error || err.response?.data?.message)) {
        toast.error(err.response.data.error || err.response.data.message);
      } else {
        toast.error("Approval failed");
      }
    }
  };

  const handleReject = async (id) => {
    if (!canReject('leave')) {
      toast.error("You do not have permission to reject leave");
      return;
    }
    try {
      const token = localStorage.getItem("authToken");
      await axios.put(`/leave/${id}/status`, {
        status: "rejected",
      }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Leave rejected");
      fetchLeaves();
      setShowAction(false);
    } catch (err) {
      if (err.response?.status === 403 && (err.response?.data?.error || err.response?.data?.message)) {
        toast.error(err.response.data.error || err.response.data.message);
      } else {
        toast.error("Rejection failed");
      }
    }
  };

  const handleRollebackDate = (leave) => {
    if (!canEdit('leave')) {
      toast.error("You do not have permission to change leave date");
      return;
    }
    if (leave.status === "approved") {
      setChangeDate(leave);
    } else {
      toast.warning("You cannot open until approved .");
    }
  };

  // ---- Download an Excel template for leave import ----
  // NOTE: "Total Days" and "Status" columns are intentionally NOT part of the
  // template anymore. Total days is always calculated server-side using the
  // same working-days logic as "Create Leave", and every imported record is
  // always created with status = "pending".
  const handleDownloadTemplate = () => {
    const ws = XLSX.utils.json_to_sheet([
      {
        "Employee ID": "EMP001",
        "Leave Type": "Annual Leave",
        "Start Date": new Date().toISOString().split("T")[0],
        "End Date": new Date().toISOString().split("T")[0],
        "Reason": "Personal work",
      },
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    XLSX.writeFile(wb, "Leave_Import_Template.xlsx");
  };

  // ---- Parse the uploaded Excel/CSV file and validate for bulk import ----
  // NOTE: nothing is inserted at this point anymore. The backend only
  // validates each row and returns it as readyToImport / needsConfirmation /
  // a real failure. Rows are only actually written to the DB when the admin
  // clicks "Add" / "Add All" / "Import Anyway" in the results modal.
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = evt.target.result;
        const workbook = XLSX.read(data, { type: "binary" });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { raw: false, dateNF: "yyyy-mm-dd" });

        const normalizeDate = (val) => {
          if (!val) return "";
          const s = String(val).trim();
          if (s.match(/^\d{4}-\d{2}-\d{2}$/)) return s;
          if (s.includes("/")) {
            const parts = s.split("/");
            if (parts.length === 3) {
              const m = parts[0].padStart(2, "0");
              const d = parts[1].padStart(2, "0");
              let y = parts[2];
              if (y.length === 2) y = "20" + y;
              return `${y}-${m}-${d}`;
            }
          }
          const d = new Date(s);
          if (!isNaN(d.getTime())) {
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
              d.getDate()
            ).padStart(2, "0")}`;
          }
          return "";
        };

        // "Total Days" and "Status" are no longer read from the Excel file:
        // total_days is always recalculated server-side (calculateWorkingDays,
        // same as Create Leave) and status is always forced to "pending".
        const leavesToImport = jsonData
          .map((row) => ({
            employeeId: String(row["Employee ID"] || row["employeeId"] || "").trim(),
            leave_type: String(row["Leave Type"] || row["leave_type"] || "").trim(),
            start_date: normalizeDate(row["Start Date"] || row["start_date"]),
            end_date: normalizeDate(row["End Date"] || row["end_date"]),
            reason: String(row["Reason"] || row["reason"] || ""),
          }))
          .filter((l) => l.employeeId && l.leave_type && l.start_date && l.end_date);

        if (leavesToImport.length === 0) {
          toast.error("No valid rows found in the Excel file.");
          return;
        }

        const token = localStorage.getItem("authToken");
        // No `confirm` flag sent here — this is a dry-run/validation pass
        // only. The backend will NOT insert anything from this call.
        const res = await axios.post("/leave/bulk-import", leavesToImport, {
          headers: { Authorization: `Bearer ${token}` },
        });

        // Show the detailed results (ready/needs-review/failed + balance per
        // row) in its own modal. Nothing has been imported yet — the admin
        // decides per row (Add / Import Anyway / Skip) or uses "Add All".
        setImportSummary(res.data.message || "");
        setImportResults(res.data.results || []);
        setIsResultModalOpen(true);
      } catch (err) {
        console.error(err);
        toast.error(err.response?.data?.error || "Error parsing or importing Excel file");
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = null;
  };

  // ---- Download the "opening balance" import template: Employee ID,
// Employee Name, then one column per existing leave type — pre-filled
// with every active employee. ----
const handleDownloadBalanceTemplate = async () => {
  try {
    const token = localStorage.getItem("authToken");
    const [empRes, typeRes] = await Promise.all([
      axios.get("/employee?status=active", { headers: { Authorization: `Bearer ${token}` } }),
      axios.get("/leave-type", { headers: { Authorization: `Bearer ${token}` } }),
    ]);
    const activeEmployees = empRes.data || [];
    const types = typeRes.data || [];

    if (types.length === 0) {
      toast.error("No leave types found — create leave types first.");
      return;
    }

    const rows = activeEmployees.map((emp) => {
      const row = {
        "Employee ID": emp.employeeId,
        "Employee Name": emp.name,
      };
      types.forEach((t) => {
        row[t.name] = 0;
      });
      return row;
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Opening Balances");
    XLSX.writeFile(wb, `Leave_Balance_Import_Template_${selectedYear}.xlsx`);
  } catch (err) {
    console.error(err);
    toast.error("Failed to generate template");
  }
};

// ---- Parse the filled-in template and send it for import. Columns other
// than "Employee ID" / "Employee Name" are matched to leave types by name
// (case/space-insensitive), same matching style as the other bulk import. ----
const handleBalanceFileUpload = async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (evt) => {
    try {
      const token = localStorage.getItem("authToken");
      const typeRes = await axios.get("/leave-type", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const types = typeRes.data || [];
      const normalize = (s) => String(s || "").toLowerCase().replace(/\s/g, "");
      const typeIdByNormalizedName = {};
      types.forEach((t) => {
        typeIdByNormalizedName[normalize(t.name)] = t.id;
      });

      const data = evt.target.result;
      const workbook = XLSX.read(data, { type: "binary" });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { raw: true });

      const rows = jsonData
        .map((r) => {
          const employeeId = String(r["Employee ID"] || r["employeeId"] || "").trim();
          if (!employeeId) return null;

          const counts = {};
          Object.keys(r).forEach((col) => {
            if (col === "Employee ID" || col === "Employee Name") return;
            const typeId = typeIdByNormalizedName[normalize(col)];
            const days = Number(r[col]);
            if (typeId && Number.isFinite(days) && days > 0) {
              counts[typeId] = days;
            }
          });

          return Object.keys(counts).length > 0 ? { employeeId, counts } : null;
        })
        .filter(Boolean);

      if (rows.length === 0) {
        toast.error("No leave counts found in the file — fill in at least one column.");
        return;
      }

      const res = await axios.post(
        "/leave/import-balances",
        { year: Number(selectedYear), rows },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success(res.data.message || "Balances imported successfully");
      fetchLeaves();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.error || "Failed to import leave balances");
    }
  };
  reader.readAsBinaryString(file);
  e.target.value = null;
};

  // ---- "Add" / "Import Anyway" — admin confirms a single row ----
  // Re-sends just that one row with confirm: true so the backend actually
  // inserts it. `opts.force` is true only for over-balance rows where the
  // admin clicked "Import Anyway".
  const handleAddRow = async (row, opts = {}) => {
    try {
      const token = localStorage.getItem("authToken");
      const payload = [
        {
          row: row.row,
          employeeId: row.employeeId,
          leave_type: row.leave_type,
          start_date: row.start_date,
          end_date: row.end_date,
          reason: row.reason || "",
          confirm: true,
          force: !!opts.force,
        },
      ];
      const res = await axios.post("/leave/bulk-import", payload, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const newRowResult = res.data?.results?.[0];

      if (newRowResult) {
        setImportResults((prev) =>
          prev.map((r) => (r.row === row.row ? { ...newRowResult, row: row.row } : r))
        );
        if (newRowResult.success) {
          toast.success(
            `Imported leave for ${row.employee_name || row.employeeId}${
              opts.force ? " (over balance)" : ""
            }`
          );
          fetchLeaves();
        } else {
          toast.error(newRowResult.message || "Import failed");
        }
      }
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.error || "Failed to import this row");
    }
  };

  // ---- "Add All" — confirms every row currently flagged readyToImport in
  // a single request. Over-balance (needsConfirmation) rows are deliberately
  // left out — those always need an explicit per-row decision. ----
  const handleAddAllRows = async () => {
    const readyRows = importResults.filter((r) => r.readyToImport && !r.success);
    if (readyRows.length === 0) return;

    try {
      const token = localStorage.getItem("authToken");
      const payload = readyRows.map((r) => ({
        row: r.row,
        employeeId: r.employeeId,
        leave_type: r.leave_type,
        start_date: r.start_date,
        end_date: r.end_date,
        reason: r.reason || "",
        confirm: true,
        force: false,
      }));

      const res = await axios.post("/leave/bulk-import", payload, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const updated = res.data?.results || [];

      setImportResults((prev) => {
        const updatedByRow = new Map(updated.map((r) => [r.row, r]));
        return prev.map((r) => updatedByRow.get(r.row) || r);
      });

      const addedCount = updated.filter((r) => r.success).length;
      if (addedCount > 0) {
        toast.success(`Added ${addedCount} of ${readyRows.length} record(s)`);
        fetchLeaves();
      } else {
        toast.error("Failed to add records");
      }
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.error || "Failed to add records");
    }
  };

  // ---- "Skip" — admin declines to import this row; nothing is sent to the
  // server, the row is just marked as skipped in the local results state ----
  const handleSkipRow = (row) => {
    setImportResults((prev) =>
      prev.map((r) =>
        r.row === row.row
          ? { ...r, skipped: true, needsConfirmation: false, readyToImport: false, message: "Skipped by admin" }
          : r
      )
    );
  };

  const renderRowActions = (leave) => {
    const isEditable =
      (leave.status?.toLowerCase() === "pending" ||
      leave.status?.toLowerCase() === "rejected") && canEdit('leave');
    const isRollbackEnabled = leave.status?.toLowerCase() === "approved" && canEdit('leave');
    const canDoApproval = canApprove('leave') || canReject('leave');
    
    return (
      <div className="flex items-center gap-1">
        {canEdit('leave') && (
          <Button
            size="icon"
            variant="ghost"
            onClick={() => handleEditLeave(leave)}
            disabled={!isEditable}
            title="Edit Leave"
            className={`rounded-full transition-all duration-200 shrink-0 ${!isEditable
              ? "bg-gray-100 text-gray-400 cursor-not-allowed opacity-50"
              : "hover:bg-blue-100 text-blue-600 hover:scale-110"
            }`}
          >
            <Pencil className="h-4 w-4" />
          </Button>
        )}

        {canDelete('leave') && (
          <Button
            size="icon"
            variant="ghost"
            onClick={() => onDelete(leave.id)}
            title="Delete Leave"
            className="rounded-full transition-all duration-200 hover:bg-red-100 text-red-600 hover:scale-110 shrink-0"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}

        {canDoApproval && (
          <Button
            size="icon"
            variant="ghost"
            onClick={() => {
              setSelectedLeave(leave);
              setShowAction(true);
            }}
            title="Approve/Reject"
            className="rounded-full transition-all duration-200 hover:bg-green-100 text-green-600 hover:scale-110 shrink-0"
          >
            <CheckCircle className="h-5 w-5" />
          </Button>
        )}

        {canEdit('leave') && (
          <Button
            size="icon"
            variant="ghost"
            title="Rollback Date"
            onClick={() => handleRollebackDate(leave)}
            disabled={!isRollbackEnabled}
            className={`rounded-full transition-all duration-200 shrink-0 ${!isRollbackEnabled
              ? "bg-gray-100 text-gray-400 cursor-not-allowed opacity-50"
              : "hover:bg-yellow-100 text-yellow-600 hover:scale-110"
            }`}
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
        )}
      </div>
    );
  };

  const userRole = localStorage.getItem("userRole");
  const isSuperAdmin = userRole && userRole.toLowerCase() === 'superadmin';

  const canShowLeaveActions =
    !requiresLeaveBranchAccess &&
    (isSuperAdmin || canApprove("leave") || canReject("leave"));

  usePageHeader(
    {
      actions: canShowLeaveActions ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-[13px] font-medium shadow-sm transition-all active:scale-[0.98]"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">Import Leave</span>
          </button>

          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setIsBalanceImportModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-[13px] font-medium shadow-sm transition-all active:scale-[0.98]"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">Import Balance Leave</span>
            </button>
          )}
        </div>
      ) : null,
    },
    [canShowLeaveActions, isSuperAdmin]
  );

  if (!permissionsLoading && !isSuperAdmin && !canApprove('leave') && !canReject('leave')) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-slate-50">
        <div className="text-center p-6 sm:p-8 bg-white rounded-2xl shadow-lg border border-slate-200 max-w-md w-full">
          <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <Users className="w-8 h-8 text-red-500" />
          </div>
          <h2 className="text-xl font-bold text-slate-800 mb-2">Access Denied</h2>
          <p className="text-sm text-slate-600">
            You do not have permission to view leave records.
          </p>
        </div>
      </div>
    );
  }

  if (requiresLeaveBranchAccess) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-slate-50">
        <div className="text-center p-6 sm:p-8 bg-white rounded-2xl shadow-lg border border-amber-200 max-w-md w-full">
          <h2 className="text-xl font-bold text-amber-900 mb-2">Leave branch access is required</h2>
          <p className="text-sm text-amber-800">
            No branch has been assigned for Leave Management. Ask an administrator to set the permitted branches.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <Card className="rounded-xl border border-slate-200/80 bg-white shadow-sm">
        <CardContent className="space-y-4 sm:space-y-6 px-3 sm:px-6 pt-6">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4 sm:space-y-6 w-full">
            <div className="flex justify-start overflow-x-auto no-scrollbar">
              <TabsList className="flex flex-wrap gap-1 h-auto w-full sm:w-fit">
                <TabsTrigger
                  value="records"
                  className="flex-1 sm:flex-initial min-w-0 gap-1.5"
                >
                  <Users className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Leave Records</span>
                </TabsTrigger>
                {canCreate('leave') && (
                  <TabsTrigger
                    value="import"
                    className="flex-1 sm:flex-initial min-w-0 gap-1.5"
                  >
                    <FileUp className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Create Leave</span>
                  </TabsTrigger>
                )}
                <TabsTrigger
                  value="remind"
                  className="flex-1 sm:flex-initial min-w-0 gap-1.5"
                >
                  <Users className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Leave Remind</span>
                </TabsTrigger>
                <TabsTrigger
                  value="transfer"
                  className="flex-1 sm:flex-initial min-w-0 gap-1.5"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Leave Transfer</span>
                </TabsTrigger>
              </TabsList>
            </div>

            {canCreate('leave') && (
              <TabsContent value="import" className="animate-fadeIn">
                <CreateLeave onSuccess={fetchLeaves} />
              </TabsContent>
            )}

            <TabsContent value="remind" className="animate-fadeIn">
              <LeaveReminders 
                selectedEmployeeId={remindersEmployeeId}
                setSelectedEmployeeId={setRemindersEmployeeId}
                onActionFinished={fetchLeaves} 
                canApprove={canApprove('leave')}
                canReject={canReject('leave')}
              />
            </TabsContent>

            <TabsContent value="transfer" className="animate-fadeIn">
              <LeaveTransferTab />
            </TabsContent>


            <TabsContent value="records" className="animate-fadeIn">
              <Card>
                <CardHeader className="px-4 sm:px-6">
                  <CardTitle className="text-base sm:text-lg">Leave Records</CardTitle>
                  <CardDescription>
                    List of all employee leaves for{" "}
                    {months.find((m) => m.value === selectedMonth)?.label} {selectedYear}
                  </CardDescription>
                </CardHeader>
                <CardContent className="px-3 sm:px-6">
                  {/* Month, Year, Search & Entries */}
                  <div className="flex flex-col gap-4 mb-4">
                    <div className="flex flex-wrap gap-3 sm:gap-4">
                      <Select
                        value={selectedMonth}
                        onValueChange={setSelectedMonth}
                      >
                        <SelectTrigger className="w-[calc(50%-6px)] sm:w-40">
                          <SelectValue placeholder="Select month" />
                        </SelectTrigger>
                        <SelectContent>
                          {months.map((month) => (
                            <SelectItem key={month.value} value={month.value}>
                              {month.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <Select
                        value={selectedYear}
                        onValueChange={setSelectedYear}
                      >
                        <SelectTrigger className="w-[calc(50%-6px)] sm:w-40">
                          <SelectValue placeholder="Select year" />
                        </SelectTrigger>
                        <SelectContent>
                          {years.map((year) => (
                            <SelectItem key={year} value={year.toString()}>
                              {year}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:gap-4 sm:items-center">
                      <div className="flex items-center gap-2">
                        <Select
                          value={entriesPerPage}
                          onValueChange={(v) => {
                            setEntriesPerPage(v);
                            setCurrentPage(1);
                          }}
                        >
                          <SelectTrigger className="w-[70px] shrink-0">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {["5", "10", "25", "50"].map((v) => (
                              <SelectItem key={v} value={v}>
                                {v}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <span className="text-sm text-muted-foreground whitespace-nowrap">
                          entries
                        </span>
                      </div>

                      <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          placeholder="Search leave..."
                          value={searchTerm}
                          onChange={(e) => {
                            setSearchTerm(e.target.value);
                            setCurrentPage(1);
                          }}
                          className="pl-10 w-full focus:ring-2 focus:ring-blue-400"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="border rounded-xl overflow-x-auto shadow-sm -mx-3 px-3 sm:mx-0 sm:px-0">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {[
                            "Employee Name",
                            "Leave Type",
                            "Applied On",
                            "Start Date",
                            "End Date",
                            "Total Days",
                            "Balance Leave Days",
                            "Reason",
                            "Status",
                            ...((canEdit('leave') || canDelete('leave') || canApprove('leave') || canReject('leave')) ? ["Action"] : []),
                          ].map((h) => (
                            <TableHead key={h} className="text-gray-600 whitespace-nowrap">
                              {h}
                            </TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {paged.length > 0 ? (
                          paged.map((l) => (
                            <TableRow key={l.id} className="hover:bg-blue-50">
                              <TableCell className="whitespace-nowrap">
                                <div className="font-medium text-gray-900">
                                  {l.employee_name || l.employee_firstname} ({l.employeeId})
                                </div>
                                {l.transfer_to_name && (
                                  <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                                    <ArrowRightLeft className="h-3 w-3" />
                                    <span>Covered by: {l.transfer_to_name}</span>
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="whitespace-nowrap">{l.leave_type}</TableCell>
                              <TableCell className="whitespace-nowrap">
                                {new Date(l.applied_on).toLocaleDateString(
                                  "en-CA"
                                )}
                              </TableCell>
                              <TableCell className="whitespace-nowrap">
                                {new Date(l.start_date).toLocaleDateString(
                                  "en-CA"
                                )}
                              </TableCell>
                              <TableCell className="whitespace-nowrap">
                                {new Date(l.end_date).toLocaleDateString("en-CA")}
                              </TableCell>
                             <TableCell className="whitespace-nowrap">{formatDays(l.total_days)}</TableCell>
                              <TableCell className="font-semibold whitespace-nowrap">
                                <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                                  l.remaining_days > 3 
                                    ? "bg-emerald-50 text-emerald-700" 
                                    : l.remaining_days > 0 
                                      ? "bg-amber-50 text-amber-700" 
                                      : "bg-red-50 text-red-700"
                                }`}>
                                  {l.remaining_days !== undefined
                                    ? `${formatDays(l.remaining_days)} / ${formatDays(l.leave_type_total_days)} days`
                                    : "-"}
                                </span>
                              </TableCell>

                              <TableCell className="max-w-[200px] truncate" title={l.reason}>{l.reason}</TableCell>
                              <TableCell className="whitespace-nowrap">
                                <span
                                  className={`px-2 py-1 rounded-full text-xs font-medium ${l.status === "approved"
                                    ? "bg-green-100 text-green-700"
                                    : l.status === "pending"
                                      ? "bg-yellow-100 text-yellow-700"
                                      : "bg-red-100 text-red-700"
                                    }`}
                                >
                                  {l.status}
                                </span>
                              </TableCell>
                              {(canEdit('leave') || canDelete('leave') || canApprove('leave') || canReject('leave')) && (
                                <TableCell>
                                  {renderRowActions(l)}
                                </TableCell>
                              )}
                            </TableRow>
                          ))
                        ) : (
                          <TableRow>
                            <TableCell
                              colSpan={(canEdit('leave') || canDelete('leave') || canApprove('leave') || canReject('leave')) ? 10 : 9}
                              className="text-center py-8 text-muted-foreground"
                            >
                              No leave records found.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>

                  {filtered.length > 0 && (
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-sm text-muted-foreground mt-3">
                      <div>
                        Showing {start + 1} to{" "}
                        {Math.min(start + entries, sortedFiltered.length)} of{" "}
                        {sortedFiltered.length} entries
                      </div>
                      {totalPages > 1 && (
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setCurrentPage((p) => Math.max(1, p - 1))
                            }
                            disabled={currentPage === 1}
                          >
                            Previous
                          </Button>
                          <span className="whitespace-nowrap">
                            Page {currentPage} of {totalPages}
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setCurrentPage((p) => Math.min(totalPages, p + 1))
                            }
                            disabled={currentPage === totalPages}
                          >
                            Next
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {editingLeave && (
        <div
          className="fixed inset-0 z-50 bg-black bg-opacity-30 flex justify-center items-center p-3"
          onClick={() => setEditingLeave(null)}
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <EditLeave
              leave={editingLeave}
              onClose={() => {
                setEditingLeave(null);
                fetchLeaves(); // Re-fetch users after edit
              }}
            />
          </div>
        </div>
      )}
      {changedate && (
        <div
          className="fixed inset-0 z-50 bg-black bg-opacity-30 flex justify-center items-center p-3"
          onClick={() => setChangeDate(null)}
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <ChangeDateLeave
              leave={changedate}
              onClose={() => {
                setChangeDate(null);
                fetchLeaves(); // Re-fetch users after edit
              }}
            />
          </div>
        </div>
      )}

      {/* ---- Import Leave Records modal ---- */}
      <Dialog open={isImportModalOpen} onOpenChange={setIsImportModalOpen}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Import Leave Records</DialogTitle>
            <DialogDescription>
              Upload an Excel file to validate leave records. Total days are
              calculated automatically. Nothing is imported yet — you'll review
              the results next and choose which records to add, either one by
              one or all at once.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 border rounded-lg bg-muted/50">
              <div className="space-y-1">
                <p className="text-sm font-medium leading-none">Need a template?</p>
                <p className="text-sm text-muted-foreground">Download our standard Excel template.</p>
              </div>
              <Button variant="secondary" size="sm" onClick={handleDownloadTemplate} className="w-full sm:w-auto shrink-0">
                <Download className="w-4 h-4 mr-2" />
                Download
              </Button>
            </div>

            <div className="flex flex-col items-center justify-center p-4 sm:p-6 border-2 border-dashed rounded-lg bg-muted/20 hover:bg-muted/50 transition-colors">
              <input
                type="file"
                accept=".xlsx, .xls, .csv"
                style={{ display: "none" }}
                id="leave-excel-upload"
                ref={fileInputRef}
                onChange={(e) => {
                  handleFileUpload(e);
                  setIsImportModalOpen(false);
                }}
              />
              <label htmlFor="leave-excel-upload" className="flex flex-col items-center cursor-pointer">
                <div className="p-3 mb-2 rounded-full bg-primary/10 text-primary">
                  <Upload className="w-6 h-6" />
                </div>
                <span className="text-sm font-medium text-center">Click to browse or drag and drop</span>
                <span className="text-xs text-muted-foreground mt-1 text-center">
                  XLSX, XLS, or CSV — Employee ID, Leave Type, Start Date, End Date, Reason
                </span>
              </label>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ImportResultModal
        open={isResultModalOpen}
        onClose={() => setIsResultModalOpen(false)}
        summary={importSummary}
        results={importResults}
        onAddRow={handleAddRow}
        onAddAll={handleAddAllRows}
        onSkip={handleSkipRow}
      />

      <Dialog open={isBalanceImportModalOpen} onOpenChange={setIsBalanceImportModalOpen}>
  <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
    <DialogHeader>
      <DialogTitle>Import Leave Balances ({selectedYear})</DialogTitle>
      <DialogDescription>
        Download the template, fill in the leave days each employee has
        already taken this year per leave type, then upload it back. This
        will directly reduce each employee's remaining balance for that
        leave type.
      </DialogDescription>
    </DialogHeader>
    <div className="flex flex-col gap-4 py-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 border rounded-lg bg-muted/50">
        <div className="space-y-1">
          <p className="text-sm font-medium leading-none">Need a template?</p>
          <p className="text-sm text-muted-foreground">
            Pre-filled with all active employees and leave types.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={handleDownloadBalanceTemplate} className="w-full sm:w-auto shrink-0">
          <Download className="w-4 h-4 mr-2" />
          Download
        </Button>
      </div>

      <div className="flex flex-col items-center justify-center p-4 sm:p-6 border-2 border-dashed rounded-lg bg-muted/20 hover:bg-muted/50 transition-colors">
        <input
          type="file"
          accept=".xlsx, .xls, .csv"
          style={{ display: "none" }}
          id="leave-balance-upload"
          ref={balanceFileInputRef}
          onChange={(e) => {
            handleBalanceFileUpload(e);
            setIsBalanceImportModalOpen(false);
          }}
        />
        <label htmlFor="leave-balance-upload" className="flex flex-col items-center cursor-pointer">
          <div className="p-3 mb-2 rounded-full bg-primary/10 text-primary">
            <Upload className="w-6 h-6" />
          </div>
          <span className="text-sm font-medium text-center">Click to browse or drag and drop</span>
          <span className="text-xs text-muted-foreground mt-1 text-center">
            XLSX, XLS, or CSV — Employee ID + one column per leave type
          </span>
        </label>
      </div>
    </div>
  </DialogContent>
</Dialog>

      <ToastContainer position="top-right" autoClose={1500} />
      {showAction && selectedLeave && (
        <ActionLeave
          leave={selectedLeave}
          canApprove={canApprove('leave')}
          canReject={canReject('leave')}
          onClose={() => setShowAction(false)}
          onApprove={(id) => handleApprove(id)}
          onReject={(id) => handleReject(id)}
        />
      )}
    </>
  );
};

const LeaveReminders = ({ selectedEmployeeId, setSelectedEmployeeId, onActionFinished, canApprove = true, canReject = true }) => {
  const [pendingLeaves, setPendingLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [employees, setEmployees] = useState([]);
  const [balances, setBalances] = useState([]);
  const [loadingBalances, setLoadingBalances] = useState(false);

  const fetchPending = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/leave/pending-leaves", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setPendingLeaves(res.data || []);
    } catch (err) {
      console.error("Error loading pending leaves:", err);
      toast.error("Failed to load pending leaves");
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployees = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/employee?status=active", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployees(res.data || []);
    } catch (err) {
      console.error("Error loading employees:", err);
    }
  };

  const fetchBalances = async (empId) => {
    if (!empId || empId === "all") {
      setBalances([]);
      return;
    }
    setLoadingBalances(true);
    try {
      const token = localStorage.getItem("authToken");
      const refDate = new Date();
      const res = await axios.post(
        "/leave/jsoncount",
        {
          employee_id: empId,
          year: refDate.getFullYear(),
          month: refDate.getMonth() + 1,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      setBalances(res.data || []);
    } catch (err) {
      console.error("Failed to fetch leave balances:", err);
      toast.error("Failed to fetch leave balances");
    } finally {
      setLoadingBalances(false);
    }
  };

  useEffect(() => {
    fetchPending();
    fetchEmployees();
  }, []);

  useEffect(() => {
    fetchBalances(selectedEmployeeId);
  }, [selectedEmployeeId]);

  const handleApprove = async (id, empName) => {
    if (!canApprove) {
      toast.error("You do not have permission to approve leave");
      return;
    }
    try {
      const token = localStorage.getItem("authToken");
      await axios.put(`/leave/${id}/status`, { status: "approved" }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success(`Leave for ${empName} approved successfully`);
      fetchPending();
      fetchBalances(selectedEmployeeId);
      if (onActionFinished) onActionFinished();
    } catch (err) {
      toast.error(err.response?.data?.error || "Approval failed");
    }
  };

  const handleReject = async (id, empName) => {
    if (!canReject) {
      toast.error("You do not have permission to reject leave");
      return;
    }
    try {
      const token = localStorage.getItem("authToken");
      await axios.put(`/leave/${id}/status`, { status: "rejected" }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success(`Leave for ${empName} rejected`);
      fetchPending();
      fetchBalances(selectedEmployeeId);
      if (onActionFinished) onActionFinished();
    } catch (err) {
      toast.error(err.response?.data?.error || "Rejection failed");
    }
  };

  const filtered = pendingLeaves.filter((l) => {
    if (selectedEmployeeId !== "all" && String(l.employee_id) !== selectedEmployeeId) {
      return false;
    }
    const kw = searchTerm.toLowerCase();
    return (
      (l.employee_name || l.employee_firstname)?.toLowerCase().includes(kw) ||
      l.employeeId?.toLowerCase().includes(kw) ||
      l.leave_type?.toLowerCase().includes(kw) ||
      l.reason?.toLowerCase().includes(kw)
    );
  });

  const { typeStats, employeeStats } = React.useMemo(() => {
    const typeMap = {};
    const empMap = {};

    pendingLeaves.forEach((l) => {
      const type = l.leave_type || "Other";
      if (!typeMap[type]) {
        typeMap[type] = { name: type, count: 0, totalDays: 0 };
      }
      typeMap[type].count += 1;
      typeMap[type].totalDays += Number(l.total_days || 0);

      const empId = l.employee_id;
      const empName = l.employee_name || l.employee_firstname || "Unknown";
      const empCode = l.employeeId || "";
      if (!empMap[empId]) {
        empMap[empId] = { id: empId, name: empName, code: empCode, count: 0, totalDays: 0 };
      }
      empMap[empId].count += 1;
      empMap[empId].totalDays += Number(l.total_days || 0);
    });

    return {
      typeStats: Object.values(typeMap),
      employeeStats: Object.values(empMap),
    };
  }, [pendingLeaves]);

  if (loading) return <div className="text-center p-4">Loading pending leaves...</div>;

  return (
    <Card>
      <CardHeader className="px-4 sm:px-6">
        <CardTitle className="text-base sm:text-lg font-bold text-amber-900 flex items-center gap-2">
          <span className="relative flex h-3 w-3 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500"></span>
          </span>
          Leave Reminder Balance Leave Count
        </CardTitle>
        <CardDescription>
          A summary of all employee leaves that are currently pending administrative action.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 px-3 sm:px-6">
        {/* Metrics Section */}
        {pendingLeaves.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 mb-6 animate-fadeIn">
            {/* Leave Type-wise Metrics */}
            <div className="bg-slate-50/50 border border-slate-100 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
              <h4 className="text-xs font-black text-slate-500 uppercase tracking-wider flex items-center gap-2">
                📋 Leave Type Metrics
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {typeStats.map((stat) => (
                  <div key={stat.name} className="bg-white border border-slate-150 p-3.5 rounded-xl shadow-sm hover:shadow-md transition-all duration-300 min-w-0">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-wide truncate mb-1">
                      {stat.name}
                    </p>
                    <div className="flex justify-between items-baseline mt-2 gap-2">
                      <span className="text-lg font-black text-slate-800">
                        {stat.count} {stat.count === 1 ? "Req" : "Reqs"}
                      </span>
                      <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-100 shrink-0">
                        {stat.totalDays} {stat.totalDays === 1 ? "day" : "days"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Employee-wise Metrics */}
            <div className="bg-slate-50/50 border border-slate-100 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
              <div className="flex justify-between items-center gap-2">
                <h4 className="text-xs font-black text-slate-500 uppercase tracking-wider flex items-center gap-2">
                  👤 Employee Pending Summary
                </h4>
                {selectedEmployeeId !== "all" && (
                  <button 
                    onClick={() => setSelectedEmployeeId("all")}
                    className="text-[10px] text-blue-600 hover:text-blue-800 font-bold hover:underline shrink-0"
                  >
                    Clear Filter
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5 max-h-[145px] overflow-y-auto pr-1">
                {employeeStats.map((stat) => (
                  <button
                    key={stat.id}
                    onClick={() => setSelectedEmployeeId(String(stat.id))}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl text-left border transition-all duration-300 hover:scale-[1.02] ${
                      selectedEmployeeId === String(stat.id)
                        ? "bg-blue-600 text-white border-blue-600 shadow-md"
                        : "bg-white text-slate-700 border-slate-200 hover:border-blue-300 hover:bg-blue-50/20"
                    }`}
                    title="Click to filter by this employee"
                  >
                    <div>
                      <p className="text-xs font-bold truncate max-w-[130px]">
                        {stat.name}
                      </p>
                      <p className={`text-[10px] ${selectedEmployeeId === String(stat.id) ? "text-blue-100" : "text-slate-400"}`}>
                        {stat.count} {stat.count === 1 ? "req" : "reqs"} • {formatDays(stat.totalDays)}d
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Filter and Search */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-50/50 p-4 rounded-2xl border border-slate-100">
          <div className="text-sm text-slate-500 font-medium">
            Total Pending: <span className="font-bold text-amber-600">{filtered.length} requests</span>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
            {/* Employee Combobox Filter */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
              <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap">Filter Employee:</span>
              <div className="w-full sm:w-64 sm:min-w-[200px]">
                <Combobox
                  value={selectedEmployeeId}
                  onChange={(val) => setSelectedEmployeeId(val || "all")}
                  placeholder="Select Employee..."
                  options={[
                    { value: "all", label: "All Employees" },
                    ...employees.map((emp) => ({
                      value: emp.id.toString(),
                      label: `${emp.name} (${emp.employeeId})`,
                    })),
                  ]}
                />
              </div>
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search pending leaves..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 w-full bg-white border-slate-200 focus:ring-2 focus:ring-amber-400"
              />
            </div>
          </div>
        </div>

        {/* Employee Leave Balances Display */}
        {selectedEmployeeId !== "all" ? (
          loadingBalances ? (
            <div className="text-sm text-slate-500 italic animate-pulse p-4 text-center bg-slate-50/40 rounded-xl border border-dashed border-slate-200">
              Loading leave balances...
            </div>
          ) : balances.length > 0 ? (
            <div className="bg-slate-50/50 border border-slate-100 p-4 sm:p-5 rounded-2xl animate-fadeIn space-y-3">
              <h4 className="text-xs font-black text-slate-500 flex items-center gap-1.5 uppercase tracking-wider">
                📊 Leave Balances for {employees.find(emp => emp.id.toString() === selectedEmployeeId)?.name || "Selected Employee"}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {balances.map((bal) => {
                  const percent = bal.days > 0 ? (bal.remaining_days / bal.days) * 100 : 0;
                  return (
                    <div key={bal.id} className="bg-white border border-slate-150 p-4 rounded-xl shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between min-w-0">
                      <div>
                        <p className="text-xs font-bold text-slate-500 uppercase tracking-wide truncate mb-1">
                          {bal.name}
                        </p>
                        <div className="flex items-baseline gap-1 mt-1 flex-wrap">
                          <span className="text-2xl font-black text-slate-800">
                            {formatDays(bal.remaining_days)}
                          </span>
                          <span className="text-xs font-semibold text-slate-400">
                            / {formatDays(bal.days)} days left
                          </span>
                        </div>
                      </div>
                      
                      {/* Progress Bar */}
                      <div className="mt-4">
                        <div className="flex justify-between text-[10px] font-bold text-slate-400 mb-1">
                          <span>Used: {formatDays(bal.used_days)}d</span>
                          <span>{percent.toFixed(0)}% available</span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div 
                            className={`h-full rounded-full transition-all duration-500 ${
                              percent > 50 
                                ? "bg-emerald-500" 
                                : percent > 20 
                                  ? "bg-amber-500" 
                                  : "bg-red-500"
                            }`}
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="text-sm text-slate-500 italic p-4 text-center bg-slate-50 rounded-xl border border-slate-100">
              No leave balances found for this employee.
            </div>
          )
        ) : (
          <div className="my-6">
            <LeaveRemind onSelectEmployee={setSelectedEmployeeId} />
          </div>
        )}

        <div className="border rounded-xl overflow-x-auto shadow-sm -mx-3 px-3 sm:mx-0 sm:px-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50">
                <TableHead className="whitespace-nowrap">Employee Name</TableHead>
                <TableHead className="whitespace-nowrap">Leave Type</TableHead>
                <TableHead className="whitespace-nowrap">Applied On</TableHead>
                <TableHead className="whitespace-nowrap">Start Date</TableHead>
                <TableHead className="whitespace-nowrap">End Date</TableHead>
                <TableHead className="whitespace-nowrap">Total Days</TableHead>
                <TableHead className="whitespace-nowrap">Balance Leave Days</TableHead>
                <TableHead className="whitespace-nowrap">Reason</TableHead>
                {(canApprove || canReject) && <TableHead className="text-right whitespace-nowrap">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length > 0 ? (
                filtered.map((l) => (
                  <TableRow key={l.id} className="hover:bg-amber-50/20">
                    <TableCell className="font-semibold text-slate-800 whitespace-nowrap">
                      <button 
                        onClick={() => setSelectedEmployeeId(String(l.employee_id))}
                        className="hover:underline text-left text-blue-600 hover:text-blue-800 font-bold transition-colors animate-fadeIn"
                        title="Click to view employee balances and filter pending requests"
                      >
                        {l.employee_name || l.employee_firstname} ({l.employeeId})
                      </button>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{l.leave_type}</TableCell>
                    <TableCell className="whitespace-nowrap">{new Date(l.applied_on).toLocaleDateString("en-CA")}</TableCell>
                    <TableCell className="whitespace-nowrap">{new Date(l.start_date).toLocaleDateString("en-CA")}</TableCell>
                    <TableCell className="whitespace-nowrap">{new Date(l.end_date).toLocaleDateString("en-CA")}</TableCell>
                    <TableCell className="font-bold text-slate-700 whitespace-nowrap">{formatDays(l.total_days)}</TableCell>
                    <TableCell className="font-semibold whitespace-nowrap">
                      <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                        l.remaining_days > 3 
                          ? "bg-emerald-50 text-emerald-700" 
                          : l.remaining_days > 0 
                            ? "bg-amber-50 text-amber-700" 
                            : "bg-red-50 text-red-700"
                      }`}>
                        {l.remaining_days !== undefined
                          ? `${formatDays(l.remaining_days)} / ${formatDays(l.leave_type_total_days)} days`
                          : "-"}
                      </span>
                    </TableCell>
                    <TableCell className="italic text-slate-600 max-w-[200px] truncate" title={l.reason}>"{l.reason}"</TableCell>
                    {(canApprove || canReject) && (
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="flex justify-end gap-2">
                          {canReject && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 px-2.5 text-xs text-red-600 hover:bg-red-50 hover:text-red-700 font-bold rounded-lg"
                              onClick={() => handleReject(l.id, l.employee_name || l.employee_firstname)}
                            >
                              Reject
                            </Button>
                          )}
                          {canApprove && (
                            <Button
                              size="sm"
                              className="h-8 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg"
                              onClick={() => handleApprove(l.id, l.employee_name || l.employee_firstname)}
                            >
                              Approve
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={(canApprove || canReject) ? 9 : 8} className="text-center py-8 text-muted-foreground font-medium">
                    No pending leaves to approve.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
};

const LeaveRemind = ({ onSelectEmployee }) => {
  const [allBalances, setAllBalances] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  const fetchLeaveTypes = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/leave-type", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setLeaveTypes(res.data || []);
    } catch (err) {
      console.error("Failed to fetch leave types:", err);
    }
  };

  const fetchAllBalances = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("authToken");
      const refDate = new Date();
      const res = await axios.get("/leave/all-balances", {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          year: refDate.getFullYear(),
          month: refDate.getMonth() + 1,
        }
      });
      setAllBalances(res.data || []);
    } catch (err) {
      console.error("Failed to fetch all leave balances:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaveTypes();
    fetchAllBalances();
  }, []);

  const groupedBalances = React.useMemo(() => {
    const map = {};
    allBalances.forEach((row) => {
      const empId = row.employee_id;
      if (!map[empId]) {
        map[empId] = {
          employee_id: empId,
          employee_name: row.employee_name,
          employeeId: row.employeeId,
          joinDate: row.joinDate,
          balances: {},
        };
      }
      map[empId].balances[row.leave_type_id] = {
        days: row.days,
        used_days: row.used_days,
        remaining_days: row.remaining_days,
      };
    });
    return Object.values(map);
  }, [allBalances]);

  const filtered = React.useMemo(() => {
    const kw = searchTerm.toLowerCase();
    return groupedBalances.filter((emp) => {
      return (
        emp.employee_name?.toLowerCase().includes(kw) ||
        emp.employeeId?.toLowerCase().includes(kw)
      );
    });
  }, [groupedBalances, searchTerm]);

  return (
    <Card className="shadow-lg border border-slate-100 bg-white">
      <CardHeader className="pb-3 px-4 sm:px-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div>
          <CardTitle className="text-lg sm:text-xl font-bold text-slate-800 flex items-center gap-2">
            📊 All Employee Leave Balances
          </CardTitle>
          <CardDescription className="text-xs text-slate-500">
            Current remaining and total leave days for all active employees.
          </CardDescription>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search employees..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 w-full bg-white border-slate-200 focus:ring-2 focus:ring-blue-400 text-xs h-9"
          />
        </div>
      </CardHeader>
      <CardContent className="px-3 sm:px-6">
        {loading ? (
          <div className="text-center p-4 text-slate-500 italic text-xs">
            Loading all leave balances...
          </div>
        ) : filtered.length > 0 ? (
          <div className="border rounded-xl overflow-auto max-h-[500px] shadow-sm bg-slate-50/10 animate-fadeIn">
            <Table>
              <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm">
                <TableRow>
                  <TableHead className="font-bold text-slate-700 text-xs whitespace-nowrap">Employee</TableHead>
                  <TableHead className="font-bold text-slate-700 text-xs whitespace-nowrap">Date Joined</TableHead>
                  {leaveTypes.map((type) => (
                    <TableHead key={type.id} className="font-bold text-slate-700 text-xs text-center whitespace-nowrap">
                      {type.name}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((emp) => (
                  <TableRow key={emp.employee_id} className="hover:bg-blue-50/30 transition-colors">
                    <TableCell className="font-semibold text-slate-850 py-2.5 whitespace-nowrap">
                      <button
                        onClick={() => onSelectEmployee(String(emp.employee_id))}
                        className="text-left hover:underline text-blue-600 hover:text-blue-800 font-bold transition-colors text-xs"
                        title="Click to view detailed balances and filter pending requests"
                      >
                        {emp.employee_name} ({emp.employeeId})
                      </button>
                    </TableCell>
                    <TableCell className="text-xs text-slate-600 py-2.5 font-medium whitespace-nowrap">
                      {emp.joinDate ? new Date(emp.joinDate).toLocaleDateString("en-CA") : "-"}
                    </TableCell>
                    {leaveTypes.map((type) => {
                      const bal = emp.balances[type.id];
                      if (!bal) {
                        return (
                          <TableCell key={type.id} className="text-center py-2.5 text-slate-400 text-xs whitespace-nowrap">
                            -
                          </TableCell>
                        );
                      }
                      return (
                        <TableCell key={type.id} className="text-center py-2.5 whitespace-nowrap">
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            bal.remaining_days > 3 
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-100" 
                              : bal.remaining_days > 0 
                                ? "bg-amber-50 text-amber-700 border border-amber-100" 
                                : "bg-red-50 text-red-700 border border-red-100"
                          }`}>
                            {formatDays(bal.remaining_days)} / {formatDays(bal.days)} days
                          </span>
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="text-center py-6 text-slate-500 italic text-xs">
            No employee balances found.
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default Leave;
