import React, { useState, useEffect } from "react";
import axios from "api/axios";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
// import { useNavigate } from "react-router-dom";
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

// ✅ Reusable RowActions component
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

const DeductionOption = () => {
  const [deduction_options, setDeductionOptions] = useState([]);
  const [name, setName] = useState("");
  const [editId, setEditId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("25");
  const [currentPage, setCurrentPage] = useState(1);

  const { canView, canCreate, canEdit, canDelete, loading } = usePermissions();

  const fetchDeductionOptions = async () => {
    const token = localStorage.getItem("authToken");
    const res = await axios.get("/deduction-option", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    setDeductionOptions(res.data);
  };
  useEffect(() => {
    fetchDeductionOptions();
  }, []);
  // 🟢 Delete Employee Type
  const handleDeleteDeductionOption = async (id) => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.delete(`/deduction-option/${id}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      toast.success("Deduction Option deleted successfully!");
      fetchDeductionOptions();
    } catch (error) {
      toast.error("Failed to delete deduction option");
      console.error(error);
    }
  };

  // Submit (Add or Update)
  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem("authToken");
      if (editId) {
        await axios.put(`/deduction-option/${editId}`, { name },
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });
        toast.success("Deduction Option updated successfully!");
      } else {
        await axios.post("/deduction-option", { name },
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });
        toast.success("Deduction Option added successfully!");
      }
      setName("");
      setEditId(null);
      fetchDeductionOptions();
    } catch (error) {
      toast.error("Something went wrong.");
      console.error(error);
    }
  };

  const handleEditDeductionOption = (id) => {
    const deduction_option = deduction_options.find((b) => b.id === id);
    if (deduction_option) {
      setEditId(deduction_option.id);
      setName(deduction_option.name);
    }
  };

  const handleEntriesPerPageChange = (value) => {
    setEntriesPerPage(value);
    setCurrentPage(1);
  };
  const filteredDeductionOptions = deduction_options.filter((b) =>
    b.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const entriesNum = parseInt(entriesPerPage);
  const totalPages = Math.ceil(filteredDeductionOptions.length / entriesNum);
  const startIndex = (currentPage - 1) * entriesNum;
  const endIndex = startIndex + entriesNum;
  const currentDeductionOptions = filteredDeductionOptions.slice(
    startIndex,
    endIndex
  );

  if (loading) return <div className="p-6 text-center">Loading...</div>;
  if (!canView('deduction_option')) return <div className="p-6 text-center text-gray-500">You do not have permission to view deduction options.</div>;

  return (
    <div className="p-0 m-0">
      <ToastContainer position="top-right" autoClose={3000} />
      <SetupPageHeader
        title="Deduction Options"
        description="Manage standard deductions, union dues, welfare funds, and payroll salary reductions."
      />
      <div className="overflow-hidden grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Table */}
        <div className="md:col-span-7 bg-white p-6 rounded-xl shadow">
          <CardTitle>Deduction Option List</CardTitle>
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
            <div className="flex justify-end mb-4">
              <div className="relative w-64">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                <Input
                  placeholder="Search deduction option..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
          </div>

          <div className="max-h-[340px] overflow-y-auto overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Deduction Option</TableHead>
                  {(canEdit('deduction_option') || canDelete('deduction_option')) && (
                    <TableHead>Actions</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {currentDeductionOptions.length > 0 ? (
                  currentDeductionOptions.map((deduction_option) => (
                    <TableRow key={deduction_option.id}>
                      <TableCell>{deduction_option.name}</TableCell>
                      {(canEdit('deduction_option') || canDelete('deduction_option')) && (
                        <TableCell>
                          <RowActions
                            onEdit={() => handleEditDeductionOption(deduction_option.id)}
                            onDelete={() => handleDeleteDeductionOption(deduction_option.id)}
                            canEdit={canEdit('deduction_option')}
                            canDelete={canDelete('deduction_option')}
                          />
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={2}
                      className="text-center py-8 text-muted-foreground"
                    >
                      No deduction options found matching your search.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {filteredDeductionOptions.length > 0 && (
            <div className="flex items-center justify-between text-sm text-muted-foreground mt-4">
              <div>
                Showing {startIndex + 1} to{" "}
                {Math.min(endIndex, filteredDeductionOptions.length)} of{" "}
                {filteredDeductionOptions.length} entries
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
                    onClick={() =>
                      setCurrentPage(Math.min(totalPages, currentPage + 1))
                    }
                    disabled={currentPage === totalPages}
                  >
                    Next
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Form */}
        {(canCreate('deduction_option') && !editId) || (canEdit('deduction_option') && editId) ? (
          <div className="md:col-span-5 bg-white p-6 rounded-xl shadow h-[300px]">
            <CardTitle>
              {editId ? "Edit Deduction Option" : "Create Deduction Option"}
            </CardTitle>
            <form className="space-y-4 mt-10" onSubmit={handleSubmit}>
              <div className="flex flex-col gap-1">
                <label className="text-sm text-gray-700 font-bold">
                  Deduction Option Name
                </label>
                <Input
                  type="text"
                  placeholder="Enter Deduction Option Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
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
        ) : null}
      </div>
    </div>
  );
};

export default DeductionOption;
