import React, { useState, useEffect } from "react";
import axios from "api/axios";
import { toast } from "react-toastify";
import { Input } from "components/ui/Input";
import { DatePicker } from "components/ui/DatePicker";
import { format, parseISO } from "date-fns";
import { Button } from "components/ui/Button";
import { Textarea } from "components/ui/Textarea";
import { Card, CardContent } from "components/ui/Card";
import LoanScheduleCard from "./loantabs/LoanScheduleCard";



export default function LoanEdit({ loan, onSubmit, onClose }) {
  const [schedule, setSchedule] = useState([]);
  const [loanOptions, setLoanOptions] = useState([]);
  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [form, setForm] = useState({
    employee_id: "",
    employeeName: "",
    loanOptionId: "",
    loanID: "",
    loanAmount: "",
    installments: "",
    interestApplicable: "no",
    interestRateType: "",
    interestRate: "",
    monthlyPayment: 0,
    requestDate: "",
    applicableFrom: "",
    purpose: "",
  });

  // Fetch loan options
  const fetchLoanOptions = async () => {
    setIsLoading(true);
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get(`/loan-option`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setLoanOptions(res.data);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load loan types");
    } finally {
      setIsLoading(false);
    }
  };


  useEffect(() => {
    fetchLoanOptions();
  }, []);

  // Prefill form
  useEffect(() => {
    if (loan) {
      const formatDate = (val) => {
        if (!val) return "";
        try {
          const d = new Date(val);
          return !isNaN(d.getTime()) ? d.toISOString().split("T")[0] : "";
        } catch {
          return "";
        }
      };

      setForm({
        employee_id: loan.employee_id || loan.employeeDbId || loan.employeeId || "",
        employeeName: `${loan.employeeFirstName || ""} ${loan.employeeLastName || ""}`.trim() || loan.employeeName || "",
        loanOptionId: loan.loanOptionId || "",
        loanID: loan.loanID || "",
        loanAmount: loan.loanAmount || "",
        installments: loan.installments || "",
        interestApplicable: loan.interestApplicable || "no",
        interestRateType: loan.interestRateType || "",
        interestRate: loan.interestRate || "",
        monthlyPayment: loan.monthlyPayment || 0,
        requestDate: formatDate(loan.requestDate),
        applicableFrom: formatDate(loan.applicableFrom),
        purpose: loan.purpose || "",
      });
    }
  }, [loan]);

  // Calculate monthly payment
  useEffect(() => {
    const P = Number(form.loanAmount) || 0; // principal
    const n = Number(form.installments) || 0; // number of months
    const rawRate = Number(form.interestRate) || 0;
    const hasInterest = form.interestApplicable === "yes";

    if (P <= 0 || n <= 0) {
      if (form.monthlyPayment !== 0) {
        setForm((prev) => ({ ...prev, monthlyPayment: 0 }));
      }
      return;
    }

    // Infer rate unit and calculation method from the string
    const t = (form.interestRateType || "").toLowerCase();

    // Unit: annual vs monthly (default annual if unknown)
    const rateUnit = t.includes("monthly")
      ? "monthly"
      : t.includes("annual") || t.includes("year")
        ? "annual"
        : "annual";

    // Method: flat/simple vs reducing/EMI (default flat if unknown)
    const method =
      t.includes("reducing") || t.includes("emi")
        ? "reducing"
        : t.includes("flat") || t.includes("fixed") || t.includes("simple")
          ? "flat"
          : "flat";

    // Monthly rate as a decimal
    const r_m = hasInterest
      ? rateUnit === "annual"
        ? rawRate / 12 / 100
        : rawRate / 100
      : 0;

    let M = 0;

    if (!hasInterest || r_m === 0) {
      // No interest
      M = P / n;
    } else if (method === "reducing") {
      // EMI / amortized
      const pow = Math.pow(1 + r_m, n);
      M = (P * (r_m * pow)) / (pow - 1);
    } else {
      // Flat / simple interest
      // total interest = P * r_m * n ; monthly = (P + total interest) / n
      const totalInterest = P * r_m * n;
      M = (P + totalInterest) / n;
    }

    const rounded = Number(M.toFixed(2));
    if (form.monthlyPayment !== rounded) {
      setForm((prev) => ({ ...prev, monthlyPayment: rounded }));
    }
  }, [
    form.loanAmount,
    form.installments,
    form.interestApplicable,
    form.interestRate,
    form.interestRateType,
    form.monthlyPayment,
  ]);


  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const validate = () => {
    const newErrors = {};
    if (!form.loanOptionId) newErrors.loanOptionId = "Loan Type is required";
    if (!form.loanAmount) newErrors.loanAmount = "Loan Amount is required";
    else if (form.loanAmount <= 0)
      newErrors.loanAmount = "Loan Amount must be positive";
    if (!form.installments)
      newErrors.installments = "Installments are required";
    else if (form.installments <= 0)
      newErrors.installments = "Installments must be positive";
    if (form.interestApplicable === "yes") {
      if (!form.interestRateType)
        newErrors.interestRateType = "Select rate type";
      if (!form.interestRate) newErrors.interestRate = "Enter interest rate";
      else if (form.interestRate <= 0)
        newErrors.interestRate = "Interest rate must be positive";
    }
    if (!form.requestDate) newErrors.requestDate = "Request Date is required";
    if (!form.applicableFrom)
      newErrors.applicableFrom = "Applicable Date is required";
    else if (new Date(form.applicableFrom) < new Date(form.requestDate))
      newErrors.applicableFrom =
        "Applicable Date must be on or after Request Date";
    return newErrors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const payload = {
      employee_id: form.employee_id || loan.employee_id || loan.employeeDbId || loan.employeeId,
      loanOptionId: form.loanOptionId || loan.loanOptionId,
      loanID: form.loanID || loan.loanID,
      loanAmount: parseFloat(form.loanAmount),
      installments: parseInt(form.installments),
      interestApplicable: form.interestApplicable,
      interestRateType:
        form.interestApplicable === "yes" ? form.interestRateType : null,
      interestRate:
        form.interestApplicable === "yes" ? parseFloat(form.interestRate) : 0,
      monthlyPayment: form.monthlyPayment,
      requestDate: form.requestDate,
      applicableFrom: form.applicableFrom,
      purpose: form.purpose,
      status: "pending",
    };

    try {
      setIsLoading(true);
      const res = await axios.put(
        `/payroll/loan/update/${loan.id}`,
        payload
      );
      toast.success("Loan updated successfully");

      // ✅ update parent immediately
      if (onSubmit) {
        onSubmit({ ...loan, ...payload });
      }

      onClose();
    } catch (err) {
      console.error(err.response?.data || err);
      toast.error(err.response?.data?.message || "Failed to update loan");
    } finally {
      setIsLoading(false);
    }

  };

  const handleReset = () => {
    if (!loan) return;
    const formatDate = (val) => {
      if (!val) return "";
      try {
        const d = new Date(val);
        return !isNaN(d.getTime()) ? d.toISOString().split("T")[0] : "";
      } catch {
        return "";
      }
    };

    setForm({
      employee_id: loan.employee_id || loan.employeeDbId || loan.employeeId || "",
      employeeName: `${loan.employeeFirstName || ""} ${loan.employeeLastName || ""}`.trim() || loan.employeeName || "",
      loanOptionId: loan.loanOptionId || "",
      loanID: loan.loanID || "",
      loanAmount: loan.loanAmount || "",
      installments: loan.installments || "",
      interestApplicable: loan.interestApplicable || "no",
      interestRateType: loan.interestRateType || "",
      interestRate: loan.interestRate || "",
      monthlyPayment: loan.monthlyPayment || 0,
      requestDate: formatDate(loan.requestDate),
      applicableFrom: formatDate(loan.applicableFrom),
      purpose: loan.purpose || "",
    });
    setErrors({});
  };

  return (
    <div
      className="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 p-4 text-white flex justify-between items-center">
          <h2 className="text-lg sm:text-xl font-semibold">
            Edit Loan Details
          </h2>
          <button
            onClick={onClose}
            className="text-white hover:text-gray-200 text-2xl font-bold"
          >
            ×
          </button>
        </div>
        <div className="flex flex-1 overflow-hidden">
          <div className="w-full lg:w-2/3 overflow-y-auto p-6 space-y-6">
            {/* Form */}
            <form
              onSubmit={handleSubmit}
              className="p-6 space-y-6 max-h-[80vh] overflow-y-auto"
            >
              {/* Employee Info */}
              <Card className="shadow-md border">
                <CardContent className="p-4 text-sm text-gray-700">
                  <p>
                    <span className="font-medium">Employee:</span>{" "}
                    {form.employeeName} ({loan.employeeId || "—"})
                  </p>
                  <p>
                    <span className="font-medium">Loan ID:</span> {loan.loanID}
                  </p>
                </CardContent>
              </Card>

              {/* Loan Details */}
              <section>
                <h3 className="text-base font-semibold text-gray-800 mb-3">
                  Loan Details
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-sm mb-1">Loan Type</label>
                    <select
                      name="loanOptionId"
                      value={form.loanOptionId}
                      onChange={handleChange}
                      className={`w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 ${errors.loanOptionId ? "border-red-500" : ""
                        }`}
                      disabled={isLoading}
                    >
                      <option value="">Select Loan Type</option>
                      {loanOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm mb-1">Loan ID</label>
                    <Input
                      name="loanID"
                      value={form.loanID}
                      readOnly
                      className="bg-gray-100"
                    />
                  </div>

                  <div>
                    <label className="block text-sm mb-1">Loan Amount</label>
                    <Input
                      type="number"
                      name="loanAmount"
                      value={form.loanAmount}
                      onChange={handleChange}
                      placeholder="0.00"
                      min="0"
                      className={errors.loanAmount ? "border-red-500" : ""}
                    />
                  </div>

                  <div>
                    <label className="block text-sm mb-1">Installments</label>
                    <Input
                      type="number"
                      name="installments"
                      value={form.installments}
                      onChange={handleChange}
                      placeholder="No. of installments"
                      min="1"
                      className={errors.installments ? "border-red-500" : ""}
                    />
                  </div>
                </div>
              </section>

              {/* Interest & Payment */}
              <section>
                <h3 className="text-base font-semibold text-gray-800 mb-3">
                  Interest & Payment
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm mb-1">
                      Interest Applicable
                    </label>
                    <select
                      name="interestApplicable"
                      value={form.interestApplicable}
                      onChange={handleChange}
                      className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="no">No</option>
                      <option value="yes">Yes</option>
                    </select>

                    {form.interestApplicable === "yes" && (
                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm mb-1">
                            Rate Type
                          </label>
                          <select
                            name="interestRateType"
                            value={form.interestRateType}
                            onChange={handleChange}
                            className={`w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 ${errors.interestRateType ? "border-red-500" : ""
                              }`}
                          >
                            <option value="">Select</option>
                            <option value="annual">Annual</option>
                            <option value="monthly">Monthly</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm mb-1">Rate (%)</label>
                          <Input
                            type="number"
                            name="interestRate"
                            value={form.interestRate}
                            onChange={handleChange}
                            placeholder="0"
                            min="0"
                            className={
                              errors.interestRate ? "border-red-500" : ""
                            }
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm mb-1">
                      Monthly Payment
                    </label>
                    <Input
                      name="monthlyPayment"
                      value={form.monthlyPayment}
                      readOnly
                      className="bg-gray-100"
                    />
                  </div>
                </div>
              </section>

              {/* Dates */}
              <section>
                <h3 className="text-base font-semibold text-gray-800 mb-3">
                  Dates
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm mb-1">Request Date</label>
                    <DatePicker
                      date={form.requestDate ? parseISO(form.requestDate) : undefined}
                      setDate={(date) =>
                        handleChange({
                          target: {
                            name: "requestDate",
                            value: date ? format(date, "yyyy-MM-dd") : "",
                          },
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">
                      Applicable From
                    </label>
                    <DatePicker
                      date={
                        form.applicableFrom
                          ? parseISO(form.applicableFrom)
                          : undefined
                      }
                      setDate={(date) =>
                        handleChange({
                          target: {
                            name: "applicableFrom",
                            value: date ? format(date, "yyyy-MM-dd") : "",
                          },
                        })
                      }
                    />
                  </div>
                </div>
              </section>

              {/* Purpose */}
              <section>
                <h3 className="text-base font-semibold text-gray-800 mb-3">
                  Purpose
                </h3>
                <Textarea
                  name="purpose"
                  value={form.purpose}
                  onChange={handleChange}
                  placeholder="Enter purpose of the loan"
                  rows="3"
                  className="w-full border rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </section>

              {/* Actions */}
              <div className="flex justify-end gap-3 pt-4 border-t">
                <Button type="button" variant="outline" onClick={handleReset}>
                  Reset
                </Button>
                <Button type="button" variant="outline" onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="bg-blue-600 text-white hover:bg-blue-700"
                  disabled={isLoading}
                >
                  {isLoading ? "Updating..." : "Update Loan"}
                </Button>
              </div>
            </form>
          </div>
          {/* Right: Schedule Card */}
          <div className="hidden lg:block w-1/3 bg-gray-50 border-l p-4 overflow-y-auto">
            <div className="sticky top-4">
              <LoanScheduleCard
                form={form}
                schedule={schedule}
                setSchedule={setSchedule}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
