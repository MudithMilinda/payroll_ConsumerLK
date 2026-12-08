import React from "react";

export default function StepProgress({ steps, currentStep }) {
  return (
    <div className="bg-white shadow rounded p-6 mb-6 border border-green-200">
      <h3 className="font-bold text-2xl mb-8 text-gradient bg-clip-text text-transparent bg-gradient-to-r from-blue-600 via-black-500 to-red-500 italic">
        Loan Application Process
      </h3>
      <div className="flex items-center gap-6">
        {steps.map((s, i) => (
          <div key={s} className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center border ${
                i < currentStep
                  ? "bg-green-800 border-transparent text-white"
                  : i === currentStep
                  ? "bg-blue-800 border-blue-800 text-white"
                  : "bg-white border-gray-300 text-gray-500"
              }`}
            >
              {i + 1}
            </div>
            <div
              className={`hidden md:block ${
                i <= currentStep ? "text-gray-800" : "text-gray-400"
              }`}
            >
              <div className="hidden md:block font-semibold text-lg">{s}</div>
            </div>
            {i < steps.length - 1 && (
              <div
                className={`w-10 h-0.5 ${
                  i < currentStep ? "bg-blue-600" : "bg-gray-200"
                } hidden md:block`}
              ></div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
