import React, { useEffect, useState } from "react";
import axios from "api/axios";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import CustomButton from "components/ui/CustomButton";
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
import { CardTitle } from "components/ui/Card";
import { Clock, Search, Pencil, Trash2 } from "lucide-react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import usePermissions from "hooks/usePermissions";
import SetupPageHeader from "pages/PayrollSetup/SetupPageHeader";
import ShiftManagementTabs from "components/ShiftManagementTabs";

const emptyForm = {
  name: "",
  shift_code: "",
  start_time: "",
  end_time: "",
  saturday_start_time: "",
  saturday_end_time: "",
  is_saturday_workday: false,
  sunday_start_time: "",
  sunday_end_time: "",
  is_sunday_workday: false,
  assign_to_all_employees: false,
};

const RowActions = ({ onEdit, onDelete, canEdit, canDelete }) => (
  <div className="flex items-center gap-2">
    {canEdit && (
      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onEdit} title="Edit Shift">
        <Pencil className="h-4 w-4" />
      </Button>
    )}
    {canDelete && (
      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8 text-red-600 hover:text-red-700"
        onClick={onDelete}
        title="Delete Shift"
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    )}
  </div>
);

const Shift = () => {
  const [shifts, setShifts] = useState([]);
  const [shiftFormData, setShiftFormData] = useState(emptyForm);
  const [editingShiftId, setEditingShiftId] = useState(null);

  // Search & Pagination (matching Designation List)
  const [searchQuery, setSearchQuery] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("25");
  const [currentPage, setCurrentPage] = useState(1);

  const { canView, canCreate, canEdit, canDelete, loading } = usePermissions();

  useEffect(() => {
    fetchShifts();
  }, []);

  const fetchShifts = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/shifts", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setShifts(res.data || []);
    } catch (err) {
      console.log("Error fetching shifts:", err.message);
    }
  };

  const handleShiftChange = (e) => {
    const { name, value, type, checked } = e.target;
    setShiftFormData((prev) => {
      if (type !== "checkbox") return { ...prev, [name]: value };

      const updated = { ...prev, [name]: checked };
      if (!checked && name === "is_saturday_workday") {
        updated.saturday_start_time = "";
        updated.saturday_end_time = "";
      }
      if (!checked && name === "is_sunday_workday") {
        updated.sunday_start_time = "";
        updated.sunday_end_time = "";
      }
      return updated;
    });
  };

  const handleShiftSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    try {
      const token = localStorage.getItem("authToken");

      if (
        !shiftFormData.name ||
        !shiftFormData.shift_code ||
        !shiftFormData.start_time ||
        !shiftFormData.end_time
      ) {
        toast.error("Please fill Shift Code, Name, Start Time and End Time");
        return;
      }

      if (
        (shiftFormData.is_saturday_workday && (!shiftFormData.saturday_start_time || !shiftFormData.saturday_end_time)) ||
        (shiftFormData.is_sunday_workday && (!shiftFormData.sunday_start_time || !shiftFormData.sunday_end_time))
      ) {
        toast.error("Please enter both start and end times for each selected weekend workday");
        return;
      }

      const payload = {
        ...shiftFormData,
        saturday_start_time: shiftFormData.is_saturday_workday ? shiftFormData.saturday_start_time : "",
        saturday_end_time: shiftFormData.is_saturday_workday ? shiftFormData.saturday_end_time : "",
        sunday_start_time: shiftFormData.is_sunday_workday ? shiftFormData.sunday_start_time : "",
        sunday_end_time: shiftFormData.is_sunday_workday ? shiftFormData.sunday_end_time : "",
      };

      if (editingShiftId) {
        await axios.put(`/shifts/${editingShiftId}`, payload, {
          headers: { Authorization: `Bearer ${token}` },
        });
        toast.success("Shift updated successfully!");
      } else {
        const response = await axios.post("/shifts", payload, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const assignedEmployees = Number(response.data?.assignedEmployees || 0);
        toast.success(
          assignedEmployees > 0
            ? `Shift created and assigned to ${assignedEmployees} employees!`
            : "Shift created successfully!"
        );
      }

      resetForm();
      fetchShifts();
    } catch (err) {
      toast.error(err.response?.data?.error || "Error saving shift");
    }
  };

  const handleEditShift = (shift) => {
    setEditingShiftId(shift.id);
    setShiftFormData({
      name: shift.name,
      shift_code: shift.shift_code || "",
      start_time: shift.start_time,
      end_time: shift.end_time,
      saturday_start_time: shift.saturday_start_time || "",
      saturday_end_time: shift.saturday_end_time || "",
      is_saturday_workday: Boolean(shift.saturday_start_time && shift.saturday_end_time),
      sunday_start_time: shift.sunday_start_time || "",
      sunday_end_time: shift.sunday_end_time || "",
      is_sunday_workday: Boolean(shift.sunday_start_time && shift.sunday_end_time),
      assign_to_all_employees: false,
    });
  };

  const handleDeleteShift = async (id) => {
    if (!window.confirm("Are you sure you want to delete this shift?")) return;

    try {
      const token = localStorage.getItem("authToken");
      await axios.delete(`/shifts/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Shift deleted!");
      if (editingShiftId === id) resetForm();
      fetchShifts();
    } catch (err) {
      toast.error("Error deleting shift");
    }
  };

  const resetForm = () => {
    setShiftFormData(emptyForm);
    setEditingShiftId(null);
  };

  const handleEntriesPerPageChange = (value) => {
    setEntriesPerPage(value);
    setCurrentPage(1);
  };

  const formatShortTime = (t) => (t ? String(t).slice(0, 5) : "");

  const filteredShifts = shifts.filter((shift) => {
    const term = searchQuery.toLowerCase();
    return (
      shift.name.toLowerCase().includes(term) ||
      String(shift.shift_code || "").toLowerCase().includes(term)
    );
  });

  const entriesNum = parseInt(entriesPerPage, 10) || 25;
  const totalPages = Math.ceil(filteredShifts.length / entriesNum);
  const startIndex = (currentPage - 1) * entriesNum;
  const endIndex = startIndex + entriesNum;
  const currentShifts = filteredShifts.slice(startIndex, endIndex);

  if (loading) return <div className="p-6 text-center">Loading...</div>;
  if (!canView("shift"))
    return <div className="p-6 text-center text-gray-500">You do not have permission to view shifts.</div>;

  const showActions = canEdit("shift") || canDelete("shift");
  const showForm = (canCreate("shift") && !editingShiftId) || (canEdit("shift") && editingShiftId);

  return (
    <div className="p-0 m-0 space-y-4">
      <ToastContainer position="top-right" autoClose={3000} />
      <SetupPageHeader
        title="Shift Management"
        description="Configure working shifts, start/end hours, check-in buffer windows, and weekend schedules."
      />

      <ShiftManagementTabs />

      <div className="overflow-hidden grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Left: Shift List Table (matching Designation List) */}
        <div className={`${showForm ? "md:col-span-7" : "md:col-span-12"} bg-white p-6 rounded-xl shadow`}>
          <CardTitle>Shift List</CardTitle>

          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center my-4">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Show:</span>
              <Select value={entriesPerPage} onValueChange={handleEntriesPerPageChange}>
                <SelectTrigger className="w-20">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="5">5</SelectItem>
                  <SelectItem value="25">25</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                </SelectContent>
              </Select>
              <span className="text-sm text-muted-foreground">entries</span>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                placeholder="Search shifts..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-10"
              />
            </div>
          </div>

          <div className="max-h-[420px] overflow-y-auto overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Shift Info</TableHead>
                  <TableHead>Regular Hours</TableHead>
                  <TableHead>Weekend Hours</TableHead>
                  {showActions && <TableHead>Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {currentShifts.length > 0 ? (
                  currentShifts.map((shift) => (
                    <TableRow key={shift.id}>
                      <TableCell>
                        <div className="font-medium text-gray-900">{shift.name}</div>
                        <span className="mt-1 inline-block rounded bg-indigo-50 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-700">
                          {shift.shift_code || "No code"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 border border-blue-100 whitespace-nowrap">
                          <Clock className="h-3.5 w-3.5 text-blue-500" />
                          {formatShortTime(shift.start_time)} - {formatShortTime(shift.end_time)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          {shift.saturday_start_time && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 border border-amber-100 w-fit whitespace-nowrap">
                              Sat: {formatShortTime(shift.saturday_start_time)} - {formatShortTime(shift.saturday_end_time)}
                            </span>
                          )}
                          {shift.sunday_start_time && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-orange-700 border border-orange-100 w-fit whitespace-nowrap">
                              Sun: {formatShortTime(shift.sunday_start_time)} - {formatShortTime(shift.sunday_end_time)}
                            </span>
                          )}
                          {!shift.saturday_start_time && !shift.sunday_start_time && (
                            <span className="text-xs text-muted-foreground italic">Off day (OT)</span>
                          )}
                        </div>
                      </TableCell>
                      {showActions && (
                        <TableCell>
                          <RowActions
                            onEdit={() => handleEditShift(shift)}
                            onDelete={() => handleDeleteShift(shift.id)}
                            canEdit={canEdit("shift")}
                            canDelete={canDelete("shift")}
                          />
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={showActions ? 4 : 3}
                      className="text-center py-8 text-muted-foreground"
                    >
                      {searchQuery
                        ? "No shifts found matching your search."
                        : "No shifts created yet."}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {filteredShifts.length > 0 && (
            <div className="flex items-center justify-between text-sm text-muted-foreground mt-4">
              <div>
                Showing {startIndex + 1} to {Math.min(endIndex, filteredShifts.length)} of{" "}
                {filteredShifts.length} entries
              </div>
              {totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                    disabled={currentPage === 1}
                  >
                    Previous
                  </Button>
                  <span>
                    Page {currentPage} of {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                    disabled={currentPage === totalPages}
                  >
                    Next
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Inline Create / Edit Shift Form (matching Create Designation) */}
        {showForm && (
          <div className="md:col-span-5 bg-white p-6 rounded-xl shadow">
            <CardTitle>{editingShiftId ? "Edit Shift" : "Create Shift"}</CardTitle>

            <form className="space-y-4 mt-5" onSubmit={handleShiftSubmit}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-sm text-gray-700 font-bold">
                    Shift Name <span className="text-red-500">*</span>
                  </label>
                  <Input
                    type="text"
                    name="name"
                    placeholder="e.g. Day Shift"
                    value={shiftFormData.name}
                    onChange={handleShiftChange}
                    required
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-sm text-gray-700 font-bold">
                    Shift Code <span className="text-red-500">*</span>
                  </label>
                  <Input
                    type="text"
                    name="shift_code"
                    placeholder="e.g. M2, D2, N"
                    maxLength={20}
                    value={shiftFormData.shift_code}
                    onChange={handleShiftChange}
                    className="font-mono uppercase"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-sm text-gray-700 font-bold">
                    Regular Start Time <span className="text-red-500">*</span>
                  </label>
                  <Input
                    type="time"
                    name="start_time"
                    value={shiftFormData.start_time}
                    onChange={handleShiftChange}
                    required
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-sm text-gray-700 font-bold">
                    Regular End Time <span className="text-red-500">*</span>
                  </label>
                  <Input
                    type="time"
                    name="end_time"
                    value={shiftFormData.end_time}
                    onChange={handleShiftChange}
                    required
                  />
                </div>
              </div>

              {!editingShiftId && shifts.length === 0 && (
                <label className="flex items-start gap-2.5 rounded-lg border border-indigo-200 bg-indigo-50 p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    name="assign_to_all_employees"
                    checked={shiftFormData.assign_to_all_employees}
                    onChange={handleShiftChange}
                    className="mt-0.5 w-4 h-4 accent-indigo-600 cursor-pointer"
                  />
                  <span className="text-xs text-indigo-900">
                    <strong className="block">Add to all employees</strong>
                    Assign this first shift to every active employee from their joining date.
                  </span>
                </label>
              )}

              {/* Weekend Configuration */}
              <div className="pt-3 border-t border-gray-100 space-y-3">
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                  Weekend Configuration
                </p>

                <div className="bg-amber-50/60 p-3 rounded-lg border border-amber-100 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" /> Saturday Schedule
                    </span>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 cursor-pointer">
                      Workday?
                      <input
                        type="checkbox"
                        name="is_saturday_workday"
                        checked={shiftFormData.is_saturday_workday}
                        onChange={handleShiftChange}
                        className="w-4 h-4 accent-amber-600 cursor-pointer"
                      />
                    </label>
                  </div>
                  {shiftFormData.is_saturday_workday && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] font-semibold text-gray-600 block mb-1">Start</label>
                        <Input
                          type="time"
                          name="saturday_start_time"
                          value={shiftFormData.saturday_start_time}
                          onChange={handleShiftChange}
                          className="bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-gray-600 block mb-1">End</label>
                        <Input
                          type="time"
                          name="saturday_end_time"
                          value={shiftFormData.saturday_end_time}
                          onChange={handleShiftChange}
                          className="bg-white"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="bg-orange-50/60 p-3 rounded-lg border border-orange-100 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-orange-800 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" /> Sunday Schedule
                    </span>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-orange-800 cursor-pointer">
                      Workday?
                      <input
                        type="checkbox"
                        name="is_sunday_workday"
                        checked={shiftFormData.is_sunday_workday}
                        onChange={handleShiftChange}
                        className="w-4 h-4 accent-orange-600 cursor-pointer"
                      />
                    </label>
                  </div>
                  {shiftFormData.is_sunday_workday && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] font-semibold text-gray-600 block mb-1">Start</label>
                        <Input
                          type="time"
                          name="sunday_start_time"
                          value={shiftFormData.sunday_start_time}
                          onChange={handleShiftChange}
                          className="bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-gray-600 block mb-1">End</label>
                        <Input
                          type="time"
                          name="sunday_end_time"
                          value={shiftFormData.sunday_end_time}
                          onChange={handleShiftChange}
                          className="bg-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-center gap-2 pt-2">
                {editingShiftId && (
                  <Button type="button" variant="outline" onClick={resetForm}>
                    Cancel
                  </Button>
                )}
                <CustomButton
                  label={editingShiftId ? "Update" : "Submit"}
                  onClick={handleShiftSubmit}
                  color="blue"
                  className="!px-5 !py-1.5"
                />
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

export default Shift;
