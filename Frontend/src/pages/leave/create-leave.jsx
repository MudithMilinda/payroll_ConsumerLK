import React, { useState, useEffect } from "react";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import axios from "api/axios";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/Select";
import { Combobox } from "components/ui/combobox";
import { Label } from "components/ui/Label";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import {
  ArrowRightLeft,
  UserCheck,
  CheckCircle2,
  Sparkles,
  FileText,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";
import usePermissions from "hooks/usePermissions";

const DAY_TYPES = [
  { value: "full", label: "Full Day" },
  { value: "half_morning", label: "Half Day - Morning" },
  { value: "half_afternoon", label: "Half Day - Afternoon" },
];

const QUICK_HANDOVER_TAGS = [
  "Daily Shift Operations",
  "Urgent Client Communications",
  "Project Tasks & Deadlines",
  "Team Coordination",
  "Invoice & Payments Review",
];


const CreateLeave = ({ onSuccess }) => {
  const { canCreate } = usePermissions();
  const [employees, setEmployees] = useState([]);
  const [leaveBalances, setLeaveBalances] = useState([]); // Remaining leave info
  const [employeeId, setEmployeeId] = useState("");
  const [companySettings, setCompanySettings] = useState(null);
  const [isProbation, setIsProbation] = useState(false);
  const [enableTransfer, setEnableTransfer] = useState(false);

  //form data
  const [formData, setFormData] = useState({
    employee_id: "",
    leave_type_id: "",
    day_type: "full", // default Full Day
    start_date: "",
    end_date: "",
    total_days: "",
    reason: "",
    transfer_to_employee_id: "",
    work_transfer_notes: "",
    status: "pending", // default to pending
  });

  const [errors, setErrors] = useState({});

  useEffect(() => {
    fetchDropdowns();
  }, []);

  const resolveReferenceDate = (dateText) => {
    if (!dateText) return new Date();
    const date = new Date(dateText);
    return Number.isNaN(date.getTime()) ? new Date() : date;
  };

  const updateProbationState = (emp, referenceDateText) => {
    if (!emp?.joinDate || !companySettings) {
      setIsProbation(false);
      return;
    }

    const joinDate = new Date(emp.joinDate);
    const probationMonths = companySettings.probation_months || 6;
    const probationEndDate = new Date(joinDate);
    probationEndDate.setMonth(joinDate.getMonth() + probationMonths);

    const referenceDate = resolveReferenceDate(referenceDateText);
    setIsProbation(referenceDate < probationEndDate);
  };

  const fetchLeaveBalances = async (empId, referenceDateText) => {
    if (!empId) return;
    try {
      const token = localStorage.getItem("authToken");
      const refDate = resolveReferenceDate(referenceDateText);
      const res = await axios.post(
        "/leave/jsoncount",
        {
          employee_id: empId,
          year: refDate.getFullYear(),
          month: refDate.getMonth() + 1,
          reference_date: referenceDateText || `${refDate.getFullYear()}-${String(refDate.getMonth() + 1).padStart(2, "0")}-${String(refDate.getDate()).padStart(2, "0")}`,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      setLeaveBalances(res.data);
      if (res.data.length && typeof res.data[0].is_probation === "boolean") setIsProbation(res.data[0].is_probation);
    } catch (err) {
      toast.error("Failed to fetch leave balances");
    }
  };

  const fetchDropdowns = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const empRes = await axios.get("/employee?status=active", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setEmployees(empRes.data);

      const compRes = await axios.get("/company", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setCompanySettings(compRes.data.data);
    } catch (err) {
      toast.error("Failed to load dropdowns");
    }
  };

  const handleEmployeeChange = async (value) => {
    setEmployeeId(value);
    setFormData((prev) => {
      const updated = { ...prev, employee_id: value, leave_type_id: "" };
      if (updated.transfer_to_employee_id === value) {
        updated.transfer_to_employee_id = "";
      }
      return updated;
    });

    const selectedEmp = employees.find((emp) => emp.id.toString() === value);
    updateProbationState(selectedEmp, formData.start_date);
    await fetchLeaveBalances(value, formData.start_date);
  };

  const handleSelectChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  // A day counts as a "leave day" only if it's an actual working day for the
  // company: Saturday and Sunday count only when company settings mark them as workdays.
  const isCountableWorkDay = (date, saturdayIsWorkday, sundayIsWorkday) => {
    const day = date.getDay(); // 0 = Sunday, 6 = Saturday
    if (day === 0) return !!sundayIsWorkday;
    if (day === 6) return !!saturdayIsWorkday;
    return true; // Mon-Fri
  };

  // Calculates total_days based on start/end date + current day_type,
  // excluding weekends unless company settings mark them as workdays.
  const calculateTotalDays = (startText, endText, dayType) => {
    if (dayType !== "full") {
      // Half day always counts as 0.5, regardless of dates
      return startText ? "0.5" : "";
    }
    if (!startText || !endText) return "";

    const start = new Date(startText);
    const end = new Date(endText);
    if (end < start) return "0";

    const saturdayIsWorkday = companySettings?.is_saturday_workday;
    const sundayIsWorkday = companySettings?.is_sunday_workday;
    let count = 0;
    const cursor = new Date(start);
    while (cursor <= end) {
      if (isCountableWorkDay(cursor, saturdayIsWorkday, sundayIsWorkday)) {
        count += 1;
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    return count.toString();
  };

  // Called when user switches Full Day / Half Day Morning / Half Day Afternoon
  const handleDayTypeChange = (value) => {
    setFormData((prev) => {
      const updated = { ...prev, day_type: value };

      if (value !== "full") {
        // Half day always applies to a single day -> lock end_date to start_date
        updated.end_date = prev.start_date || "";
        updated.total_days = calculateTotalDays(prev.start_date, prev.start_date, value);
      } else {
        updated.total_days = calculateTotalDays(prev.start_date, prev.end_date, "full");
      }
      return updated;
    });
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    const updatedForm = { ...formData, [name]: value };

    if (name === "start_date") {
      if (updatedForm.day_type !== "full") {
        // Half day: end date always mirrors start date
        updatedForm.end_date = value;
      }
      updatedForm.total_days = calculateTotalDays(
        updatedForm.start_date,
        updatedForm.end_date,
        updatedForm.day_type
      );
    }

    if (name === "end_date") {
      updatedForm.total_days = calculateTotalDays(
        updatedForm.start_date,
        updatedForm.end_date,
        updatedForm.day_type
      );
    }

    setFormData(updatedForm);

    if (name === "start_date") {
      const selectedEmp = employees.find(
        (emp) => emp.id.toString() === (updatedForm.employee_id || "")
      );
      updateProbationState(selectedEmp, updatedForm.start_date);
      fetchLeaveBalances(updatedForm.employee_id, updatedForm.start_date);
    }
  };

  const handleAppendTag = (tag) => {
    setFormData((prev) => {
      const current = prev.work_transfer_notes ? prev.work_transfer_notes.trim() : "";
      const updated = current ? `${current}\n• ${tag}` : `• ${tag}`;
      return { ...prev, work_transfer_notes: updated };
    });
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.employee_id) newErrors.employee_id = "Employee is required";
    if (!formData.leave_type_id)
      newErrors.leave_type_id = "Leave type is required";
    if (!formData.day_type) newErrors.day_type = "Day type is required";
    if (!formData.start_date) newErrors.start_date = "Start date is required";
    if (!formData.end_date) newErrors.end_date = "End date is required";

    if (enableTransfer) {
      if (!formData.transfer_to_employee_id) {
        newErrors.transfer_to_employee_id = "Please select an employee to transfer work to";
      } else if (formData.transfer_to_employee_id === formData.employee_id) {
        newErrors.transfer_to_employee_id = "Cannot transfer work to the same employee";
      }
    }

    const selectedLeave = leaveBalances.find(
      (lt) => lt.id.toString() === formData.leave_type_id
    );

    if (
      selectedLeave &&
      parseFloat(formData.total_days) > selectedLeave.remaining_days
    ) {
      newErrors.total_days = `Only ${selectedLeave.remaining_days} day(s) left for this leave type`;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canCreate('leave')) {
      toast.error("You do not have permission to create leave");
      return;
    }
    if (!validate()) return;

    try {
      const token = localStorage.getItem("authToken");
      const payload = {
        ...formData,
        transfer_to_employee_id: enableTransfer ? formData.transfer_to_employee_id : null,
        work_transfer_notes: enableTransfer ? formData.work_transfer_notes : null,
      };

      await axios.post("/leave/create", payload, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      toast.success("Leave created successfully");
      // Reset form
      setFormData({
        employee_id: "",
        leave_type_id: "",
        day_type: "full",
        start_date: "",
        end_date: "",
        total_days: "",
        reason: "",
        transfer_to_employee_id: "",
        work_transfer_notes: "",
        status: "pending",
      });
      setEnableTransfer(false);
      setLeaveBalances([]);
      if (onSuccess) onSuccess();
    } catch (err) {
      if (err.response?.data?.error) {
        toast.error(err.response.data.error);
      } else {
        toast.error("Failed to create leave");
      }
    }
  };

  const selectedSubstitute = employees.find(
    (e) => e.id.toString() === formData.transfer_to_employee_id?.toString()
  );

  const selectedApplicant = employees.find(
    (e) => e.id.toString() === formData.employee_id?.toString()
  );

  return (
    <div
       className="p-8 w-full mx-auto rounded-3xl shadow-xl space-y-8 border border-slate-200/80 
                bg-white">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-gray-100 gap-2">
        <div>
          <h3 className="text-2xl font-black text-gray-900 tracking-tight flex items-center gap-2">
            Create Leave Request
            <span className="text-sm font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              New Application
            </span>
          </h3>
          <p className="text-xs text-gray-500 mt-1">
            Submit a leave application with optional work handover to ensure seamless team operations.
          </p>
        </div>
      </div>
      <form className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6 text-gray-800">
        {/* Employee */}
        <div>
          <Label className="block text-sm font-semibold text-gray-700 mb-2">
            <span className="text-red-500 mr-1">*</span>Employee (Applying for Leave)
          </Label>
          <Combobox
            value={employeeId}
            onChange={handleEmployeeChange}
            placeholder="Search employee name or ID..."
            options={employees
              .filter((emp) => emp.status === "active")
              .map((emp) => ({
                value: emp.id.toString(),
                label: `${emp.name} (${emp.employeeId || "—"})`
              }))}
              className="w-full shadow-sm"
          />
          {errors.employee_id && (
            <p className="text-xs text-red-600 mt-1.5 font-medium">{errors.employee_id}</p>
          )}
        </div>

        {/* Leave Type */}
        <div>
          <Label className="block text-sm font-semibold text-gray-700 mb-2">
            <span className="text-red-500 mr-1">*</span>Leave Type
          </Label>
          <Select
            value={formData.leave_type_id}
            onValueChange={(val) => handleSelectChange("leave_type_id", val)}
          >
            <SelectTrigger className="w-full border-gray-300 bg-white rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200 shadow-sm">
              <SelectValue placeholder="Select leave type" />
            </SelectTrigger>
            <SelectContent className="bg-white shadow-xl rounded-xl border border-gray-200">
              {leaveBalances
                .filter((lt) => {
                  const name = lt.name.toLowerCase().replace(/[^a-z]/g, "");
                  if (name === "probationpaidleave") return Number(lt.days) > 0;
                  if (!isProbation) return true;
                  return name.includes("nopay");
                })
                .map((lt) => (
                  <SelectItem
                    key={lt.id}
                    value={lt.id.toString()}
                    disabled={lt.remaining_days <= 0}
                  >
                    {lt.name} ({lt.remaining_days}/{lt.days})
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          {errors.leave_type_id && (
            <p className="text-xs text-red-600 mt-1.5 font-medium">{errors.leave_type_id}</p>
          )}
        </div>

        {/* Day Type */}
        <div className="md:col-span-2 bg-slate-50/70 p-4 rounded-2xl border border-slate-200/70">
          <Label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-2.5">
            <span className="text-red-500 mr-1">*</span>Day Type Option
          </Label>
          <div className="flex flex-wrap gap-4">
            {DAY_TYPES.map((dt) => {
              const checked = formData.day_type === dt.value;
              return (
                <label
                  key={dt.value}
                  className={`flex items-center gap-2.5 px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer border transition-all duration-200 ${
                    checked
                      ? "bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20"
                      : "bg-white text-gray-700 border-gray-200 hover:border-blue-300 hover:bg-blue-50/50"
                  }`}
                >
                  <input
                    type="radio"
                    name="day_type"
                    value={dt.value}
                    checked={checked}
                    onChange={() => handleDayTypeChange(dt.value)}
                    className="hidden"
                  />
                  <span>{dt.label}</span>
                </label>
              );
            })}
          </div>
          {errors.day_type && (
            <p className="text-xs text-red-600 mt-1.5 font-medium">{errors.day_type}</p>
          )}
        </div>

        {/* Date Fields - Start, End, Total Days */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-4 md:col-span-2">
          {/* Start Date */}
          <div>
            <Label className="block text-sm font-semibold text-gray-700 mb-2">
              <span className="text-red-500 mr-1">*</span>Start Date
            </Label>
            <Input
              type="date"
              name="start_date"
              value={formData.start_date}
              onChange={handleChange}
              className="w-full border-gray-300 bg-white rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200 shadow-sm"
            />
            {errors.start_date && (
              <p className="text-xs text-red-600 mt-1.5 font-medium">{errors.start_date}</p>
            )}
          </div>

          {/* End Date */}
          <div>
            <Label className="block text-sm font-semibold text-gray-700 mb-2">
              <span className="text-red-500 mr-1">*</span>End Date
            </Label>
            <Input
              type="date"
              name="end_date"
              value={formData.end_date}
              onChange={handleChange}
              disabled={formData.day_type !== "full"}
              className="w-full border-gray-300 bg-white rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200 disabled:bg-gray-100 disabled:cursor-not-allowed shadow-sm"
            />
            {errors.end_date && (
              <p className="text-xs text-red-600 mt-1.5 font-medium">{errors.end_date}</p>
            )}
          </div>

          {/* Total Days */}
          <div>
            <Label className="block text-sm font-semibold text-gray-700 mb-2">
              Total Days
            </Label>
            <Input
              type="number"
              step="0.5"
              name="total_days"
              value={formData.total_days}
              onChange={handleChange}
              disabled
              className="w-full bg-slate-100 text-gray-900 border-gray-300 rounded-lg px-4 py-2 text-sm cursor-not-allowed font-black"
            />
          </div>
        </div>

        {/* Reason */}
        <div className="md:col-span-2">
          <Label className="block text-sm font-semibold text-gray-700 mb-2">
            <span className="text-red-500 mr-1">*</span>Reason for Leave
          </Label>
          <textarea
            name="reason"
            value={formData.reason}
            onChange={handleChange}
            rows={2}
            className={`w-full border rounded-xl p-3 text-sm transition-all duration-200 shadow-sm
              ${errors.reason
                ? "border-red-500 focus:border-red-600 focus:ring-red-500"
                : "border-gray-300 focus:border-blue-500 focus:ring-blue-500"
              }
            `}
            placeholder="Please provide the purpose or reason for this leave request..."
          />

          {errors.reason && (
            <p className="text-xs text-red-600 mt-1.5 font-medium">{errors.reason}</p>
          )}
        </div>

        {/* ============================================================== */}
        {/* 🔥 REDESIGNED WORK TRANSFER / HANDOVER SECTION                */}
        {/* ============================================================== */}
        <div className="md:col-span-2 rounded-2xl border-2 border-indigo-100/90 bg-gradient-to-br from-indigo-50/40 via-blue-50/30 to-purple-50/30 p-6 space-y-5 shadow-sm transition-all duration-300">
          {/* Header & Toggle Card */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/25 flex-shrink-0">
                <ArrowRightLeft className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-base font-bold text-gray-900">
                    Work Transfer & Task Handover
                  </h4>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-700 border border-indigo-200">
                    Optional
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  Designate a covering colleague to attend to your responsibilities while away.
                </p>
              </div>
            </div>

            {/* Premium Toggle Switch */}
            <div
              onClick={() => {
                const next = !enableTransfer;
                setEnableTransfer(next);
                if (!next) {
                  setFormData((prev) => ({
                    ...prev,
                    transfer_to_employee_id: "",
                    work_transfer_notes: "",
                  }));
                  setErrors((prev) => {
                    const copy = { ...prev };
                    delete copy.transfer_to_employee_id;
                    return copy;
                  });
                }
              }}
              className={`flex items-center gap-3 px-4 py-2 rounded-xl cursor-pointer border select-none transition-all duration-300 ${
                enableTransfer
                  ? "bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-500/25"
                  : "bg-white text-gray-600 border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/40"
              }`}
            >
              <div
                className={`w-9 h-5 rounded-full relative transition-colors duration-200 ${
                  enableTransfer ? "bg-white/30" : "bg-gray-200"
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-full bg-white absolute top-0.5 transition-transform duration-200 shadow-sm ${
                    enableTransfer ? "translate-x-4 bg-white" : "translate-x-0.5 bg-gray-400"
                  }`}
                />
              </div>
              <span className="text-xs font-bold tracking-wide">
                {enableTransfer ? "Transfer Enabled" : "Enable Work Handover"}
              </span>
            </div>
          </div>

          {/* Interactive Handover Form when Enabled */}
          {enableTransfer && (
            <div className="pt-4 border-t border-indigo-100/80 space-y-5 animate-fadeIn">
              {/* Visual Flow indicator if applicant is selected */}
              {selectedApplicant && (
                <div className="flex items-center gap-2 p-3 bg-white/90 rounded-xl border border-indigo-100 text-xs text-gray-600 shadow-sm">
                  <div className="flex items-center gap-1.5 font-semibold text-gray-900">
                    <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                    {selectedApplicant.name} ({selectedApplicant.employeeId})
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-indigo-500" />
                  <span className="text-indigo-600 font-bold">Transfers work to:</span>
                  <span className="text-gray-900 font-semibold">
                    {selectedSubstitute
                      ? `${selectedSubstitute.name} (${selectedSubstitute.employeeId})`
                      : "Awaiting selection..."}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* 1. Substitute Employee Selector */}
                <div className="space-y-2">
                  <Label className="block text-sm font-semibold text-gray-800">
                    <span className="text-red-500 mr-1">*</span>Select Substitute Colleague
                  </Label>
                  <Combobox
                    value={formData.transfer_to_employee_id}
                    onChange={(val) => {
                      setFormData((prev) => ({ ...prev, transfer_to_employee_id: val }));
                      if (errors.transfer_to_employee_id) {
                        setErrors((prev) => {
                          const copy = { ...prev };
                          delete copy.transfer_to_employee_id;
                          return copy;
                        });
                      }
                    }}
                    placeholder="Search substitute colleague by name or ID..."
                    options={employees
                      .filter(
                        (emp) =>
                          !formData.employee_id ||
                          emp.id.toString() !== formData.employee_id.toString()
                      )
                      .map((emp) => ({
                        value: emp.id.toString(),
                        label: `${emp.name} (${emp.employeeId})`,
                      }))}
                    className="w-full bg-white shadow-sm"
                  />
                  {errors.transfer_to_employee_id && (
                    <p className="text-xs text-red-600 font-semibold">
                      {errors.transfer_to_employee_id}
                    </p>
                  )}

                  {/* Selected Colleague Card Preview */}
                  {selectedSubstitute ? (
                    <div className="p-3 bg-white rounded-xl border border-emerald-200 shadow-sm flex items-center justify-between animate-fadeIn">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center">
                          {selectedSubstitute.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-gray-900 leading-tight">
                            {selectedSubstitute.name}
                          </p>
                          <p className="text-[11px] text-gray-500 font-mono">
                            ID: {selectedSubstitute.employeeId}
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                        <CheckCircle2 className="h-3 w-3" /> Designated
                      </span>
                    </div>
                  ) : (
                    <p className="text-[11px] text-gray-500 italic">
                      Choose any active colleague (except yourself) to cover during your absence.
                    </p>
                  )}
                </div>

                {/* 2. Handover Tasks & Notes */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="block text-sm font-semibold text-gray-800">
                      Handover Instructions & Tasks
                    </Label>
                    <span className="text-[11px] text-gray-400 font-normal">Optional</span>
                  </div>
                  <textarea
                    name="work_transfer_notes"
                    value={formData.work_transfer_notes}
                    onChange={handleChange}
                    rows={3}
                    className="w-full border border-gray-300 bg-white rounded-xl p-3 text-xs leading-relaxed focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200 shadow-sm"
                    placeholder="Outline specific responsibilities, emergency phone, urgent items to check..."
                  />

                  {/* Quick Task Tag Suggestions */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase text-gray-400 tracking-wider flex items-center gap-1">
                      <Sparkles className="h-2.5 w-2.5 text-amber-500" /> Quick Add Tasks:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_HANDOVER_TAGS.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => handleAppendTag(tag)}
                          className="px-2 py-0.5 rounded-lg text-[10px] font-medium bg-white text-gray-700 border border-gray-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 transition-all"
                        >
                          + {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Submit Button */}
        <div className="md:col-span-2 flex justify-end pt-3">
          <Button
            onClick={handleSubmit}
            className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold py-3.5 px-9 rounded-xl hover:from-blue-700 hover:to-indigo-700 transition-all duration-200 shadow-lg shadow-blue-500/25 active:scale-95"
          >
            Submit Leave Request
          </Button>
        </div>
      </form>
    </div>
  );
};

export default CreateLeave;
