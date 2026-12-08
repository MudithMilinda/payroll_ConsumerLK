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

// ✅ Reusable RowActions component
const RowActions = ({ onEdit, onDelete }) => {
  return (
    <div className="flex items-center gap-2">
      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onEdit}>
        <Pencil className="h-4 w-4" />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8"
        onClick={onDelete}
      >
        <Trash2 className="h-4 w-4 text-red-600" />
      </Button>
    </div>
  );
};



const AllowanceOption = () => {

  const [allowance_options, setAllowanceOptions] = useState([]);
  const [name, setName] = useState("");
  const [includeInOt, setIncludeInOt] = useState(false);
  const [includeInLate, setIncludeInLate] = useState(false);
  const [includeInEarlyOut, setIncludeInEarlyOut] = useState(false);
  const [includeInAbsent, setIncludeInAbsent] = useState(false);
  const [editId, setEditId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("25");
  const [currentPage, setCurrentPage] = useState(1);

  const fetchAllowanceOptions = async () => {
    const token = localStorage.getItem("authToken");
    const res = await axios.get("/allowance-option", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    setAllowanceOptions(res.data);
  };
  useEffect(() => {
    fetchAllowanceOptions();
  }, []);
  // 🟢 Delete Employee Type
  const handleDeleteAllowanceOption = async (id) => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.delete(`/allowance-option/${id}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      toast.success("Allowance Option deleted successfully!");
      fetchAllowanceOptions();
    } catch (error) {
      toast.error("Failed to delete allowance option");
      console.error(error);
    }
  };

  // 🟢 Submit (Add or Update)
  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem("authToken");
      const payload = {
        name,
        include_in_ot: includeInOt ? 1 : 0,
        include_in_late: includeInLate ? 1 : 0,
        include_in_early_out: includeInEarlyOut ? 1 : 0,
        include_in_absent: includeInAbsent ? 1 : 0,
      };
      if (editId) {
        await axios.put(`/allowance-option/${editId}`, payload,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });
        toast.success("Allowance Option updated successfully!");
      } else {
        await axios.post("/allowance-option", payload,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });
        toast.success("Allowance Option added successfully!");
      }
      setName("");
      setIncludeInOt(false);
      setIncludeInLate(false);
      setIncludeInEarlyOut(false);
      setIncludeInAbsent(false);
      setEditId(null);
      fetchAllowanceOptions();
    } catch (error) {
      toast.error("Something went wrong.");
      console.error(error);
    }
  };

  const handleEditAllowanceOption = (id) => {
    const allowance_option = allowance_options.find((b) => b.id === id);
    if (allowance_option) {
      setEditId(allowance_option.id);
      setName(allowance_option.name);
      setIncludeInOt(allowance_option.include_in_ot === 1);
      setIncludeInLate(allowance_option.include_in_late === 1);
      setIncludeInEarlyOut(allowance_option.include_in_early_out === 1);
      setIncludeInAbsent(allowance_option.include_in_absent === 1);
    }
  };

  const handleEntriesPerPageChange = (value) => {
    setEntriesPerPage(value);
    setCurrentPage(1);
  };
  const filteredAllowanceOptions = allowance_options.filter((b) =>
    b.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const entriesNum = parseInt(entriesPerPage);
  const totalPages = Math.ceil(filteredAllowanceOptions.length / entriesNum);
  const startIndex = (currentPage - 1) * entriesNum;
  const endIndex = startIndex + entriesNum;
  const currentAllowanceOptions = filteredAllowanceOptions.slice(
    startIndex,
    endIndex
  );

  return (
    <div className="p-0 m-0 bg-gray-100">
      <ToastContainer position="top-right" autoClose={3000} />
      <div className="overflow-hidden grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Table */}
        <div className="md:col-span-7 bg-white p-6 rounded-xl shadow">
          <CardTitle>Allowance Option List</CardTitle>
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
                  placeholder="Search allowance option..."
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
                  <TableHead>Allowance Option</TableHead>
                  <TableHead className="text-center">OT</TableHead>
                  <TableHead className="text-center">Late</TableHead>
                  <TableHead className="text-center">Early Out</TableHead>
                  <TableHead className="text-center">Absent</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {currentAllowanceOptions.length > 0 ? (
                  currentAllowanceOptions.map((allowance_option) => (
                    <TableRow key={allowance_option.id}>
                      <TableCell className="font-medium">{allowance_option.name}</TableCell>
                      <TableCell className="text-center">
                        {allowance_option.include_in_ot === 1 ? (
                          <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-850">Yes</span>
                        ) : (
                          <span className="text-gray-400 text-xs">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-center">
                        {allowance_option.include_in_late === 1 ? (
                          <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-850">Yes</span>
                        ) : (
                          <span className="text-gray-400 text-xs">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-center">
                        {allowance_option.include_in_early_out === 1 ? (
                          <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-850">Yes</span>
                        ) : (
                          <span className="text-gray-400 text-xs">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-center">
                        {allowance_option.include_in_absent === 1 ? (
                          <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-850">Yes</span>
                        ) : (
                          <span className="text-gray-400 text-xs">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <RowActions
                          onEdit={() =>
                            handleEditAllowanceOption(allowance_option.id)
                          }
                          onDelete={() =>
                            handleDeleteAllowanceOption(allowance_option.id)
                          }
                        />
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={2}
                      className="text-center py-8 text-muted-foreground"
                    >
                      No allowance options found matching your search.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {filteredAllowanceOptions.length > 0 && (
            <div className="flex items-center justify-between text-sm text-muted-foreground mt-4">
              <div>
                Showing {startIndex + 1} to{" "}
                {Math.min(endIndex, filteredAllowanceOptions.length)} of{" "}
                {filteredAllowanceOptions.length} entries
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
        <div className="md:col-span-5 bg-white p-6 rounded-xl shadow h-fit">
          <CardTitle>
            {editId ? "Edit Allowance Option" : "Create Allowance Option"}
          </CardTitle>
          <form className="space-y-4 mt-6" onSubmit={handleSubmit}>
            <div className="flex flex-col gap-1">
              <label className="text-sm text-gray-700 font-bold">
                Allowance Option Name
              </label>
              <Input
                type="text"
                placeholder="Enter Allowance Option Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            
            <div className="space-y-3 border-t border-gray-100 pt-4">
              <span className="text-sm font-bold text-gray-700 block mb-1">Additional Basics Settings</span>
              <p className="text-xs text-muted-foreground mb-3">Check where this allowance should act as part of the basic salary rate:</p>
              
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="include_in_ot"
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                  checked={includeInOt}
                  onChange={(e) => setIncludeInOt(e.target.checked)}
                />
                <label htmlFor="include_in_ot" className="text-sm text-gray-700 cursor-pointer select-none font-medium">
                  Include in Overtime (OT) rate
                </label>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="include_in_late"
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                  checked={includeInLate}
                  onChange={(e) => setIncludeInLate(e.target.checked)}
                />
                <label htmlFor="include_in_late" className="text-sm text-gray-700 cursor-pointer select-none font-medium">
                  Include in Late Deduction rate
                </label>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="include_in_early_out"
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                  checked={includeInEarlyOut}
                  onChange={(e) => setIncludeInEarlyOut(e.target.checked)}
                />
                <label htmlFor="include_in_early_out" className="text-sm text-gray-700 cursor-pointer select-none font-medium">
                  Include in Early Out Deduction rate
                </label>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="include_in_absent"
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                  checked={includeInAbsent}
                  onChange={(e) => setIncludeInAbsent(e.target.checked)}
                />
                <label htmlFor="include_in_absent" className="text-sm text-gray-700 cursor-pointer select-none font-medium">
                  Include in Absent (NoPay) rate
                </label>
              </div>
            </div>

            {editId && (
              <div className="flex justify-end pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setName("");
                    setIncludeInOt(false);
                    setIncludeInLate(false);
                    setIncludeInEarlyOut(false);
                    setIncludeInAbsent(false);
                    setEditId(null);
                  }}
                >
                  Cancel Edit
                </Button>
              </div>
            )}

            <div className="flex justify-center pt-2">
              <CustomButton
                label={editId ? "Update" : "Submit"}
                onClick={handleSubmit}
                color="blue"
                className="!px-4 !py-1 w-full"
              />
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default AllowanceOption;
