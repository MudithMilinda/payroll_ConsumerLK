import React, { useRef, useState, useEffect, useMemo } from "react";
import { useReactToPrint } from "react-to-print";
import { Button } from "components/ui/Button";
import { Printer, ArrowLeft, FileSpreadsheet } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "api/axios";

const CashWithdrawalReport = () => {
  const navigate = useNavigate();
  const printRef = useRef();

  const [paysheetData, setPaysheetData] = useState([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  // Data Fetching (ඔබේ දැනට පවතින API එකම භාවිත කළ හැක)
  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await axios.get("/paysheet", {
          params: { from_date: fromDate, to_date: toDate }
        });
        setPaysheetData(res.data?.employees || []);
      } catch (err) {
        console.error("Error loading data", err);
      }
    };
    fetchData();
  }, [fromDate, toDate]);

  // දත්ත වෙන් කිරීමේ Logic එක (Grouping Logic)
  const reportGroups = useMemo(() => {
    const groups = {
      epfSalary: { banked: 0, cash: 0, label: "EPF Net Salary" },
      nonEpfSalary: { banked: 0, cash: 0, label: "NON EPF Net Salary" },
      officeNonEpf: { banked: 0, cash: 0, label: "OFFICE NON EPF Net Salary" },
      officeEpf: { banked: 0, cash: 0, label: "OFFICE EPF Net Salary" },
    };

    paysheetData.forEach((emp) => {
      const netPay = Number(emp.netPay || 0);
      const isCash = emp.payment_method?.toLowerCase() === "cash";
      
      // මෙතනදී ඔබේ DB එකේ ඇති category/type අනුව logic එක වෙනස් කරගන්න
      if (emp.category === "OFFICE") {
        if (emp.is_epf) groups.officeEpf.banked += netPay;
        else groups.officeNonEpf.banked += netPay;
      } else {
        if (emp.is_epf) {
           groups.epfSalary.banked += netPay;
        } else {
          if (isCash) groups.nonEpfSalary.cash += netPay;
          else groups.nonEpfSalary.banked += netPay;
        }
      }
    });

    return groups;
  }, [paysheetData]);

  const bankTotal = Object.values(reportGroups).reduce((sum, g) => sum + g.banked, 0);
  const cashTotal = Object.values(reportGroups).reduce((sum, g) => sum + g.cash, 0);
  const reportTotal = bankTotal + cashTotal;

  const handlePrint = useReactToPrint({ contentRef: printRef });

  const formatCurrency = (val) => 
    Number(val || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      {/* Action Buttons */}
      <div className="no-print flex justify-between mb-6 bg-white p-4 rounded shadow-sm">
        <Button onClick={() => navigate(-1)} variant="ghost" className="gap-2">
          <ArrowLeft size={18} /> Back
        </Button>
        <Button onClick={handlePrint} className="bg-indigo-600 gap-2">
          <Printer size={16} /> Print Report
        </Button>
      </div>

      {/* Report Sheet */}
      <div ref={printRef} className="bg-white p-12 shadow-lg mx-auto max-w-[800px] min-h-[1000px] font-sans text-slate-800">
        <div className="mb-8">
          <h1 className="text-xl font-bold">Ceylon Catch (Pvt) Ltd</h1>
          <p className="text-md">Cash Withdrawal for Salary payable for the month of December - 2025</p>
        </div>

        <div className="space-y-10">
          {/* Section 1: EPF Net Salary */}
          <Section label={reportGroups.epfSalary.label} banked={reportGroups.epfSalary.banked} />

          {/* Section 2: NON EPF Net Salary (Cash + Bank) */}
          <div className="max-w-md ml-auto">
             <div className="flex justify-between py-1">
               <span>Banked Amount</span>
               <span>{formatCurrency(reportGroups.nonEpfSalary.banked)}</span>
             </div>
             <div className="flex justify-between py-1">
               <span>Cash to be withdrawal</span>
               <span>{formatCurrency(reportGroups.nonEpfSalary.cash)}</span>
             </div>
             <div className="flex justify-between border-t border-black font-bold pt-1">
               <span>{reportGroups.nonEpfSalary.label}</span>
               <span>{formatCurrency(reportGroups.nonEpfSalary.banked + reportGroups.nonEpfSalary.cash)}</span>
             </div>
          </div>

          {/* Section 3: OFFICE NON EPF */}
          <Section label={reportGroups.officeNonEpf.label} banked={reportGroups.officeNonEpf.banked} />

          {/* Section 4: OFFICE EPF */}
          <Section label={reportGroups.officeEpf.label} banked={reportGroups.officeEpf.banked} />
        </div>

        {/* Grand Totals */}
        <div className="mt-16 border-t-2 border-slate-100 pt-6 space-y-2 max-w-xs">
          <div className="flex justify-between font-bold">
            <span>Bank Total</span>
            <span>{formatCurrency(bankTotal)}</span>
          </div>
          <div className="flex justify-between font-bold">
            <span>Cash Total</span>
            <span>{formatCurrency(cashTotal)}</span>
          </div>
          <div className="flex justify-between font-bold text-lg border-t border-slate-300 pt-2">
            <span>Report Total</span>
            <span>{formatCurrency(reportTotal)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

// Reusable Component for simple sections
const Section = ({ label, banked }) => (
  <div className="max-w-md ml-auto">
    <div className="flex justify-between py-1">
      <span>Banked Amount</span>
      <span>{Number(banked).toLocaleString(undefined, {minimumFractionDigits:2})}</span>
    </div>
    <div className="flex justify-between border-t border-black font-bold pt-1">
      <span>{label}</span>
      <span>{Number(banked).toLocaleString(undefined, {minimumFractionDigits:2})}</span>
    </div>
  </div>
);

export default CashWithdrawalReport;