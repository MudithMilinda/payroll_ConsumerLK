import React, { useEffect, useRef, useState } from "react";
import axios from "api/axios";
import { useReactToPrint } from "react-to-print";
import { PayslipDesignCanvas, paperDimensions, SAMPLE_PAYSLIP } from "components/PayslipDesignCanvas";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "components/ui/Dialog";
import { fitPayslipScale } from "utils/payslipPreview";
import { sheetLayout } from "utils/payslipSheet";
import { ChevronDown } from "lucide-react";

const inputClass = "rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700";
function LayoutSelect({ label, value, onChange, children }) {
  return <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
    <span>{label}</span>
    <span className="relative block">
      <select value={value} onChange={onChange} className="h-9 w-full min-w-[88px] appearance-none rounded-lg border border-slate-300 bg-white pl-3 pr-9 text-xs text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20">{children}</select>
      <ChevronDown aria-hidden="true" size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" />
    </span>
  </label>;
}

export function PayslipSheetPrint({ payslips = [], company, onClose, designOverride, onLayoutChange, onSave, saving = false, designName = "", onDesignNameChange }) {
  const editorPreview = Boolean(designOverride && onLayoutChange);
  const initial = designOverride?.printLayout || {};
  const [design, setDesign] = useState(designOverride || null);
  const [loading, setLoading] = useState(!designOverride);
  const [error, setError] = useState("");
  const [paper, setPaper] = useState(initial.paper || "A4");
  const [orientation, setOrientation] = useState(initial.orientation || "portrait");
  const [customWidth, setCustomWidth] = useState(String(initial.width ?? 210));
  const [customHeight, setCustomHeight] = useState(String(initial.height ?? 297));
  const [columns, setColumns] = useState(initial.columns || 1);
  const [rows, setRows] = useState(initial.rows || 2);
  const [margin, setMargin] = useState(initial.margin ?? 0);
  const [gap, setGap] = useState(initial.gap ?? 0);
  const [previewScale, setPreviewScale] = useState(1);
  const viewportRef = useRef(null);
  const printRef = useRef(null);
  const width = paper === "custom" ? Number(customWidth) : paper === "A5" ? (orientation === "portrait" ? 148 : 210) : (orientation === "portrait" ? 210 : 297);
  const height = paper === "custom" ? Number(customHeight) : paper === "A5" ? (orientation === "portrait" ? 210 : 148) : (orientation === "portrait" ? 297 : 210);
  const valid = width >= 30 && width <= 1000 && height >= 30 && height <= 1000 && Number.isFinite(width) && Number.isFinite(height) && (paper !== "custom" || (customWidth !== "" && customHeight !== ""));
  const [designWidth, designHeight] = design ? paperDimensions(design) : [1, 1];
  const layout = valid && design ? sheetLayout(width, height, columns, rows, designWidth, designHeight, margin, gap) : null;
  const print = useReactToPrint({ contentRef: printRef, pageStyle: `@page { size: ${width}mm ${height}mm; margin: 0; } body { margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .payslip-print-sheet { break-after: page; page-break-after: always; } .payslip-print-sheet:last-child { break-after: auto; page-break-after: auto; }` });

  useEffect(() => {
    if (designOverride) { setDesign(designOverride); return; }
    let active = true;
    axios.get("/company/payslip-design").then(({ data }) => {
      if (!active) return;
      if (!data.design) setError("Set an active payslip design before using the page layout preview.");
      else {
        setDesign(data.design);
        const layout = data.design.printLayout;
        if (layout) {
          setPaper(layout.paper); setOrientation(layout.orientation);
          setCustomWidth(String(layout.width)); setCustomHeight(String(layout.height));
          setColumns(layout.columns); setRows(layout.rows);
          setMargin(layout.margin ?? 0); setGap(layout.gap ?? 0);
        }
      }
    }).catch(() => { if (active) setError("Could not load the active payslip design."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [designOverride]);
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !valid || !design || !layout?.fits) return;
    const measure = () => setPreviewScale(fitPayslipScale(width, viewport.clientWidth));
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(viewport);
    window.addEventListener("resize", measure);
    return () => { observer?.disconnect(); window.removeEventListener("resize", measure); };
  }, [width, valid, design, layout?.fits]);

  const perPage = rows * columns;
  const slips = editorPreview ? Array.from({ length: perPage }, (_, index) => ({ ...SAMPLE_PAYSLIP, employeeName: `Sample employee ${index + 1}`, employeeId: `EMP${String(index + 1).padStart(3, "0")}` })) : payslips;
  const pages = Array.from({ length: Math.ceil(slips.length / perPage) }, (_, index) => slips.slice(index * perPage, (index + 1) * perPage));
  const change = (key, value) => {
    const safeDimension = (raw, fallback) => Number(raw) >= 30 && Number(raw) <= 1000 ? Number(raw) : fallback;
    const next = { paper, orientation, width: safeDimension(customWidth, initial.width ?? 210), height: safeDimension(customHeight, initial.height ?? 297), columns, rows, margin, gap, [key]: value };
    if (key === "paper") setPaper(value);
    if (key === "orientation") setOrientation(value);
    if (key === "width") setCustomWidth(String(value));
    if (key === "height") setCustomHeight(String(value));
    if (key === "columns") setColumns(value);
    if (key === "rows") setRows(value);
    if (key === "margin") setMargin(value);
    if (key === "gap") setGap(value);
    if (!["width", "height"].includes(key) || (Number(value) >= 30 && Number(value) <= 1000)) onLayoutChange?.(next);
  };
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="flex max-h-[94vh] flex-col gap-0 overflow-hidden border-none bg-white p-0" style={{ width: "min(1100px, 96vw)", maxWidth: "96vw" }}>
      <div className="shrink-0 border-b px-5 py-3 pr-14"><DialogHeader><DialogTitle>Print layout preview</DialogTitle><DialogDescription>{editorPreview ? "Choose the print sheet layout for this design." : "Preview the active design on the saved print sheet layout."}</DialogDescription></DialogHeader></div>
      <div className="flex shrink-0 flex-wrap items-end gap-3 border-b p-4 text-xs text-slate-700">
        {editorPreview ? <>
        <LayoutSelect label="Paper size" value={paper} onChange={e => change("paper", e.target.value)}><option>A4</option><option>A5</option><option value="custom">Custom</option></LayoutSelect>
        {paper === "custom" ? <><label className="flex flex-col gap-1">Width (mm)<input className={`${inputClass} h-9 w-24`} type="number" min="30" max="1000" value={customWidth} onChange={e => change("width", e.target.value === "" ? "" : Number(e.target.value))} /></label><label className="flex flex-col gap-1">Height (mm)<input className={`${inputClass} h-9 w-24`} type="number" min="30" max="1000" value={customHeight} onChange={e => change("height", e.target.value === "" ? "" : Number(e.target.value))} /></label></> : <LayoutSelect label="Orientation" value={orientation} onChange={e => change("orientation", e.target.value)}><option value="portrait">Portrait</option><option value="landscape">Landscape</option></LayoutSelect>}
        <LayoutSelect label="Columns" value={columns} onChange={e => change("columns", Number(e.target.value))}>{[1, 2, 3, 4].map(n => <option key={n}>{n}</option>)}</LayoutSelect>
        <LayoutSelect label="Rows" value={rows} onChange={e => change("rows", Number(e.target.value))}>{[1, 2, 3, 4].map(n => <option key={n}>{n}</option>)}</LayoutSelect>
        <label className="flex flex-col gap-1">Margin (mm)<input className={`${inputClass} h-9 w-20`} type="number" min="0" max="30" value={margin} onChange={e => change("margin", Math.max(0, Math.min(30, Number(e.target.value) || 0)))} /></label>
        <label className="flex flex-col gap-1">Gap (mm)<input className={`${inputClass} h-9 w-20`} type="number" min="0" max="30" value={gap} onChange={e => change("gap", Math.max(0, Math.min(30, Number(e.target.value) || 0)))} /></label>
        {onDesignNameChange && <label className="flex flex-col gap-1">Design name<input className={`${inputClass} h-9 w-40`} value={designName} maxLength={120} onChange={event => onDesignNameChange(event.target.value)} placeholder="Enter design name" /></label>}
        <button type="button" onClick={onSave} disabled={!valid || !layout?.fits || saving || (onDesignNameChange && !designName.trim())} className="ml-auto rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50">{saving ? "Saving..." : "Save"}</button>
        </> : <button type="button" disabled={loading || !!error || !valid || !layout?.fits || !pages.length} onClick={() => print()} className="ml-auto rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50">Print</button>}
        <p className="basis-full text-slate-500">{valid ? `${perPage} slips per sheet · ${slips.length} slips · ${pages.length} sheet${pages.length === 1 ? "" : "s"} · Payslip size: ${designWidth} × ${designHeight} mm` : "Enter a paper width and height between 30 and 1000 mm."}</p>
      </div>
      {loading ? <p className="p-5 text-sm">Loading design...</p> : error ? <p role="alert" className="p-5 text-sm text-red-700">{error}</p> : !valid ? <p className="p-5 text-sm text-red-700">Enter a valid paper size.</p> : !layout?.fits ? <p role="alert" className="p-5 text-sm text-amber-800">The selected number of payslips does not fit on this paper at the designed size. Choose a larger paper, fewer rows or columns, or reduce the margin or gap.</p> :
        <div ref={viewportRef} className="min-h-0 flex-1 overflow-auto bg-slate-100 p-4"><div className="mx-auto w-max" style={{ zoom: previewScale }}><div ref={printRef}>
          {pages.map((page, index) => <div key={index} className="payslip-print-sheet" style={{ width: `${width}mm`, height: `${height}mm`, boxSizing: "border-box", background: "white", display: "grid", padding: `${layout.margin}mm`, gap: `${layout.gap}mm`, gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
            {page.map((payslip, slot) => <div key={slot} style={{ overflow: "hidden", display: "flex", alignItems: "flex-start", justifyContent: "center" }}><PayslipDesignCanvas design={design} payslip={payslip} company={company || {}} /></div>)}
          </div>)}
        </div></div></div>}
    </DialogContent>
  </Dialog>;
}
