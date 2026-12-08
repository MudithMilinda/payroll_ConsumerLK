import React, { useEffect, useRef, useState } from "react";
import { applyPayslipFlow } from "../utils/payslipFlow";
import { CustomPayslipTable, EarningsPayslipTable } from "./PayslipTables";

export const FIELD_LABELS = {
  text: "Text box", line: "Line", signature: "Signature line", companyName: "Company name", companyAddress: "Company address", logo: "Company logo", table: "Custom table", earningsTable: "Earnings and deductions table",
  employeeId: "Employee ID", employeeName: "Employee name", designation: "Designation", period: "Salary period",
  basicSalary: "Basic salary", allowances: "Allowance list", deductions: "Deduction list", totalAllowances: "Total allowances",
  totalDeductions: "Total deductions", grossSalary: "Gross salary", tax: "Tax", netPay: "Net pay",
  workedDays: "Worked days", otDays: "OT days", epfEmployer: "Employer EPF", etfEmployer: "Employer ETF",
};

const item = (id, type, x, y, width, height, text = "", fontSize = 12, bold = false) => ({ id, type, x, y, width, height, text, fontSize, bold, border: false, align: "left" });
export const DEFAULT_PAYSLIP_DESIGN = { paper: "A4", orientation: "portrait", items: [
  item("logo", "logo", 5, 4, 15, 9), item("company", "companyName", 23, 4, 70, 4, "", 18, true),
  item("title", "text", 23, 9, 70, 4, "Employee Pay Slip", 14, true), item("period", "period", 5, 16, 85, 3, "Period: "),
  item("id", "employeeId", 5, 21, 42, 3, "Employee ID: "), item("name", "employeeName", 5, 25, 85, 3, "Employee: "),
  item("designation", "designation", 5, 29, 85, 3, "Designation: "), item("basic", "basicSalary", 5, 35, 90, 4, "Basic salary: ", 12, true),
  item("allowances", "allowances", 5, 40, 90, 14, "Earnings", 12, true), item("deductions", "deductions", 5, 56, 90, 14, "Deductions", 12, true),
  item("net", "netPay", 5, 72, 90, 5, "Net salary: ", 15, true),
] };

export const SAMPLE_PAYSLIP = { employeeId: "EMP001", employeeName: "Employee Name", employee: { designation: "Designation" }, month: "January", year: "2026", basicSalary: 75000, allowances: [{ type: "Transport", amount: 5000 }], deductions: [{ type: "EPF", amount: 6000 }], totalAllowances: 5000, totalDeductions: 6000, taxAmount: 0, netPay: 74000, workedDays: 22, otDays: 1, epfEmployer: 9000, etfEmployer: 2250 };
export const SAMPLE_COMPANY = { name: "COMPANY NAME", address: "Company address" };

export function paperDimensions(design) {
  if (design.paper === "custom") {
    const dimension = (value, fallback) => Number.isFinite(Number(value)) && Number(value) >= 30 && Number(value) <= 1000 ? Number(value) : fallback;
    return [dimension(design.paperWidth, 210), dimension(design.paperHeight, 297)];
  }
  const [w, h] = design.paper === "A5" ? [148, 210] : [210, 297];
  return design.orientation === "landscape" ? [h, w] : [w, h];
}

export function printPaperSize(design) {
  if (!design) return "A4 portrait";
  if (design.paper === "custom") {
    const [width, height] = paperDimensions(design);
    return `${width}mm ${height}mm`;
  }
  return `${design.paper === "A5" ? "A5" : "A4"} ${design.orientation === "landscape" ? "landscape" : "portrait"}`;
}

