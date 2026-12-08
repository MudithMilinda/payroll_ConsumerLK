import React, { useEffect, useState } from "react";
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
import { Search, Pencil, Trash2, Check } from "lucide-react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import usePermissions from "hooks/usePermissions";
import SetupPageHeader from "pages/PayrollSetup/SetupPageHeader";

const RowActions = ({ onEdit, onDelete, canEdit, canDelete }) => (
  <div className="flex items-center gap-2">
    {canEdit && (
      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onEdit}>
        <Pencil className="h-4 w-4" />
      </Button>
    )}
    {canDelete && (
      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onDelete}>
        <Trash2 className="h-4 w-4 text-red-600" />
      </Button>
    )}
  </div>
);

const emptyFormData = {
  field_name: "",
  field_type: "text",
  tab_assignment: "Personal Info",
  options: "",
  is_required: false,
};

const tabOptions = ["Personal Info", "Employment", "Bank Details", "Documents"];

const fieldTypes = [
  { value: "text", label: "Text Field" },
  { value: "number", label: "Number Input" },
  { value: "date", label: "Date Picker" },
  { value: "dropdown", label: "Dropdown Menu" },
  { value: "checkbox", label: "Checkbox" },
  { value: "file", label: "File Upload" },
];

const CustomFields = () => {
  const [fields, setFields] = useState([]);
  const [formData, setFormData] = useState(emptyFormData);
  const [editingId, setEditingId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("25");
  const [currentPage, setCurrentPage] = useState(1);

  const { canView, canCreate, canEdit, canDelete, loading } = usePermissions();
  const canCreateField = canCreate("custom_fields");
  const canEditField = canEdit("custom_fields");
  const canDeleteField = canDelete("custom_fields");

  useEffect(() => {
    fetchFields();
  }, []);

  const fetchFields = async () => {
    try {
      const res = await axios.get("/custom-fields");
      setFields(res.data);
    } catch (error) {
      toast.error("Failed to fetch custom fields");
    }
  };

  const handleEdit = (field) => {
    setEditingId(field.id);
    setFormData({
      field_name: field.field_name,
      field_type: field.field_type,
      tab_assignment: field.tab_assignment,
      options: Array.isArray(field.options) ? field.options.join(", ") : (field.options || ""),
      is_required: Boolean(Number(field.is_required) === 1 || field.is_required === true || field.is_required === "1"),
    });
  };

  const handleCancel = () => {
    setEditingId(null);
    setFormData(emptyFormData);
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!formData.field_name.trim()) {
      toast.error("Field name is required");
      return;
    }

    try {
      const payload = {
        ...formData,
        is_required: formData.is_required ? 1 : 0,
      };
      if (payload.field_type === "dropdown" && typeof payload.options === "string") {
        payload.options = payload.options.split(",").map((o) => o.trim()).filter(Boolean);
      } else if (payload.field_type !== "dropdown") {
        payload.options = null;
      }

      if (editingId) {
        await axios.put(`/custom-fields/${editingId}`, payload);
        toast.success("Custom field updated successfully!");
      } else {
        await axios.post("/custom-fields", payload);
        toast.success("Custom field created successfully!");
      }
      handleCancel();
      fetchFields();
    } catch (error) {
      console.error(error);
      toast.error("Failed to save custom field");
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm("Are you sure you want to delete this field?")) {
      try {
        await axios.delete(`/custom-fields/${id}`);
        toast.success("Custom field deleted successfully!");
        if (editingId === id) handleCancel();
        fetchFields();
      } catch (error) {
        toast.error("Failed to delete field");
      }
    }
  };

  const filteredFields = fields.filter((field) =>
    field.field_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    field.tab_assignment.toLowerCase().includes(searchTerm.toLowerCase()) ||
    field.field_type.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const entriesNum = parseInt(entriesPerPage);
  const totalPages = Math.ceil(filteredFields.length / entriesNum) || 1;
  const startIndex = (currentPage - 1) * entriesNum;
  const endIndex = startIndex + entriesNum;
  const currentFields = filteredFields.slice(startIndex, endIndex);

  if (loading) return <div className="p-6 text-center">Loading...</div>;
  if (!canView("custom_fields")) {
    return <div className="p-6 text-center text-gray-500">You do not have permission to view custom fields.</div>;
  }

  return (
    <div className="p-0 m-0">
      <ToastContainer position="top-right" autoClose={3000} />
      <SetupPageHeader
        title="Custom Profile Fields"
        description="Add dynamic form attributes, custom metadata, and specialized fields to employee records."
      />

      <div className="overflow-hidden grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Table Column */}
        <div className="md:col-span-7 bg-white p-6 rounded-xl shadow">
          <CardTitle>Custom Field List</CardTitle>

          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center my-4 justify-between">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Show:</span>
              <Select
                value={entriesPerPage}
                onValueChange={(val) => {
                  setEntriesPerPage(val);
                  setCurrentPage(1);
                }}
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
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                placeholder="Search custom fields..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-10"
              />
            </div>
          </div>

          <div className="max-h-[380px] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Field Name</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Input Type</TableHead>
                  <TableHead>Required</TableHead>
                  {(canEditField || canDeleteField) && (
                    <TableHead className="text-right">Actions</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {currentFields.length > 0 ? (
                  currentFields.map((field) => (
                    <TableRow key={field.id}>
                      <TableCell className="font-semibold text-gray-900">
                        {field.field_name}
                      </TableCell>
                      <TableCell>
                        <span className="inline-block whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                          {field.tab_assignment}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-gray-600 font-medium capitalize">
                          {fieldTypes.find((t) => t.value === field.field_type)?.label || field.field_type}
                        </span>
                      </TableCell>
                      <TableCell>
                        {Number(field.is_required) === 1 || field.is_required === true || field.is_required === "1" ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 text-xs font-bold bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
                            <Check size={13} strokeWidth={3} /> Yes
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-slate-500 text-xs font-medium bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-md">
                            No
                          </span>
                        )}
                      </TableCell>
                      {(canEditField || canDeleteField) && (
                        <TableCell className="text-right">
                          <RowActions
                            onEdit={() => handleEdit(field)}
                            onDelete={() => handleDelete(field.id)}
                            canEdit={canEditField}
                            canDelete={canDeleteField}
                          />
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="text-center py-8 text-muted-foreground"
                    >
                      No custom fields found matching your search.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {filteredFields.length > 0 && (
            <div className="flex items-center justify-between text-sm text-muted-foreground mt-4 pt-2 border-t">
              <div>
                Showing {startIndex + 1} to{" "}
                {Math.min(endIndex, filteredFields.length)} of{" "}
                {filteredFields.length} entries
              </div>
              {totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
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
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                  >
                    Next
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Form Column */}
        {(canCreateField && !editingId) || (canEditField && editingId) ? (
          <div className="md:col-span-5 bg-white p-6 rounded-xl shadow space-y-4">
            <CardTitle>
              {editingId ? "Edit Custom Field" : "Create Custom Field"}
            </CardTitle>

            <form className="space-y-4 mt-6" onSubmit={handleSubmit}>
              <div className="flex flex-col gap-1">
                <label className="text-sm text-gray-700 font-bold">
                  Field Name <span className="text-red-500">*</span>
                </label>
                <Input
                  type="text"
                  placeholder="e.g. T-Shirt Size, Blood Group"
                  value={formData.field_name}
                  onChange={(e) => setFormData({ ...formData, field_name: e.target.value })}
                  required
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-sm text-gray-700 font-bold">
                  Tab Category <span className="text-red-500">*</span>
                </label>
                <Select
                  value={formData.tab_assignment}
                  onValueChange={(val) => setFormData({ ...formData, tab_assignment: val })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {tabOptions.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-sm text-gray-700 font-bold">
                  Input Type <span className="text-red-500">*</span>
                </label>
                <Select
                  value={formData.field_type}
                  onValueChange={(val) => setFormData({ ...formData, field_type: val })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {fieldTypes.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {formData.field_type === "dropdown" && (
                <div className="flex flex-col gap-1">
                  <label className="text-sm text-gray-700 font-bold">
                    Dropdown Options <span className="text-red-500">*</span>
                  </label>
                  <Input
                    type="text"
                    placeholder="Comma separated (e.g. Small, Medium, Large)"
                    value={formData.options}
                    onChange={(e) => setFormData({ ...formData, options: e.target.value })}
                    required
                  />
                  <span className="text-[11px] text-gray-400">Separate values with commas</span>
                </div>
              )}

              <div className="flex items-center gap-3 pt-1">
                <input
                  type="checkbox"
                  id="is_required"
                  checked={Boolean(formData.is_required)}
                  onChange={(e) =>
                    setFormData({ ...formData, is_required: e.target.checked })
                  }
                  className="h-4 w-4 shrink-0 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <label htmlFor="is_required" className="text-sm font-medium text-gray-700 cursor-pointer flex items-center gap-2">
                  <span>Required Field:</span>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded border ${
                    formData.is_required
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}>
                    {formData.is_required ? "Yes" : "No"}
                  </span>
                </label>
              </div>

              <div className="flex justify-center gap-3 pt-4">
                {editingId && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCancel}
                    className="!px-4 !py-1"
                  >
                    Cancel
                  </Button>
                )}
                <CustomButton
                  label={editingId ? "Update" : "Submit"}
                  onClick={handleSubmit}
                  color="blue"
                  className="!px-5 !py-1"
                />
              </div>
            </form>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default CustomFields;
