import React, { useEffect } from "react";

export default function LoanScheduleCard({ form, schedule, setSchedule }) {
  useEffect(() => {
    const installments = parseInt(form.installments) || 0;
    const monthlyPayment = parseFloat(form.monthlyPayment) || 0;
    // lastInstallment is set by LoanDetails whenever Monthly Payment is the
    // driver (fixed amount per month, remainder on the last one). When Term
    // is the driver instead, LoanDetails sets lastInstallment === monthlyPayment
    // since that split is already even.
    const lastInstallment =
      parseFloat(form.lastInstallment) || monthlyPayment;

    const startDate = form.applicableFrom
      ? new Date(form.applicableFrom)
      : null;

    if (installments > 0 && monthlyPayment > 0 && startDate) {
      const monthlySchedule = [];

      for (let i = 0; i < installments; i++) {
        const installmentDate = new Date(startDate);
        installmentDate.setMonth(installmentDate.getMonth() + i);

        const monthName = installmentDate.toLocaleString("default", {
          month: "short",
        });
        const year = installmentDate.getFullYear();

        const isLast = i === installments - 1;
        const installmentAmount = isLast ? lastInstallment : monthlyPayment;

        monthlySchedule.push({
          installment: i + 1,
          month: `${monthName} ${year}`,
          total: installmentAmount.toLocaleString(undefined, {
            minimumFractionDigits: 2,
          }),
        });
      }

      setSchedule(monthlySchedule);
    } else {
      setSchedule([]);
    }
  }, [
    form.installments,
    form.monthlyPayment,
    form.lastInstallment,
    form.applicableFrom,
    setSchedule,
  ]);

  return (
    <div className="mt-4 bg-white border rounded shadow-sm p-4">
      {/* Loan Details Header */}
      <h5 className="font-semibold text-green-600 italic mb-3">Loan Details</h5>
      <div className="grid grid-cols-2 md:grid-cols-2 gap-4 text-sm mb-4">
        <div>
          <div className="text-gray-500">Loan Amount (Rs.)</div>
          <div className="font-semibold">Rs.{form.loanAmount || 0}.00</div>
        </div>
        <div>
          <div className="text-gray-500">Interest Rate (%)</div>
          <div className="font-semibold">{form.interestRate || 0}</div>
        </div>
        <div>
          <div className="text-gray-500">Interest Type</div>
          <div className="font-semibold">{form.interestRateType || ""}</div>
        </div>
        <div>
          <div className="text-gray-500">Installments</div>
          <div className="font-semibold">{form.installments || 0}</div>
        </div>
      </div>

      {/* Schedule Table */}
      <h5 className="font-semibold text-green-500 italic mb-2">
        Installment Schedule
      </h5>
      {schedule.length > 0 ? (
        <div className="border rounded border-b-1">
          {/* Header Row */}
          <div className="flex justify-between bg-gray-100 font-semibold text-gray-700 p-2 border-b">
            <div className="w-1/3">Month</div>
            <div className="w-1/3 text-center">Installments</div>
            <div className="w-1/3 text-right">Monthly Payment (Rs.)</div>
          </div>

          {/* Schedule Rows */}
          {schedule.map((s) => (
            <div
              key={s.installment}
              className="flex justify-between p-2 border-b last:border-b-1 text-sm"
            >
              <div className="w-1/3">{s.month}</div>
              <div className="w-1/3 text-center">{s.installment}</div>
              <div className="w-1/3 text-right">{s.total}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-xs text-gray-400 mt-2">
          Enter loan amount, installments, and starting month to see schedule
        </div>
      )}
    </div>
  );
}