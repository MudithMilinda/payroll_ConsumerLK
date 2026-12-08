import React, { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "components/ui/Card";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import { Label } from "components/ui/Label";
import { Badge } from "components/ui/Badge";
import { Switch } from "components/ui/Switch";
import api from "api/axios";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/Select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/Table";
import {
  IconEdit,
  IconTrash,
  IconCalendar,
  IconAlertTriangle,
  IconCheck,
  IconUser,
  IconUserPlus,
  IconClockHour4,
  IconArrowRight,
  IconDownload,
  IconUpload,
  IconFileSpreadsheet,
  IconX,
  IconCircleCheck,
  IconCircleX,

  IconSun,
  IconMoon,
  IconSunrise,
  IconSettings,

} from "@tabler/icons-react";
import XLSX from "xlsx-js-style";
import usePermissions from "hooks/usePermissions";
import BulkAssignShiftModal from "components/BulkAssignShiftModal";
import ShiftManagementTabs from "components/ShiftManagementTabs";
import SetupPageHeader from "pages/PayrollSetup/SetupPageHeader";

import { buildEmployeeStatusMap } from "components/scheduleUtils";


// ── Color helpers ─────────────────────────────────────────────
const shiftColors = {
  morning: "bg-amber-100 text-amber-800 border-amber-200",
  night: "bg-indigo-100 text-indigo-800 border-indigo-200",
  early: "bg-orange-100 text-orange-800 border-orange-200",
  default: "bg-slate-100 text-slate-700 border-slate-200",
};

const statusColors = {
  Active: "bg-emerald-100 text-emerald-700 border-emerald-200",
  Expired: "bg-red-100 text-red-600 border-red-200",
  Upcoming: "bg-blue-100 text-blue-700 border-blue-200",
  Inactive: "bg-slate-100 text-slate-700 border-slate-200",
};

// ── Date utilities ────────────────────────────────────────────
/**
 * Converts any date value (Date object, ISO string, M/D/YY slash string,
 * YYYY-MM-DD string, or Excel serial number) to "YYYY-MM-DD" string.
 * Returns "" if the value cannot be parsed.
 */
const toDateString = (value) => {
  if (!value && value !== 0) return "";

  // JS Date object (from XLSX cellDates:true)
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    const yyyy = value.getFullYear();
    const mm = String(value.getMonth() + 1).padStart(2, "0");
    const dd = String(value.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  // Excel serial number (numeric) — fallback when cellDates not applied
  if (typeof value === "number") {
    // Excel epoch starts 1 Jan 1900 (with leap-year bug: serial 60 skipped)
    const excelEpoch = new Date(1899, 11, 30); // 30 Dec 1899
    const d = new Date(excelEpoch.getTime() + value * 86400000);
    if (!Number.isNaN(d.getTime())) {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      return `${yyyy}-${mm}-${dd}`;
    }
    return "";
  }

  const text = String(value).trim();
  if (!text) return "";

  // ISO with time component: "2025-06-06T00:00:00"
  if (text.includes("T")) {
    const parsed = new Date(text);
    if (!Number.isNaN(parsed.getTime())) {
      const yyyy = parsed.getFullYear();
      const mm = String(parsed.getMonth() + 1).padStart(2, "0");
      const dd = String(parsed.getDate()).padStart(2, "0");
      return `${yyyy}-${mm}-${dd}`;
    }
    return text.slice(0, 10);
  }

  // Already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);

  // Slash formats: M/D/YY · M/D/YYYY · YYYY/MM/DD · DD/MM/YYYY
  if (text.includes("/")) {
    const parts = text.split("/").map(Number);
    if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
      let [a, b, c] = parts;
      if (a > 31) {
        // YYYY/MM/DD
        return `${a}-${String(b).padStart(2, "0")}-${String(c).padStart(2, "0")}`;
      }
      // M/D/YY or M/D/YYYY
      let year = c;
      if (year < 100) year += year >= 50 ? 1900 : 2000; // 26 → 2026
      return `${year}-${String(a).padStart(2, "0")}-${String(b).padStart(2, "0")}`;
    }
  }

  // Last resort: native Date.parse
  const fallback = new Date(text);
  if (!Number.isNaN(fallback.getTime())) {
    const yyyy = fallback.getFullYear();
    const mm = String(fallback.getMonth() + 1).padStart(2, "0");
    const dd = String(fallback.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  return "";
};

const getTodayString = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

const getScheduleStatus = (schedule) => {
  const start = toDateString(schedule.start_date);
  const end = toDateString(schedule.end_date);
  const today = getTodayString();
  if (!schedule.is_active) return "Inactive";
  if (end && end < today) return "Expired";
  if (start > today) return "Upcoming";
  return "Active";
};

const getShiftColorClass = (name) => {
  if (!name) return shiftColors.default;
  const label = name.toLowerCase();
  if (label.includes("night")) return shiftColors.night;
  if (label.includes("early")) return shiftColors.early;
  if (label.includes("morning")) return shiftColors.morning;
  return shiftColors.default;
};

const getShiftIcon = (name) => {
  if (!name) return <IconSettings className="h-3.5 w-3.5" />;
  const label = name.toLowerCase();
  if (label.includes("night")) return <IconMoon className="h-3.5 w-3.5" />;
  if (label.includes("early")) return <IconSunrise className="h-3.5 w-3.5" />;
  if (label.includes("morning")) return <IconSun className="h-3.5 w-3.5" />;
  return <IconSettings className="h-3.5 w-3.5" />;
};

const formatTime = (value) => (value ? String(value).slice(0, 5) : "");



// ── styled cell helper for xlsx-js-style ─────────────────────
const styledCell = (v, s) => ({ v, s });

// ─────────────────────────────────────────────────────────────
export default function ShiftAssignment() {
  const { canCreate, canEdit, canDelete } = usePermissions();
  const canCreateSchedule = canCreate('employee_schedule');
  const canEditSchedule = canEdit('employee_schedule');
  const canDeleteSchedule = canDelete('employee_schedule');
  
  const [employees, setEmployees] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [allSchedules, setAllSchedules] = useState([]); // every employee's schedules, for the unassigned-count banner + bulk modal
  const [selectedEmployee, setSelectedEmployee] = useState("");
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [selectedShift, setSelectedShift] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [overlapWarning, setOverlapWarning] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [editId, setEditId] = useState(null);
  const [changeScheduleId, setChangeScheduleId] = useState(null);

  // ── Import state
  const fileInputRef = useRef(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importResults, setImportResults] = useState(null); // { success:[], errors:[] }
  const [showImportModal, setShowImportModal] = useState(false);

  // ── Bulk assign state
  const [showBulkModal, setShowBulkModal] = useState(false);

  // ── Derived
  const employeeSearchTerm = employeeSearch.trim().toLowerCase();
  const filteredEmployees = employees.filter((emp) => {
    if (!employeeSearchTerm) return true;
    const name = String(emp.name || "").toLowerCase();
    const empId = String(emp.employeeId || "").toLowerCase();
    return name.includes(employeeSearchTerm) || empId.includes(employeeSearchTerm);
  });

  const employee = employees.find((e) => String(e.id) === String(selectedEmployee));
  const empSchedules = schedules.map((s) => ({
    ...s,
    status: getScheduleStatus(s),
    start: toDateString(s.start_date),
    end: toDateString(s.end_date),
  }));

  const activeSchedule = empSchedules.find((s) => s.status === "Active");
  const upcomingSchedules = empSchedules.filter((s) => s.status === "Upcoming");

  // Who currently has an Active shift, across ALL employees — drives the
  // "N unassigned" banner/button and feeds the bulk-assign modal.
  const employeeStatusMap = React.useMemo(
    () => buildEmployeeStatusMap(allSchedules),
    [allSchedules]
  );
  const unassignedCount = employees.filter((e) => !employeeStatusMap[String(e.id)]).length;

  // ── API helpers ───────────────────────────────────────────────
  const loadSchedules = async (employeeId) => {
    if (!employeeId) { setSchedules([]); return; }
    try {
      setIsLoading(true);
      const { data } = await api.get(`/employee-schedules?employee_id=${employeeId}`);
      setSchedules(Array.isArray(data) ? data : []);
    } catch {
      setErrorMessage("Failed to load schedules.");
      setSchedules([]);
    } finally {
      setIsLoading(false);
    }
  };

  const loadAllSchedules = async () => {
    try {
      const { data } = await api.get("/employee-schedules");
      setAllSchedules(Array.isArray(data) ? data : []);
    } catch {
      setAllSchedules([]);
    }
  };

  useEffect(() => {
    const init = async () => {
      try {
        const [empRes, shiftRes] = await Promise.all([
          api.get("/employee-schedules/employees"),
          api.get("/shifts"),
        ]);
        setEmployees(Array.isArray(empRes.data) ? empRes.data : []);
        setShifts(Array.isArray(shiftRes.data) ? shiftRes.data : []);
      } catch {
        setErrorMessage("Failed to load employees or shifts.");
      }
    };
    init();
    loadAllSchedules();
  }, []);

  useEffect(() => {
    setErrorMessage("");
    loadSchedules(selectedEmployee);
  }, [selectedEmployee]);

  // ── CRUD handlers ─────────────────────────────────────────────
  const handleSave = () => {
    if ((editId || changeScheduleId) ? !canEditSchedule : !canCreateSchedule) {
      setErrorMessage("You do not have permission to modify shift schedules.");
      return;
    }

    if (!selectedEmployee || !selectedShift || !startDate) {
      setErrorMessage("Please select employee, shift, and start date.");
      return;
    }
    const hasOverlap = !changeScheduleId && empSchedules.some(
      (s) =>
        s.is_active &&
        s.id !== editId &&
        String(s.shift_id) === String(selectedShift) &&
        (!s.end || s.end >= startDate) &&
        s.start <= (endDate || "9999-12-31")
    );
    if (hasOverlap) { setOverlapWarning(true); return; }
    setOverlapWarning(false);
    setErrorMessage("");

    const payload = {
      employee_id: selectedEmployee,
      shift_id: selectedShift,
      start_date: startDate,
      end_date: endDate || null,
      is_active: isActive,
    };

    if (changeScheduleId) {
      api.put(`/employee-schedules/${changeScheduleId}/change-shift`, {
        shift_id: selectedShift,
        effective_date: startDate,
      })
        .then(() => { loadSchedules(selectedEmployee); loadAllSchedules(); handleClear(); })
        .catch((error) => setErrorMessage(error.response?.data?.message || "Failed to change the current shift."));
    } else if (editId) {
      api.put(`/employee-schedules/${editId}`, payload)
        .then(() => { loadSchedules(selectedEmployee); loadAllSchedules(); handleClear(); })
        .catch(() => setErrorMessage("Failed to update schedule."));
    } else {
      api.post("/employee-schedules", payload)
        .then(() => { loadSchedules(selectedEmployee); loadAllSchedules(); handleClear(); })
        .catch(() => setErrorMessage("Failed to save schedule."));
    }
  };

  const handleEdit = (schedule) => {
    setEditId(schedule.id);
    setChangeScheduleId(null);
    setSelectedShift(String(schedule.shift_id));
    setStartDate(toDateString(schedule.start_date));
    setEndDate(toDateString(schedule.end_date));
    setIsActive(Boolean(schedule.is_active));
    setOverlapWarning(false);
    setErrorMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // A current schedule is changed by ending the old period on the day before
  // the selected effective date and creating the new period from that date.
  // This preserves the employee's historical attendance/shift assignment.
  const handleChangeCurrentShift = (schedule) => {
    const today = getTodayString();
    setChangeScheduleId(schedule.id);
    setEditId(null);
    setSelectedShift(String(schedule.shift_id));
    setStartDate(today > schedule.start ? today : schedule.start);
    setEndDate("");
    setIsActive(true);
    setOverlapWarning(false);
    setErrorMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (id) => {
    if (!canDeleteSchedule) {
      setErrorMessage("You do not have permission to delete shift schedules.");
      return;
    }

    if (!window.confirm("Are you sure you want to delete this schedule?")) return;
    try {
      await api.delete(`/employee-schedules/${id}`);
      loadSchedules(selectedEmployee);
      loadAllSchedules();
      if (editId === id || changeScheduleId === id) handleClear();
    } catch {
      setErrorMessage("Failed to delete schedule.");
    }
  };

  const handleClear = () => {
    setEditId(null);
    setChangeScheduleId(null);
    setSelectedShift("");
    setStartDate("");
    setEndDate("");
    setIsActive(true);
    setOverlapWarning(false);
  };

  // ── Bulk assign ────────────────────────────────────────────────
  const handleBulkAssignDone = () => {
    loadAllSchedules();
    if (selectedEmployee) loadSchedules(selectedEmployee);
  };

  // ── Export Excel ──────────────────────────────────────────────
  const exportToExcel = () => {
    if (empSchedules.length === 0) { alert("No schedule data to export!"); return; }

    const employeeName = employee ? employee.name : "All Employees";
    const employeeId = employee ? employee.employeeId : "";
    const colCount = 5;

    const center = (text, sz = 12, bold = false) => ({
      v: text,
      s: { font: { bold, sz }, alignment: { horizontal: "center", vertical: "center" } },
    });

    const headerRows = [
      [center("EMPLOYEE SHIFT SCHEDULE REPORT", 16, true)],
      [center(`Employee: ${employeeName}  |  ID: ${employeeId}`, 11)],
      [center(`Report Generated: ${new Date().toLocaleDateString()}`, 9)],
      [],
      ["Shift Name", "Start Date", "End Date", "Status", "Active"].map((h) => styledCell(h, {
        font: { bold: true, color: { rgb: "FFFFFF" } },
        fill: { fgColor: { rgb: "1E3A5F" } },
        alignment: { horizontal: "center", vertical: "center" },
        border: { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } },
      })),
    ];

    const fillMap = { Active: "D1FAE5", Expired: "FEE2E2", Upcoming: "DBEAFE", Inactive: "F1F5F9" };
    const dataRows = empSchedules.map((s) => {
      const fill = { fgColor: { rgb: fillMap[s.status] || "FFFFFF" } };
      const cs = { fill, alignment: { horizontal: "left", vertical: "center" }, border: { bottom: { style: "thin", color: { rgb: "CBD5E1" } }, right: { style: "thin", color: { rgb: "CBD5E1" } } } };
      return [
        styledCell(s.shift_name || "-", cs),
        styledCell(s.start || "-", cs),
        styledCell(s.end || "—", cs),
        styledCell(s.status, { ...cs, font: { bold: true } }),
        styledCell(s.is_active ? "Yes" : "No", cs),
      ];
    });

    const footerRow = [
      styledCell(`Total Schedules: ${empSchedules.length}`, { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "0F172A" } }, alignment: { horizontal: "left" } }),
      ...Array(colCount - 1).fill(styledCell("", { fill: { fgColor: { rgb: "0F172A" } } })),
    ];

    const ws = XLSX.utils.aoa_to_sheet([...headerRows, ...dataRows, footerRow]);
    ws["!cols"] = [{ wch: 22 }, { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 10 }];
    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: colCount - 1 } },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Employee Schedules");
    const safeName = employeeName.replace(/[^a-zA-Z0-9]/g, "_");
    XLSX.writeFile(wb, `Employee_Schedule_${safeName}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // ── Download Import Template ──────────────────────────────────
  /**
   * Template format (one row = one shift assignment):
   * Employee ID | Shift Name | Start Date | End Date (optional) | Active (Yes/No)
   *
   * One employee can have MULTIPLE rows with different shifts.
   * Example: M001 Morning Shift Jan-Jun, then M001 Night Shift Jul-Dec.
   */
  // Clean template — no instructions, just header + sample data rows
  const downloadTemplate = () => {
    const headerStyle = {
      font: { bold: true, color: { rgb: "FFFFFF" } },
      fill: { fgColor: { rgb: "1E3A5F" } },
      alignment: { horizontal: "center" },
      border: { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } },
    };
    const sampleStyle = { alignment: { horizontal: "left" } };
    const altStyle = { fill: { fgColor: { rgb: "EFF6FF" } }, alignment: { horizontal: "left" } };

    const headers = [
      ["Employee ID", "Shift Name", "Start Date (YYYY-MM-DD)", "End Date (YYYY-MM-DD, optional)", "Active (Yes/No)"]
        .map((h) => styledCell(h, headerStyle)),
    ];

    // Sample rows — demonstrate multiple shifts per employee
    const samples = [
      ["M001", "Morning Shift", "2026-01-01", "2026-06-30", "Yes"].map((v) => styledCell(v, sampleStyle)),
      ["M001", "Night Shift",   "2026-07-01", "2026-12-31", "Yes"].map((v) => styledCell(v, altStyle)),
      ["E446", "Morning Shift", "2026-01-01", "",            "Yes"].map((v) => styledCell(v, sampleStyle)),
      ["E446", "Early Shift",   "2026-03-01", "2026-05-31", "Yes"].map((v) => styledCell(v, altStyle)),
    ];

    const ws = XLSX.utils.aoa_to_sheet([...headers, ...samples]);
    ws["!cols"] = [{ wch: 15 }, { wch: 20 }, { wch: 26 }, { wch: 30 }, { wch: 18 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Schedule Template");
    XLSX.writeFile(wb, "Employee_Schedule_Import_Template.xlsx");
  };

  // ── Import from Excel ─────────────────────────────────────────
  /**
   * Each row in the Excel = one shift assignment.
   * Multiple rows with the same Employee ID = multiple shifts for that employee.
   *
   * Columns: Employee ID | Shift Name | Start Date | End Date (optional) | Active (Yes/No)
   */
  const importFromExcel = async (e) => {
    const file = e.target.files[0];
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!file) return;

    if (!canCreateSchedule) {
      setErrorMessage("You do not have permission to assign shift schedules.");
      return;
    }

    setIsImporting(true);
    setImportResults(null);

    try {
      const arrayBuffer = await file.arrayBuffer();
      // cellDates:true → date cells become JS Date objects (not serial numbers)
      const wb = XLSX.read(arrayBuffer, { type: "array", cellDates: true });
      const ws = wb.Sheets[wb.SheetNames[0]];
      // raw:true keeps Date objects intact; defval:"" fills empty cells
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: true });

      if (rows.length < 2) {
        setImportResults({ success: [], errors: [{ row: 1, reason: "File is empty or has no data rows." }] });
        setIsImporting(false);
        return;
      }

      const successRows = [];
      const errorRows = [];

      // Find the header row (first row that contains "Employee ID" or similar)
      // Then data rows start after it. We skip rows that look like instruction notes.
      let dataStartIdx = 0;
      for (let i = 0; i < Math.min(rows.length, 15); i++) {
        const firstCell = String(rows[i][0] || "").toLowerCase();
        if (
          firstCell.includes("employee") ||
          firstCell.includes("emp id") ||
          firstCell.includes("empid")
        ) {
          dataStartIdx = i + 1; // data starts after header row
          break;
        }
      }
      if (dataStartIdx === 0) dataStartIdx = 1; // fallback: skip row 0 as header

      for (let i = dataStartIdx; i < rows.length; i++) {
        const [empIdRaw, shiftNameRaw, startDateRaw, endDateRaw, activeRaw] = rows[i];
        const rowNum = i + 1;

        const empIdStr   = String(empIdRaw   || "").trim();
        const shiftStr   = String(shiftNameRaw || "").trim();
        const activeStr  = String(activeRaw  || "Yes").trim().toLowerCase();

        // Skip completely blank rows
        if (!empIdStr && !shiftStr) continue;

        // Validate required fields
        if (!empIdStr) {
          errorRows.push({ row: rowNum, empId: "", reason: "Employee ID is missing." });
          continue;
        }
        if (!shiftStr) {
          errorRows.push({ row: rowNum, empId: empIdStr, reason: "Shift Name is missing." });
          continue;
        }
        if (!startDateRaw && startDateRaw !== 0) {
          errorRows.push({ row: rowNum, empId: empIdStr, reason: "Start Date is missing." });
          continue;
        }

        // Match employee by employeeId field (case-insensitive)
        const matchedEmployee = employees.find(
          (emp) => String(emp.employeeId || "").toLowerCase() === empIdStr.toLowerCase()
        );
        if (!matchedEmployee) {
          errorRows.push({ row: rowNum, empId: empIdStr, reason: `Employee ID "${empIdStr}" not found in system.` });
          continue;
        }

        // Match shift by name (case-insensitive)
        const matchedShift = shifts.find(
          (s) => String(s.name || "").toLowerCase() === shiftStr.toLowerCase()
        );
        if (!matchedShift) {
          errorRows.push({
            row: rowNum,
            empId: empIdStr,
            reason: `Shift "${shiftStr}" not found. Available: ${shifts.map((s) => s.name).join(", ")}`,
          });
          continue;
        }

        // Parse dates — pass the RAW value (Date object or number or string) directly
        const parsedStart = toDateString(startDateRaw);
        const parsedEnd   = (endDateRaw !== "" && endDateRaw !== null && endDateRaw !== undefined)
          ? toDateString(endDateRaw)
          : null;

        if (!parsedStart) {
          errorRows.push({
            row: rowNum,
            empId: empIdStr,
            reason: `Invalid Start Date: "${startDateRaw}". Use YYYY-MM-DD format.`,
          });
          continue;
        }

        const isActiveVal = !(activeStr === "no" || activeStr === "false" || activeStr === "0");

        const payload = {
          employee_id: matchedEmployee.id,
          shift_id: matchedShift.id,
          start_date: parsedStart,
          end_date: parsedEnd || null,
          is_active: isActiveVal,
        };

        try {
          await api.post("/employee-schedules", payload);
          successRows.push({
            row: rowNum,
            empId: empIdStr,
            empName: matchedEmployee.name,
            shift: shiftStr,
            start: parsedStart,
          });
        } catch (apiErr) {
          const msg = apiErr?.response?.data?.message || "Server error while saving.";
          errorRows.push({ row: rowNum, empId: empIdStr, reason: msg });
        }
      }

      setImportResults({ success: successRows, errors: errorRows });
      loadAllSchedules();

      // Auto-select the first successfully imported employee so data shows immediately
      if (successRows.length > 0) {
        const firstEmpId = successRows[0].empId;
        const matchedEmp = employees.find(
          (emp) => String(emp.employeeId || "").toLowerCase() === firstEmpId.toLowerCase()
        );
        if (matchedEmp) {
          setSelectedEmployee(String(matchedEmp.id));
          // useEffect on selectedEmployee will auto-call loadSchedules
        }
      } else if (selectedEmployee) {
        loadSchedules(selectedEmployee);
      }
    } catch (err) {
      console.error("Import failed:", err);
      setImportResults({
        success: [],
        errors: [{ row: 0, reason: "Failed to read file. Make sure it is a valid .xlsx or .xls file." }],
      });
    } finally {
      setIsImporting(false);
    }
  };

  // Edit/Delete buttons, shared by the desktop table row and the mobile card
  const renderScheduleActions = (schedule) => (
    <div className="flex items-center justify-end gap-1">
      {canEditSchedule && (
        <Button
          variant="ghost" size="icon"
          className="h-8 w-8 text-muted-foreground hover:text-blue-600 hover:bg-blue-50"
          onClick={() => schedule.status === "Active" ? handleChangeCurrentShift(schedule) : handleEdit(schedule)}
          title={schedule.status === "Active" ? "Change current shift" : "Edit schedule"}
          aria-label={schedule.status === "Active" ? "Change current shift" : "Edit schedule"}
        >
          <IconEdit className="h-4 w-4" strokeWidth={2} />
        </Button>
      )}
      {canDeleteSchedule && (
        <Button
          variant="ghost" size="icon"
          className="h-8 w-8 text-muted-foreground hover:text-red-600 hover:bg-red-50"
          onClick={() => handleDelete(schedule.id)}
        >
          <IconTrash className="h-4 w-4" strokeWidth={2} />
        </Button>
      )}
    </div>
  );

  // ── Render ────────────────────────────────────────────────────
  return (
    <div className="w-full p-0 m-0">
      <div className="w-full space-y-4">
        <SetupPageHeader
          title="Shift Management"
          description="Configure working shifts, start/end hours, check-in buffer windows, and weekend schedules."
          categoryId="attendance-shifts"
        />
        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls"
          className="hidden"
          onChange={(e) => { setShowImportModal(false); importFromExcel(e); }}
        />

        <ShiftManagementTabs
          rightContent={
            <>
              {canCreateSchedule && unassignedCount > 0 && (
                <Button
                  onClick={() => setShowBulkModal(true)}
                  className="h-9 gap-2 bg-orange-500 hover:bg-orange-600 text-white"
                >
                  <IconUserPlus className="h-4 w-4 shrink-0" strokeWidth={2} />
                  Assign {unassignedCount} Unassigned Employee{unassignedCount === 1 ? "" : "s"}
                </Button>
              )}

              {canCreateSchedule && (
                <Button
                  onClick={() => setShowImportModal(true)}
                  disabled={isImporting}
                  className="h-9 gap-2 bg-black hover:bg-neutral-800 text-white border border-black"
                >
                  <IconUpload className="h-4 w-4 shrink-0" strokeWidth={2} />
                  {isImporting ? "Importing…" : "Import Excel"}
                </Button>
              )}

              <Button
                onClick={exportToExcel}
                disabled={empSchedules.length === 0}
                className="h-9 gap-2 bg-black hover:bg-neutral-800 text-white border border-black disabled:opacity-50"
              >
                <IconDownload className="h-4 w-4 shrink-0" strokeWidth={2} />
                Export Excel
              </Button>
            </>
          }
        />

        {/* Unassigned employees banner */}
        {canCreateSchedule && unassignedCount > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200">
            <div className="flex items-start gap-3">
              <IconAlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" strokeWidth={2} />
              <div>
                <p className="text-sm font-semibold text-amber-800">
                  {unassignedCount} Employee{unassignedCount === 1 ? "" : "s"} have no active shift assigned
                </p>
                <p className="text-xs text-amber-700 mt-0.5">
                  Employees without an assigned schedule will not have automated overtime or shift metrics calculated properly during attendance import.
                </p>
              </div>
            </div>
            <Button
              onClick={() => setShowBulkModal(true)}
              size="sm"
              variant="outline"
              className="w-full sm:w-auto gap-2 border-amber-400 text-amber-800 hover:bg-amber-100 shrink-0"
            >
              <IconUserPlus className="h-3.5 w-3.5" strokeWidth={2} />
              Assign Now
            </Button>
          </div>
        )}

      {/* ── Bulk Assign Modal ──────────────────────────────── */}
      <BulkAssignShiftModal
        isOpen={showBulkModal}
        onClose={() => setShowBulkModal(false)}
        employees={employees}
        shifts={shifts}
        employeeStatusMap={employeeStatusMap}
        canCreateSchedule={canCreateSchedule}
        onDone={handleBulkAssignDone}
      />

      {/* ── Import Modal ────────────────────────────────────── */}
      {showImportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-3 sm:p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setShowImportModal(false); }}
        >
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden">

            {/* Modal header */}
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b bg-gradient-to-r from-blue-600 to-blue-700 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 shrink-0 rounded-lg bg-white/20 flex items-center justify-center">
                  <IconFileSpreadsheet className="h-5 w-5 text-white" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-white font-semibold text-base">Import Employee Schedules</h2>
                  <p className="text-blue-100 text-xs mt-0.5">Upload an Excel file to bulk assign shifts</p>
                </div>
              </div>
              <button
                onClick={() => setShowImportModal(false)}
                className="w-8 h-8 shrink-0 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
              >
                <IconX className="h-4 w-4" />
              </button>
            </div>

            {/* Modal body (scrolls on short screens) */}
            <div className="px-4 sm:px-6 py-5 space-y-5 overflow-y-auto">

              {/* Instructions */}
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-600 text-xs font-bold flex items-center justify-center">!</span>
                  How to fill the Excel file
                </h3>
                <div className="space-y-2">
                  {[
                    { col: "Employee ID", desc: "Must match exactly (e.g. M001). Case-insensitive." },
                    { col: "Shift Name", desc: 'Must match exactly (e.g. "Morning Shift"). Check Shift Types.' },
                    { col: "Start Date", desc: "Use YYYY-MM-DD format (e.g. 2026-01-01)." },
                    { col: "End Date", desc: "Optional — leave blank for open-ended schedule." },
                    { col: "Active", desc: 'Yes or No (default: Yes).' },
                  ].map((item, i) => (
                    <div key={i} className="flex flex-col sm:flex-row sm:items-start gap-1.5 sm:gap-3 p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <span className="w-fit sm:min-w-[110px] shrink-0 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-100 rounded px-2 py-0.5 text-center sm:mt-0.5">
                        {item.col}
                      </span>
                      <span className="text-xs text-slate-600 leading-relaxed">{item.desc}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Multi-shift tip */}
              <div className="flex items-start gap-3 p-3 rounded-lg bg-amber-50 border border-amber-200">
                <IconAlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" strokeWidth={2} />
                <p className="text-xs text-amber-800">
                  <strong>Multiple shifts per employee:</strong> Add multiple rows with the same Employee ID — each row is one shift assignment.
                </p>
              </div>
            </div>

            {/* Modal footer */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between px-4 sm:px-6 py-4 bg-slate-50 border-t gap-3 shrink-0">
              <Button
                onClick={downloadTemplate}
                variant="outline"
                className="gap-2 border-slate-400 text-slate-600 hover:bg-slate-100 w-full sm:flex-1"
              >
                <IconDownload className="h-4 w-4" strokeWidth={2} />
                Download Template
              </Button>
              <Button
                onClick={() => fileInputRef.current?.click()}
                className="gap-2 bg-blue-600 hover:bg-blue-700 text-white w-full sm:flex-1"
              >
                <IconUpload className="h-4 w-4" strokeWidth={2} />
                Choose File &amp; Import
              </Button>
            </div>

          </div>
        </div>
      )}

      {/* ── Import Results Panel ────────────────────────────── */}
      {importResults && (
        <div className="mb-4 sm:mb-6 rounded-lg border bg-white shadow-sm overflow-hidden">
          {/* Panel header */}
          <div className="flex items-start justify-between gap-2 px-3 sm:px-4 py-3 bg-slate-50 border-b">
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
              <IconFileSpreadsheet className="h-5 w-5 text-blue-600" strokeWidth={2} />
              <span className="font-semibold text-sm">Import Results</span>

              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700 border border-emerald-200">
                <IconCircleCheck className="h-3.5 w-3.5" />
                {importResults.success.length} succeeded
              </span>

              {importResults.errors.length > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700 border border-red-200">
                  <IconCircleX className="h-3.5 w-3.5" />
                  {importResults.errors.length} failed
                </span>
              )}

              {importResults.success.length > 0 && (
                <span className="text-xs text-muted-foreground">
                  — {[...new Set(importResults.success.map((r) => r.empId))].length} employee(s)
                </span>
              )}
            </div>

            <button
              onClick={() => setImportResults(null)}
              className="p-1 shrink-0 rounded hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition-colors"
            >
              <IconX className="h-4 w-4" />
            </button>
          </div>

          {/* Results body */}
          <div className="p-3 sm:p-4 space-y-3 max-h-64 overflow-y-auto">
            {importResults.success.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wider mb-1.5">
                  ✅ Successfully Imported
                </p>
                <div className="space-y-1">
                  {importResults.success.map((r, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-emerald-800 bg-emerald-50 rounded px-3 py-1.5 border border-emerald-100">
                      <IconCircleCheck className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span className="break-words min-w-0">
                        Row {r.row} — <strong>{r.empId}</strong> ({r.empName}) → <strong>{r.shift}</strong> from {r.start}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {importResults.errors.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-red-700 uppercase tracking-wider mb-1.5">
                  ❌ Failed Rows
                </p>
                <div className="space-y-1">
                  {importResults.errors.map((r, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-red-800 bg-red-50 rounded px-3 py-1.5 border border-red-100">
                      <IconCircleX className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span className="break-words min-w-0">
                        {r.row > 0 ? `Row ${r.row}${r.empId ? ` — ${r.empId}` : ""}` : "File Error"}: {r.reason}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {importResults.success.length === 0 && importResults.errors.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">
                No data rows were found in the file.
              </p>
            )}
          </div>
        </div>
      )}

      {/* ── Main grid ──────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">

        {/* Left – main content */}
        <div className="lg:col-span-2 space-y-4 sm:space-y-6 min-w-0">

          {/* Employee Selection */}
          <Card className="shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <IconUser className="h-5 w-5 text-blue-600" strokeWidth={2.5} />
                Employee Selection
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                    Select Employee
                  </Label>
                  <Select
                    value={selectedEmployee}
                    onValueChange={(value) => {
                      setSelectedEmployee(value);
                      setEmployeeSearch("");
                    }}
                    onOpenChange={(open) => { if (!open) setEmployeeSearch(""); }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Choose an employee…" />
                    </SelectTrigger>
                    <SelectContent>
                      <div className="p-2 border-b">
                        <Input
                          value={employeeSearch}
                          onChange={(e) => setEmployeeSearch(e.target.value)}
                          onKeyDown={(e) => e.stopPropagation()}
                          placeholder="Type name or employee ID…"
                          className="h-8"
                        />
                      </div>
                      {filteredEmployees.length === 0 && (
                        <div className="px-2 py-2 text-sm text-muted-foreground">No employees found</div>
                      )}
                      {filteredEmployees.map((emp) => (
                        <SelectItem key={emp.id} value={String(emp.id)}>
                          {emp.name} — {emp.employeeId}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {employee && (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-3 sm:p-4 rounded-lg bg-muted/50 border">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Name</p>
                      <p className="text-sm font-semibold mt-0.5 break-words">{employee.name}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Employee ID</p>
                      <p className="text-sm font-semibold mt-0.5 break-words">{employee.employeeId}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Current Shift</p>
                      <div className="mt-1">
                        {activeSchedule ? (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${getShiftColorClass(activeSchedule.shift_name)}`}>
                            {getShiftIcon(activeSchedule.shift_name)}
                            {activeSchedule.shift_name}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">No active shift</span>
                        )}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Basic Salary</p>
                      <Badge variant="secondary" className="mt-1 text-xs">{employee.basicSalary || "-"}</Badge>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Assign / Edit Shift */}
          <Card className="shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <IconClockHour4 className="h-5 w-5 text-blue-600" strokeWidth={2.5} />
                {changeScheduleId ? "Change Current Shift" : editId ? "Edit Shift Schedule" : "Assign New Shift"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {overlapWarning && (
                <div className="mb-4 flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm">
                  <IconAlertTriangle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={2.5} />
                  <span>Warning: This schedule overlaps with an existing active shift. Please adjust the dates.</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1.5 block">Shift Type</Label>
                  <Select value={selectedShift} onValueChange={setSelectedShift}>
                    <SelectTrigger><SelectValue placeholder="Select shift…" /></SelectTrigger>
                    <SelectContent>
                      {shifts.length === 0 && <SelectItem value="no-shifts" disabled>No shifts available</SelectItem>}
                      {shifts.map((shift) => (
                        <SelectItem key={shift.id} value={String(shift.id)}>{shift.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-3 md:pt-5">
                  <Switch checked={isActive} onCheckedChange={setIsActive} />
                  <Label className="text-sm font-medium">{isActive ? "Active" : "Inactive"}</Label>
                </div>

                <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1.5 block">{changeScheduleId ? "Effective From" : "Start Date"}</Label>
                  <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                </div>

                {!changeScheduleId && <div>
                  <Label className="text-xs font-medium text-muted-foreground mb-1.5 block">End Date (Optional)</Label>
                  <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </div>}
              </div>

              <div className="flex flex-col sm:flex-row gap-3 mt-5">
                {(editId || changeScheduleId ? canEditSchedule : canCreateSchedule) && (
                  <Button onClick={handleSave} className="w-full sm:w-auto gap-2 bg-blue-600 hover:bg-blue-700 text-white">
                    <IconCheck className="h-4 w-4" strokeWidth={2.5} />
                    {changeScheduleId ? "Change Shift" : editId ? "Update Schedule" : "Save Schedule"}
                  </Button>
                )}
                <Button variant="outline" onClick={handleClear} className="w-full sm:w-auto gap-2">Clear</Button>
              </div>
            </CardContent>
          </Card>

          {/* Existing Schedules */}
          <Card className="shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <IconCalendar className="h-5 w-5 text-blue-600" strokeWidth={2.5} />
                Existing Shift Schedules
              </CardTitle>
            </CardHeader>
            <CardContent>
              {errorMessage && (
                <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  {errorMessage}
                </div>
              )}

              {!selectedEmployee ? (
                <div className="text-center py-10 text-muted-foreground text-sm">
                  Select an employee to view shift schedules
                </div>
              ) : isLoading ? (
                <div className="text-center py-10 text-muted-foreground text-sm">Loading…</div>
              ) : empSchedules.length === 0 ? (
                <div className="text-center py-10 text-muted-foreground text-sm">
                  No shift schedules found for this employee
                </div>
              ) : (
                <>
                  {/* Mobile: card list */}
                  <div className="space-y-3 md:hidden">
                    {empSchedules.map((schedule) => (
                      <div
                        key={schedule.id}
                        className={`rounded-lg border p-3 space-y-3 ${schedule.status === "Active" ? "bg-emerald-50/50" : "bg-white"}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getShiftColorClass(schedule.shift_name)}`}>
                            {getShiftIcon(schedule.shift_name)}
                            {schedule.shift_name}
                          </span>
                          <span className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${statusColors[schedule.status]}`}>
                            {schedule.status}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Start Date</p>
                            <p className="text-sm mt-0.5">{schedule.start}</p>
                          </div>
                          <div>
                            <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">End Date</p>
                            <p className="text-sm mt-0.5">{schedule.end || "—"}</p>
                          </div>
                        </div>
                        {renderScheduleActions(schedule)}
                      </div>
                    ))}
                  </div>

                  {/* Desktop / tablet: table */}
                  <div className="hidden md:block overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/40">
                          <TableHead className="text-xs font-semibold">#</TableHead>
                          <TableHead className="text-xs font-semibold">Shift Name</TableHead>
                          <TableHead className="text-xs font-semibold">Start Date</TableHead>
                          <TableHead className="text-xs font-semibold">End Date</TableHead>
                          <TableHead className="text-xs font-semibold">Status</TableHead>
                          <TableHead className="text-xs font-semibold text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {empSchedules.map((schedule, idx) => (
                          <TableRow
                            key={schedule.id}
                            className={schedule.status === "Active" ? "bg-emerald-50/50 group" : "group"}
                          >
                            <TableCell className="text-xs text-muted-foreground">{idx + 1}</TableCell>
                            <TableCell>
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getShiftColorClass(schedule.shift_name)}`}>
                                {getShiftIcon(schedule.shift_name)}
                                {schedule.shift_name}
                              </span>
                            </TableCell>
                            <TableCell className="text-sm">{schedule.start}</TableCell>
                            <TableCell className="text-sm">{schedule.end || "—"}</TableCell>
                            <TableCell>
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${statusColors[schedule.status]}`}>
                                {schedule.status}
                              </span>
                            </TableCell>
                            <TableCell className="text-right">
                              {renderScheduleActions(schedule)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right – sidebar */}
        <div className="space-y-4 sm:space-y-6 min-w-0">
          <Card className="shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">Company Schedule Overview</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="p-3 rounded-lg bg-blue-50 border border-blue-100">
                <p className="text-[11px] font-medium text-blue-600 uppercase tracking-wider">Total Active Employees</p>
                <p className="text-2xl font-bold text-blue-700 mt-1">{employees.length}</p>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-100">
                <p className="text-[11px] font-medium text-emerald-600 uppercase tracking-wider">Assigned to Shifts</p>
                <p className="text-2xl font-bold text-emerald-700 mt-1">{employees.length - unassignedCount}</p>
              </div>
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-100">
                <p className="text-[11px] font-medium text-amber-600 uppercase tracking-wider">Unassigned Employees</p>
                <p className="text-2xl font-bold text-amber-700 mt-1">{unassignedCount}</p>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">Shift Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-3 rounded-lg bg-blue-50 border border-blue-100">
                <p className="text-[11px] font-medium text-blue-600 uppercase tracking-wider">Total Scheduled Periods</p>
                <p className="text-2xl font-bold text-blue-700 mt-1">{empSchedules.length}</p>
              </div>

              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-100">
                <p className="text-[11px] font-medium text-emerald-600 uppercase tracking-wider">Current Active Shift</p>
                <p className="text-lg font-bold text-emerald-700 mt-1">
                  {activeSchedule ? (
                    <span className="flex items-center gap-2">
                      {getShiftIcon(activeSchedule.shift_name)}
                      {activeSchedule.shift_name}
                    </span>
                  ) : (
                    <span className="text-sm text-muted-foreground font-normal">No active shift</span>
                  )}
                </p>
              </div>

              <div className="p-3 rounded-lg bg-purple-50 border border-purple-100">
                <p className="text-[11px] font-medium text-purple-600 uppercase tracking-wider">Upcoming Changes</p>
                {upcomingSchedules.length > 0 ? (
                  <div className="mt-2 space-y-2">
                    {upcomingSchedules.map((s) => (
                      <div key={s.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-purple-700">
                        <IconArrowRight className="h-3.5 w-3.5 shrink-0" />
                        <span className="font-medium">{s.shift_name}</span>
                        <span className="text-xs text-purple-500">from {s.start}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground mt-1">No upcoming changes</p>
                )}
              </div>

              <div className="p-3 rounded-lg bg-amber-50 border border-amber-100">
                <p className="text-[11px] font-medium text-amber-600 uppercase tracking-wider">Saturday Working Time</p>
                <p className="text-sm font-semibold text-amber-700 mt-1">Half Day (8:00 AM – 12:00 PM)</p>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">Shift Types</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {shifts.length === 0 ? (
                <div className="text-sm text-muted-foreground">No shifts available</div>
              ) : (
                shifts.map((shift) => (
                  <div key={shift.id} className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/50 transition-colors">
                    <div className="w-8 h-8 shrink-0 rounded-md bg-background border border-border flex items-center justify-center">
                      {getShiftIcon(shift.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium break-words">{shift.name}</p>
                      <p className="text-xs text-muted-foreground">{formatTime(shift.start_time)} - {formatTime(shift.end_time)}</p>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

      </div>
    </div>
    </div>
  );
}
