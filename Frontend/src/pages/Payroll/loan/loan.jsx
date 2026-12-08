import React, { useState, useEffect, useRef } from "react";
import { usePageHeader } from "components/AppPageHeader";
import axios from "api/axios";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import Breadcrumb from "components/ui/Breadcrumb";
import { Textarea } from "components/ui/Textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "components/ui/Tabs";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "components/ui/Table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, } from "components/ui/Select";
import { Card, CardContent, CardHeader, CardTitle } from "components/ui/Card";
import { Plus, Search, Pencil, Power, Trash2, Eye, Banknote, } from "lucide-react";
import { useNavigate } from "react-router-dom";
import StatsCards from "./loantabs/StatsCards";
import LoanApprovalForm from "./approved-loan";
import LoanView from "./view-loan";
import LoanEdit from "./edit-loan";
import { confirmAlert } from "react-confirm-alert";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "components/ui/Dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, } from "components/ui/Form";
import { useForm } from "react-hook-form";
import LoanPaymentDashboard from "./LoanPaymentDashboard";
import { DatePicker } from "components/ui/DatePicker";
import { format } from "date-fns";

const RowActions = ({ loan,
  onEdit,
  onAction,
  onDelete,
  onView,
  onPayment,
  context = "loan",
  onViewPayment,
}) => {
  const status = loan.status?.toLowerCase();
  const isEditable = status === "pending" || status === "rejected";
  const isApproved = status === "approved";

  return (
    <div className="flex items-center gap-2">
      {/* Loan Tab Actions */}
      {context === "loan" && (
        <>
          {isEditable && (
            <Button
              size="icon"
              variant="ghost"
              className="w-8 h-8"
              onClick={onEdit}
              title="Edit Loan"
            >
              <Pencil className="w-4 h-4" />
            </Button>
          )}

          {status === "pending" && (
            <Button
              size="icon"
              variant="ghost"
              onClick={() => onAction(loan)}
              title="Approve/Reject"
            >
              <Power className="w-4 h-4 text-green-600 hover:text-green-800" />
            </Button>
          )}

          <Button
            size="icon"
            variant="ghost"
            className="w-8 h-8 text-blue-600 hover:text-blue-800"
            onClick={() => onView(loan)}
            title="View Loan"
          >
            <Eye className="w-4 h-4" />
          </Button>

          <Button
            size="icon"
            variant="ghost"
            className="w-8 h-8 text-red-600 hover:text-red-800"
            onClick={onDelete}
            title="Delete Loan"
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </>
      )}

      {/* Loan Payment Tab Actions */}
      {context === "payment" && (
        <>
          {isApproved && (
            <Button
              size="icon"
              variant="ghost"
              className="w-8 h-8 text-yellow-600 hover:text-yellow-800"
              onClick={onPayment}
              title="Loan Payment"
            >
              <Banknote className="w-4 h-4" />
            </Button>
          )}
          {isApproved && (
            <Button
              size="icon"
              variant="ghost"
              className="w-8 h-8 text-blue-600 hover:text-blue-800"
              onClick={onViewPayment}
              title="View Loan"
            >
              <Eye className="w-4 h-4" />
            </Button>
          )}
        </>
      )}
    </div>
  );
};

