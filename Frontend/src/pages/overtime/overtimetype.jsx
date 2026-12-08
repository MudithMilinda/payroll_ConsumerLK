import React, { useState, useEffect } from "react";
import axios from "api/axios";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/Table";
import CustomButton from "components/ui/CustomButton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/Select";
import { CardTitle } from "components/ui/Card";
import { Search, Pencil, Trash2 } from "lucide-react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import usePermissions from "hooks/usePermissions";
import SetupPageHeader from "pages/PayrollSetup/SetupPageHeader";

const RowActions = ({ onEdit, onDelete, canEdit, canDelete }) => {
  return (
    <div className="flex items-center gap-2">
      {canEdit && (
        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onEdit}>
          <Pencil className="h-4 w-4" />
        </Button>
      )}
      {canDelete && (
        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          onClick={onDelete}
        >
          <Trash2 className="h-4 w-4 text-red-600" />
        </Button>
      )}
    </div>
  );
};

const OvertimeSettings = () => {
  const { canView, canCreate, canEdit, canDelete, loading: permissionsLoading } = usePermissions();
  // const navigate = useNavigate();
  const [overtimeSettings, setOvertimeSettings] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [holidayTypes, setHolidayTypes] = useState([]);
  const [formData, setFormData] = useState({
    departmentId: "",
    dayType: "normal",
    holidayTypeId: "",
    overtimeTypes: [
      { type: "Normal", selected: false, amountPerHour: "", calculationType: "fixed", rate: "" },
      { type: "Double", selected: false, amountPerHour: "", calculationType: "fixed", rate: "" },
      { type: "Triple", selected: false, amountPerHour: "", calculationType: "fixed", rate: "" },
    ],
  });
  const [editId, setEditId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("25");
  const [currentPage, setCurrentPage] = useState(1);

  const fetchOvertimeSettings = async () => {
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        throw new Error("No authentication token found");
      }
      const res = await axios.get("/overtime-settings", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const formattedData = res.data.map((item) => ({
        id: item.id,
        departmentId: String(item.departmentId),
        departmentName: item.departmentName,
        overtimeType: item.overtimeType,
        dayType: item.dayType || "normal",
        holidayTypeId: item.holidayTypeId,
        holidayTypeName: item.holidayTypeName,
        amountPerHour: item.amountPerHour,
        calculationType: item.calculationType || "fixed",
        rate: item.rate,
        created_at: item.created_at,
        updated_at: item.updated_at,
      }));
      setOvertimeSettings(formattedData);
    } catch (error) {
      console.error("Error fetching overtime settings:", {
        message: error.message,
        status: error.response?.status,
        data: error.response?.data,
      });
      toast.error(
        error.response?.data?.error ||
        "Failed to fetch overtime settings. Please check the server connection."
      );
    }
  };

  const fetchDepartments = async () => {
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        throw new Error("No authentication token found");
      }
      const res = await axios.get("/departments", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const formattedData = res.data.map((dept) => ({
        id: String(dept.id),
        name: dept.name,
      }));
      setDepartments(formattedData);
    } catch (error) {
      console.error("Error fetching departments:", {
        message: error.message,
        status: error.response?.status,
        data: error.response?.data,
      });
      toast.error(
        error.response?.data?.error ||
        "Failed to fetch departments. Please check the server connection."
      );
    }
  };
  
  const fetchHolidayTypes = async () => {
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        throw new Error("No authentication token found");
      }
      const res = await axios.get("/holiday-type", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setHolidayTypes(res.data);
    } catch (error) {
      console.error("Error fetching holiday types:", error);
    }
  };

  useEffect(() => {
    fetchOvertimeSettings();
    fetchDepartments();
    fetchHolidayTypes();
  }, []);

  const handleEntriesPerPageChange = (value) => {
    setEntriesPerPage(value);
    setCurrentPage(1);
  };

  const handleEditOvertime = (id) => {
    const overtime = overtimeSettings.find((o) => o.id === id);
    if (overtime) {
      setEditId(overtime.id);
      setFormData({
        departmentId: String(overtime.departmentId),
        dayType: overtime.dayType || "normal",
        holidayTypeId: overtime.holidayTypeId ? String(overtime.holidayTypeId) : "",
        overtimeTypes: [
          {
            type: "Normal",
            selected: overtime.overtimeType === "Normal",
            calculationType: overtime.calculationType || "fixed",
            rate: overtime.overtimeType === "Normal" ? String(overtime.rate) : "",
            amountPerHour:
              overtime.overtimeType === "Normal" ? String(overtime.amountPerHour) : "",
          },
          {
            type: "Double",
            selected: overtime.overtimeType === "Double",
            calculationType: overtime.calculationType || "fixed",
            rate: overtime.overtimeType === "Double" ? String(overtime.rate) : "",
            amountPerHour:
              overtime.overtimeType === "Double" ? String(overtime.amountPerHour) : "",
          },
          {
            type: "Triple",
            selected: overtime.overtimeType === "Triple",
            calculationType: overtime.calculationType || "fixed",
            rate: overtime.overtimeType === "Triple" ? String(overtime.rate) : "",
            amountPerHour:
              overtime.overtimeType === "Triple" ? String(overtime.amountPerHour) : "",
          },
        ],
      });
    }
  };

  const handleDeleteOvertime = (id) => {
    toast.info(
      ({ closeToast }) => (
        <div className="w-[360px] z-[9999] bg-white border border-gray-300 rounded-xl shadow-lg p-5">
          <div className="flex items-start gap-3">
            <Trash2 className="text-red-600 mt-1" size={24} />
            <div className="flex flex-col">
              <h2 className="text-lg font-semibold text-red-600">Confirm Deletion</h2>
              <p className="text-sm text-gray-700 mt-1">
                Are you sure you want to delete this overtime setting?
              </p>
            </div>
          </div>
          <div className="mt-5 flex justify-end gap-3">
            <button
              onClick={async () => {
                try {
                  const token = localStorage.getItem("authToken");
                  await axios.delete(`/overtime-settings/${id}`, {
                    headers: {
                      Authorization: `Bearer ${token}`,
                    },
                  });
                  toast.success("Overtime setting deleted successfully!");
                  fetchOvertimeSettings();
                } catch (error) {
                  console.error("Failed to delete overtime setting:", error);
                  toast.error(
                    error.response?.data?.error ||
                    "Failed to delete overtime setting. It may be linked to existing records."
                  );
                }
                closeToast();
              }}
              className="bg-red-600 hover:bg-red-700 text-white font-medium px-4 py-2 rounded-lg"
            >
              Yes
            </button>
            <button
              onClick={closeToast}
              className="bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium px-4 py-2 rounded-lg"
            >
              Cancel
            </button>
          </div>
        </div>
      ),
      {
        position: "top-right",
        autoClose: false,
        closeOnClick: false,
        draggable: false,
        closeButton: false,
        pauseOnHover: false,
      }
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        throw new Error("No authentication token found");
      }
      if (editId) {
        const selectedType = formData.overtimeTypes.find((ot) => ot.selected);
        const isValid = selectedType && formData.departmentId && (
          (selectedType.calculationType === 'fixed' && selectedType.amountPerHour) ||
          (selectedType.calculationType === 'rate' && selectedType.rate)
        );
        if (!isValid) {
          toast.error("Please select a department, overtime type, and provide an amount or rate.");
          return;
        }
        await axios.put(
          `/overtime-settings/${editId}`,
          {
            departmentId: formData.departmentId,
            overtimeType: selectedType.type,
            dayType: formData.dayType,
            holidayTypeId: formData.dayType === 'holiday' ? formData.holidayTypeId : null,
            amountPerHour: parseFloat(selectedType.amountPerHour) || 0,
            calculationType: selectedType.calculationType,
            rate: parseFloat(selectedType.rate) || 0,
          },
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );
        toast.success("Overtime setting updated successfully!");
      } else {
        const selectedTypes = formData.overtimeTypes.filter(
          (ot) => ot.selected && (
            (ot.calculationType === 'fixed' && ot.amountPerHour) ||
            (ot.calculationType === 'rate' && ot.rate)
          )
        );
        if (!formData.departmentId || selectedTypes.length === 0) {
          toast.error("Please select a department and at least one overtime type with amount.");
          return;
        }
        for (const ot of selectedTypes) {
          await axios.post(
            "/overtime-settings",
            {
              departmentId: formData.departmentId,
              overtimeType: ot.type,
              dayType: formData.dayType,
              holidayTypeId: formData.dayType === 'holiday' ? formData.holidayTypeId : null,
              amountPerHour: parseFloat(ot.amountPerHour) || 0,
              calculationType: ot.calculationType,
              rate: parseFloat(ot.rate) || 0,
            },
            {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            }
          );
        }
        toast.success("Overtime settings added successfully!");
      }
      setFormData({
        departmentId: "",
        dayType: "normal",
        holidayTypeId: "",
        overtimeTypes: [
          { type: "Normal", selected: false, amountPerHour: "", calculationType: "fixed", rate: "" },
          { type: "Double", selected: false, amountPerHour: "", calculationType: "fixed", rate: "" },
          { type: "Triple", selected: false, amountPerHour: "", calculationType: "fixed", rate: "" },
        ],
      });
      setEditId(null);
      fetchOvertimeSettings();
    } catch (error) {
      console.error("Error submitting overtime settings:", {
        message: error.message,
        status: error.response?.status,
        data: error.response?.data,
      });
      toast.error(
        error.response?.data?.error || "Something went wrong. Please try again."
      );
    }
  };

  const handleCheckboxChange = (type) => {
    setFormData((prev) => ({
      ...prev,
      overtimeTypes: prev.overtimeTypes.map((ot) =>
        ot.type === type
          ? { ...ot, selected: !ot.selected }
          : editId
            ? { ...ot, selected: false }
            : ot
      ),
    }));
  };

  const handleAmountChange = (type, value) => {
    setFormData((prev) => ({
      ...prev,
      overtimeTypes: prev.overtimeTypes.map((ot) =>
        ot.type === type ? { ...ot, amountPerHour: value } : ot
      ),
    }));
  };

  const handleRateChange = (type, value) => {
    setFormData((prev) => ({
      ...prev,
      overtimeTypes: prev.overtimeTypes.map((ot) =>
        ot.type === type ? { ...ot, rate: value } : ot
      ),
    }));
  };

  const handleCalculationTypeChange = (type, value) => {
    setFormData((prev) => ({
      ...prev,
      overtimeTypes: prev.overtimeTypes.map((ot) =>
        ot.type === type ? { ...ot, calculationType: value } : ot
      ),
    }));
  };

  const filteredOvertimeSettings = overtimeSettings.filter(
    (o) =>
      departments
        .find((d) => d.id === o.departmentId)
        ?.name.toLowerCase()
        .includes(searchTerm.toLowerCase()) ||
      o.overtimeType.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const entriesNum = parseInt(entriesPerPage);
  const totalPages = Math.ceil(filteredOvertimeSettings.length / entriesNum);
  const startIndex = (currentPage - 1) * entriesNum;
  const endIndex = startIndex + entriesNum;
  const currentOvertimeSettings = filteredOvertimeSettings.slice(startIndex, endIndex);

  if (permissionsLoading) return null;
  if (!canView("overtime_setting")) {
    return <div className="p-6 text-center text-gray-500">You do not have permission to view overtime settings.</div>;
  }

  return (
    <div className="p-0 m-0 h-full">
      <ToastContainer position="top-right" autoClose={3000} />
      <SetupPageHeader
        title="OverTime Settings"
        description="Define 1.5x, 2.0x, 3.0x hourly OT multipliers, qualifying thresholds, and statutory caps."
      />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white p-4 md:p-6 rounded-xl shadow">
          <CardTitle>Overtime Settings</CardTitle>
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center my-4">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Show:</span>
              <Select
                value={entriesPerPage}
                onValueChange={handleEntriesPerPageChange}
              >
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
              <Search
                className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4"
              />
              <Input
                placeholder="Search settings..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>
          <div className="overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Department</TableHead>
                  <TableHead>Day Type</TableHead>
                  <TableHead>Overtime Type</TableHead>
                  <TableHead>Calculation</TableHead>
                  <TableHead>Amount/Rate</TableHead>
                  {(canEdit("overtime_setting") || canDelete("overtime_setting")) && <TableHead>Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {currentOvertimeSettings.length > 0 ? (
                  currentOvertimeSettings.map((setting) => (
                    <TableRow key={setting.id}>
                      <TableCell>
                        {departments.find((d) => d.id === setting.departmentId)?.name ||
                          "N/A"}
                      </TableCell>
                      <TableCell>
                        {setting.dayType === "holiday"
                          ? `Holiday (${setting.holidayTypeName || "N/A"})`
                          : setting.dayType === "sunday"
                          ? "Sunday"
                          : "Normal Day"}
                      </TableCell>
                      <TableCell>{setting.overtimeType}</TableCell>
                      <TableCell>
                        {setting.calculationType === "rate" ? "Rate Based" : "Fixed Amount"}
                      </TableCell>
                      <TableCell>
                        {setting.calculationType === "rate"
                          ? `${setting.rate}x`
                          : `Rs. ${setting.amountPerHour}`}
                      </TableCell>
                      {(canEdit("overtime_setting") || canDelete("overtime_setting")) && (
                        <TableCell>
                          <RowActions
                            onEdit={() => handleEditOvertime(setting.id)}
                            onDelete={() => handleDeleteOvertime(setting.id)}
                            canEdit={canEdit("overtime_setting")}
                            canDelete={canDelete("overtime_setting")}
                          />
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={canEdit("overtime_setting") || canDelete("overtime_setting") ? 6 : 5}
                      className="text-center py-8 text-muted-foreground"
                    >
                      No overtime settings found matching your search.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
          {filteredOvertimeSettings.length > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between text-sm text-muted-foreground mt-4 gap-2">
              <div>
                Showing {startIndex + 1} to{" "}
                {Math.min(endIndex, filteredOvertimeSettings.length)} of{" "}
                {filteredOvertimeSettings.length} entries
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
        {(canCreate("overtime_setting") || (editId && canEdit("overtime_setting"))) && (
        <div className="lg:col-span-5 bg-white p-4 md:p-6 rounded-xl shadow min-h-[500px]">
          <CardTitle>
            {editId ? "Edit Overtime Setting" : "Create Overtime Setting"}
          </CardTitle>
          <form className="space-y-4 mt-6" onSubmit={handleSubmit}>
            <div className="flex flex-col gap-1">
              <label className="text-sm text-gray-700 font-bold">Department</label>
              <Select
                value={formData.departmentId}
                onValueChange={(value) =>
                  setFormData((prev) => ({ ...prev, departmentId: String(value) }))
                }
                required
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select Department" />
                </SelectTrigger>
                <SelectContent>
                  {departments.map((dept) => (
                    <SelectItem key={dept.id} value={String(dept.id)}>
                      {dept.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm text-gray-700 font-bold">Day Type</label>
              <Select
                value={formData.dayType}
                onValueChange={(value) =>
                  setFormData((prev) => ({ ...prev, dayType: value }))
                }
                required
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select Day Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="normal">Normal Working Day</SelectItem>
                  <SelectItem value="sunday">Sunday</SelectItem>
                  <SelectItem value="holiday">Holiday</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {formData.dayType === "holiday" && (
              <div className="flex flex-col gap-1">
                <label className="text-sm text-gray-700 font-bold">Holiday Type</label>
                <Select
                  value={formData.holidayTypeId}
                  onValueChange={(value) =>
                    setFormData((prev) => ({ ...prev, holidayTypeId: String(value) }))
                  }
                  required
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select Holiday Type" />
                  </SelectTrigger>
                  <SelectContent>
                    {holidayTypes.map((ht) => (
                      <SelectItem key={ht.id} value={String(ht.id)}>
                        {ht.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="flex flex-col gap-1">
              <label className="text-sm text-gray-700 font-bold">Overtime Types</label>
              {formData.overtimeTypes.map((ot) => (
                <div key={ot.type} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={ot.selected}
                    onChange={() => handleCheckboxChange(ot.type)}
                    disabled={
                      editId &&
                      !ot.selected &&
                      formData.overtimeTypes.some((t) => t.selected)
                    }
                  />
                  <span className="w-16 text-xs font-semibold">{ot.type}</span>
                  <Select
                    value={ot.calculationType}
                    onValueChange={(value) => handleCalculationTypeChange(ot.type, value)}
                    disabled={!ot.selected}
                  >
                    <SelectTrigger className="w-28 text-xs h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="fixed">Fixed</SelectItem>
                      <SelectItem value="rate">Rate</SelectItem>
                    </SelectContent>
                  </Select>
                  {ot.calculationType === "fixed" ? (
                    <Input
                      type="number"
                      placeholder="Amount/Hr"
                      value={ot.amountPerHour}
                      onChange={(e) => handleAmountChange(ot.type, e.target.value)}
                      disabled={!ot.selected}
                      min="0"
                      step="0.01"
                      className="w-24 text-xs h-8"
                    />
                  ) : (
                    <Input
                      type="number"
                      placeholder="Rate (e.g. 1.5)"
                      value={ot.rate}
                      onChange={(e) => handleRateChange(ot.type, e.target.value)}
                      disabled={!ot.selected}
                      min="0"
                      step="0.1"
                      className="w-24 text-xs h-8"
                    />
                  )}
                </div>
              ))}
            </div>
            <div className="flex justify-center">
              <CustomButton
                label={editId ? "Update" : "Submit"}
                onClick={handleSubmit}
                color="blue"
                className="!px-4 !py-1"
              />
            </div>
          </form>
        </div>
        )}
      </div>
    </div>
  );
};

export default OvertimeSettings;
