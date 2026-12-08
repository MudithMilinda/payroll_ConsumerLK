import { DefaultPayslip } from "./DefaultPayslip";
import React, { useEffect, useRef, useState } from "react";
import axios from "api/axios";
import { useReactToPrint } from "react-to-print";
import { PayslipDesignCanvas, paperDimensions, printPaperSize } from "components/PayslipDesignCanvas";
import { fitPayslipScale } from "utils/payslipPreview";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "components/ui/Dialog";

export const PayslipModal = ({ payslip, isOpen, onClose, companySettings, onPageLayout }) => {
  const [design, setDesign] = useState(null);
  const [designLoading, setDesignLoading] = useState(false);
  const [designError, setDesignError] = useState(false);
  const [fitPreview, setFitPreview] = useState(true);
  const [fitScale, setFitScale] = useState(1);
  const printRef = useRef(null);
  const previewViewportRef = useRef(null);
  const handlePrint = useReactToPrint({ contentRef: printRef, pageStyle: `@page { size: ${printPaperSize(design)}; margin: 0; } body { margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }` });
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setDesignLoading(true);
    setDesignError(false);
    setFitPreview(true);
    axios.get("/company/payslip-design").then(({ data }) => { if (active) setDesign(data.design || null); })
      .catch(() => { if (active) setDesignError(true); })
      .finally(() => { if (active) setDesignLoading(false); });
    return () => { active = false; };
  }, [isOpen]);
  useEffect(() => {
    const viewport = previewViewportRef.current;
    if (!isOpen || !design || !viewport) return;
    const [width] = paperDimensions(design);
    const measure = () => setFitScale(fitPayslipScale(width, viewport.clientWidth));
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(viewport);
    window.addEventListener("resize", measure);
    return () => { observer?.disconnect(); window.removeEventListener("resize", measure); };
  }, [isOpen, design, designLoading, designError]);
  if (!payslip) return null;

  const dimensions = design ? paperDimensions(design) : null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="gap-0 p-0 bg-white text-black overflow-hidden border-none max-h-[95vh] flex flex-col" style={{ width: dimensions ? `min(calc(${dimensions[0]}mm + 32px), 96vw)` : "min(42rem, 96vw)", maxWidth: "96vw" }}>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b px-5 py-3 pr-14">
          <DialogHeader className="min-w-0">
            <DialogTitle className="text-sm font-semibold">Payslip</DialogTitle>
            <DialogDescription className="text-xs text-slate-500"><span className="block">{payslip.employeeName}</span><span className="block">{dimensions ? `${dimensions[0]} × ${dimensions[1]} mm` : "Monthly salary statement"}</span></DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2">
            {design && <button type="button" onClick={() => setFitPreview(value => !value)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">{fitPreview ? "Actual size" : "Fit to window"}</button>}
            <button type="button" onClick={() => design?.printLayout && onPageLayout ? onPageLayout([payslip], design) : handlePrint()} disabled={designLoading || designError} className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">Print Payslip</button>
          </div>
        </div>
        {designLoading ? <p className="p-6 text-sm text-slate-500">Loading payslip design...</p> : designError ? <p className="p-6 text-sm text-red-600">Unable to load the payslip design. Close and reopen to try again.</p> : design ? <div ref={previewViewportRef} className="min-h-0 flex-1 overflow-auto bg-slate-100 p-4"><div className="mx-auto w-max" style={{ zoom: fitPreview ? fitScale : 1 }}><div ref={printRef}><PayslipDesignCanvas design={design} payslip={payslip} company={companySettings || {}} /></div></div></div> : <DefaultPayslip ref={printRef} payslip={payslip} companySettings={companySettings} />}
      </DialogContent>
    </Dialog>
  );
};
