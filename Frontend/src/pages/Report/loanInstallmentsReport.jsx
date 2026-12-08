import React, { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import { Button } from "components/ui/Button";
import { Printer, ArrowLeft, Download } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";
import XLSX from "xlsx-js-style";
import { ColumnSelector } from "components/ui/ColumnSelector";

const LoanInstallmentsReport = () => {
  const navigate = useNavigate();
  const printRef = useRef();

  const allColumns = [
    { key: "index", label: "#", defaultVisible: true, wch: 6 },
    { key: "month", label: "Installment Month", defaultVisible: true, wch: 20 },
    { key: "amount", label: "Amount (LKR)", defaultVisible: true, wch: 18 },
    { key: "paymentDate", label: "Paid Date", defaultVisible: true, wch: 15 },
    { key: "status", label: "Status", defaultVisible: true, wch: 12 }
  ];

  const [visibleColumnKeys, setVisibleColumnKeys] = useState(() => {
    const saved = localStorage.getItem("visible_cols_loan_installments");
    return saved ? JSON.parse(saved) : allColumns.filter(c => c.defaultVisible !== false).map(c => c.key);
  });

  useEffect(() => {
    localStorage.setItem("visible_cols_loan_installments", JSON.stringify(visibleColumnKeys));
  }, [visibleColumnKeys]);

  const show = (key) => visibleColumnKeys.includes(key);

  const [companySettings, setCompanySettings] = useState({ name: "COMPANY NAME", address: "Address" });
  const [employees, setEmployees] = useState([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [loanData, setLoanData] = useState([]);
  const [loading, setLoading] = useState(false);

  const monthLabel = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long" });

  const money = (val) => Number(val || 0).toLocaleString("en-LK", { minimumFractionDigits: 2 });

  useEffect(() => {
    const fetchInitialData = async () => {
      setLoading(true);
      try {
        const token = localStorage.getItem("authToken");
        const [settingsRes, empRes] = await Promise.all([
          axios.get("/company-settings", { headers: { Authorization: `Bearer ${token}` } }),
          axios.get("loan/employees")
        ]);
        setCompanySettings(settingsRes.data || companySettings);
        setEmployees(empRes.data || []);
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    };
    fetchInitialData();
  }, []);

  useEffect(() => {
    if (!selectedEmployeeId) { setLoanData([]); return; }
    const fetchInstallments = async () => {
      setLoading(true);
      try {
        const res = await axios.get(`loan/employee-installments/${selectedEmployeeId}`);
        setLoanData(res.data || []);
      } catch (err) { setLoanData([]); }
      finally { setLoading(false); }
    };
    fetchInstallments();
  }, [selectedEmployeeId]);

  const calculateStats = (installments) => {
    return installments.reduce((acc, inst) => {
      const status = inst.paymentStatus?.toLowerCase();
      const amt = Number(inst.payment_amount || 0);
      if (status === 'paid') { acc.paidAmt += amt; acc.paidCount++; }
      else if (status === 'skipped') { acc.skipAmt += amt; acc.skipCount++; }
      else { acc.pendAmt += amt; acc.pendCount++; }
      return acc;
    }, { paidAmt: 0, paidCount: 0, skipAmt: 0, skipCount: 0, pendAmt: 0, pendCount: 0 });
  };

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Loan_Ledger_${selectedEmployeeId}`,
  });

  const exportToExcel = () => {
    if (loanData.length === 0) return alert("No data to export!");

    const empName = `${loanData[0].employeeFirstName} ${loanData[0].employeeLastName}`;
    const empID = loanData[0].employeesID;
    const period = `Generated On: ${new Date().toLocaleDateString()}`;

    const activeCols = [];
    if (visibleColumnKeys.includes("index")) activeCols.push({ key: "index", label: "#", wch: 6 });
    if (visibleColumnKeys.includes("employeeId")) activeCols.push({ key: "employeeId", label: "Emp ID", wch: 12 });
    if (visibleColumnKeys.includes("month")) activeCols.push({ key: "month", label: "Month", wch: 20 });
    if (visibleColumnKeys.includes("amount")) activeCols.push({ key: "amount", label: "Amount (LKR)", wch: 18 });
    if (visibleColumnKeys.includes("paymentDate")) activeCols.push({ key: "paymentDate", label: "Paid Date", wch: 15 });
    if (visibleColumnKeys.includes("status")) activeCols.push({ key: "status", label: "Status", wch: 12 });

    let finalRows = [
      [{ v: companySettings.name.toUpperCase(), s: { font: { bold: true, sz: 16 }, alignment: { horizontal: "center" } } }],
      [{ v: "EMPLOYEE LOAN LEDGER", s: { font: { bold: true, sz: 12 }, alignment: { horizontal: "center" } } }],
      [{ v: `Employee: ${empName} (ID: ${empID})`, s: { font: { bold: true }, alignment: { horizontal: "center" } } }],
      [{ v: period, s: { font: { sz: 9, italic: true }, alignment: { horizontal: "center" } } }],
      []
    ];

    loanData.forEach((loan) => {
      const stats = calculateStats(loan.installments);

      finalRows.push([
        {
          v: `LOAN: ${loan.loanOptionName} (#${loan.loanID})`,
          s: { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "334155" } } }
        }
      ]);

      const tableHeaders = activeCols.map(col => col.label).map(h => ({
        v: h,
        s: {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "64748b" } },
          alignment: { horizontal: "center" },
          border: { top: { style: "thin" }, bottom: { style: "thin" } }
        }
      }));
      finalRows.push(tableHeaders);

      loan.installments.forEach((inst, idx) => {
        const row = [];
        activeCols.forEach(col => {
          if (col.key === "index") row.push(idx + 1);
          else if (col.key === "employeeId") row.push(loan.employeesID);
          else if (col.key === "month") row.push(inst.month);
          else if (col.key === "amount") row.push({ v: Number(inst.payment_amount), t: 'n', z: '#,##0.00' });
          else if (col.key === "paymentDate") row.push(inst.paymentDate || "-");
          else if (col.key === "status") row.push(inst.paymentStatus?.toUpperCase());
        });
        finalRows.push(row);
      });

      const subTotalRow = [];
      activeCols.forEach((col, cIdx) => {
        if (cIdx === 0) {
          subTotalRow.push("");
        } else if (col.key === "month") {
          subTotalRow.push("TOTAL FOR THIS LOAN");
        } else if (col.key === "amount") {
          subTotalRow.push({ v: (stats.paidAmt + stats.skipAmt + stats.pendAmt), t: 'n', z: '#,##0.00', s: { font: { bold: true }, fill: { fgColor: { rgb: "F1F5F9" } } } });
        } else {
          subTotalRow.push("");
        }
      });
      finalRows.push(subTotalRow);
      finalRows.push([]);
    });

    const ws = XLSX.utils.aoa_to_sheet(finalRows);

    ws["!cols"] = activeCols.map(c => ({ wch: c.wch }));

    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: activeCols.length - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: activeCols.length - 1 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: activeCols.length - 1 } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: activeCols.length - 1 } }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Loan Ledger");
    XLSX.writeFile(wb, `Loan_Ledger_${empID}.xlsx`);
  };

  const getStatusBadge = (status) => {
    const s = status?.toLowerCase();
    if (s === 'paid') return <span className="text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded text-[9px] font-bold border border-emerald-100 uppercase">Paid</span>;
    if (s === 'skipped') return <span className="text-red-600 bg-red-50 px-1.5 py-0.5 rounded text-[9px] font-bold border border-red-100 uppercase">Skipped</span>;
    return <span className="text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded text-[9px] font-bold border border-amber-100 uppercase">Pending</span>;
  };

  // Footer column counts (label cell spans columns before "Amount", trailing cell spans columns after it)
  const leadingCount = ["index", "month"].filter(show).length;
  const trailingCount = ["paymentDate", "status"].filter(show).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 8mm; }
          .no-print { display: none !important; }
          .print-card { border: none !important; box-shadow: none !important; padding: 0 !important; width: 100% !important; margin: 0 !important; }
          .print-scroll { overflow: visible !important; }
          table { font-size: 8.5pt !important; border-collapse: collapse !important; width: 100% !important; min-width: 0 !important; }
          th { background-color: #f1f5f9 !important; border: 1px solid #94a3b8 !important; padding: 5px !important; color: #000 !important; }
          td { border: 1px solid #cbd5e1 !important; padding: 5px !important; }
          .signature-section { margin-top: 40px !important; display: flex !important; justify-content: space-between !important; }
        }
      `}</style>

      {/* Navigation (sticky only from md up, so it never eats the whole phone screen) */}
      <div className="no-print bg-white border-b md:sticky md:top-0 z-50 shadow-sm">
        <div className="px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <Button onClick={() => navigate(-1)} variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Back"><ArrowLeft size={18} /></Button>
            <h1 className="text-sm font-bold truncate">Loan Installment Report</h1>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Employee picker: on its own full-width row on phones, inline from sm up */}
            <select
              value={selectedEmployeeId}
              onChange={(e) => setSelectedEmployeeId(e.target.value)}
              className="order-last sm:order-none w-full sm:w-auto sm:min-w-[220px] h-9 sm:h-8 px-2 border rounded text-xs outline-none focus:ring-1 focus:ring-slate-400"
              aria-label="Select employee"
            >
              <option value="">Select Employee</option>
              {employees.map(emp => <option key={emp.employeeId} value={emp.employeeId}>{emp.employeeFirstName} {emp.employeeLastName}</option>)}
            </select>
            <ColumnSelector columns={allColumns} visibleKeys={visibleColumnKeys} onChange={setVisibleColumnKeys} />
            <Button onClick={exportToExcel} disabled={!loanData.length} variant="outline" className="h-8 px-2 sm:px-3 border-emerald-600 text-emerald-700 hover:bg-emerald-50 text-xs gap-1" aria-label="Export Excel">
              <Download size={14} /> <span className="hidden sm:inline">Excel</span>
            </Button>
            <Button onClick={handlePrint} disabled={!loanData.length} className="h-8 bg-slate-900 text-xs px-2 sm:px-3 gap-1" aria-label="Print PDF">
              <Printer size={14} /> <span className="hidden sm:inline">Print PDF</span>
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto p-2 sm:p-4 md:p-6">
        <div ref={printRef} className="print-card bg-white rounded-lg shadow-sm border p-3 sm:p-6 md:p-8">

          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 border-b-2 border-slate-900 pb-4 mb-6">
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tighter text-slate-900 leading-none break-words">{companySettings.name}</h1>
              <p className="text-[10px] font-bold text-slate-500 mt-1 uppercase break-words">{companySettings.address}</p>
            </div>
            <div className="sm:text-right">
              <span className="inline-block bg-slate-900 text-white px-3 py-1 text-[10px] font-black tracking-widest uppercase">Loan History Ledger</span>
              <p className="text-[9px] font-bold text-slate-400 mt-1 uppercase tracking-tighter">As of {monthLabel}</p>
            </div>
          </div>

          {loanData.length > 0 ? (
            loanData.map((loan) => {
              const stats = calculateStats(loan.installments);
              return (
                <div key={loan.loanID} className="mb-10 break-inside-avoid">
                  {/* Loan Header Info */}
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 bg-slate-100 p-2 border-x border-t border-slate-200">
                    <p className="text-[11px] font-black uppercase break-words">{loan.employeeFirstName} {loan.employeeLastName} ({loan.employeesID})</p>
                    <p className="text-[10px] font-bold text-slate-600 uppercase break-words">{loan.loanOptionName} | ID: #{loan.loanID}</p>
                  </div>

                  {/* Summary Grid */}
                  <div className="grid grid-cols-2 gap-px bg-slate-200 border-x border-b border-slate-200 mb-4">
                    <div className="bg-white p-2 text-center">
                      <p className="text-[8px] font-bold text-emerald-600 uppercase">Paid Total ({stats.paidCount})</p>
                      <p className="text-sm font-black">{money(stats.paidAmt)}</p>
                    </div>
                    <div className="bg-white p-2 text-center">
                      <p className="text-[8px] font-bold text-amber-600 uppercase">Balance ({stats.pendCount})</p>
                      <p className="text-sm font-black">{money(loan.remainingBalance)}</p>
                    </div>
                  </div>

                  {/* Table (5 narrow columns: scrolls sideways inside its own box if a phone is too narrow) */}
                  <div className="overflow-x-auto print-scroll">
                    <table className="w-full min-w-[320px] print:min-w-0">
                      <thead>
                        <tr>
                          {show("index") && <th className="text-center w-8 p-2 text-[10px]">#</th>}
                          {show("month") && <th className="text-left p-2 text-[10px]">Installment Month</th>}
                          {show("amount") && <th className="text-right p-2 text-[10px]">Amount (LKR)</th>}
                          {show("paymentDate") && <th className="text-center p-2 text-[10px]">Paid Date</th>}
                          {show("status") && <th className="text-center p-2 text-[10px]">Status</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {loan.installments.map((inst, i) => (
                          <tr key={i} className="border-b border-slate-100">
                            {show("index") && <td className="text-center font-bold text-slate-400 p-2 text-[11px]">{i + 1}</td>}
                            {show("month") && <td className="font-bold uppercase p-2 text-[11px]">{inst.month}</td>}
                            {show("amount") && (
                              <td className="text-right font-black p-2 text-[11px]">
                                {money(inst.payment_amount)}
                              </td>
                            )}
                            {show("paymentDate") && <td className="text-center text-slate-500 font-mono text-[9px] p-2">{inst.paymentDate || "—"}</td>}
                            {show("status") && <td className="text-center p-2">{getStatusBadge(inst.paymentStatus)}</td>}
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-900 text-white">
                          {leadingCount > 0 && (
                            <td colSpan={leadingCount} className="p-2 text-right text-[9px] font-bold uppercase tracking-widest">Total Liability</td>
                          )}
                          {show("amount") && (
                            <td className="p-2 text-right text-xs font-black">{money(stats.paidAmt + stats.skipAmt + stats.pendAmt)}</td>
                          )}
                          {trailingCount > 0 && <td colSpan={trailingCount}></td>}
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="text-center py-12 sm:py-20 px-4 text-slate-300 font-bold text-xs uppercase tracking-widest border-2 border-dashed rounded-lg">
              {loading ? "Loading..." : "Please select an employee to view the report"}
            </div>
          )}

          {/* Signatures */}
          <div className="signature-section mt-12 flex flex-wrap justify-between items-end gap-6 border-t border-dashed border-slate-300 pt-8">
            <div className="text-center">
              <div className="w-32 sm:w-40 border-b border-slate-900 mb-2"></div>
              <p className="text-[9px] font-black uppercase tracking-widest">Employee Signature</p>
            </div>
            <div className="text-center">
              <div className="w-32 sm:w-40 border-b border-slate-900 mb-2"></div>
              <p className="text-[9px] font-black uppercase tracking-widest">Authorized By</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoanInstallmentsReport;