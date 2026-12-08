import React, { useState, useEffect, useRef } from "react";

export default function LoanDetails({
  loanOption = [],
  maxLoan,
  form,
  setForm,
  errors,
  loanIdStatus,
}) {
  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  // Which field is currently driving the calculation: "installments" (Term)
  // or "monthlyPayment". Whichever the user last typed/focused becomes the
  // source and the other one gets derived from it.
  const [activeField, setActiveField] = useState("installments");
  const [paymentTooLow, setPaymentTooLow] = useState(false);

  // Prevents the effect from re-triggering itself: any setForm call made
  // from inside this effect sets this flag so the next run (caused by that
  // very update) is skipped instead of recalculating again.
  const isInternalUpdate = useRef(false);

  useEffect(() => {
    if (isInternalUpdate.current) {
      isInternalUpdate.current = false;
      return;
    }

    const principal = parseFloat(form.loanAmount) || 0;
    const interestRate =
      form.interestApplicable === "yes" ? parseFloat(form.interestRate) || 0 : 0;
    const isAnnual = form.interestRateType === "annual";

    // Flat interest charged per installment period — independent of the
    // number of installments (N). This is what makes a direct reverse
    // calculation (payment -> term) possible.
    const interestPerPeriod =
      interestRate > 0
        ? isAnnual
          ? (principal * interestRate) / 1200
          : (principal * interestRate) / 100
        : 0;

    setPaymentTooLow(false);

    if (principal <= 0) {
      isInternalUpdate.current = true;
      setForm((prev) => ({
        ...prev,
        monthlyPayment: 0,
        finalAmount: 0,
        lastInstallment: 0,
      }));
      return;
    }

    if (activeField === "installments") {
      // Term -> Monthly Payment (even split across all installments)
      const installments = parseInt(form.installments) || 0;
      if (installments > 0) {
        const totalPayable = principal + interestPerPeriod * installments;
        const payment = parseFloat((totalPayable / installments).toFixed(2));
        isInternalUpdate.current = true;
        setForm((prev) => ({
          ...prev,
          monthlyPayment: payment,
          finalAmount: parseFloat(totalPayable.toFixed(2)),
          lastInstallment: payment,
        }));
      } else {
        isInternalUpdate.current = true;
        setForm((prev) => ({
          ...prev,
          monthlyPayment: 0,
          finalAmount: 0,
          lastInstallment: 0,
        }));
      }
    } else {
      // Monthly Payment -> Term. The typed amount is treated as a FIXED
      // installment: every month pays exactly that amount, and the final
      // installment absorbs whatever principal + interest is left over
      // (it will usually be a smaller, uneven amount).
      const desiredPayment = parseFloat(form.monthlyPayment) || 0;

      if (desiredPayment > interestPerPeriod) {
        const principalPerInstallment = desiredPayment - interestPerPeriod;
        const installments = Math.max(
          1,
          Math.ceil(principal / principalPerInstallment)
        );
        const totalPayable = principal + interestPerPeriod * installments;
        const lastInstallment = parseFloat(
          (totalPayable - desiredPayment * (installments - 1)).toFixed(2)
        );

        isInternalUpdate.current = true;
        setForm((prev) => ({
          ...prev,
          installments: installments.toString(),
          finalAmount: parseFloat(totalPayable.toFixed(2)),
          lastInstallment,
        }));
      } else {
        // Desired payment doesn't even cover the interest for one period —
        // no valid term can repay the loan at that rate.
        setPaymentTooLow(desiredPayment > 0);
        isInternalUpdate.current = true;
        setForm((prev) => ({
          ...prev,
          installments: "",
          finalAmount: 0,
          lastInstallment: 0,
        }));
      }
    }
  }, [
    form.loanAmount,
    form.installments,
    form.monthlyPayment,
    form.interestApplicable,
    form.interestRate,
    form.interestRateType,
    activeField,
  ]);

  const showLastInstallmentNote =
    activeField === "monthlyPayment" &&
    form.lastInstallment &&
    Math.abs(form.lastInstallment - (parseFloat(form.monthlyPayment) || 0)) > 0.01;

  return (
    <div className="bg-white border rounded p-6 shadow-sm max-w-4xl mx-auto">
      <h4 className="font-semibold mb-6 text-xl">Loan Details</h4>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 m-2">
        {/* Loan Type */}
        <div className="flex flex-col">
          <label className="text-medium font-semibold mb-2">
            {" "}
            <span className="text-red-500 mr-1">*</span>Loan Type
          </label>
          <select
            value={form.loanOptionId || ""}
            onChange={(e) => handleChange("loanOptionId", e.target.value)}
            className="h-11 rounded-lg border w-full px-3 bg-white"
          >
            <option value="">Select Loan Type</option>
            {loanOption.map((loan) => (
              <option key={loan.id} value={loan.id.toString()}>
                {loan.name}
              </option>
            ))}
          </select>
          {errors.loanOptionId && (
            <p className="text-red-500 text-sm">{errors.loanOptionId}</p>
          )}
        </div>

        {/* Loan ID */}
        <div className="flex flex-col">
          <label className="text-medium font-semibold mb-2">
            {" "}
            <span className="text-red-500 mr-1">*</span>Loan ID
          </label>
          <input
            type="text"
            value={form.loanID || ""}
            onChange={(e) => handleChange("loanID", e.target.value)}
            className={`w-full border rounded px-3 py-2 ${loanIdStatus === "exists" ? "border-red-500 focus:outline-red-500" : ""}`}
            placeholder="Enter Loan ID"
          />

          {loanIdStatus === "checking" ? (
            <p className="text-sm text-gray-500">Checking Loan ID availability...</p>
          ) : loanIdStatus === "exists" ? (
            <p className="text-red-500 text-sm">This Loan ID already exists.</p>
          ) : loanIdStatus === "available" ? (
            <p className="text-emerald-600 text-sm">Loan ID is available.</p>
          ) : errors.loanID && (
            <p className="text-red-500 text-sm">{errors.loanID}</p>
          )}
        </div>
        {/* Loan Amount */}
        <div className="flex flex-col">
          <label className="text-medium font-semibold mb-2">
            {" "}
            <span className="text-red-500 mr-1">*</span>Loan Amount
          </label>
          <input
            type="text"
            value={form.loanAmount || ""}
            onChange={(e) => handleChange("loanAmount", e.target.value)}
            className="w-full border rounded px-3 py-2"
            placeholder={`Max ${maxLoan}`}
          />
          {form.loanAmount && (
            <div className="text-sm text-gray-500 mt-1">
              Rs.{" "}
              {Number(form.loanAmount).toLocaleString("en-LK", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
          )}
          {errors.loanAmount && (
            <p className="text-red-500 text-sm">{errors.loanAmount}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-5 mb-5">
        {/* Term */}
        <div className="flex flex-col">
          <label className="text-medium font-semibold mb-2">
            <span className="text-red-500 mr-1">*</span>
            Term (number of installments)
          </label>
          <input
            type="text"
            value={form.installments || ""}
            onFocus={() => setActiveField("installments")}
            onChange={(e) => {
              setActiveField("installments");
              handleChange("installments", e.target.value);
            }}
            className="w-full border rounded px-3 py-2"
          />
          <p className="text-xs text-gray-400 mt-1">
            Enter the term to auto-calculate the monthly payment.
          </p>
          {errors.installments && (
            <p className="text-red-500 text-sm">{errors.installments}</p>
          )}
        </div>

        {/* Monthly Payment */}
        <div className="flex flex-col">
          <label className="text-medium font-semibold mb-2">
            {" "}
            <span className="text-red-500 mr-1">*</span>
            Monthly Payment
          </label>
          <input
            type="text"
            value={form.monthlyPayment || ""}
            onFocus={() => setActiveField("monthlyPayment")}
            onChange={(e) => {
              setActiveField("monthlyPayment");
              handleChange("monthlyPayment", e.target.value);
            }}
            className="w-full border rounded px-3 py-2"
            placeholder="Enter amount"
          />
          <p className="text-xs text-gray-400 mt-1">
            Enter the monthly payment to auto-calculate the term. The final
            installment will cover the remaining balance.
          </p>
          {showLastInstallmentNote && (
            <p className="text-xs text-blue-600 mt-1">
              Last installment: Rs.{" "}
              {Number(form.lastInstallment).toLocaleString("en-LK", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </p>
          )}
          {paymentTooLow && (
            <p className="text-red-500 text-sm">
              This amount is too low to cover the interest — increase the
              monthly payment.
            </p>
          )}
          {errors.monthlyPayment && (
            <p className="text-red-500 text-sm">{errors.monthlyPayment}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6">
        {/* Interest Applicable + Interest Rate */}
        <div className="grid grid-cols-1 border border-red-500">
          <div className="flex items-center gap-2 m-5">
            <input
              type="checkbox"
              id="interestApplicable"
              checked={form.interestApplicable === "yes"}
              onChange={(e) =>
                handleChange(
                  "interestApplicable",
                  e.target.checked ? "yes" : "no"
                )
              }
              className="w-5 h-5 text-blue-600 rounded"
            />
            <label
              htmlFor="interestApplicable"
              className="text-sm font-medium select-none"
            >
              Interest Applicable
            </label>
          </div>

          {form.interestApplicable === "yes" && (
            <>
              <div className="flex flex-col m-5">
                <label className="text-medium font-semibold mb-2">
                  Interest Rate Type
                </label>
                <select
                  value={form.interestRateType || "annual"}
                  onChange={(e) =>
                    handleChange("interestRateType", e.target.value)
                  }
                  className="w-full border rounded px-3 py-2 bg-white"
                >
                  <option value="-">Select</option>
                  <option value="annual">Annual</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>

              <div className="flex flex-col ml-5 mr-5 mb-5">
                <label className="text-medium font-semibold mb-2">
                  Interest Rate (%)
                </label>
                <input
                  id="interestRate"
                  type="number"
                  value={form.interestRate || ""}
                  onChange={(e) => handleChange("interestRate", e.target.value)}
                  className="w-full border rounded px-3 py-2"
                />
              </div>
            </>
          )}
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-5 mb-5">
        {/* Request Date */}
        <div className="flex flex-col">
          <label className="text-medium font-semibold mb-2">
            {" "}
            <span className="text-red-500 mr-1">*</span>Request Date
          </label>
          <input
            type="date"
            value={form.requestDate || ""}
            onChange={(e) => handleChange("requestDate", e.target.value)}
            className="w-full border rounded px-3 py-2 bg-white"
          />
          {errors.requestDate && (
            <p className="text-red-500 text-sm">{errors.requestDate}</p>
          )}
        </div>

        {/* Applicable From */}
        <div className="flex flex-col">
          <label className="text-medium font-semibold mb-2">
            {" "}
            <span className="text-red-500 mr-1">*</span>
            Applicable From
          </label>
          <input
            type="date"
            value={form.applicableFrom || ""}
            onChange={(e) => handleChange("applicableFrom", e.target.value)}
            className="w-full border rounded px-3 py-2 bg-white"
          />
          {errors.applicableFrom && (
            <p className="text-red-500 text-sm">{errors.applicableFrom}</p>
          )}
        </div>

        {/* Loan Purpose */}
        <div className="md:col-span-2 flex flex-col">
          <label className="text-medium font-semibold mb-2">
            {" "}
            <span className="text-red-500 mr-1">*</span>Loan Purpose
          </label>
          <textarea
            value={form.purpose || ""}
            onChange={(e) => handleChange("purpose", e.target.value)}
            rows={3}
            className="w-full border rounded px-3 py-2 resize-none"
            placeholder="Describe loan purpose"
          />
          {errors.purpose && (
            <p className="text-red-500 text-sm">{errors.purpose}</p>
          )}
        </div>
      </div>
    </div>
  );
}
