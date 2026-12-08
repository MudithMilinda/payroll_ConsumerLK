import React from "react";

export const DefaultPayslip = React.forwardRef(({ payslip, companySettings }, printRef) => {
  const allowances = payslip.allowances || [];
  const deductions = payslip.deductions || [];

  // Real basicSalary — for Shift/Daily/Hybrid = shifts × rate; for Monthly = fixed base
  const basicSalary = Number(payslip.basicSalary) || 0;
  const totalAllowances = Number(payslip.totalAllowances) || 0;
  const taxAmount = Number(payslip.taxAmount) || 0;
  const grossAllowance = basicSalary + totalAllowances;
  const netPay = Number(payslip.netPay) || 0;

  // Show ALL deductions (no filtering) so the listed items always add up to the Total line
  const displayTotalDeductions = Number(payslip.totalDeductions) || 0;

  const formatCurrency = (amount) =>
    Number(amount || 0).toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  return (
<div ref={printRef} className="min-h-0 p-8 font-sans text-[13px] leading-relaxed overflow-y-auto flex-1 scrollbar-thin scrollbar-thumb-gray-300">
          {/* Top Header Section */}
          <div className="flex border-b border-black pb-4 mb-4">
            <div className="w-1/4">
              {/* Replace with your actual logo img tag */}
              <div className="w-20 h-20 bg-gray-100 flex items-center justify-center border border-dashed border-gray-400">
                <img
                  src={companySettings?.logo}
                  alt="Company Logo"
                  className="w-full h-full object-contain"
                />
              </div>
            </div>
            <div className="w-3/4 pl-4">
              <h1 className="text-lg font-bold uppercase tracking-tight">
                {companySettings?.name || ""}
              </h1>
              <p className="text-sm font-medium">Employee Pay Slip</p>
              <p className="text-sm">
                For the Month of {payslip.month} - {payslip.year}
              </p>
            </div>
          </div>

          {/* Employee Info Section */}
          <div className="space-y-1 mb-6">
            <div className="flex">
              <span className="w-32">Employee No</span>
              <span>: {payslip.employeeId || "000006"}</span>
            </div>
            <div className="flex">
              <span className="w-32">Employee Name</span>
              <span>: {payslip.employeeName}</span>
            </div>
            <div className="flex">
              <span className="w-32">Designation</span>
              <span>: {payslip?.employee?.designation || "-"}</span>
            </div>
          </div>

          <hr className="border-black mb-4" />

          {/* Table Header */}
          <div className="flex justify-between font-bold mb-2">
            <span>Description</span>
            <span>Rs.</span>
          </div>

          {/* Earnings Section */}
          <div className="mb-4">
            <h3 className="font-bold underline mb-2">Earnings</h3>
            <div className="flex justify-between px-1">
              <span>Basic Salary</span>
              <span>{formatCurrency(basicSalary)}</span>
            </div>
            {allowances.map((a, i) => (
              <div key={i} className="flex justify-between px-1">
                <span>{a.type}</span>
                <span>{formatCurrency(a.amount)}</span>
              </div>
            ))}
            <div className="flex justify-between px-1">
              <span>Total Allowance</span>
              <span>{formatCurrency(totalAllowances)}</span>
            </div>
            <div className="flex justify-between font-bold border-t border-dotted border-black mt-2 pt-1">
              <span>Gross Allowance</span>
              <span>{formatCurrency(grossAllowance)}</span>
            </div>
          </div>

          {/* Deduction Section */}
          <div className="mb-4">
            <h3 className="font-bold underline mb-2">Deduction</h3>
            {taxAmount > 0 && (
              <div className="flex justify-between px-1">
                <span>APIT Tax</span>
                <span>{formatCurrency(taxAmount)}</span>
              </div>
            )}
            {deductions.map((d, i) => (
              <div key={i} className="flex justify-between px-1">
                <span>{d.type}</span>
                <span>{formatCurrency(d.amount)}</span>
              </div>
            ))}
            <div className="flex justify-between px-1">
              <span>Total Deduction</span>
              <span>{formatCurrency(displayTotalDeductions)}</span>
            </div>
          </div>

          {/* Net Salary Section */}
          <div className="border-y-2 border-double border-black py-1 mb-6">
            <div className="flex justify-between font-bold text-sm">
              <span>Net Salary</span>
              <span>{formatCurrency(netPay)}</span>
            </div>
          </div>

          {/* Attendance / Shift Section */}
          <div className="space-y-1 mb-6 text-[12px]">
            <div className="flex justify-between border-y border-black py-1">
              <span>No of Normal working Days / Shift Count</span>
              <span className="w-20 text-right">
                {payslip.workedDays != null
                  ? Number(payslip.workedDays).toFixed(2)
                  : "-"}
              </span>
            </div>
            <div className="flex justify-between py-1">
              <span>No of OT working Days / Shift Count</span>
              <span className="w-20 text-right">
                {payslip.otDays != null
                  ? Number(payslip.otDays).toFixed(2)
                  : "-"}
              </span>
            </div>
          </div>

          {/* Company Contribution Section */}
          <div className="text-[12px]">
            <p className="underline mb-2">Company Contribution</p>
            <div className="flex justify-between items-center py-1">
              <span>EPF 12%</span>
              <span className="w-32 border-l border-black pl-8">
                : {formatCurrency(
                  payslip.epfEmployer != null
                    ? payslip.epfEmployer
                    : basicSalary * 0.12
                )}
              </span>
            </div>
            <div className="flex justify-between items-center py-1">
              <span>ETF 3%</span>
              <span className="w-32 border-l border-black pl-8">
                : {formatCurrency(
                  payslip.etfEmployer != null
                    ? payslip.etfEmployer
                    : basicSalary * 0.03
                )}
              </span>
            </div>
          </div>
        </div>
  );
});
