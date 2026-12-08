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
import SetupPageHeader from "pages/PayrollSetup/SetupPageHeader";

const createEmptyRules = () =>
  Array.from({ length: 12 }, (_, i) => ({ month: i + 1, eligible_days: "" }));

const RowActions = ({ onEdit, onDelete, canEdit, canDelete }) => (
  <div className="flex items-center gap-1 sm:gap-2">
    {canEdit && (
      <Button
        size="icon"
        variant="ghost"
        className="h-10 w-10 md:h-8 md:w-8"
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
        className="h-10 w-10 md:h-8 md:w-8"
        onClick={onDelete}
        aria-label="Delete leave type"
      >
        <Trash2 className="h-4 w-4 text-red-600" />
      </Button>
    )}
  </div>
);

const LeaveType = () => {
  const { canView, canCreate, canEdit, canDelete, loading: permissionsLoading } = usePermissions();
  const [leave_types, setLeaveTypes] = useState([]);
  const [name, setName] = useState("");
  const [days, setDays] = useState("");
  const [editId, setEditId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState("25");
  const [currentPage, setCurrentPage] = useState(1);
  const formRef = useRef(null);

  const [isProrated, setIsProrated] = useState(false);
  const [monthlyRules, setMonthlyRules] = useState(createEmptyRules());

  const fetchLeaveTypes = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/leave-type", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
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
      const token = localStorage.getItem("authToken");
      await axios.delete(`/leave-type/${id}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      toast.success("Leave Type deleted successfully!");
      fetchLeaveTypes();
    } catch (error) {
      toast.error(
        "Deletion failed: This leave type is linked to existing leave records."
      );
      console.error(error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem("authToken");

      const payload = {
        name,
        days: isProrated ? 0 : days,
        is_prorated: isProrated,
        monthlyRules: isProrated ? monthlyRules : [],
      };

      if (editId) {
        await axios.put(`/leave-type/${editId}`, payload, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        toast.success("Leave Type updated successfully!");
      } else {
        await axios.post("/leave-type", payload, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        toast.success("Leave Type added successfully!");
      }
      setName("");
      setDays("");
      setIsProrated(false);
      setMonthlyRules(createEmptyRules());
      setEditId(null);
      fetchLeaveTypes();
    } catch (error) {
      toast.error(error.response?.data?.error || "Something went wrong.");
      console.error(error);
    }
  };

  const handleEditLeaveType = (id) => {
    const leave_type = leave_types.find((b) => b.id === id);
    if (leave_type) {
      setEditId(leave_type.id);
      setName(leave_type.name);
      setDays(leave_type.days);
      setIsProrated(!!leave_type.is_prorated);

      if (leave_type.proration && leave_type.proration.length > 0) {
        const rules = Array.from({ length: 12 }, (_, i) => {
          const monthNum = i + 1;
          const rule = leave_type.proration.find(
            (r) => (r.joining_month ?? r.eligible_from_month) === monthNum
          );
          return { month: monthNum, eligible_days: rule ? rule.eligible_days : "" };
        });
        setMonthlyRules(rules);
      } else {
        setMonthlyRules(createEmptyRules());
      }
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

  if (permissionsLoading) return null;
  if (!canView("leave_type")) {
    return (
      <div className="p-6 text-center text-gray-500">
        You do not have permission to view leave types.
      </div>
    );
  }

  const showActions = canEdit("leave_type") || canDelete("leave_type");

  // Shared by the desktop table and the mobile cards
  const renderDays = (leave_type) =>
    leave_type.is_prorated ? (
      <span className="inline-block whitespace-nowrap text-blue-600 font-bold uppercase text-[10px] bg-blue-50 px-2 py-1 rounded border border-blue-200">
        Prorated Rule
      </span>
    ) : (
      leave_type.days
    );

  const renderRowActions = (leave_type) => (
    <RowActions
      onEdit={() => handleEditLeaveType(leave_type.id)}
      onDelete={() => handleDeleteLeaveType(leave_type.id)}
      canEdit={canEdit("leave_type")}
      canDelete={canDelete("leave_type")}
    />
  );

  const emptyMessage = "No leave types found matching your search.";

  return (
    <div className="p-0 m-0">
      <ToastContainer position="top-right" autoClose={3000} />
      <SetupPageHeader
        title="Leave Types & Quotas"
        description="Set up annual, casual, medical, maternity, and unpaid leave policies and annual entitlement caps."
      />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-6">
        <div className="lg:col-span-7 bg-white p-4 md:p-6 rounded-xl shadow min-w-0">
          <CardTitle>Leave Type List</CardTitle>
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

          {/* Mobile: card list (below md) */}
          <div className="md:hidden mt-4">
            {currentLeaveTypes.length > 0 ? (
              <ul className="divide-y divide-gray-100 border rounded-lg">
                {currentLeaveTypes.map((leave_type) => (
                  <li key={leave_type.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1.5">
                        <p className="font-semibold text-gray-900 break-words">{leave_type.name}</p>
                        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
                          <span className="text-xs text-gray-400">Days per year:</span>
                          {renderDays(leave_type)}
                        </div>
                      </div>
                      {showActions && <div className="shrink-0">{renderRowActions(leave_type)}</div>}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-center py-8 text-sm text-muted-foreground">{emptyMessage}</p>
            )}
          </div>

          {/* Desktop / tablet: table (md and up) */}
          <div className="hidden md:block overflow-x-auto mt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Leave Type</TableHead>
                  <TableHead>Days Per Year</TableHead>
                  {showActions && <TableHead>Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {currentLeaveTypes.length > 0 ? (
                  currentLeaveTypes.map((leave_type) => (
                    <TableRow key={leave_type.id}>
                      <TableCell className="break-words">{leave_type.name}</TableCell>
                      <TableCell>{renderDays(leave_type)}</TableCell>
                      {showActions && <TableCell>{renderRowActions(leave_type)}</TableCell>}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={showActions ? 3 : 2}
                      className="text-center py-8 text-muted-foreground"
                    >
                      {emptyMessage}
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

        {(canCreate("leave_type") || (editId && canEdit("leave_type"))) && (
          <div
            ref={formRef}
            className="lg:col-span-5 bg-white p-4 md:p-6 rounded-xl shadow lg:self-start scroll-mt-4 min-w-0"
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

              <div className="flex items-center gap-2 bg-blue-50/50 p-2.5 rounded-lg border border-blue-100">
                <input
                  type="checkbox"
                  id="prorate"
                  checked={isProrated}
                  onChange={(e) => setIsProrated(e.target.checked)}
                  className="w-4 h-4 shrink-0 text-blue-600 rounded focus:ring-blue-500"
                />
                <label htmlFor="prorate" className="text-sm font-semibold text-blue-800 cursor-pointer">
                  Prorate by Joining Month
                </label>
              </div>

              {!isProrated ? (
                <div className="flex flex-col gap-1">
                  <label className="text-sm text-gray-700 font-bold">Days Per Year (Fixed)</label>
                  <Input
                    type="number"
                    placeholder="Enter Days Per Year"
                    value={days}
                    onChange={(e) => setDays(e.target.value)}
                    className="text-base sm:text-sm"
                    required={!isProrated}
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="text-sm text-gray-700 font-bold">Monthly Eligible Count Rule</label>
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-3 gap-2 p-3 bg-gray-50 rounded-lg border border-gray-200">
                    {monthlyRules.map((rule, idx) => (
                      <div key={idx} className="space-y-1 min-w-0">
                        <label className="text-[10px] uppercase text-gray-500 font-bold">
                          {new Date(2000, idx).toLocaleString("default", { month: "short" })}
                        </label>
                        <Input
                          type="number"
                          className="h-10 sm:h-8 text-base sm:text-xs font-bold w-full"
                          value={rule.eligible_days}
                          onChange={(e) => {
                            const newRules = [...monthlyRules];
                            newRules[idx] = { ...newRules[idx], eligible_days: e.target.value };
                            setMonthlyRules(newRules);
                          }}
                          placeholder="Days"
                          required={isProrated}
                        />
                      </div>
                    ))}
                  </div>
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
        )}
      </div>
    </div>
  );
};

export default LeaveType;