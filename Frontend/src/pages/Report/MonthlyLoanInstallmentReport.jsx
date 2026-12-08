import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useReactToPrint } from "react-to-print";
import XLSX from "xlsx-js-style";
import { ArrowLeft, Download, FileText, Printer } from "lucide-react";
import axios from "api/axios";
import { Button } from "components/ui/Button";

const initialPeriod = () => {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
};

const money = (value) => Number(value || 0).toLocaleString("en-LK", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const MonthlyLoanInstallmentReport = () => {
  const navigate = useNavigate();
  const printRef = useRef();
  const [period, setPeriod] = useState(initialPeriod);
  const [search, setSearch] = useState("");
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [loanTypeId, setLoanTypeId] = useState("");
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loanTypes, setLoanTypes] = useState([]);
  const [company, setCompany] = useState({ name: "COMPANY NAME" });
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const periodLabel = useMemo(() => {
    const [year, month] = period.split("-").map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  }, [period]);

  useEffect(() => {
    const headers = { Authorization: `Bearer ${localStorage.getItem("authToken")}` };
    Promise.all([
      axios.get("/branches?feature=loan", { headers }),
      axios.get("/departments", { headers }),
      axios.get("/loan-option", { headers }),
      axios.get("/company-settings", { headers }),
    ])
      .then(([branchRes, departmentRes, loanTypeRes, companyRes]) => {
        setBranches(branchRes.data.data || branchRes.data || []);
        setDepartments(departmentRes.data.data || departmentRes.data || []);
        setLoanTypes(loanTypeRes.data.data || loanTypeRes.data || []);
        setCompany(companyRes.data || { name: "COMPANY NAME" });
      })
      .catch(() => setError("Unable to load report filters."));
  }, []);

  useEffect(() => {
    const loadPayments = async () => {
      setLoading(true);
      try {
        const response = await axios.get("/loan/monthly-installment-payments", {
          params: { period, branch_id: branchId || undefined, department_id: departmentId || undefined, loan_type_id: loanTypeId || undefined, search: search || undefined },
        });
        setPayments(Array.isArray(response.data) ? response.data : []);
        setError("");
      } catch (requestError) {
        setPayments([]);
        setError(requestError.response?.data?.error || "Unable to load monthly loan payments.");
      } finally {
        setLoading(false);
      }
    };
    loadPayments();
  }, [period, branchId, departmentId, loanTypeId, search]);

  const total = payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
  const handlePrint = useReactToPrint({ contentRef: printRef, documentTitle: `Monthly_Loan_Installments_${period}` });

  const exportExcel = () => {
    if (!payments.length) return;
    const rows = payments.map((payment, index) => [
      index + 1, payment.employeeId || "-", payment.employeeName || "-", payment.loanID || "-",
      payment.loanType || "-", payment.paymentDate || "-", payment.amount, payment.referenceNo || "-", payment.paymentSource || "-",
    ]);
    rows.push(["", "", "", "", "", "TOTAL PAID", total, "", ""]);
    const sheet = XLSX.utils.aoa_to_sheet([
      [company.name?.toUpperCase() || "COMPANY NAME"],
      ["MONTHLY LOAN INSTALLMENT PAYMENTS"],
      [`Payment Month: ${periodLabel}`],
      [],
      ["#", "Employee ID", "Employee Name", "Loan ID", "Loan Type", "Paid Date", "Amount (LKR)", "Reference No.", "Source"],
      ...rows,
    ]);
    sheet["!cols"] = [6, 14, 28, 15, 18, 14, 16, 20, 14].map((wch) => ({ wch }));
    sheet["!merges"] = [0, 1, 2].map((row) => ({ s: { r: row, c: 0 }, e: { r: row, c: 8 } }));
    ["A1", "A2", "A3"].forEach((cell) => { sheet[cell].s = { font: { bold: true }, alignment: { horizontal: "center" } }; });
    for (let column = 0; column < 9; column += 1) {
      const cell = sheet[XLSX.utils.encode_cell({ r: 4, c: column })];
      cell.s = { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "1E3A8A" } } };
    }
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "Monthly Payments");
    XLSX.writeFile(workbook, `Monthly_Loan_Installment_Payments_${period}.xlsx`);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <style>{`@media print { @page { size: landscape; margin: 8mm; } .no-print { display: none !important; } .print-area { box-shadow: none !important; border: none !important; } }`}</style>
      <header className="no-print bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button onClick={() => navigate(-1)} variant="ghost" size="icon" className="rounded-full"><ArrowLeft className="w-5 h-5" /></Button>
            <div><h1 className="font-black text-sm uppercase">Monthly Loan Installment Payments</h1><p className="text-[10px] text-slate-500 font-bold uppercase">Paid employee loan installments</p></div>
          </div>
          <div className="flex gap-2">
            <Button onClick={exportExcel} disabled={!payments.length} variant="outline" className="text-xs gap-2"><Download size={16} /> Export Excel</Button>
            <Button onClick={handlePrint} disabled={!payments.length} className="text-xs gap-2"><Printer size={16} /> Print</Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
        <section className="no-print report-filter-bar bg-white rounded-xl border border-slate-200/90 px-3 py-2.5 sm:px-4 sm:py-3 shadow-[0_1px_3px_rgba(15,23,42,0.04)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <label className="flex flex-col">Payment month<input aria-label="Payment month" type="month" value={period} onChange={(event) => setPeriod(event.target.value)} className="mt-1 w-full rounded-lg border border-blue-200 px-2.5" /></label>
          <label className="flex flex-col">Branch<select value={branchId} onChange={(event) => setBranchId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-2.5"><option value="">All branches</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
          <label className="flex flex-col">Department<select value={departmentId} onChange={(event) => setDepartmentId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-2.5"><option value="">All departments</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>
          <label className="flex flex-col">Loan type<select value={loanTypeId} onChange={(event) => setLoanTypeId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-2.5"><option value="">All loan types</option>{loanTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select></label>
          <label className="flex flex-col">Search<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search employee or loan ID..." className="mt-1 w-full rounded-lg border border-slate-200 px-2.5" /></label>
        </section>

        <section ref={printRef} className="print-area bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-4 sm:px-6 py-5 border-b border-slate-200 flex flex-wrap gap-4 justify-between items-center">
            <div><p className="font-black text-base uppercase">{company.name || "Company Name"}</p><h2 className="text-sm font-bold text-slate-600">Monthly Loan Installment Payments — {periodLabel}</h2></div>
            <div className="text-right"><p className="text-[10px] uppercase text-slate-500 font-bold">Total paid</p><p className="text-xl font-black text-emerald-700">LKR {money(total)}</p></div>
          </div>
          <div className="px-4 py-2 flex justify-between text-xs text-slate-500"><span>{payments.length} payment{payments.length === 1 ? "" : "s"}</span><span>{loading ? "Loading…" : "Paid installments only"}</span></div>
          {error ? <div className="m-4 rounded-lg bg-red-50 text-red-700 p-4 text-sm">{error}</div> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead className="bg-slate-800 text-white text-xs uppercase"><tr><th className="p-3 text-left">#</th><th className="p-3 text-left">Employee</th><th className="p-3 text-left">Loan</th><th className="p-3 text-left">Loan Type</th><th className="p-3 text-left">Paid Date</th><th className="p-3 text-right">Amount (LKR)</th><th className="p-3 text-left">Reference</th><th className="p-3 text-left">Source</th></tr></thead><tbody>{payments.map((payment, index) => <tr key={payment.paymentId} className="border-b border-slate-100"><td className="p-3 text-slate-500">{index + 1}</td><td className="p-3"><p className="font-bold">{payment.employeeName}</p><p className="text-xs text-slate-500">{payment.employeeId} · {payment.branchName || "-"} / {payment.departmentName || "-"}</p></td><td className="p-3 font-mono">{payment.loanID || "-"}</td><td className="p-3">{payment.loanType || "-"}</td><td className="p-3">{payment.paymentDate}</td><td className="p-3 text-right font-black">{money(payment.amount)}</td><td className="p-3">{payment.referenceNo || "-"}</td><td className="p-3">{payment.paymentSource || "-"}</td></tr>)}</tbody><tfoot><tr className="bg-slate-900 text-white font-black"><td colSpan="5" className="p-3 text-right">TOTAL PAID</td><td className="p-3 text-right">{money(total)}</td><td colSpan="2" /></tr></tfoot></table>{!loading && !payments.length && <div className="py-16 text-center text-slate-400"><FileText className="mx-auto mb-3" /><p className="font-bold">No paid loan installments for {periodLabel}.</p></div>}</div>
          )}
        </section>
      </main>
    </div>
  );
};

export default MonthlyLoanInstallmentReport;
