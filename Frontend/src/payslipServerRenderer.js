import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PayslipDesignCanvas, paperDimensions } from "./components/PayslipDesignCanvas";
import { DefaultPayslip } from "./components/DefaultPayslip";
import { applyPayslipFlow, calculateFlowPositions } from "./utils/payslipFlow";

export function renderPayslip(payslip, company, design) {
  const markup = renderToStaticMarkup(design
    ? <PayslipDesignCanvas design={design} payslip={payslip} company={company} />
    : <DefaultPayslip payslip={payslip} companySettings={company} />);
  return { markup, dimensions: design ? paperDimensions(design) : [210, 297] };
}

export { applyPayslipFlow, calculateFlowPositions };
