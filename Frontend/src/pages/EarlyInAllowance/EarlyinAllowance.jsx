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
      <Button size="icon" variant="ghost" className="w-8 h-8" onClick={onEdit}>
        <Pencil className="w-4 h-4" />
      </Button>
    )}
    {canDelete && (
      <Button size="icon" variant="ghost" className="w-8 h-8" onClick={onDelete}>
        <Trash2 className="w-4 h-4 text-red-600" />
      </Button>
    )}
  </div>
);

const EarlyInDeduction = () => {
  const [rules, setRules] = useState([]);
  const [startMin, setStartMin] = useState("");
  const [endMin, setEndMin] = useState("");
  const [amount, setAmount] = useState("");
  const [editId, setEditId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("25");
  const [currentPage, setCurrentPage] = useState(1);

  const { canView, canCreate, canEdit, canDelete, loading } = usePermissions();

  const fetchRules = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/early-in-deductions", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setRules(res.data);
    } catch (error) {
      toast.error("Failed to load early in rules.");
    }
  };

  useEffect(() => {
    fetchRules();
  }, []);

  const handleDelete = async (id) => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.delete(`/early-in-deductions/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Deleted successfully!");
      fetchRules();
    } catch (error) {
      toast.error("Unable to delete rule.");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const payload = {
      start_minutes: parseInt(startMin),
      end_minutes: endMin ? parseInt(endMin) : null,
      amount: parseFloat(amount),
    };

    try {
      const token = localStorage.getItem("authToken");

      if (editId) {
        await axios.put(`/early-in-deductions/${editId}`, payload, {
          headers: { Authorization: `Bearer ${token}` },
        });
        toast.success("Updated successfully!");
      } else {
        await axios.post("/early-in-deductions", payload, {
          headers: { Authorization: `Bearer ${token}` },
        });
        toast.success("Rule added successfully!");
      }

      setStartMin("");
      setEndMin("");
      setAmount("");
      setEditId(null);
      fetchRules();
    } catch (error) {
      toast.error("Something went wrong.");
    }
  };

  const handleEdit = (id) => {
    const rule = rules.find((r) => r.id === id);
    if (rule) {
      setEditId(rule.id);
      setStartMin(rule.start_minutes);
      setEndMin(rule.end_minutes || "");
      setAmount(rule.amount);
    }
  };

  const filtered = rules.filter(
    (r) =>
      r.start_minutes.toString().includes(searchTerm) ||
      (r.end_minutes && r.end_minutes.toString().includes(searchTerm)) ||
      r.amount.toString().includes(searchTerm)
  );

  const entriesNum = parseInt(entriesPerPage);
  const totalPages = Math.ceil(filtered.length / entriesNum);
  const startIndex = (currentPage - 1) * entriesNum;
  const currentData = filtered.slice(startIndex, startIndex + entriesNum);

  if (loading) return <div className="p-6 text-center">Loading...</div>;
  if (!canView('early_in_allowance')) return <div className="p-6 text-center text-gray-500">You do not have permission to view early ins.</div>;

  return (
    <div className="p-0 m-0">
      <ToastContainer position="top-right" autoClose={3000} />
      <SetupPageHeader
        title="Early In Allowance"
        description="Reward employees arriving before scheduled shifts with early-in attendance bonus incentives."
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">

        {/* Left Table */}
        <div className="p-4 bg-white shadow lg:col-span-7 md:p-6 rounded-xl">
          <CardTitle>Early In Rules (Minute Range)</CardTitle>

          <div className="flex flex-col justify-between gap-4 mt-4 md:flex-row">
            <div className="flex items-center gap-2">
              <span>Show:</span>
              <Select value={entriesPerPage} onValueChange={setEntriesPerPage}>
                <SelectTrigger className="w-20">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="5">5</SelectItem>
                  <SelectItem value="25">25</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                </SelectContent>
              </Select>
              <span>entries</span>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="absolute w-4 h-4 -translate-y-1/2 left-3 top-1/2" />
              <Input
                placeholder="Search minutes or amount..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          <div className="mt-4 overflow-y-auto overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Start Mins</TableHead>
                  <TableHead>End Mins</TableHead>
                  <TableHead>Amount</TableHead>
                  {(canEdit('early_in_allowance') || canDelete('early_in_allowance')) && (
                    <TableHead>Actions</TableHead>
                  )}
                </TableRow>
              </TableHeader>

              <TableBody>
                {currentData.length ? (
                  currentData.map((rule) => (
                    <TableRow key={rule.id}>
                      <TableCell>{rule.start_minutes} min</TableCell>
                      <TableCell>{rule.end_minutes ? `${rule.end_minutes} min` : "Above"}</TableCell>
                      <TableCell>Rs. {rule.amount}</TableCell>
                      {(canEdit('early_in_allowance') || canDelete('early_in_allowance')) && (
                        <TableCell>
                          <RowActions
                            onEdit={() => handleEdit(rule.id)}
                            onDelete={() => handleDelete(rule.id)}
                            canEdit={canEdit('early_in_allowance')}
                            canDelete={canDelete('early_in_allowance')}
                          />
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={4} className="py-6 text-center">
                      No rules found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        {/* Right Form */}
        {(canCreate('early_in_allowance') && !editId) || (canEdit('early_in_allowance') && editId) ? (
          <div className="lg:col-span-5 bg-white p-4 md:p-6 rounded-xl shadow">
            <CardTitle>{editId ? "Edit Rule" : "Create Early In Rule"}</CardTitle>
            <form className="space-y-4 mt-6" onSubmit={handleSubmit}>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-bold text-gray-700">Start Minutes</label>
                <Input
                  type="number"
                  placeholder="e.g. 15"
                  value={startMin}
                  onChange={(e) => setStartMin(e.target.value)}
                  required
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-sm font-bold text-gray-700">End Minutes (Optional)</label>
                <Input
                  type="number"
                  placeholder="Leave empty for 'Above'"
                  value={endMin}
                  onChange={(e) => setEndMin(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-sm font-bold text-gray-700">Amount</label>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="e.g. 200.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>

              <div className="flex justify-center pt-2">
                <CustomButton
                  label={editId ? "Update Rule" : "Save Rule"}
                  onClick={handleSubmit}
                  color="blue"
                  className="!px-6 py-2"
                />
              </div>
            </form>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default EarlyInDeduction;