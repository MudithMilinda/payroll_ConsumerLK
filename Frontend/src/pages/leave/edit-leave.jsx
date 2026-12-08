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
import { X, ArrowRightLeft } from "lucide-react";
import usePermissions from "hooks/usePermissions";

const EditLeave = ({ leave, onSuccess, onClose }) => {
  const { canEdit } = usePermissions();
  const [employees, setEmployees] = useState([]);
  const [leaveBalances, setLeaveBalances] = useState([]);
  const [dropdownsLoaded, setDropdownsLoaded] = useState(false);
  const [companySettings, setCompanySettings] = useState(null);
  const [isProbation, setIsProbation] = useState(false);
  const [enableTransfer, setEnableTransfer] = useState(Boolean(leave?.transfer_to_employee_id));

  const [formData, setFormData] = useState({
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

  const [errors, setErrors] = useState({});

  //date formate
  const formatDate = (date) => {
    if (!date) return "";
    const d = new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`;
  };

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

  //employee and leave type dropdown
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
      setDropdownsLoaded(true);
    } catch {
      toast.error("Failed to load dropdowns");
    }
  };

  //display data relevent id
  useEffect(() => {
    if (dropdownsLoaded && leave && leave.employee_id && companySettings) {
      setEnableTransfer(Boolean(leave.transfer_to_employee_id));
      setFormData({
        employee_id: leave.employee_id.toString(),
        leave_type_id: leave.leave_type_id?.toString(),
        day_type: leave.day_type || "full",
        start_date: formatDate(leave.start_date),
        end_date: formatDate(leave.end_date),
        total_days: leave.total_days?.toString() || "",
        reason: leave.reason || "",
        transfer_to_employee_id: leave.transfer_to_employee_id ? leave.transfer_to_employee_id.toString() : "",
        work_transfer_notes: leave.work_transfer_notes || "",
        status: leave.status || "pending",
      });

      const selectedEmp = employees.find((emp) => emp.id.toString() === leave.employee_id.toString());
      updateProbationState(selectedEmp, formatDate(leave.start_date));
      fetchLeaveBalances(leave.employee_id, formatDate(leave.start_date));
    }
  }, [dropdownsLoaded, leave, companySettings, employees]);

  //remain days get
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
          exclude_leave_id: leave?.id,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      setLeaveBalances(res.data);
      if (res.data.length && typeof res.data[0].is_probation === "boolean") setIsProbation(res.data[0].is_probation);
    } catch {
      toast.error("Failed to fetch leave balances");
    }
  };

 

  const handleSelectChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleEmployeeChange = async (value) => {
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

    setErrors((prev) => {
      const next = { ...prev };
      delete next.employee_id;
      delete next.leave_type_id;
      delete next.transfer_to_employee_id;
      return next;
    });
  };

  // A day counts as a "leave day" only if it's an actual working day for the
  // company: Saturday and Sunday count only when company settings mark them as workdays.
  const isCountableWorkDay = (date, saturdayIsWorkday, sundayIsWorkday) => {
    const day = date.getDay(); // 0 = Sunday, 6 = Saturday
    if (day === 0) return !!sundayIsWorkday;
    if (day === 6) return !!saturdayIsWorkday;
    return true; // Mon-Fri
  };

  const calculateTotalDays = (startText, endText, dayType) => {
    if (dayType !== "full" && dayType) {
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

  //total days display
  const handleChange = (e) => {
    const { name, value } = e.target;
    const updatedForm = { ...formData, [name]: value };

    if (
      (name === "start_date" || name === "end_date") &&
      updatedForm.start_date &&
      updatedForm.end_date
    ) {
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

  //form validation
  const validate = () => {
    const newErrors = {};
    if (!formData.employee_id) newErrors.employee_id = "Employee is required";
    if (!formData.leave_type_id)
      newErrors.leave_type_id = "Leave type is required";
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
      parseInt(formData.total_days, 10) > selectedLeave.remaining_days
    ) {
      newErrors.total_days = `Only ${selectedLeave.remaining_days} day(s) left for this leave type`;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  //update function
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canEdit('leave')) {
      toast.error("You do not have permission to edit leave");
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

      await axios.put(
        `/leave/${leave.id}`,
        payload,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      toast.success("Leave updated successfully");
      onSuccess && onSuccess();
      onClose && onClose();
    } catch (err) {
      if (err.response?.data?.error) {
        toast.error(err.response.data.error);
      } else {
        toast.error("Failed to update leave");
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl p-6 relative max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold mb-4 text-gray-900 border-b pb-3">
          Edit Leave Request
        </h2>
          <Button variant="ghost" size="sm" onClick={onClose}
          className="absolute top-4 right-4 text-gray-500 hover:text-gray-700 p-1 rounded-full hover:bg-gray-100 transition-colors">
            <X className="w-6 h-6 text-gray-500 hover:text-gray-800 transition-colors" />
          </Button>
        </div>

        <form
          className="grid grid-cols-1 md:grid-cols-2 gap-6 text-black"
          onSubmit={handleSubmit}
        >
          {/* Employee */}
          <div>
            <Label className="text-sm font-semibold p-2">
              <span className="text-red-500">*</span>Employee
            </Label>
            <Select
              value={formData.employee_id}
              onValueChange={handleEmployeeChange}
            >
              <SelectTrigger className="w-full border border-gray-300 rounded-md bg-gray-50">
                <SelectValue placeholder="Select employee" />
              </SelectTrigger>
              <SelectContent>
                {employees.map((emp) => (
                  <SelectItem key={emp.id} value={emp.id.toString()}>
                    {emp.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.employee_id && (
              <p className="text-sm text-red-600 mt-1">{errors.employee_id}</p>
            )}
          </div>
          {/* Leave */}
          <div>
            <Label className="text-sm font-semibold p-2">
              <span className="text-red-500">*</span>Leave Type
            </Label>

            <Select
              value={formData.leave_type_id?.toString() ?? ""}
              onValueChange={(val) => handleSelectChange("leave_type_id", val)}
            >
              <SelectTrigger className="w-full border border-gray-300 rounded-md">
                <SelectValue placeholder="Select leave type" />
              </SelectTrigger>
              <SelectContent>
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
              <p className="text-sm text-red-600 mt-1">
                {errors.leave_type_id}
              </p>
            )}
          </div>

          {/* Dates and Total Days */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label className="text-sm font-semibold p-1">
                <span className="text-red-500">*</span>Start Date
              </Label>
              <Input
                type="date"
                name="start_date"
                value={formData.start_date}
                onChange={handleChange}
              />
              {errors.start_date && (
                <p className="text-sm text-red-600 mt-1">{errors.start_date}</p>
              )}
            </div>

            <div>
              <Label className="text-sm font-semibold p-1">
                <span className="text-red-500">*</span>End Date
              </Label>
              <Input
                type="date"
                name="end_date"
                value={formData.end_date}
                onChange={handleChange}
              />
              {errors.end_date && (
                <p className="text-sm text-red-600 mt-1">{errors.end_date}</p>
              )}
            </div>

            <div>
              <Label className="text-sm font-semibold p-1">Total Days</Label>
              <Input
                type="number"
                name="total_days"
                value={formData.total_days}
                disabled
                className="bg-gray-100 text-gray-700 cursor-not-allowed font-semibold"
              />
              {errors.total_days && (
                <p className="text-sm text-red-600 mt-1">{errors.total_days}</p>
              )}
            </div>
          </div>

          {/* Reason */}
          <div>
            <Label className="text-sm font-semibold">
              <span className="text-red-500">*</span>Reason
            </Label>
            <textarea
              name="reason"
              value={formData.reason}
              onChange={handleChange}
              rows={2}
              className="w-full border border-gray-300 p-2 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
            {errors.reason && (
              <p className="text-xs text-red-600 mt-1">{errors.reason}</p>
            )}
          </div>

          {/* Work Transfer / Handover Section */}
          <div className="border border-blue-100 bg-blue-50/50 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-blue-600 text-white rounded-lg">
                  <ArrowRightLeft className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-gray-900">
                    Work Transfer / Handover
                  </h4>
                  <p className="text-xs text-gray-500">
                    Assign a substitute employee to cover responsibilities
                  </p>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableTransfer}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setEnableTransfer(checked);
                    if (!checked) {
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
                  className="sr-only peer"
                />
                <div className="w-10 h-5 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            {enableTransfer && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-blue-100">
                <div>
                  <Label className="text-xs font-semibold text-gray-700 block mb-1">
                    <span className="text-red-500 mr-1">*</span>Transfer Work To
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
                    placeholder="Search substitute employee..."
                    options={employees
                      .filter((emp) => emp.id.toString() !== formData.employee_id.toString())
                      .map((emp) => ({
                        value: emp.id.toString(),
                        label: `${emp.name} (${emp.employeeId})`,
                      }))}
                    className="w-full bg-white text-sm"
                  />
                  {errors.transfer_to_employee_id && (
                    <p className="text-xs text-red-600 mt-1">{errors.transfer_to_employee_id}</p>
                  )}
                </div>

                <div>
                  <Label className="text-xs font-semibold text-gray-700 block mb-1">
                    Handover Notes / Tasks
                  </Label>
                  <textarea
                    name="work_transfer_notes"
                    value={formData.work_transfer_notes}
                    onChange={handleChange}
                    rows={2}
                    className="w-full border border-gray-300 bg-white rounded-lg p-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    placeholder="Tasks to cover..."
                  />
                </div>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-3 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="px-5 py-2 rounded-lg"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-blue-600 text-white hover:bg-blue-700 px-6 py-2 rounded-lg font-semibold shadow-md"
            >
              Update Leave
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditLeave;
