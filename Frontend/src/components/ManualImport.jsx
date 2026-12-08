import { useState } from "react";
import { Save, User } from "lucide-react";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "components/ui/Card";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import { Label } from "components/ui/Label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "components/ui/Select";
import { Combobox } from "components/ui/combobox";
import { Textarea } from "components/ui/Textarea";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

export function ManualEntry({ employees, shifts, employeeSchedules = [], onSubmit, companySettings, holidays }) {
  const [formData, setFormData] = useState({
    date: "",
    employeeId: "",
    shift_id: "",
    checkIn: "",
    checkOut: "",
    status: "",
    notes: "",
  });

  const [metrics, setMetrics] = useState({
    totalHours: "0",
    lateMinutes: 0,
    earlyLeaveMinutes: 0,
    overtimeMinutes: 0,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const parseTimeToMinutes = (timeStr) => {
    if (!timeStr || timeStr === "00:00:00") return 0;
    const [h, m] = timeStr.split(":").map(Number);
    return h * 60 + m;
  };

  const formatTime = (timeStr) => {
    if (!timeStr || timeStr === "00:00:00") return "";
    return timeStr.substring(0, 5);
  };

  const minutesToTimeString = (minutes) => {
    if (minutes <= 0) return "0";
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return (hours + mins / 60).toFixed(1);
  };

  const calculateMetrics = (checkIn, checkOut, date) => {
    if (!checkIn || !checkOut || !date || !companySettings) {
      setMetrics({ totalHours: "0", lateMinutes: 0, earlyLeaveMinutes: 0, overtimeMinutes: 0 });
      return;
    }

    const checkInMins = parseTimeToMinutes(checkIn);
    const checkOutMins = parseTimeToMinutes(checkOut);

    const isHoliday = holidays.some(
      (holiday) => holiday.date === date && (holiday.is_poya || holiday.is_national)
    );

    const dayOfWeek = new Date(date).getDay();
    const isSunday = dayOfWeek === 0;
    const isSaturday = dayOfWeek === 6;

    let isWorkday = true;
    let startTime = companySettings.weekday_start;
    let endTime = companySettings.weekday_end;

    if (isHoliday || isSunday) {
      isWorkday = false;
    } else if (isSaturday) {
      if (!companySettings.saturday_start || companySettings.saturday_start === "00:00:00") {
        isWorkday = false;
      } else {
        startTime = companySettings.saturday_start;
        endTime = companySettings.saturday_end;
      }
    }

    let totalWorked = checkOutMins - checkInMins;
    let late = 0;
    let earlyLeave = 0;
    let overtime = 0;

    if (isWorkday && totalWorked > 0) {
      const startMins = parseTimeToMinutes(startTime);
      const endMins = parseTimeToMinutes(endTime);
      const standardMins = endMins - startMins;
      late = Math.max(0, checkInMins - startMins);
      earlyLeave = Math.max(0, endMins - checkOutMins);
      overtime = Math.max(0, totalWorked - standardMins);
    } else if (totalWorked > 0) {
      late = 0;
      earlyLeave = 0;
      overtime = totalWorked;
    }

    setMetrics({
      totalHours: minutesToTimeString(totalWorked),
      lateMinutes: late,
      earlyLeaveMinutes: earlyLeave,
      overtimeMinutes: overtime,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    if (!formData.date || !formData.employeeId || !formData.status || !formData.shift_id) {
      toast.error("Please fill in all required fields: date, employee, shift, and status");
      setIsSubmitting(false);
      return;
    }

    if (formData.status === "Present" && (!formData.checkIn || !formData.checkOut)) {
      toast.error("For Present status, please provide check-in and check-out times");
      setIsSubmitting(false);
      return;
    }

    const employee = employees.find(emp => emp.id === formData.employeeId);
    const entry = {
      ...formData,
      name: employee?.name || "",
      department: employee?.department || "",
      ...metrics,
    };

    try {
      await onSubmit(entry);
      setFormData({
        date: "",
        employeeId: "",
        shift_id: "",
        checkIn: "",
        checkOut: "",
        status: "",
        notes: "",
      });
      setMetrics({
        totalHours: "0",
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        overtimeMinutes: 0,
      });
      toast.success("Attendance record added successfully");
    } catch (error) {
      toast.error(error.message || "Failed to save attendance record");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInputChange = (field, value) => {
    const updated = { ...formData, [field]: value };
    setFormData(updated);

    if (field === "checkIn" || field === "checkOut" || field === "date") {
      calculateMetrics(
        field === "checkIn" ? value : updated.checkIn,
        field === "checkOut" ? value : updated.checkOut,
        field === "date" ? value : updated.date
      );
    }
  };

  const getAvailableShifts = () => {
    if (!formData.employeeId || !formData.date) return shifts;

    const selectedDate = new Date(formData.date);
    const assignedShifts = employeeSchedules.filter(s => {
      if (String(s.employee_id) !== String(formData.employeeId)) return false;
      const startDate = new Date(s.start_date);
      const endDate = s.end_date ? new Date(s.end_date) : null;

      const d = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
      const sD = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
      const eD = endDate ? new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate()) : null;

      return d >= sD && (!eD || d <= eD);
    });

    if (assignedShifts.length === 0) return shifts; // Fallback if no schedule found

    return shifts.filter(s => assignedShifts.some(as => as.shift_id === s.id));
  };

  return (
    <>
      <Card className="max-w-2xl mx-auto shadow-md border-0 bg-gradient-to-br from-card to-blue-50/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5 text-primary" />
            Manual Attendance Entry
          </CardTitle>
          <CardDescription>
            Add attendance records manually for employees
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="date">Date</Label>
                <Input
                  id="date"
                  type="date"
                  value={formData.date}
                  onChange={(e) => handleInputChange("date", e.target.value)}
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="employee-select">Employee *</Label>
                <Combobox
                  value={formData.employeeId ? String(formData.employeeId) : ""}
                  onChange={(value) => handleInputChange("employeeId", value)}
                  disabled={isSubmitting}
                  placeholder="Select employee"
                  options={employees.filter(emp => {
                    if (emp.status === "active") return true;
                    if (!emp.deactivation_date || !formData.date) return false;
                    const deactivationDate = new Date(emp.deactivation_date);
                    const selectedDate = new Date(formData.date);

                    const dDate = new Date(deactivationDate.getFullYear(), deactivationDate.getMonth(), deactivationDate.getDate());
                    const sDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());

                    return dDate >= sDate;
                  }).map((emp) => ({
                    value: String(emp.id),
                    label: `${emp.name} (${emp.employeeId || "—"})`
                  }))}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="shift-select">Shift *</Label>
                <Select
                  value={formData.shift_id ? String(formData.shift_id) : ""}
                  onValueChange={(value) => handleInputChange("shift_id", value)}
                  disabled={isSubmitting}
                >
                  <SelectTrigger id="shift-select">
                    <SelectValue placeholder="Select shift" />
                  </SelectTrigger>
                  <SelectContent>
                    {getAvailableShifts().map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>
                        {s.name} ({formatTime(s.start_time)} - {formatTime(s.end_time)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="status-select">Status *</Label>
                <Select
                  value={formData.status}
                  onValueChange={(value) => handleInputChange("status", value)}
                  disabled={isSubmitting}
                >
                  <SelectTrigger id="status-select">
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Present">Present</SelectItem>
                    <SelectItem value="Absent">Absent</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="checkin">Check In Time</Label>
                <Input
                  id="checkin"
                  type="time"
                  value={formData.checkIn}
                  onChange={(e) => handleInputChange("checkIn", e.target.value)}
                  disabled={formData.status === "Absent" || isSubmitting}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="checkout">Check Out Time</Label>
                <Input
                  id="checkout"
                  type="time"
                  value={formData.checkOut}
                  onChange={(e) => handleInputChange("checkOut", e.target.value)}
                  disabled={formData.status === "Absent" || isSubmitting}
                />
              </div>
            </div>



            <div className="space-y-2">
              <Label htmlFor="notes">Notes (Optional)</Label>
              <Textarea
                id="notes"
                placeholder="Add any additional notes..."
                value={formData.notes}
                onChange={(e) => handleInputChange("notes", e.target.value)}
                rows={3}
                disabled={isSubmitting}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" variant="gradient" className="min-w-32" disabled={isSubmitting}>
                <Save className="h-4 w-4 mr-2" />
                {isSubmitting ? "Saving..." : "Save Record"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <ToastContainer position="top-right" autoClose={3000} />
    </>
  );
}
