import React, { useState, useEffect, useRef } from "react";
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

const RowActions = ({ onEdit, onDelete, canEdit, canDelete }) => (
  <div className="flex items-center gap-1 sm:gap-2">
    {canEdit && (
      <Button
        size="icon"
        variant="ghost"
        className="h-10 w-10 sm:h-8 sm:w-8"
        onClick={onEdit}
        aria-label="Edit leave type"
      >
        <Pencil className="h-4 w-4" />
      </Button>
    )}
    {canDelete && (
      <Button
        size="icon"
        variant="ghost"
        className="h-10 w-10 sm:h-8 sm:w-8"
        onClick={onDelete}
        aria-label="Delete leave type"
      >
        <Trash2 className="h-4 w-4 text-red-600" />
      </Button>
    )}
  </div>
);

const LeaveType = () => {
  const [leave_types, setLeaveTypes] = useState([]);
  const [name, setName] = useState("");
  const [editId, setEditId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("25");
  const [currentPage, setCurrentPage] = useState(1);
  const formRef = useRef(null);

  const { canView, canCreate, canEdit, canDelete, loading } = usePermissions();

  const fetchLeaveTypes = async () => {
    try {
      const res = await axios.get("/leave-type");
      setLeaveTypes(res.data);
    } catch (error) {
      toast.error("Failed to load leave types.");
      console.error(error);
    }
  };

  useEffect(() => {
    fetchLeaveTypes();
  }, []);

  // On small screens the form sits below the list, so bring it into view when editing
  useEffect(() => {
    if (editId && formRef.current && window.innerWidth < 1024) {
      formRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [editId]);

  const handleDeleteLeaveType = async (id) => {
    try {
      await axios.delete(`/leave-type/${id}`);
      toast.success("Leave Type deleted successfully!");
      fetchLeaveTypes();
    } catch (error) {
      toast.error("Failed to delete leave type");
      console.error(error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editId) {
        await axios.put(`/leave-type/${editId}`, { name });
        toast.success("LeaveType updated successfully!");
      } else {
        await axios.post("/leave-type", { name });
        toast.success("LeaveType added successfully!");
      }
      setName("");
      setEditId(null);
      fetchLeaveTypes();
    } catch (error) {
      toast.error("Something went wrong.");
      console.error(error);
    }
  };

  const handleEditLeaveType = (id) => {
    const leave_type = leave_types.find((b) => b.id === id);
    if (leave_type) {
      setEditId(leave_type.id);
      setName(leave_type.name);
    }
  };

  const handleEntriesPerPageChange = (value) => {
    setEntriesPerPage(value);
    setCurrentPage(1);
  };

  const filteredLeaveTypes = leave_types.filter((b) =>
    b.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const entriesNum = parseInt(entriesPerPage);
  const totalPages = Math.ceil(filteredLeaveTypes.length / entriesNum);
  const startIndex = (currentPage - 1) * entriesNum;
  const endIndex = startIndex + entriesNum;
  const currentLeaveTypes = filteredLeaveTypes.slice(startIndex, endIndex);

  if (loading) return <div className="p-6 text-center">Loading...</div>;
  if (!canView("leave_type"))
    return (
      <div className="p-6 text-center text-gray-500">
        You do not have permission to view leave types.
      </div>
    );

  const showActions = canEdit("leave_type") || canDelete("leave_type");

  return (
    <div className="p-3 sm:p-4 md:p-6 bg-gray-100">
      <ToastContainer position="top-right" autoClose={3000} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-6">
        <div className="lg:col-span-7 bg-white p-4 md:p-6 rounded-xl shadow min-w-0">
          <CardTitle>LeaveType List</CardTitle>
          <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 sm:items-center justify-between mt-4">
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
                placeholder="Search leave type..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-10 text-base sm:text-sm"
              />
            </div>
          </div>

          <div className="max-h-[340px] overflow-auto mt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Leave Type</TableHead>
                  {showActions && <TableHead>Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {currentLeaveTypes.length > 0 ? (
                  currentLeaveTypes.map((leave_type) => (
                    <TableRow key={leave_type.id}>
                      <TableCell className="break-words">{leave_type.name}</TableCell>
                      {showActions && (
                        <TableCell>
                          <RowActions
                            onEdit={() => handleEditLeaveType(leave_type.id)}
                            onDelete={() => handleDeleteLeaveType(leave_type.id)}
                            canEdit={canEdit("leave_type")}
                            canDelete={canDelete("leave_type")}
                          />
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={showActions ? 2 : 1}
                      className="text-center py-8 text-muted-foreground"
                    >
                      No leave types found matching your search.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {filteredLeaveTypes.length > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between text-sm text-muted-foreground mt-4 gap-3 text-center sm:text-left">
              <div>
                Showing {startIndex + 1} to {Math.min(endIndex, filteredLeaveTypes.length)} of{" "}
                {filteredLeaveTypes.length} entries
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
                  <span className="whitespace-nowrap">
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

        {(canCreate("leave_type") && !editId) || (canEdit("leave_type") && editId) ? (
          <div
            ref={formRef}
            className="lg:col-span-5 bg-white p-4 md:p-6 rounded-xl shadow lg:self-start scroll-mt-4"
          >
            <CardTitle>{editId ? "Edit Leave Type" : "Create Leave Type"}</CardTitle>
            <form className="space-y-4 mt-6" onSubmit={handleSubmit}>
              <div className="flex flex-col gap-1">
                <label className="text-sm text-gray-700 font-bold">Leave Type Name</label>
                <Input
                  type="text"
                  placeholder="Enter Leave Type Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="text-base sm:text-sm"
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

export default LeaveType;