export default function Loan() {
  const getMonthFromDate = (dateValue) => {
    if (!dateValue) return null;
    const d = new Date(dateValue);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleString("default", { month: "short", year: "numeric" });
  };

  const [loans, setLoans] = useState([]);
  const [showAction, setShowAction] = useState(false);
  const [selectedLoan, setSelectedLoan] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [showView, setShowView] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [entriesPerPage, setEntriesPerPage] = useState("10");
  const [currentPage, setCurrentPage] = useState(1);
  const pendingCount = loans.filter((loan) => loan.status === "pending").length;
  const [activeView, setActiveView] = useState("loan");
  const navigate = useNavigate();
  const [installments, setInstallments] = useState([]);
  const [selectedInstallment, setSelectedInstallment] = useState(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isPaymentModalViewOpen, setIsPaymentModalViewOpen] = useState(false);
  const [approvedLoans, setApprovedLoans] = useState([]);
  const [paymentHistory, setPaymentHistory] = useState([]);

  //View Payment
  const handleViewPayment = async (loan) => {
    setSelectedLoan(loan);
    try {
      const res = await axios.get(
        `/payroll/loan/${loan.id}/payments`
      );
      setPaymentHistory(res.data);
      setIsPaymentModalViewOpen(true);
    } catch (err) {
      console.error("Error fetching payments:", err);
    }
  };

  // Fetch loans approved
  useEffect(() => {
    const fetchLoansPayment = async () => {
      try {

        const approved = await axios.get(
          "/payroll/loan/approved"
        );
        console.log("Approved Loans", approved.data);

        setApprovedLoans(approved.data);
      } catch (error) {
        console.error(error);
      }
    };
    fetchLoansPayment();
    fetchLoans();
  }, []);

  //Payment Form
  const paymentForm = useForm({
    defaultValues: {
      reference_no: "",
      payment_date: "",
      amount: "",
      employee_id: "",
      loan_id: "",
      payment_source: "Salary", // Default to Salary
    },
  });



  // Reset to page 1 if search or entriesPerPage change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, entriesPerPage]);

  // Fetch all loans

  const fetchLoans = async () => {
    try {
      const res = await axios.get("/payroll/loan");
      setLoans(res.data);
    } catch (err) {
      toast.error("Failed to load loans");
    }
  };
  const handleView = (loan) => {
    setSelectedLoan(loan);
    setShowView(true);
  };
  const handleEdit = (loan) => {
    setSelectedLoan(loan);
    setShowEdit(true);
  };

  const [installmentSchedule, setInstallmentSchedule] = useState([]);

  const handlePayment = async (loan) => {
    setSelectedLoan(loan);
    try {
      const res = await axios.get(`/payroll/loan/${loan.id}/installments`);
      setInstallmentSchedule(res.data);
    } catch (err) {
      console.error("Failed to fetch schedule");
      setInstallmentSchedule([]);
    }
    setIsPaymentModalOpen(true);
  };

  const filteredLoans = loans.filter((loan) => {
    const kw = searchTerm.toLowerCase();
    const searchableFields = [
      loan.employeeFirstName,
      loan.employeeLastName,
      loan.loanOptionName,
      loan.employeeId,
      loan.loanOptionId,
      loan.loanID,
    ];
    return searchableFields.some((field) =>
      String(field ?? "").toLowerCase().includes(kw)
    );
  });
  const handleLoanAction = async (updatedLoan) => {
    try {
      await axios.post(
        `/payroll/loan/action/${updatedLoan.id}`,
        {
          status: updatedLoan.status,
          note: updatedLoan.note,
          approvedBy: "Admin",
        }
      );

      setLoans((prev) =>
        prev.map((loan) =>
          loan.id === updatedLoan.id ? { ...loan, ...updatedLoan } : loan
        )
      );

      toast.success(`Loan ${updatedLoan.status} successfully.`);
      setShowAction(false);
    } catch (err) {
      toast.error("Failed to update loan.");
    }
  };

  const entriesNum = parseInt(entriesPerPage, 10);
  const totalPages = Math.ceil(filteredLoans.length / entriesNum);
  const startIndex = (currentPage - 1) * entriesNum;
  const endIndex = startIndex + entriesNum;
  const currentLoans = filteredLoans.slice(startIndex, endIndex);

  const handleCreateLoan = () => navigate("/payroll/loan/create-loan");
  const handleEntriesPerPageChange = (value) => setEntriesPerPage(value);

  // Get status badge
  const getStatusBadge = (status) => {
    const statusMap = {
      approved: "bg-green-100 text-green-700",
      pending: "bg-yellow-100 text-yellow-700",
      rejected: "bg-red-100 text-red-700",
    };
    return (
      <span
        className={`px-2 py-1 rounded-full text-xs font-medium ${statusMap[status] || "bg-gray-100 text-gray-700"
          }`}
      >
        {status || "-"}
      </span>
    );
  };

  const handleDelete = (id) => {
    confirmAlert({
      customUI: ({ onClose }) => (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-[400px] p-6">
            <h2 className="text-xl font-semibold text-red-600">
              Confirm Deletion
            </h2>
            <p className="mt-2 text-gray-700">
              Are you sure you want to delete this Loan?
            </p>
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={onClose}
                className="px-4 py-2 font-medium text-gray-800 bg-gray-100 rounded-lg hover:bg-gray-200"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  axios
                    .delete(`/payroll/loan/${id}`)
                    .then(() => {
                      toast.success("Loan Deleted Successfully");
                      // fetchLoans();
                      onClose();
                    })
                    .catch(() => {
                      toast.error("Delete failed");
                      onClose();
                    });
                }}
                className="px-4 py-2 font-medium text-white bg-red-600 rounded-lg hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      ),
    });
  };

  usePageHeader(
    {
      actions: (
        <button
          type="button"
          onClick={handleCreateLoan}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm transition-all active:scale-[0.98]"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span className="whitespace-nowrap">Apply Loan</span>
        </button>
      ),
    },
    []
  );

  return (
    <div className="space-y-4 overflow-x-hidden">
      <ToastContainer position="top-right" autoClose={3000} />
      <StatsCards
        pendingCount={loans.filter((l) => l.status === "pending").length}
        totalLoans={loans.length}
        activeLoans={loans.filter((l) => l.status === "approved").length}
        totalAmount={loans.reduce((sum, l) => sum + Number(l.loanAmount), 0)}
      />
      {/* Tab */}
      <Tabs value={activeView} onValueChange={setActiveView} className="w-full space-y-4">
        <TabsList className="grid w-full sm:w-fit grid-cols-2 h-auto">
          <TabsTrigger value="loan">
            Loan Management
          </TabsTrigger>

          <TabsTrigger value="loanPayment">
            Loan Payment Dashboard
          </TabsTrigger>
        </TabsList>

        {/* -------- Loan Management -------- */}
        <TabsContent value="loan" className="space-y-6">
          <Card>
            <CardContent className="space-y-4 pt-5">
              {/* Action Bar */}
              <div className="flex flex-col justify-between gap-4 sm:flex-row">
                <div className="flex items-center gap-2">
                  <span className="text-sm">Show:</span>
                  <Select
                    value={entriesPerPage}
                    onValueChange={handleEntriesPerPageChange}
                  >
                    <SelectTrigger className="w-20">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="5">5</SelectItem>
                      <SelectItem value="10">10</SelectItem>
                      <SelectItem value="25">25</SelectItem>
                      <SelectItem value="50">50</SelectItem>
                    </SelectContent>
                  </Select>
                  <span className="text-sm">entries</span>
                </div>

                <div className="relative w-full sm:w-auto">
                  <Search className="absolute w-4 h-4 -translate-y-1/2 left-3 top-1/2" />
                  <Input
                    placeholder="Search loan..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full sm:w-64 pl-10"
                  />
                </div>
              </div>

              {/* Loan Table Desktop View */}
              <div className="hidden lg:block overflow-x-auto border rounded-md">
                <Table className="min-w-[900px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead></TableHead>
                      <TableHead>Employee</TableHead>
                      <TableHead>Loan ID</TableHead>
                      <TableHead>Loan Type</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Installments</TableHead>
                      <TableHead>Interest</TableHead>
                      <TableHead>Applicable From</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {currentLoans.length > 0 ? (
                      currentLoans.map((loan, index) => {
                        const serialNumber = startIndex + index + 1;

                        return (
                          <TableRow key={loan.id}>
                            <TableCell>{serialNumber}</TableCell>
                            <TableCell>
                              {loan.employeeFirstName} {loan.employeeLastName} ({loan.employeeId})
                            </TableCell>
                            <TableCell>{loan.loanID}</TableCell>
                            <TableCell>{loan.loanOptionName}</TableCell>
                            <TableCell>
                              Rs.{Number(loan.loanAmount).toLocaleString()}
                            </TableCell>
                            <TableCell>{loan.installments}</TableCell>
                            <TableCell>{loan.interestApplicable}</TableCell>
                            <TableCell>
                              {loan.applicableFrom
                                ? new Date(loan.applicableFrom).toLocaleDateString("en-CA")
                                : "-"}
                            </TableCell>
                            <TableCell>{getStatusBadge(loan.status)}</TableCell>
                            <TableCell>
                              <RowActions
                                loan={loan}
                                onEdit={() => handleEdit(loan)}
                                onAction={(loan) => {
                                  setSelectedLoan(loan);
                                  setShowAction(true);
                                }}
                                onDelete={() => handleDelete(loan.id, loan.status)}
                                onView={() => handleView(loan)}
                                context="loan"
                              />
                            </TableCell>
                          </TableRow>
                        );
                      })
                    ) : (
                      <TableRow>
                        <TableCell colSpan={10} className="py-8 text-center">
                          No loans found.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Loan Mobile Card View */}
              <div className="lg:hidden flex flex-col gap-4">
                {currentLoans.length > 0 ? (
                  currentLoans.map((loan, index) => {
                    const serialNumber = startIndex + index + 1;
                    return (
                      <div key={loan.id} className="border rounded-md p-4 space-y-3 bg-white shadow-sm">
                        <div className="flex justify-between items-start gap-2">
                          <div className="min-w-0">
                            <p className="text-xs text-muted-foreground mb-1">Employee & Loan ID</p>
                            <p className="font-medium text-sm text-slate-900 truncate">
                              {loan.employeeFirstName} {loan.employeeLastName} ({loan.employeeId})
                            </p>
                            <p className="text-xs font-mono text-slate-500 mt-0.5">ID: {loan.loanID}</p>
                          </div>
                          <div className="text-right flex flex-col items-end gap-2 shrink-0">
                            {getStatusBadge(loan.status)}
                            <RowActions
                              loan={loan}
                              onEdit={() => handleEdit(loan)}
                              onAction={(loan) => {
                                setSelectedLoan(loan);
                                setShowAction(true);
                              }}
                              onDelete={() => handleDelete(loan.id, loan.status)}
                              onView={() => handleView(loan)}
                              context="loan"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t">
                          <div>
                            <p className="text-xs text-muted-foreground mb-1">Loan Type</p>
                            <p className="font-medium text-sm">{loan.loanOptionName}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs text-muted-foreground mb-1">Amount</p>
                            <p className="font-bold text-base text-blue-600">
                              Rs.{Number(loan.loanAmount).toLocaleString()}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-2 border-t">
                          <div>
                            <p className="text-xs text-muted-foreground mb-1">Installments</p>
                            <p className="font-medium text-sm">{loan.installments}</p>
                          </div>
                          <div className="text-center">
                            <p className="text-xs text-muted-foreground mb-1">Interest</p>
                            <p className="font-medium text-sm">{loan.interestApplicable}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs text-muted-foreground mb-1">Applicable From</p>
                            <p className="font-medium text-sm">
                              {loan.applicableFrom ? new Date(loan.applicableFrom).toLocaleDateString("en-CA") : "-"}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-8 text-center text-muted-foreground border rounded-md border-dashed">
                    No loans found.
                  </div>
                )}
              </div>

              {/* Pagination */}
              {filteredLoans.length > 0 && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-sm">
                  <div>
                    Showing {startIndex + 1} to{" "}
                    {Math.min(endIndex, filteredLoans.length)} of{" "}
                    {filteredLoans.length} entries
                  </div>
                  {totalPages > 1 && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setCurrentPage((p) => Math.max(1, p - 1))
                        }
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
                        onClick={() =>
                          setCurrentPage((p) => Math.min(totalPages, p + 1))
                        }
                        disabled={currentPage === totalPages}
                      >
                        Next
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* -------- Loan Payment Dashboard -------- */}
        <TabsContent value="loanPayment" className="space-y-6">
          <LoanPaymentDashboard
            approvedLoans={approvedLoans}
            refreshApprovedLoans={async () => {
              const res = await axios.get("/payroll/loan/approved");
              setApprovedLoans(res.data);
            }}
            searchTerm={searchTerm}
            entriesPerPage={entriesPerPage}
            onEntriesChange={handleEntriesPerPageChange}
            onSearchChange={setSearchTerm}
          />
        </TabsContent>
      </Tabs>

      {/* Loan Payment Form */}
      <Dialog open={isPaymentModalOpen} onOpenChange={setIsPaymentModalOpen}>
        <DialogContent className="w-[95vw] sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base sm:text-lg break-words">Record Loan Payment - {selectedLoan?.loanID}</DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* Left: Loan Summary */}
            <div className="space-y-4">
              <div className="p-5 bg-blue-50 rounded-xl">
                <h3 className="mb-4 text-lg font-bold">Loan Summary</h3>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between gap-2"><span>Employee:</span><span className="font-medium text-right">{selectedLoan?.employeeFirstName} {selectedLoan?.employeeLastName}</span></div>
                  <div className="flex justify-between gap-2"><span>Original Amount:</span><span>Rs. {Number(selectedLoan?.loanAmount).toLocaleString()}</span></div>
                  <div className="flex justify-between gap-2"><span>Monthly Due:</span><span>Rs. {Number(selectedLoan?.monthlyPayment).toLocaleString()}</span></div>
                  <div className="flex justify-between gap-2 text-lg font-bold text-red-600">
                    <span>Remaining:</span>
                    <span>Rs. {Number(selectedLoan?.remainingBalance || 0).toLocaleString()}</span>
                  </div>
                </div>
              </div>

              <Button
                className="w-full bg-indigo-600 hover:bg-indigo-700"
                onClick={() => paymentForm.setValue("amount", selectedLoan?.remainingBalance)}
              >
                Pay Full Remaining Balance
              </Button>
            </div>

            {/* Right: Payment Form */}
            <div className="md:col-span-1 border-t pt-6 md:border-t-0 md:border-l md:pl-6 md:pt-0">
              {/* Visualizer Grid */}
              <div className="mb-6">
                <h3 className="mb-3 text-sm font-semibold text-gray-500 uppercase tracking-wider">Installment Status</h3>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[200px] overflow-y-auto pr-2">
                  {installmentSchedule.map((inst) => {
                    let colorClass = "bg-gray-100 border-gray-200 text-gray-500"; // Pending
                    if (inst.status === 'paid') colorClass = "bg-green-100 border-green-200 text-green-700";
                    if (inst.status === 'partial') colorClass = "bg-yellow-50 border-yellow-200 text-yellow-700";

                    return (
                      <div key={inst.installmentNumber} className={`p-2 rounded border text-center text-xs flex flex-col justify-center items-center ${colorClass}`}>
                        <span className="font-bold mb-1">#{inst.installmentNumber}</span>
                        <span className="text-[10px] opacity-80">{inst.month}</span>
                        <span className="font-semibold mt-1">{Number(inst.paidAmount).toLocaleString()} / {Number(inst.expectedAmount).toLocaleString()}</span>
                      </div>
                    )
                  })}
                </div>
                {installmentSchedule.length === 0 && <p className="text-xs text-gray-400 italic">No schedule available.</p>}
              </div>

              <div className="border-t pt-4">
                <Form {...paymentForm}>
                  <form
                    onSubmit={paymentForm.handleSubmit(async (values) => {
                      if (values.amount > selectedLoan.remainingBalance) {
                        toast.error("Amount cannot exceed remaining balance");
                        return;
                      }

                      try {
                        const selectedMonth =
                          getMonthFromDate(values.payment_date) ||
                          installmentSchedule.find((i) => i.status !== "paid")?.month;

                        await axios.post("/payroll/loan/payment/record", {
                          loan_id: selectedLoan.id,
                          payment_date: values.payment_date,
                          payment_amount: values.amount,
                          reference_no: values.reference_no || `PAY-${Date.now()}`,
                          remarks: values.remarks,
                          payment_source: values.payment_source,
                          month: selectedMonth,
                        });

                        toast.success("Payment recorded!");
                        // Refresh approved loans & Schedule
                        const res = await axios.get("/payroll/loan/approved");
                        setApprovedLoans(res.data);

                        // Refresh schedule to show green
                        const schedRes = await axios.get(`/payroll/loan/${selectedLoan.id}/installments`);
                        setInstallmentSchedule(schedRes.data);

                        // Close logic if needed, or keep open to see effect
                        // setIsPaymentModalOpen(false); 
                      } catch (err) {
                        toast.error("Payment failed");
                      }
                    })}
                    className="space-y-4"
                  >
                    <FormField
                      control={paymentForm.control}
                      name="amount"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Payment Amount <span className="text-red-500">*</span></FormLabel>
                          <FormControl>
                            <Input type="number" placeholder="5000" {...field} />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={paymentForm.control}
                      name="payment_date"
                      render={({ field }) => (
                        <FormItem className="flex flex-col">
                          <FormLabel>Date</FormLabel>
                          <DatePicker
                            date={field.value ? new Date(field.value) : undefined}
                            setDate={(date) => field.onChange(date ? format(date, "yyyy-MM-dd") : "")}
                          />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={paymentForm.control}
                      name="payment_source"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Source</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Cash">Cash</SelectItem>
                              <SelectItem value="Salary">Salary Deduction</SelectItem>
                              <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                            </SelectContent>
                          </Select>
                        </FormItem>
                      )}
                    />

                    <div className="flex flex-col sm:flex-row gap-3 pt-2">
                      <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setIsPaymentModalOpen(false)}>
                        Close
                      </Button>
                      <Button type="submit" className="bg-green-600 flex-1 w-full sm:w-auto">
                        Record Payment
                      </Button>
                    </div>
                  </form>
                </Form>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={isPaymentModalViewOpen} onOpenChange={setIsPaymentModalViewOpen}>
        <DialogContent className="w-[95vw] sm:max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base sm:text-lg break-words">Payment History - {selectedLoan?.loanID}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
              <div className="p-4 bg-green-100 rounded"><p className="text-sm">Total Paid</p><p className="text-2xl font-bold text-green-700">Rs. {Number(paymentHistory.loan?.totalPaid || 0).toLocaleString()}</p></div>
              <div className="p-4 bg-red-100 rounded"><p className="text-sm">Remaining</p><p className="text-2xl font-bold text-red-700">Rs. {Number(paymentHistory.loan?.remainingBalance || 0).toLocaleString()}</p></div>
              <div className="p-4 bg-blue-100 rounded"><p className="text-sm">Monthly</p><p className="text-2xl font-bold">Rs. {Number(paymentHistory.loan?.monthlyPayment).toLocaleString()}</p></div>
            </div>

            <div className="overflow-x-auto border rounded-md">
              <Table className="min-w-[500px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead>Reference</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paymentHistory.payments?.map(p => (
                    <TableRow key={p.payment_date}>
                      <TableCell>{new Date(p.payment_date).toLocaleDateString()}</TableCell>
                      <TableCell className="font-semibold text-green-600">Rs. {Number(p.payment_amount).toLocaleString()}</TableCell>
                      <TableCell>{p.payment_source}</TableCell>
                      <TableCell>{p.reference_no}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {showAction && selectedLoan && (
        <LoanApprovalForm
          loan={selectedLoan}
          onClose={() => setShowAction(false)}
          onSubmit={handleLoanAction}
        />
      )}
      {/* Loan View */}
      {showView && selectedLoan && (
        <LoanView loan={selectedLoan} onClose={() => setShowView(false)} />
      )}
      {/* Loan Edit */}
      {showEdit && selectedLoan && (
        <LoanEdit
          loan={selectedLoan}
          onClose={() => setShowEdit(false)}
          onSubmit={(updatedLoan) => {
            setLoans((prev) =>
              prev.map((l) =>
                l.id === updatedLoan.id ? { ...l, ...updatedLoan } : l
              )
            );
          }}
        />
      )}
    </div>
  );
}