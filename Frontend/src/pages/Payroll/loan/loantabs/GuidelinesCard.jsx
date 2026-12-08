import React from "react";

export default function GuidelinesCard({ form}) {
  return (
    <div className="bg-white border rounded p-4 shadow-sm">
      <h4 className="font-semibold mb-3 text-green-600 italic ">
        Loan Guidelines
      </h4>
      <ul className="text-sm space-y-2 text-gray-600 italic">
        {/* <li>• You must have at least 6 months of employment.</li> */}
        <li>
          • The loan amount and number of installments are used to calculate
          your repayment plan.
        </li>
        <li>
          • If interest is applicable, the interest is calculated based on your
          selected rate and whether it’s annual or monthly.
        </li>
        <li>
          • Total interest is added to the loan amount, and the result is
          divided by the number of installments to get the monthly payment.
        </li>
        <li>
          Total Interest = P × R × M / (12 × 100)
          <br />
          Where: <br /> P = Principal (Loan Amount) <br />R = Annual Interest
          Rate (%) <br />M = Number of Months
        </li>
      </ul>
    </div>
  );
}