const money = value => Number(value || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function isPayslipFieldClipped(node) {
  const paper = node.closest(".payslip-design-paper");
  const fieldBounds = node.getBoundingClientRect();
  const paperBounds = paper?.getBoundingClientRect();
  return node.scrollHeight > node.clientHeight + 1 || node.scrollWidth > node.clientWidth + 1 || Boolean(paperBounds && (fieldBounds.bottom > paperBounds.bottom + 1 || fieldBounds.right > paperBounds.right + 1));
}

function fieldValue(type, payslip, company) {
  const employee = payslip.employee || {};
  const additional = { department: employee.department?.name ?? employee.department ?? payslip.department, paymentMethod: payslip.paymentMethod ?? employee.paymentMethod, epfNumber: employee.epfNumber ?? payslip.epfNumber, absentDays: payslip.absentDays };
  if (Object.prototype.hasOwnProperty.call(additional, type)) return typeof additional[type] === "object" ? "" : (additional[type] ?? "");
  const values = { companyName: company?.name || "", companyAddress: company?.address || "", employeeId: payslip.employeeId || "", employeeName: payslip.employeeName || "", designation: payslip.employee?.designation || "-", period: `${payslip.month || ""} ${payslip.year || ""}`.trim(), basicSalary: money(payslip.basicSalary), totalAllowances: money(payslip.totalAllowances), totalDeductions: money(payslip.totalDeductions), grossSalary: money(Number(payslip.basicSalary || 0) + Number(payslip.totalAllowances || 0)), tax: money(payslip.taxAmount), netPay: money(payslip.netPay), workedDays: payslip.workedDays ?? "-", otDays: payslip.otDays ?? "-", epfEmployer: money(payslip.epfEmployer ?? Number(payslip.basicSalary || 0) * 0.12), etfEmployer: money(payslip.etfEmployer ?? Number(payslip.basicSalary || 0) * 0.03) };
  return values[type] ?? "";
}

const EMPLOYEE_DETAIL_TYPES = new Set(["employeeId", "employeeName", "designation", "period"]);

function employeeDetail(element, payslip, company) {
  const value = fieldValue(element.type, payslip, company);
  let label = element.text.replace(/:\s*$/, "").trim();
  if (element.type === "employeeId" && /^employee id$/i.test(label)) label = "Employee No";
  if (element.type === "employeeName" && /^employee$/i.test(label)) label = "Employee Name";
  if (!label) return value;
  return <div style={{ display: "grid", gridTemplateColumns: "120px 8px minmax(0, 1fr)", textAlign: "left", alignItems: "start" }}><span style={{ whiteSpace: "nowrap" }}>{label}</span><span aria-hidden="true">:</span><span style={{ minWidth: 0 }}>{value}</span></div>;
}

export function PayslipDesignCanvas({ design, payslip = SAMPLE_PAYSLIP, company = SAMPLE_COMPANY, selectedId, selectedIds = [], selectedTableCell, onSelectTableCell, onSelect, onDragStart, onSelectionStart, onResizeStart, marquee, guides, overflowIds = [] }) {
  const [width, height] = paperDimensions(design);
  const paperRef = useRef(null);
  const [selectionBounds, setSelectionBounds] = useState(null);
  const selected = design.items.find(element => element.id === selectedId);
  useEffect(() => {
    const paper = paperRef.current;
    if (!paper) return;
    let active = true;
    const layout = () => { if (active) applyPayslipFlow(paper, design); };
    layout();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(layout) : null;
    observer?.observe(paper);
    paper.querySelectorAll("[data-payslip-content]").forEach(node => observer?.observe(node));
    const onImageLoad = () => layout();
    paper.addEventListener("load", onImageLoad, true);
    if (document.fonts?.ready) document.fonts.ready.then(layout);
    return () => { active = false; observer?.disconnect(); paper.removeEventListener("load", onImageLoad, true); };
  }, [design, company, payslip]);
  useEffect(() => {
    const paper = paperRef.current;
    const field = paper && selectedId && Array.from(paper.querySelectorAll("[data-payslip-id]")).find(node => node.dataset.payslipId === selectedId);
    if (!field || !paper.clientHeight) { setSelectionBounds(null); return; }
    const measure = () => { const paperRect = paper.getBoundingClientRect(); const fieldRect = field.getBoundingClientRect(); setSelectionBounds({ y: (fieldRect.top - paperRect.top) / paperRect.height * 100, height: fieldRect.height / paperRect.height * 100 }); };
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(field);
    observer?.observe(paper);
    return () => observer?.disconnect();
  }, [design, selectedId, company, payslip]);
  return <div ref={paperRef} className="payslip-design-paper" onPointerDown={onSelectionStart} style={{ width: `${width}mm`, height: `${height}mm`, position: "relative", background: "white", color: "black", overflow: "hidden", boxSizing: "border-box", fontFamily: "Arial, sans-serif", flexShrink: 0 }}>
    {design.items.map(element => <div key={element.id} data-payslip-id={element.id} data-payslip-field={FIELD_LABELS[element.type]} onPointerDown={onDragStart ? event => onDragStart(event, element) : undefined} onClick={onSelect ? () => onSelect(element.id) : undefined} style={{ position: "absolute", left: `${element.x}%`, top: `${element.y}%`, width: `${element.width}%`, height: ["logo", "line", "signature", "allowances", "deductions"].includes(element.type) ? `${element.height}%` : "auto", minHeight: `${element.height}%`, fontSize: `${element.fontSize}px`, fontWeight: element.bold ? "bold" : "normal", textAlign: element.align, border: element.border ? `1px solid rgba(0, 0, 0, ${(element.opacity ?? 100) / 100})` : "1px solid transparent", outline: overflowIds.includes(element.id) ? "2px solid #dc2626" : (selectedId === element.id || selectedIds.includes(element.id)) ? "2px solid #2563eb" : undefined, overflow: "hidden", whiteSpace: "pre-wrap", overflowWrap: "anywhere", boxSizing: "border-box", cursor: onDragStart ? "move" : undefined, touchAction: onDragStart ? "none" : undefined }}>
      <div data-payslip-content style={{ opacity: (element.opacity ?? 100) / 100, ...(["logo", "line", "signature"].includes(element.type) ? { height: "100%" } : {}) }}>{element.type === "table" ? <CustomPayslipTable table={element.table} minimumHeight={element.tableHeightEnabled ? `${height * element.height / 100}mm` : undefined} valueFor={type => fieldValue(type, payslip, company)} selectedPosition={selectedTableCell?.id === element.id ? selectedTableCell.position : undefined} onSelectCell={onSelectTableCell ? position => onSelectTableCell(element.id, position) : undefined} /> : element.type === "earningsTable" ? <EarningsPayslipTable payslip={payslip} money={money} color={element.borderColor} headerColor={element.headerColor} layout={element.tableLayout} formatting={element.earningsStyle} cells={element.earningsCells} selectedPosition={selectedTableCell?.id === element.id ? selectedTableCell.position : undefined} onSelectCell={onSelectTableCell ? position => onSelectTableCell(element.id, position) : undefined} /> : element.type === "logo" ? (company?.logo ? <img src={company.logo} alt="Company logo" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} /> : (onSelect ? "Company logo" : null)) : element.type === "line" ? <div aria-label="Horizontal line" style={{ display: "flex", alignItems: "center", height: "100%" }}><div style={{ borderTop: element.lineStyle === "double" ? "3px double black" : element.lineStyle === "dotted" ? "1px dotted black" : "1px solid black", width: "100%" }} /></div> : element.type === "signature" ? <div style={{ height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end" }}><div style={{ borderTop: "1px solid black", paddingTop: "3px" }}>{element.text}</div></div> : ["allowances", "deductions"].includes(element.type) ? <div><div style={{ fontWeight: "bold", borderBottom: "1px solid #bbb" }}>{element.text || FIELD_LABELS[element.type]}</div>{(payslip[element.type] || []).map((row, i) => <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontWeight: "normal" }}><span>{row.type}</span><span>{money(row.amount)}</span></div>)}</div> : ["basicSalary", "totalAllowances", "totalDeductions", "grossSalary", "tax", "netPay", "epfEmployer", "etfEmployer"].includes(element.type) ? <div style={{ display: "flex", justifyContent: "space-between", gap: 8, textAlign: "left" }}><span style={{ minWidth: 0 }}>{element.text.trimEnd()}</span><span style={{ textAlign: "right", whiteSpace: "nowrap", flexShrink: 0 }}>{fieldValue(element.type, payslip, company)}</span></div> : EMPLOYEE_DETAIL_TYPES.has(element.type) ? employeeDetail(element, payslip, company) : element.type === "text" ? element.text : element.type === "companyName" ? fieldValue(element.type, payslip, company) : `${element.text}${fieldValue(element.type, payslip, company)}`}</div>
    </div>)}
    {onResizeStart && selected && <div aria-label="Field resize controls" style={{ position: "absolute", left: `${selected.x}%`, top: `${selectionBounds?.y ?? selected.y}%`, width: `${selected.width}%`, height: `${selectionBounds?.height ?? selected.height}%`, zIndex: 21, pointerEvents: "none" }}>
      {["table", "earningsTable"].includes(selected.type) && onDragStart && <button type="button" aria-label="Move table" title="Drag to move table" onPointerDown={event => { event.stopPropagation(); onDragStart(event, selected); }} style={{ position: "absolute", left: "50%", top: 0, transform: "translate(-50%, -100%)", pointerEvents: "auto", touchAction: "none", cursor: "move", border: "1px solid white", borderRadius: "4px 4px 0 0", padding: "2px 8px", background: "#2563eb", color: "white", fontSize: 11 }}>⋮⋮ Move table</button>}
      <button type="button" aria-label={`Resize ${FIELD_LABELS[selected.type]} width`} title="Drag to resize field width" onPointerDown={event => onResizeStart(event, selected, "width")} style={{ position: "absolute", right: 0, top: "50%", transform: "translate(50%, -50%)", width: 20, height: 26, background: "transparent", border: 0, cursor: "ew-resize", pointerEvents: "auto", touchAction: "none", padding: 0, display: "flex", alignItems: "center", justifyContent: "center" }}><span aria-hidden="true" style={{ width: 5, height: 14, background: "white", border: "1.5px solid #2563eb", borderRadius: 3, boxSizing: "border-box", pointerEvents: "none" }} /></button>
      <button type="button" aria-label={`Resize ${FIELD_LABELS[selected.type]} height`} title="Drag to resize field height" onPointerDown={event => onResizeStart(event, selected, "height")} style={{ position: "absolute", bottom: 0, left: "50%", transform: "translate(-50%, 50%)", width: 26, height: 20, background: "transparent", border: 0, cursor: "ns-resize", pointerEvents: "auto", touchAction: "none", padding: 0, display: "flex", alignItems: "center", justifyContent: "center" }}><span aria-hidden="true" style={{ width: 14, height: 5, background: "white", border: "1.5px solid #2563eb", borderRadius: 3, boxSizing: "border-box", pointerEvents: "none" }} /></button>
      <button type="button" aria-label={`Resize ${FIELD_LABELS[selected.type]} width and height`} title="Drag to resize field width and height" onPointerDown={event => onResizeStart(event, selected, "both")} style={{ position: "absolute", bottom: 0, right: 0, transform: "translate(50%, 50%)", width: 22, height: 22, background: "transparent", border: 0, cursor: "nwse-resize", pointerEvents: "auto", touchAction: "none", padding: 0, display: "flex", alignItems: "center", justifyContent: "center" }}><span aria-hidden="true" style={{ width: 8, height: 8, background: "white", border: "1.5px solid #2563eb", borderRadius: 2, boxSizing: "border-box", pointerEvents: "none" }} /></button>
    </div>}
    {marquee && <div aria-hidden="true" style={{ position: "absolute", left: `${marquee.left}%`, top: `${marquee.top}%`, width: `${marquee.width}%`, height: `${marquee.height}%`, background: "rgba(37,99,235,0.12)", border: "1px solid #2563eb", zIndex: 30, pointerEvents: "none", boxSizing: "border-box" }} />}
    {guides?.x != null && <div aria-hidden="true" style={{ position: "absolute", left: `${guides.x}%`, top: 0, bottom: 0, width: 1, background: "#ef4444", zIndex: 40, pointerEvents: "none" }} />}
    {guides?.y != null && <div aria-hidden="true" style={{ position: "absolute", top: `${guides.y}%`, left: 0, right: 0, height: 1, background: "#ef4444", zIndex: 40, pointerEvents: "none" }} />}
  </div>;
}
