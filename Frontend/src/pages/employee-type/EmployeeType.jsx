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

const EmployeeType = () => {
  const [employee_types, setEmployeeTypes] = useState([]);
  const [name, setName] = useState("");
  const [editId, setEditId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("25");
  const [currentPage, setCurrentPage] = useState(1);

  const { canView, canCreate, canEdit, canDelete, loading } = usePermissions();

  const fetchEmployeeTypes = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/employee-type", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setEmployeeTypes(res.data);
    } catch (error) {
      toast.error("Failed to load employee types.");
      console.error(error);
    }
  };

  useEffect(() => {
    fetchEmployeeTypes();
  }, []);

  const handleDeleteEmployeeType = async (id) => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.delete(`/employee-type/${id}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      toast.success("Employee Type deleted successfully!");
      fetchEmployeeTypes();
    } catch (error) {
      toast.error("Failed to delete employee type");
      console.error(error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem("authToken");
      if (editId) {
        await axios.put(`/employee-type/${editId}`, { name },
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });
        toast.success("EmployeeType updated successfully!");
      } else {
        await axios.post("/employee-type", { name },
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });
        toast.success("EmployeeType added successfully!");
      }
      setName("");
      setEditId(null);
      fetchEmployeeTypes();
    } catch (error) {
      toast.error("Something went wrong.");
      console.error(error);
    }
  };

  const handleEditEmployeeType = (id) => {
    const employee_type = employee_types.find((b) => b.id === id);
    if (employee_type) {
      setEditId(employee_type.id);
      setName(employee_type.name);
    }
  };

  const handleEntriesPerPageChange = (value) => {
    setEntriesPerPage(value);
    setCurrentPage(1);
  };

  const filteredEmployeeTypes = employee_types.filter((b) =>
    b.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const entriesNum = parseInt(entriesPerPage);
  const totalPages = Math.ceil(filteredEmployeeTypes.length / entriesNum);
  const startIndex = (currentPage - 1) * entriesNum;
  const endIndex = startIndex + entriesNum;
  const currentEmployeeTypes = filteredEmployeeTypes.slice(startIndex, endIndex);

  if (loading) return <div className="p-6 text-center">Loading...</div>;
  if (!canView('employee_type')) return <div className="p-6 text-center text-gray-500">You do not have permission to view employee types.</div>;

  return (
    <div className="p-0 m-0">
      <ToastContainer position="top-right" autoClose={3000} />
      <SetupPageHeader
        title="Employee Types"
        description="Set up employment classifications including permanent, probation, contract, trainee, and intern."
      />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white p-4 md:p-6 rounded-xl shadow">
          <CardTitle>EmployeeType List</CardTitle>
          <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between mt-4">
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
                placeholder="Search employee type..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          <div className="max-h-[340px] overflow-y-auto mt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee Type</TableHead>
                  {(canEdit('employee_type') || canDelete('employee_type')) && (
                    <TableHead>Actions</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {currentEmployeeTypes.length > 0 ? (
                  currentEmployeeTypes.map((employee_type) => (
                    <TableRow key={employee_type.id}>
                      <TableCell>{employee_type.name}</TableCell>
                      {(canEdit('employee_type') || canDelete('employee_type')) && (
                        <TableCell>
                          <RowActions
                            onEdit={() => handleEditEmployeeType(employee_type.id)}
                            onDelete={() => handleDeleteEmployeeType(employee_type.id)}
                            canEdit={canEdit('employee_type')}
                            canDelete={canDelete('employee_type')}
                          />
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={2} className="text-center py-8 text-muted-foreground">
                      No employee types found matching your search.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {filteredEmployeeTypes.length > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between text-sm text-muted-foreground mt-4 gap-2">
              <div>
                Showing {startIndex + 1} to {Math.min(endIndex, filteredEmployeeTypes.length)} of {filteredEmployeeTypes.length} entries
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

        {(canCreate('employee_type') && !editId) || (canEdit('employee_type') && editId) ? (
          <div className="lg:col-span-5 bg-white p-4 md:p-6 rounded-xl shadow">
            <CardTitle>{editId ? "Edit Employee Type" : "Create Employee Type"}</CardTitle>
            <form className="space-y-4 mt-6" onSubmit={handleSubmit}>
              <div className="flex flex-col gap-1">
                <label className="text-sm text-gray-700 font-bold">
                  Employee Type Name
                </label>
                <Input
                  type="text"
                  placeholder="Enter Employee Type Name"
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

export default EmployeeType;
