import React, { useState, useEffect } from "react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import axios from "api/axios";
import LoanDetails from "./loantabs/LoanDetails";
import LoanScheduleCard from "./loantabs/LoanScheduleCard";
import ReviewStep from "./loantabs/ReviewStep";
import EmployeeCard from "./loantabs/EmployeeCard";
import StepProgress from "./loantabs/StepProgress";
import FinancialInfo from "./loantabs/FinancialInfo";
import GuidelinesCard from "./loantabs/GuidelinesCard";
import { useNavigate } from "react-router-dom";
import { Combobox } from "components/ui/combobox";

export default function CreateLoan(onSuccess) {
  const [errors, setErrors] = useState({});
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [loanOption, setLoanOptions] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [maxLoan, setMaxLoan] = useState("");
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [schedule, setSchedule] = useState([]);
  const [loanIdStatus, setLoanIdStatus] = useState("idle");
  const steps = ["Employee Info", "Loan Details", "Financial Info", "Review"];
  const [form, setForm] = useState({
    name: "",
    employeeId: "",
    loanID: "",
    loanOptionId: "",
    loanAmount: "",
    installments: "",
    interestApplicable: "no",
    interestRateType: "null",
    interestRate: "",
    monthlyPayment: 0,
    requestDate: "",
    applicableFrom: "",
    purpose: "",
    bankName: "",
    basicSalary: "",
    bankLocation: "",
    accountNumber: "",
    status: "pending",
  });

  useEffect(() => {
    fetchEmployees();
    fetchLoanOptions();
  }, []);

  useEffect(() => {
    const loanID = form.loanID.trim();
    if (!loanID) {
      setLoanIdStatus("idle");
      return undefined;
    }

    let active = true;
    setLoanIdStatus("checking");
    const timer = setTimeout(async () => {
      try {
        const response = await axios.get("/payroll/loan/loan-id-availability", {
          params: { loanID },
        });
        if (active) setLoanIdStatus(response.data.available ? "available" : "exists");
      } catch {
        if (active) setLoanIdStatus("idle");
      }
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [form.loanID]);

  const fetchEmployees = async () => {
    try {
      const res = await axios.get("/payroll/loan/employees");
      setEmployees(res.data);
    } catch {
      toast.error("Failed to load employees");
    }
  };

  const fetchLoanOptions = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/loan-option", {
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

  const fetchSalary = async (employee_id) => {
    try {
      const res = await axios.get(`/basicsalary/${employee_id}`);
      const salaryAmount = res.data.amount;
      // add salary into selectedEmployee
      setSelectedEmployee((prev) =>
        prev ? { ...prev, basicSalary: salaryAmount } : prev
      );
      // also sync with form
      setForm((prev) => ({ ...prev, basicSalary: salaryAmount }));
      return salaryAmount;
    } catch {
      toast.error("Failed to fetch salary");
      return null;
    }
  };

  const validateStep = (step) => {
    const newErrors = {};
    switch (step) {
      case 0: // Employee selection step
        if (!form.employeeId)
          newErrors.employeeId = "Please select an employee";
        break;
      case 1: // Loan details step
        if (!form.loanID.trim()) newErrors.loanID = "Enter a Loan ID";
        else if (loanIdStatus === "exists") newErrors.loanID = "This Loan ID already exists";
        else if (loanIdStatus === "checking") newErrors.loanID = "Checking Loan ID availability";
        if (!form.loanOptionId)
          newErrors.loanOptionId = "Please select a loan type";
        if (!form.loanAmount || parseFloat(form.loanAmount) <= 0)
          newErrors.loanAmount = "Enter a valid loan amount";
        if (!form.installments || parseInt(form.installments) <= 0)
          newErrors.installments = "Enter a valid number of installments";
        if (!form.requestDate) newErrors.requestDate = "Select request date";
        if (!form.applicableFrom)
          newErrors.applicableFrom = "Select applicable from date";
        if (!form.purpose) newErrors.purpose = "Enter your loan purpose";
        break;
      case 2: // Financial info step (example)
        // add validations for step 2 if any
        break;
      default:
        break;
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  function goNext() {
    if (!validateStep(step)) {
      // alert("Please fix errors in this step before continuing.");
      return;
    }
    setStep((s) => Math.min(s + 1, steps.length - 1));
  }

  const validateForm = () => {
    const newErrors = {};
    if (!form.employeeId) newErrors.employeeId = "Please select a employee";
    if (!form.loanID.trim()) newErrors.loanID = "Enter a Loan ID";
    else if (loanIdStatus === "exists") newErrors.loanID = "This Loan ID already exists";
    else if (loanIdStatus === "checking") newErrors.loanID = "Checking Loan ID availability";
    if (!form.loanOptionId)
      newErrors.loanOptionId = "Please select a loan type";
    if (!form.loanAmount || parseFloat(form.loanAmount) <= 0)
      newErrors.loanAmount = "Enter a valid loan amount";
    if (!form.installments || parseInt(form.installments) <= 0)
      newErrors.installments = "Enter a valid number of installments";
    if (!form.requestDate) newErrors.requestDate = "Select request date";
    if (!form.applicableFrom)
      newErrors.applicableFrom = "Select applicable from date";
    if (!form.purpose) newErrors.purpose = "Enter loan purpose";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0; // true if valid
  };

  const handleSubmit = async () => {
    const payload = {
      employee_id: form.employeeId,
      loanOptionId: form.loanOptionId,
      loanID: form.loanID.trim(),
      loanAmount: form.loanAmount,
      installments: form.installments,
      interestApplicable: form.interestApplicable,
      interestRateType: form.interestRateType,
      interestRate: form.interestRate,
      monthlyPayment: form.monthlyPayment,
      finalAmount: form.finalAmount,
      requestDate: form.requestDate,
      applicableFrom: form.applicableFrom,
      purpose: form.purpose,
      status: "pending",
    };
    if (!validateForm()) {
      toast.error("Please fix errors before submitting.");
      return;
    }
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.post("/payroll/loan/create-loan", payload, {
        headers: { 
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      toast.success("Loan applied successfully");
      setTimeout(() => {
        navigate("/payroll/loan"); // redirect to loan list page
      }, 2000);
    } catch (err) {
      console.error("Loan creation error:", err);
      const errorMsg = err.response?.data?.message || "Failed to apply loan";
      toast.error(errorMsg);
    }
  };

  function goPrev() {
    setStep((s) => Math.max(s - 1, 0));
  }

const handleChange = async (field, value) => {
  setForm((prev) => ({ ...prev, [field]: value }));

  if (field === "employeeId") {
    const emp = employees.find((e) => e.id.toString() === value) || null;
    setSelectedEmployee(emp);
    // Set salary if no active loan
    if (emp?.basicSalary) {
      setForm((prev) => ({ ...prev, basicSalary: emp.basicSalary }));
    } else if (emp) {
      const salary = await fetchSalary(emp.employeeId);
      if (salary) {
        setSelectedEmployee((prev) =>
          prev ? { ...prev, basicSalary: salary } : prev
        );
        setForm((prev) => ({ ...prev, basicSalary: salary }));
      }
    }
  }
  };
  
const EmployeeForm = ({ employees, form, handleChange, selectedEmployee }) => (
    <div className="p-6 bg-white border rounded shadow-sm">
      <h4 className="mb-4 text-xl font-semibold">Employee Information</h4>
      <div className="grid grid-cols-1 gap-4">
        {/* Employee select */}
        <div>
          <label className="font-semibold text-gray-700 text-medium">
            {" "}
            <span className="mr-1 text-red-500">*</span>
            Select Employee
          </label>
          <div className="mt-2 text-gray-900">
            <Combobox
              value={form.employeeId ? String(form.employeeId) : ""}
              onChange={(value) => handleChange("employeeId", value)}
              placeholder="Choose employee..."
              options={employees
                .filter(emp => emp.status === "active")
                .map((emp) => ({
                  value: String(emp.id),
                  label: `${emp.name} - ${emp.department}`
                }))}
            />
          </div>
          {errors.employeeId && (
            <p className="text-sm text-red-500">{errors.employeeId}</p>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen p-6 bg-gray-50">
      <div className="mx-auto max-w-8xl">
        <StepProgress steps={steps} currentStep={step} />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            {step === 0 && (
              <EmployeeForm
                employees={employees}
                form={form}
                handleChange={handleChange}
                selectedEmployee={selectedEmployee}
              />
            )}
            {step === 1 && (
              <LoanDetails
                loanOption={loanOption}
                maxLoan={maxLoan}
                form={form}
                setForm={setForm}
                errors={errors}
                loanIdStatus={loanIdStatus}
              />
            )}
            {step === 2 && (
              <FinancialInfo
                selectedEmployee={selectedEmployee}
                // loanDetails={loanDetails}
                // updateLoan={updateLoan}
                // errors={errors}
                form={form}
              />
            )}
            {/* {step === 3 && <DocumentsStep />} */}
            {step === 3 && (
              <ReviewStep
                selectedEmployee={selectedEmployee}
                form={form}
                setForm={setForm}
                loanOption={loanOption}
                onSubmit={handleSubmit}
              />
            )}
            <ToastContainer position="top-right" autoClose={1500} />
            <div className="flex items-center justify-between mt-4">
              <div>
                <button
                  onClick={goPrev}
                  disabled={step === 0}
                  className="px-4 py-2 mr-2 bg-white border rounded disabled:opacity-50"
                >
                  Previous
                </button>
                {step !== 3 && (
                  <button
                    onClick={goNext}
                    className="px-4 py-2 text-white bg-blue-600 rounded"
                  >
                    Next
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <div className="text-sm text-gray-500">
                  Step {step + 1} of {steps.length}
                </div>
              </div>
            </div>
          </div>
          <aside className="space-y-4">
            {step !== 3 && (
              <>
                {selectedEmployee && (
                  <EmployeeCard selectedEmployee={selectedEmployee} />
                )}
              </>
            )}
           
            {(step === 1 || step === 2) && (
              <LoanScheduleCard
                form={form}
                schedule={schedule}
                setSchedule={setSchedule}
              />
            )}
            <GuidelinesCard />
          </aside>
        </div>
      </div>
    </div>
  );
}
