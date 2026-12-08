// src/components/payroll/LoanPaymentDashboard.jsx
import React, { useEffect, useState } from "react";
import axios from "api/axios";
import { toast } from "react-toastify";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "components/ui/Select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "components/ui/Dialog";
import { Form, FormControl, FormField, FormItem, FormLabel } from "components/ui/Form";
import { useForm } from "react-hook-form";
import { Card, CardContent, CardHeader, CardTitle } from "components/ui/Card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "components/ui/Table";
import { Search, Banknote, Eye } from "lucide-react";

const RowActions = ({ loan, onPayment, onViewPayment }) => (
  <div className="flex items-center gap-2">
    {loan.remainingBalance > 0 && (
      <>
        <Button
          size="icon"
          variant="ghost"
          className="w-8 h-8 text-yellow-600 hover:text-yellow-800"
          onClick={onPayment}
          title="Record Payment"
        >
          <Banknote className="w-4 h-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="w-8 h-8 text-blue-600 hover:text-blue-800"
          onClick={onViewPayment}
          title="View Payments"
        >
          <Eye className="w-4 h-4" />
        </Button>
      </>
    )}
  </div>
);

export default function LoanPaymentDashboard({
  approvedLoans = [],
  refreshApprovedLoans,
  searchTerm,
  entriesPerPage,
  onEntriesChange,
  onSearchChange,
}) {
  const getMonthFromDate = (dateValue) => {
    if (!dateValue) return null;
    const d = new Date(dateValue);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleString("default", { month: "short", year: "numeric" });
  };

  const toLocalDateInput = (value) => {
    if (!value) return "";
    const date = value instanceof Date ? value : new Date(value);
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  const [selectedLoan, setSelectedLoan] = useState(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isPaymentViewOpen, setIsPaymentViewOpen] = useState(false);
  const [paymentHistory, setPaymentHistory] = useState({ payments: [], loan: {} });

  const paymentForm = useForm({
    defaultValues: {
      amount: "",
      payment_date: toLocalDateInput(new Date()),
      payment_source: "Salary",
      reference_no: "",
      remarks: "",
    },
  });

  const [installmentSchedule, setInstallmentSchedule] = useState([]);
  const [loanDeductionMode, setLoanDeductionMode] = useState("manual");

  useEffect(() => {
    const fetchLoanDeductionMode = async () => {
      try {
        const { data } = await axios.get("/company");
        setLoanDeductionMode(data?.data?.loan_deduction_mode === "auto" ? "auto" : "manual");
      } catch (err) {
        console.error("Failed to load loan deduction mode", err);
      }
    };
    fetchLoanDeductionMode();
  }, []);

  const handlePayment = async (loan) => {
    setSelectedLoan(loan);
    try {
      const res = await axios.get(`/payroll/loan/${loan.id}/installments`);
      setInstallmentSchedule(res.data);
    } catch (err) {
      console.error("Failed to fetch schedule", err);
      setInstallmentSchedule([]);
    }
    setIsPaymentModalOpen(true);
    paymentForm.reset({
      amount: "",
      payment_date: toLocalDateInput(new Date()),
      payment_source: "Salary",
      reference_no: "",
      remarks: "",
    });
  };

  const handleViewPayment = async (loan) => {
    setSelectedLoan(loan);
    try {
      const res = await axios.get(`/payroll/loan/${loan.id}/payments`);
      setPaymentHistory(res.data);
      setIsPaymentViewOpen(true);
    } catch (err) {
      toast.error("Failed to load payment history");
    }
  };

  const handleSkipInstallment = async (installment) => {
    if (!selectedLoan || installment.status !== "pending") return;
    if (!window.confirm(`Skip the ${installment.month} installment? It will not be deducted when salary is generated.`)) return;

    try {
      await axios.post(
        `/payroll/loan/${selectedLoan.id}/installments/${encodeURIComponent(installment.month)}/skip`
      );
      const schedule = await axios.get(`/payroll/loan/${selectedLoan.id}/installments`);
      setInstallmentSchedule(schedule.data);
      await refreshApprovedLoans();
      toast.success("Installment skipped. It will not be deducted from this month's salary.");
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to skip installment.");
    }
  };

  const onSubmitPayment = async (values) => {
    if (Number(values.amount) > selectedLoan.remainingBalance) {
      toast.error("Amount cannot exceed remaining balance");
      return;
    }

    try {
      await axios.post("/payroll/loan/payment/record", {
        loan_id: selectedLoan.id,
        payment_date: values.payment_date,
        payment_amount: values.amount,
        reference_no: values.reference_no || `PAY-${Date.now()}`,
        remarks: values.remarks,
        payment_source: values.payment_source,
      });

      toast.success("Payment recorded successfully!");
      setIsPaymentModalOpen(false);
      refreshApprovedLoans(); // Refresh list
    } catch (err) {
      toast.error("Failed to record payment");
    }
  };

  const getStatusBadge = (status) => {
    const map = {
      approved: "bg-green-100 text-green-700",
      pending: "bg-yellow-100 text-yellow-700",
      rejected: "bg-red-100 text-red-700",
    };
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${map[status] || "bg-gray-100 text-gray-700"}`}>
        {status || "-"}
      </span>
    );
  };

  // Filter logic (search is controlled from the parent so both tabs share one search term)
  const filteredLoans = approvedLoans.filter((loan) =>
    `${loan.employeeFirstName} ${loan.employeeLastName} ${loan.employeeId} ${loan.loanID}`
      .toLowerCase()
      .includes(searchTerm.toLowerCase())
  );

  const entriesNum = parseInt(entriesPerPage, 10);
  const currentLoans = filteredLoans.slice(0, entriesNum); // Simple slicing; enhance with pagination if needed

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Loan Payment Dashboard</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col justify-between gap-4 sm:flex-row">
            <div className="flex items-center gap-2">
              <span className="text-sm">Show:</span>
              <Select value={entriesPerPage} onValueChange={onEntriesChange}>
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
              <Search className="absolute w-4 h-4 text-gray-500 -translate-y-1/2 left-3 top-1/2" />
              <Input
                placeholder="Search approved loans..."
                value={searchTerm}
                onChange={(e) => onSearchChange?.(e.target.value)}
                className="w-full sm:w-64 pl-10"
              />
            </div>
          </div>

          {/* Desktop Table View */}
          <div className="hidden lg:block overflow-x-auto border rounded-md">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead>Loan ID</TableHead>
                  <TableHead>Monthly Amount</TableHead>
                  <TableHead>Installments</TableHead>
                  <TableHead>Balance Amount</TableHead>
                  <TableHead>Payment Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {currentLoans.length > 0 ? (
                  currentLoans.map((loan, idx) => (
                    <TableRow
                      key={loan.id}
                      className={loan.remainingBalance === 0 ? "opacity-50" : ""}
                    >
                      <TableCell>{idx + 1}</TableCell>
                      <TableCell>
                        {loan.employeeFirstName} {loan.employeeLastName} ({loan.employeeId})
                      </TableCell>
                      <TableCell>{loan.loanID}</TableCell>
                      <TableCell>Rs. {Number(loan.monthlyPayment || 0).toLocaleString()}</TableCell>
                      <TableCell>{loan.installments}</TableCell>
                      <TableCell>Rs. {Number(loan.remainingBalance || 0).toLocaleString()}</TableCell>
                      <TableCell>
                        {loan.applicableFrom
                          ? new Date(loan.applicableFrom).toLocaleDateString("en-CA")
                          : "-"}
                      </TableCell>
                      <TableCell>{getStatusBadge(loan.status)}</TableCell>
                      <TableCell>
                        <RowActions
                          loan={loan}
                          onPayment={() => handlePayment(loan)}
                          onViewPayment={() => handleViewPayment(loan)}
                        />
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={9} className="py-8 text-center">
                      No approved loans found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Card View */}
          <div className="lg:hidden flex flex-col gap-4">
            {currentLoans.length > 0 ? (
              currentLoans.map((loan, idx) => (
                <div
                  key={loan.id}
                  className={`border rounded-md p-4 space-y-3 bg-white shadow-sm ${loan.remainingBalance === 0 ? "opacity-60" : ""}`}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Employee & Loan ID</p>
                      <p className="font-medium text-sm text-slate-900">
                        {loan.employeeFirstName} {loan.employeeLastName} ({loan.employeeId})
                      </p>
                      <p className="text-xs font-mono text-slate-500 mt-0.5">ID: {loan.loanID}</p>
                    </div>
                    <div className="text-right flex flex-col items-end gap-2">
                      {getStatusBadge(loan.status)}
                      <RowActions
                        loan={loan}
                        onPayment={() => handlePayment(loan)}
                        onViewPayment={() => handleViewPayment(loan)}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t">
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Monthly Amount</p>
                      <p className="font-medium text-sm">
                        Rs. {Number(loan.monthlyPayment || 0).toLocaleString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-muted-foreground mb-1">Balance Amount</p>
                      <p className="font-bold text-base text-blue-600">
                        Rs. {Number(loan.remainingBalance || 0).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t">
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Installments</p>
                      <p className="font-medium text-sm">{loan.installments}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-muted-foreground mb-1">Payment Date</p>
                      <p className="font-medium text-sm">
                        {loan.applicableFrom ? new Date(loan.applicableFrom).toLocaleDateString("en-CA") : "-"}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-muted-foreground border rounded-md border-dashed">
                No approved loans found.
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Record Payment Modal */}
      <Dialog open={isPaymentModalOpen} onOpenChange={setIsPaymentModalOpen}>
        <DialogContent className="max-w-3xl p-4 md:p-6 bg-white overflow-y-auto max-h-[90vh]">
          <DialogHeader>
            <DialogTitle>Record Loan Payment - {selectedLoan?.loanID}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="space-y-4">
              <div className="p-5 bg-blue-50 rounded-xl">
                <h3 className="mb-4 text-lg font-bold">Loan Summary</h3>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span>Employee:</span><span className="font-medium">{selectedLoan?.employeeFirstName} {selectedLoan?.employeeLastName}</span></div>
                  <div className="flex justify-between"><span>Original Amount:</span><span>Rs. {Number(selectedLoan?.loanAmount).toLocaleString()}</span></div>
                  <div className="flex justify-between"><span>Monthly Due:</span><span>Rs. {Number(selectedLoan?.monthlyPayment).toLocaleString()}</span></div>
                  <div className="flex justify-between text-lg font-bold text-red-600">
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
            <div className="md:col-span-1 border-l pl-6">
              {/* Visualizer Grid */}
              <div className="mb-6">
                <h3 className="mb-3 text-sm font-semibold text-gray-500 uppercase tracking-wider">Installment Status</h3>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[200px] overflow-y-auto pr-2">
                  {installmentSchedule.map((inst) => {
                    let colorClass = "bg-gray-100 border-gray-200 text-gray-500"; // Pending
                    if (inst.status === 'paid') colorClass = "bg-green-100 border-green-200 text-green-700";
                    if (inst.status === 'partial') colorClass = "bg-yellow-50 border-yellow-200 text-yellow-700";
                    if (inst.status === 'skipped') colorClass = "bg-orange-50 border-orange-200 text-orange-700";

                    return (
                      <div key={inst.installmentNumber} className={`p-2 rounded border text-center text-xs flex flex-col justify-center items-center ${colorClass}`}>
                        <span className="font-bold mb-1">#{inst.installmentNumber}</span>
                        <span className="text-[10px] opacity-80">{inst.month}</span>
                        <span className="font-semibold mt-1">{Number(inst.paidAmount).toLocaleString()} / {Number(inst.expectedAmount).toLocaleString()}</span>
                        {loanDeductionMode === "auto" && inst.status === "pending" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 mt-2 px-2 text-[10px] border-orange-300 text-orange-700 hover:bg-orange-100"
                            onClick={() => handleSkipInstallment(inst)}
                          >
                            Skip
                          </Button>
                        )}
                        {inst.status === "skipped" && <span className="mt-2 text-[10px] font-bold">Skipped</span>}
                      </div>
                    )
                  })}
                </div>
                {installmentSchedule.length === 0 && <p className="text-xs text-gray-400 italic">No schedule available.</p>}
              </div>

              <div className="border-t pt-4">
                <Form {...paymentForm}>
                  <form onSubmit={paymentForm.handleSubmit(async (values) => {
                    if (Number(values.amount) > selectedLoan.remainingBalance) {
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

                      toast.success("Payment recorded successfully!");
                      // Refresh list
                      refreshApprovedLoans();

                      // Refresh schedule
                      try {
                        const schedRes = await axios.get(`/payroll/loan/${selectedLoan.id}/installments`);
                        setInstallmentSchedule(schedRes.data);
                      } catch (e) { console.error(e); }

                      // setIsPaymentModalOpen(false); 
                    } catch (err) {
                      toast.error("Failed to record payment");
                    }
                  })} className="space-y-4">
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
                        <FormItem>
                          <FormLabel>Date</FormLabel>
                          <FormControl>
                            <Input type="date" {...field} />
                          </FormControl>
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
                    <div className="flex gap-3 pt-2">
                      <Button type="button" variant="outline" onClick={() => setIsPaymentModalOpen(false)}>
                        Close
                      </Button>
                      <Button type="submit" className="bg-green-600 flex-1">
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

      {/* Payment History Modal */}
      <Dialog open={isPaymentViewOpen} onOpenChange={setIsPaymentViewOpen}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto p-4 md:p-6">
          <DialogHeader>
            <DialogTitle>Payment History - {selectedLoan?.loanID}</DialogTitle>
          </DialogHeader>
          <div className="space-y-6">
            <div className="grid grid-cols-3 gap-4 text-center">
              <div className="p-4 bg-green-100 rounded"><p className="text-sm">Total Paid</p><p className="text-2xl font-bold text-green-700">Rs. {Number(paymentHistory.loan?.totalPaid || 0).toLocaleString()}</p></div>
              <div className="p-4 bg-red-100 rounded"><p className="text-sm">Remaining</p><p className="text-2xl font-bold text-red-700">Rs. {Number(paymentHistory.loan?.remainingBalance || 0).toLocaleString()}</p></div>
              <div className="p-4 bg-blue-100 rounded"><p className="text-sm">Monthly Due</p><p className="text-2xl font-bold">Rs. {Number(paymentHistory.loan?.monthlyPayment || 0).toLocaleString()}</p></div>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Reference</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paymentHistory.payments?.map((p) => (
                  <TableRow key={p.id || p.payment_date}>
                    <TableCell>{new Date(p.payment_date).toLocaleDateString()}</TableCell>
                    <TableCell className="font-semibold text-green-600">Rs. {Number(p.payment_amount).toLocaleString()}</TableCell>
                    <TableCell>{p.payment_source}</TableCell>
                    <TableCell>{p.reference_no}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}