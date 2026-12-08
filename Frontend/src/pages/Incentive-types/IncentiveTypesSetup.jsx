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
  name: "",
  description: "",
  is_active: 1,
  also_deduct: 0,
};

const IncentiveTypesSetup = () => {
  const { canView, canCreate, canEdit, canDelete, loading } = usePermissions();
  const [types, setTypes] = useState([]);
  const [editingType, setEditingType] = useState(null);
  const [formData, setFormData] = useState(emptyFormData);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("25");
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    fetchTypes();
  }, []);

  const fetchTypes = async () => {
    try {
      const res = await axios.get("/incentive-types");
      setTypes(res.data);
    } catch (error) {
      console.error("Failed to load incentive types:", error);
      toast.error("Failed to load incentive types");
    }
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!formData.name.trim()) {
      toast.error("Incentive name is required");
      return;
    }

    try {
      if (editingType) {
        await axios.put(`/incentive-types/${editingType.id}`, formData);
        toast.success("Incentive type updated successfully!");
      } else {
        await axios.post("/incentive-types", formData);
        toast.success("Incentive type added successfully!");
      }
      handleCancel();
      fetchTypes();
    } catch (error) {
      console.error("Error saving incentive type:", error);
      toast.error(error.response?.data?.error || "Error saving incentive type");
    }
  };

  const handleEdit = (type) => {
    setEditingType(type);
    setFormData({
      name: type.name,
      description: type.description || "",
      is_active: type.is_active,
      also_deduct: type.also_deduct || 0,
    });
  };

  const handleCancel = () => {
    setEditingType(null);
    setFormData(emptyFormData);
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this incentive type?")) return;
    try {
      await axios.delete(`/incentive-types/${id}`);
      toast.success("Incentive type deleted successfully!");
      if (editingType?.id === id) handleCancel();
      fetchTypes();
    } catch (error) {
      toast.error(error.response?.data?.error || "Failed to delete incentive type");
    }
  };

  const filteredTypes = types.filter((t) =>
    t.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (t.description && t.description.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const entriesNum = parseInt(entriesPerPage);
  const totalPages = Math.ceil(filteredTypes.length / entriesNum) || 1;
  const startIndex = (currentPage - 1) * entriesNum;
  const endIndex = startIndex + entriesNum;
  const currentTypes = filteredTypes.slice(startIndex, endIndex);

  if (loading) return <div className="p-6 text-center">Loading...</div>;
  if (!canView("incentive_types")) {
    return <div className="p-6 text-center text-gray-500">You do not have permission to view incentive types.</div>;
  }

  return (
    <div className="p-0 m-0">
      <ToastContainer position="top-right" autoClose={3000} />
      <SetupPageHeader
        title="Incentive Schemes"
        description="Define performance incentives, bonus multipliers, project rewards, and monthly criteria."
      />

      <div className="overflow-hidden grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Table Column */}
        <div className="md:col-span-7 bg-white p-6 rounded-xl shadow">
          <CardTitle>Incentive Type List</CardTitle>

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
                placeholder="Search incentive types..."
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
                  <TableHead>Incentive Name</TableHead>
                  <TableHead>Salary Impact</TableHead>
                  <TableHead>Status</TableHead>
                  {(canEdit("incentive_types") || canDelete("incentive_types")) && (
                    <TableHead className="text-right">Actions</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {currentTypes.length > 0 ? (
                  currentTypes.map((type) => (
                    <TableRow key={type.id}>
                      <TableCell>
                        <div className="font-semibold text-gray-900">{type.name}</div>
                        {type.description && (
                          <div className="text-xs text-gray-500 mt-0.5">{type.description}</div>
                        )}
                      </TableCell>
                      <TableCell>
                        {Number(type.also_deduct) === 1 ? (
                          <span className="inline-block whitespace-nowrap px-2 py-0.5 text-xs rounded-full bg-purple-100 text-purple-800 font-medium">
                            Add + Deduct (Net-Zero)
                          </span>
                        ) : (
                          <span className="inline-block whitespace-nowrap px-2 py-0.5 text-xs rounded-full bg-blue-100 text-blue-800 font-medium">
                            Add to Salary Only
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <span
                          className={`inline-block whitespace-nowrap px-2 py-0.5 text-xs rounded-full font-medium ${
                            type.is_active ? "bg-emerald-100 text-emerald-800" : "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {type.is_active ? "Active" : "Inactive"}
                        </span>
                      </TableCell>
                      {(canEdit("incentive_types") || canDelete("incentive_types")) && (
                        <TableCell className="text-right">
                          <RowActions
                            onEdit={() => handleEdit(type)}
                            onDelete={() => handleDelete(type.id)}
                            canEdit={canEdit("incentive_types")}
                            canDelete={canDelete("incentive_types")}
                          />
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="text-center py-8 text-muted-foreground"
                    >
                      No incentive types found matching your search.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {filteredTypes.length > 0 && (
            <div className="flex items-center justify-between text-sm text-muted-foreground mt-4 pt-2 border-t">
              <div>
                Showing {startIndex + 1} to{" "}
                {Math.min(endIndex, filteredTypes.length)} of{" "}
                {filteredTypes.length} entries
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
        {(canCreate("incentive_types") && !editingType) || (canEdit("incentive_types") && editingType) ? (
          <div className="md:col-span-5 bg-white p-6 rounded-xl shadow space-y-4">
            <CardTitle>
              {editingType ? "Edit Incentive Type" : "Create Incentive Type"}
            </CardTitle>

            <form className="space-y-4 mt-6" onSubmit={handleSubmit}>
              <div className="flex flex-col gap-1">
                <label className="text-sm text-gray-700 font-bold">
                  Incentive Name <span className="text-red-500">*</span>
                </label>
                <Input
                  type="text"
                  placeholder="e.g. Performance Incentive"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-sm text-gray-700 font-bold">
                  Description
                </label>
                <Input
                  type="text"
                  placeholder="Optional description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
              </div>

              <div className="border border-purple-200 rounded-lg p-3 bg-purple-50/40 space-y-1.5">
                <div className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    id="also_deduct"
                    checked={!!formData.also_deduct}
                    onChange={(e) =>
                      setFormData({ ...formData, also_deduct: e.target.checked ? 1 : 0 })
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                  />
                  <label htmlFor="also_deduct" className="text-xs font-semibold text-purple-950 cursor-pointer">
                    Also deduct this amount (Net-Zero on net pay)
                  </label>
                </div>
                <p className="text-[11px] text-purple-700 pl-6 leading-tight">
                  Added to allowances and simultaneously deducted from deductions so net pay is unchanged.
                </p>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="is_active"
                  checked={!!formData.is_active}
                  onChange={(e) =>
                    setFormData({ ...formData, is_active: e.target.checked ? 1 : 0 })
                  }
                  className="h-4 w-4 shrink-0 rounded border-gray-300 text-blue-600"
                />
                <label htmlFor="is_active" className="text-sm text-gray-700 font-medium cursor-pointer">
                  Active Status
                </label>
              </div>

              <div className="flex justify-center gap-3 pt-4">
                {editingType && (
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
                  label={editingType ? "Update" : "Submit"}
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

export default IncentiveTypesSetup;