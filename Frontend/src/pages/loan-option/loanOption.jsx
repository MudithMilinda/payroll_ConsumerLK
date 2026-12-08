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

const LoanOption = () => {
  const [loan_options, setLoanOptions] = useState([]);
  const [name, setName] = useState("");
  const [editId, setEditId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("25");
  const [currentPage, setCurrentPage] = useState(1);

  const { canView, canCreate, canEdit, canDelete, loading } = usePermissions();

  const fetchLoanOptions = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/loan-option",{
         headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setLoanOptions(res.data);
    } catch (error) {
      toast.error("Failed to load loan option.");
      console.error(error);
    }
  };

  useEffect(() => {
    fetchLoanOptions();
  }, []);

  const handleDeleteLoanOption = async (id) => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.delete(`/loan-option/${id}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      toast.success("Loan Option deleted successfully!");
      fetchLoanOptions();
    } catch (error) {
      toast.error("Failed to delete loan option");
      console.error(error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
       const token = localStorage.getItem("authToken");
      if (editId) {
        await axios.put(`/loan-option/${editId}`, { name } ,{
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });
        toast.success("Loan Option updated successfully!");
      } else {
        await axios.post("/loan-option", { name },{
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });
        toast.success("Loan Option added successfully!");
      }
      setName("");
      setEditId(null);
      fetchLoanOptions();
    } catch (error) {
      toast.error("Something went wrong.");
      console.error(error);
    }
  };

  const handleEditLoanOption = (id) => {
    const loan_option = loan_options.find((b) => b.id === id);
    if (loan_option) {
      setEditId(loan_option.id);
      setName(loan_option.name);
    }
  };

  const handleEntriesPerPageChange = (value) => {
    setEntriesPerPage(value);
    setCurrentPage(1);
  };

  const filteredLoanOptions = loan_options.filter((b) =>
    b.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const entriesNum = parseInt(entriesPerPage);
  const totalPages = Math.ceil(filteredLoanOptions.length / entriesNum);
  const startIndex = (currentPage - 1) * entriesNum;
  const endIndex = startIndex + entriesNum;
  const currentLoanOptions = filteredLoanOptions.slice(startIndex, endIndex);

  if (loading) return <div className="p-6 text-center">Loading...</div>;
  if (!canView('loan_option')) return <div className="p-6 text-center text-gray-500">You do not have permission to view loan options.</div>;

  return (
    <div className="p-0 m-0">
      <ToastContainer position="top-right" autoClose={3000} />
      <SetupPageHeader
        title="Loan Types & Plans"
        description="Define staff loan schemes, interest calculation models, installment limits, and maximum ceilings."
      />
      <div className="overflow-hidden grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Table */}
        <div className="md:col-span-7 bg-white p-6 rounded-xl shadow">
          <CardTitle>Loan Option List</CardTitle>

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

            <div className="flex justify-end mb-4 sm:mb-0 ml-auto w-full sm:w-auto">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                <Input
                  placeholder="Search loan options..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
          </div>

          <div className="max-h-[340px] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Loan Option</TableHead>
                  {(canEdit('loan_option') || canDelete('loan_option')) && (
                    <TableHead>Actions</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {currentLoanOptions.length > 0 ? (
                  currentLoanOptions.map((loan_option) => (
                    <TableRow key={loan_option.id}>
                      <TableCell>{loan_option.name}</TableCell>
                      {(canEdit('loan_option') || canDelete('loan_option')) && (
                        <TableCell>
                          <RowActions
                            onEdit={() => handleEditLoanOption(loan_option.id)}
                            onDelete={() =>
                              handleDeleteLoanOption(loan_option.id)
                            }
                            canEdit={canEdit('loan_option')}
                            canDelete={canDelete('loan_option')}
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
                      No loan option found matching your search.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {filteredLoanOptions.length > 0 && (
            <div className="flex items-center justify-between text-sm text-muted-foreground mt-4">
              <div>
                Showing {startIndex + 1} to{" "}
                {Math.min(endIndex, filteredLoanOptions.length)} of{" "}
                {filteredLoanOptions.length} entries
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
        {(canCreate('loan_option') && !editId) || (canEdit('loan_option') && editId) ? (
          <div className="md:col-span-5 bg-white p-6 rounded-xl shadow h-[300px]">
            <CardTitle>
              {editId ? "Edit Loan Option" : "Create Loan Option"}
            </CardTitle>
            <form className="space-y-4 mt-10" onSubmit={handleSubmit}>
              <div className="flex flex-col gap-1">
                <label className="text-sm text-gray-700 font-bold">
                  Loan Option Name
                </label>
                <Input
                  type="text"
                  placeholder="Enter Loan Option Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="flex justify-center gap-3">
                {editId && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setEditId(null);
                      setName("");
                    }}
                    className="!px-4 !py-1"
                  >
                    Cancel
                  </Button>
                )}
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

export default LoanOption;
