import { Button } from "components/ui/Button";
import React, { useEffect, useState } from "react";
import axios from "api/axios";
import { toast, ToastContainer } from "react-toastify";

export default function LoanInstallment({
  installments,
  setInstallments,
  selectedLoan,
  setSelectedInstallment,
  setIsPaymentModalOpen,
  paymentForm,
}) {
  const toLocalDateInput = (value) => {
    if (!value) return "";
    const date = value instanceof Date ? value : new Date(value);
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  const fetchInstallments = async () => {
    if (!selectedLoan) return;
    try {
      const { data } = await axios.get(
        `/payroll/loan/payment/add${selectedLoan.id}`
      );
      setInstallments(data);
    } catch (err) {
      console.error("Error fetching installments", err);
      setInstallments([]);
    }
  };

  useEffect(() => {
    fetchInstallments();
  }, [selectedLoan]);

  const handlePayClick = (installment) => {
    setSelectedInstallment(installment);
    paymentForm.setValue("amount", installment.payment_amount);
    paymentForm.setValue("month", installment.month);
    paymentForm.setValue("status", "paid");
    paymentForm.setValue(
      "reference_no",
      `PAY-${selectedLoan?.id}-${Date.now()}`
    );
    setIsPaymentModalOpen(true);
  };

const handleSkipClick = async (installment) => {
  try {
    const referenceNo = `SKIP-${selectedLoan?.id}-${Date.now()}`;

    const res = await axios.post(
      `/payroll/loan/payment/add/${installment.id}/skip`,
      {
        reference_no: referenceNo,
        payment_date: toLocalDateInput(new Date()),
        status: "skipped",
      }
    );

    // Save to form so it stays consistent with backend
    paymentForm.setValue("reference_no", referenceNo);
    paymentForm.setValue("status", "skipped");
    paymentForm.setValue("payment_date", toLocalDateInput(new Date()));

    // Refresh updated data
    await fetchInstallments();

    setIsPaymentModalOpen(false); // Close modal if you want

    if (res.data?.message) {
      toast.success(res.data.message);
    } else {
      toast.success("Installment skipped successfully");
    }
  } catch (err) {
    console.error(err);
    toast.error("Failed to skip installment");
  }
};



  if (!installments || installments.length === 0) {
    return (
      <div className="col-span-2 p-6">
        <h4 className="font-bold text-gray-800 mb-4">Installment Schedule</h4>
        <p className="text-gray-500">No installments available</p>
      </div>
    );
  }

  return (
    <div className="col-span-2 p-6 flex flex-col">
      <h4 className="font-bold text-gray-800 mb-4">Installment Schedule</h4>

      <div className="flex-1 overflow-y-auto space-y-3 pr-2">
        {installments.map((item) => (
          <div
            key={item.id}
            className={`flex items-center justify-between p-3 rounded-lg border shadow-sm ${
              item.status === "paid"
                ? "bg-green-50 border-green-200"
                : item.status === "skipped"
                ? "bg-yellow-50 border-yellow-200"
                : "bg-white"
            }`}
          >
            <div>
              <p className="font-semibold text-gray-800">
                {item.month} ({item.installment})
              </p>
              <p className="text-sm text-gray-600">
                Rs. {item.payment_amount || "0.00"}
              </p>
            </div>

            <div className="flex gap-2">
              {item.status !== "paid" && item.status !== "skipped" && (
                <Button
                  size="sm"
                  className="bg-green-500 text-white"
                  onClick={() => handlePayClick(item)}
                >
                  Pay
                </Button>
              )}

              {item.status !== "skipped" && item.status !== "paid" && (
                <Button
                  size="sm"
                  className="bg-yellow-500 hover:bg-yellow-600 text-white"
                  onClick={() => handleSkipClick(item)}
                >
                  Skip
                </Button>
              )}

              {item.status === "paid" && (
                <span className="text-green-700 font-semibold">Paid</span>
              )}
              {item.status === "skipped" && (
                <span className="text-yellow-700 font-semibold">Skipped</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
