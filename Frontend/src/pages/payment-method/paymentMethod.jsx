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

// ✅ Reusable RowActions component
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

const PaymentMethod = () => {
const [paymentMethods, setPaymentMethods] = useState([]);
const [name, setName] = useState("");
const [description, setDescription] = useState(""); // <-- THIS
const [editId, setEditId] = useState(null);
const [searchTerm, setSearchTerm] = useState("");
const [entriesPerPage, setEntriesPerPage] = useState("25");
const [currentPage, setCurrentPage] = useState(1);

const { canView, canCreate, canEdit, canDelete, loading } = usePermissions();


  // Fetch all payment methods
  const fetchPaymentMethods = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/payment-method", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setPaymentMethods(res.data);
    } catch (error) {
      toast.error("Failed to fetch payment methods");
      console.error(error);
    }
  };

  useEffect(() => {
    fetchPaymentMethods();
  }, []);

  // Delete payment method
  const handleDeletePaymentMethod = async (id) => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.delete(`/payment-method/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Payment Method deleted successfully!");
      fetchPaymentMethods();
    } catch (error) {
      toast.error("Failed to delete payment method");
      console.error(error);
    }
  };

  // Add or update payment method
  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem("authToken");
      const payload = { name, description };

      if (editId) {
        await axios.put(`/payment-method/${editId}`, payload, {
          headers: { Authorization: `Bearer ${token}` },
        });
        toast.success("Payment Method updated successfully!");
      } else {
        await axios.post("/payment-method", payload, {
          headers: { Authorization: `Bearer ${token}` },
        });
        toast.success("Payment Method added successfully!");
      }

      setName("");
      setDescription("");
      setEditId(null);
      fetchPaymentMethods();
    } catch (error) {
      toast.error("Something went wrong");
      console.error(error);
    }
  };

  // Populate form for editing
  const handleEditPaymentMethod = (id) => {
    const method = paymentMethods.find((m) => m.id === id);
    if (method) {
      setEditId(method.id);
      setName(method.name);
      setDescription(method.description || "");
    }
  };

  // Pagination
  const handleEntriesPerPageChange = (value) => {
    setEntriesPerPage(value);
    setCurrentPage(1);
  };

  const filteredMethods = paymentMethods.filter((m) =>
    (m.name || "").toLowerCase().includes(searchTerm.toLowerCase())
);


  const entriesNum = parseInt(entriesPerPage);
  const totalPages = Math.ceil(filteredMethods.length / entriesNum);
  const startIndex = (currentPage - 1) * entriesNum;
  const endIndex = startIndex + entriesNum;
  const currentMethods = filteredMethods.slice(startIndex, endIndex);

  if (loading) return <div className="p-6 text-center">Loading...</div>;
  if (!canView('payment_method')) return <div className="p-6 text-center text-gray-500">You do not have permission to view payment methods.</div>;

  return (
    <div className="p-0 m-0">
      <ToastContainer position="top-right" autoClose={3000} />
      <SetupPageHeader
        title="Payment Methods"
        description="Configure payroll disbursement channels including direct bank transfer, cash, and company cheque."
      />
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 overflow-hidden">
        {/* Table */}
        <div className="md:col-span-7 bg-white p-6 rounded-xl shadow">
          <CardTitle>Payment Method List</CardTitle>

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

            <div className="flex justify-end mb-4 w-full sm:w-auto">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                <Input
                  placeholder="Search Payment Method..."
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
                  <TableHead>Name</TableHead>
                  <TableHead>Description</TableHead>
                  {(canEdit('payment_method') || canDelete('payment_method')) && (
                    <TableHead className="w-[100px]">Actions</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {currentMethods.length > 0 ? (
                  currentMethods.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell>{m.name}</TableCell>
                      <TableCell>{m.description || "—"}</TableCell>
                      {(canEdit('payment_method') || canDelete('payment_method')) && (
                        <TableCell>
                          <RowActions
                            onEdit={() => handleEditPaymentMethod(m.id)}
                            onDelete={() => handleDeletePaymentMethod(m.id)}
                            canEdit={canEdit('payment_method')}
                            canDelete={canDelete('payment_method')}
                          />
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center py-8 text-muted-foreground">
                      No payment method found matching your search.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {filteredMethods.length > 0 && (
            <div className="flex items-center justify-between text-sm text-muted-foreground mt-4">
              <div>
                Showing {startIndex + 1} to {Math.min(endIndex, filteredMethods.length)} of{" "}
                {filteredMethods.length} entries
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

        {/* Form */}
        {(canCreate('payment_method') && !editId) || (canEdit('payment_method') && editId) ? (
          <div className="lg:col-span-5 bg-white p-4 md:p-6 rounded-xl shadow h-fit sticky top-6">
            <CardTitle>
              {editId ? "Edit Payment Method" : "Create Payment Method"}
            </CardTitle>
            <form className="space-y-4 mt-6" onSubmit={handleSubmit}>
              <div className="flex flex-col gap-1">
                <label className="text-sm text-gray-700 font-bold">Name</label>
                <Input
                  type="text"
                  placeholder="e.g. Bank Transfer"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm text-gray-700 font-bold">
                  Description <span className="font-normal text-muted-foreground">(Optional)</span>
                </label>
                <Input
                  type="text"
                  placeholder="e.g. Direct transfer to bank account"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="flex justify-end pt-2">
                <CustomButton
                  label={editId ? "Update" : "Save"}
                  type="submit"
                  color="blue"
                  className="!px-6"
                />
              </div>
            </form>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default PaymentMethod;
