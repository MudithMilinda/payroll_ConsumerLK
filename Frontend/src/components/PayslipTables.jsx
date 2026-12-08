import React from "react";
import { NumericProperty } from "./ui/NumericProperty";

export const TABLE_FIELDS = {
  text: "Custom text", companyName: "Company name", companyAddress: "Company address",
  period: "Salary period", employeeId: "Employee number", employeeName: "Employee name",
  designation: "Designation", department: "Department", paymentMethod: "Pay mode",
  epfNumber: "EPF number", absentDays: "Days absent", workedDays: "Worked days",
  otDays: "OT days", basicSalary: "Basic salary", totalAllowances: "Total allowances",
  grossSalary: "Gross salary", totalDeductions: "Total deductions", tax: "Tax",
  netPay: "Net salary", epfEmployer: "Employer EPF", etfEmployer: "Employer ETF",
  signature: "Signature line",
};

const GENERATOR_FIELDS = Object.entries(TABLE_FIELDS).filter(([key]) => !["text", "signature", "companyName", "companyAddress", "period"].includes(key));

export const defaultTable = () => ({
  rows: 4, columns: 4, borderColor: "#aaaaaa", headerColor: "#eeeeee",
  cells: [
    { row: 0, col: 0, span: 4, field: "period", text: "", bold: true, header: true, align: "center" },
    { row: 1, col: 0, span: 1, field: "text", text: "Employee Name", bold: true },
    { row: 1, col: 1, span: 1, field: "employeeName", text: "" },
    { row: 1, col: 2, span: 1, field: "text", text: "Designation", bold: true },
    { row: 1, col: 3, span: 1, field: "designation", text: "" },
    { row: 2, col: 0, span: 1, field: "text", text: "Employee Number", bold: true },
    { row: 2, col: 1, span: 1, field: "employeeId", text: "" },
    { row: 2, col: 2, span: 1, field: "text", text: "Department", bold: true },
    { row: 2, col: 3, span: 1, field: "department", text: "" },
  ],
});

export function tableCell(table, row, col) {
  return table.cells.find(cell => cell.row === row && cell.col === col);
}

export function TableProperties({ item, update, selectedPosition, onSelectPosition }) {
  const table = item.table || defaultTable();
  const [localPosition, setLocalPosition] = React.useState("0:0");
  const position = selectedPosition ?? localPosition;
  const setPosition = value => { setLocalPosition(value); onSelectPosition?.(value); };
  const [fieldColumns, setFieldColumns] = React.useState({});
  const [pairs, setPairs] = React.useState(2);
  const [includePeriod, setIncludePeriod] = React.useState(true);
  const [generatorError, setGeneratorError] = React.useState("");
  const [row, col] = position.split(":").map(Number);
  const cell = tableCell(table, row, col) || { row, col, span: 1, field: "text", text: "" };
  const updateTable = changes => update({ table: { ...table, ...changes }, ...(changes.rowHeights ? { tableHeightEnabled: false } : {}) });
  const updateCell = changes => updateTable({ cells: [...table.cells.filter(c => c.row !== row || c.col !== col), { ...cell, ...changes }] });
  const changeSize = (key, raw) => {
    const value = Math.max(1, Math.min(key === "rows" ? 12 : 6, Number(raw) || 1));
    const rows = key === "rows" ? value : table.rows, columns = key === "columns" ? value : table.columns;
    updateTable({ rows, columns, ...(key === "columns" ? { columnWidths: Array(columns).fill(100 / columns) } : {}), ...(key === "rows" && table.rowHeights ? { rowHeights: Array.from({ length: rows }, (_, index) => table.rowHeights[index] || 0) } : {}), cells: table.cells.filter(c => c.row < rows && c.col < columns).map(c => ({ ...c, span: Math.min(c.span || 1, columns - c.col), rowSpan: Math.min(c.rowSpan || 1, rows - c.row) })) });
    setPosition("0:0");
  };
  const generateTable = () => {
    const selected = GENERATOR_FIELDS.filter(([key]) => fieldColumns[key] && fieldColumns[key] <= pairs);
    if (!selected.length) { setGeneratorError("Select at least one field."); return; }
    const groups = Array.from({ length: pairs }, (_, index) => selected.filter(([key]) => fieldColumns[key] === index + 1));
    const rows = Math.max(...groups.map(group => group.length)) + (includePeriod ? 1 : 0);
    if (rows > 12) { setGeneratorError("Too many fields in one column group; use another group or select fewer fields."); return; }
    const cells = includePeriod ? [{ row: 0, col: 0, span: pairs * 2, field: "period", text: "Month of ", bold: true, header: true, align: "center" }] : [];
    groups.forEach((group, index) => group.forEach(([field, label], positionIndex) => {
      const r = positionIndex + (includePeriod ? 1 : 0), c = index * 2;
      cells.push({ row: r, col: c, span: 1, field: "text", text: label, bold: true });
      cells.push({ row: r, col: c + 1, span: 1, field, text: "", ...(field === "epfEmployer" || field === "etfEmployer" || ["basicSalary", "totalAllowances", "grossSalary", "totalDeductions", "tax", "netPay"].includes(field) ? { align: "right" } : {}) });
    }));
    updateTable({ rows, columns: pairs * 2, columnWidths: Array(pairs * 2).fill(100 / (pairs * 2)), rowHeights: Array(rows).fill(0), cells });
    setGeneratorError(""); setPosition("0:0");
  };
  const input = "w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs";
  const widths = table.columnWidths?.length === table.columns ? table.columnWidths : Array(table.columns).fill(100 / table.columns);
  const updateColumnWidth = raw => {
    if (table.columns < 2 || raw === "") return;
    const width = Math.max(1, Math.min(101 - table.columns, Number(raw) || 1));
    const remaining = 100 - width - (table.columns - 1);
    const otherTotal = widths.reduce((sum, value, index) => sum + (index === col ? 0 : Math.max(0, value - 1)), 0);
    updateTable({ columnWidths: widths.map((value, index) => index === col ? width : 1 + remaining * (otherTotal ? Math.max(0, value - 1) / otherTotal : 1 / (table.columns - 1))) });
  };
  const mergedSignature = cell.field === "signature" && (cell.rowSpan || 1) > 1;
  const signatureHeight = cell.height ?? Array.from({ length: cell.rowSpan || 1 }, (_, i) => table.rowHeights?.[row + i] || 24).reduce((sum, value) => sum + value, 0);
  const updateSignatureHeight = value => {
    const span = Math.min(cell.rowSpan || 1, table.rows - row);
    const height = Math.max(24 * span, value);
    const rowHeights = Array.from({ length: table.rows }, (_, index) => {
      if (index < row || index >= row + span) return table.rowHeights?.[index] ?? 0;
      return index === row + span - 1 ? height - 24 * (span - 1) : 24;
    });
    update({ table: { ...table, rowHeights, cells: [...table.cells.filter(c => c.row !== row || c.col !== col), { ...cell, height }] }, tableHeightEnabled: false });
  };
  return <div className="space-y-3 border-t border-slate-100 pt-3 text-xs text-slate-700">
    <p className="font-bold uppercase tracking-wide text-slate-400">Table settings</p>
    <details className="rounded-lg border border-blue-200 bg-blue-50 p-2">
      <summary className="cursor-pointer font-semibold text-blue-800">Build table from fields</summary>
      <div className="mt-2 space-y-2">
        <label className="block">Column groups<select className={input} value={pairs} onChange={e => setPairs(Number(e.target.value))}><option value={1}>1 group (2 columns)</option><option value={2}>2 groups (4 columns)</option><option value={3}>3 groups (6 columns)</option></select></label>
        <label className="flex items-center gap-1"><input type="checkbox" checked={includePeriod} onChange={e => setIncludePeriod(e.target.checked)} /> Include month heading</label>
        <p className="text-slate-600">Choose the fields and where each label and value pair should appear.</p>
        <div className="max-h-48 space-y-1 overflow-y-auto">{GENERATOR_FIELDS.map(([key, label]) => <div key={key} className="flex items-center gap-1"><label className="flex min-w-0 flex-1 items-center gap-1"><input type="checkbox" checked={Boolean(fieldColumns[key] && fieldColumns[key] <= pairs)} onChange={e => setFieldColumns(current => ({ ...current, [key]: e.target.checked ? 1 : 0 }))} /><span>{label}</span></label>{Boolean(fieldColumns[key] && fieldColumns[key] <= pairs) && <select aria-label={`${label} column group`} className="w-20 rounded border border-slate-300 bg-white p-1" value={fieldColumns[key]} onChange={e => setFieldColumns(current => ({ ...current, [key]: Number(e.target.value) }))}>{Array.from({ length: pairs }, (_, i) => <option key={i} value={i + 1}>Group {i + 1}</option>)}</select>}</div>)}</div>
        {generatorError && <p role="alert" className="text-red-700">{generatorError}</p>}
        <button type="button" onClick={generateTable} className="w-full rounded bg-blue-600 px-2 py-2 font-semibold text-white hover:bg-blue-700">Replace table with selected fields</button>
        <p className="text-slate-500">This replaces the current table cells. Existing designs are changed only after saving.</p>
      </div>
    </details>
    <div className="grid grid-cols-2 gap-2"><label>Rows<input className={input} type="number" min="1" max="12" value={table.rows} onChange={e => changeSize("rows", e.target.value)} /></label><label>Columns<input className={input} type="number" min="1" max="6" value={table.columns} onChange={e => changeSize("columns", e.target.value)} /></label></div>
    <div className="grid grid-cols-2 gap-2"><label>Border color<input className={input} type="color" value={table.borderColor} onChange={e => updateTable({ borderColor: e.target.value })} /></label><label>Header color<input className={input} type="color" value={table.headerColor} onChange={e => updateTable({ headerColor: e.target.value })} /></label></div>
    <label className="block">Edit cell<select className={input} value={position} onChange={e => setPosition(e.target.value)}>{Array.from({ length: table.rows }, (_, r) => Array.from({ length: table.columns }, (_, c) => <option key={`${r}:${c}`} value={`${r}:${c}`}>Row {r + 1}, column {c + 1}</option>))}</select></label>
    <p className="text-slate-500">Click a cell on the paper to edit it. Use the blue handle above the table to move it.</p>
    <label className="block">Cell content<select className={input} value={cell.field} onChange={e => updateCell({ field: e.target.value })}>{Object.entries(TABLE_FIELDS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    <label className="block">{cell.field === "text" ? "Text" : cell.field === "signature" ? "Signature label" : "Text before value (optional)"}<input className={input} maxLength={200} value={cell.text} onChange={e => updateCell({ text: e.target.value })} /></label>
    <label className="block">Merge across columns<select className={input} value={cell.span || 1} onChange={e => updateCell({ span: Number(e.target.value) })}>{Array.from({ length: table.columns - col }, (_, i) => <option key={i} value={i + 1}>{i + 1} {i ? "columns" : "column"}</option>)}</select></label>
    <label className="block">Merge down rows<select className={input} value={cell.rowSpan || 1} onChange={e => updateCell({ rowSpan: Number(e.target.value) })}>{Array.from({ length: table.rows - row }, (_, i) => <option key={i} value={i + 1}>{i + 1} {i ? "rows" : "row"}</option>)}</select></label>
    <label className="block">Column {col + 1} width (%) {table.columns === 1 ? <span className="block">100%</span> : <NumericProperty key={`width-${col}`} min={1} max={101 - table.columns} value={Number(widths[col].toFixed(2))} onChange={updateColumnWidth} />}</label>
    {mergedSignature ? <label className="block">Signature area height (px)<NumericProperty key={`signature-height-${row}-${col}`} min={24 * (cell.rowSpan || 1)} max={300} value={signatureHeight} onChange={updateSignatureHeight} /></label> : <label className="block">Row {row + 1} minimum height (px)<NumericProperty key={`height-${row}`} min={0} max={300} value={table.rowHeights?.[row] ?? 0} onChange={value => updateTable({ rowHeights: Array.from({ length: table.rows }, (_, index) => index === row ? value : table.rowHeights?.[index] ?? 0) })} /></label>}
    {mergedSignature && <p className="text-slate-400">Extra space appears below the other rows, keeping their text together at the top.</p>}
    <p className="text-slate-400">Cells in the same column share its width; cells in the same row share its height. Text and merged cells can require extra height. Changing row height restores automatic table height.</p>
    <label className="block">Alignment<select className={input} value={cell.align || "left"} onChange={e => updateCell({ align: e.target.value })}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
    <div className="flex gap-3"><label><input type="checkbox" checked={!!cell.bold} onChange={e => updateCell({ bold: e.target.checked })} /> Bold</label><label><input type="checkbox" checked={!!cell.header} onChange={e => updateCell({ header: e.target.checked })} /> Header color</label></div>
    <p className="text-slate-400">Merged cells cover cells to their right or below. Select a smaller span to unmerge.</p>
  </div>;
}

const cellStyle = color => ({ border: `1px solid ${color}`, padding: "4px 6px", verticalAlign: "top", overflowWrap: "anywhere" });

export function EarningsTableProperties({ item, update }) {
  const style = item.earningsStyle || {};
  const change = (key, value) => update({ earningsStyle: { ...style, [key]: value } });
  const selectClass = "w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs";
  return <div className="space-y-3 border-t border-slate-100 pt-3 text-xs text-slate-700">
    <p className="font-bold uppercase tracking-wide text-slate-400">Table formatting</p>
    <label className="block">Description column width (%)<NumericProperty min={20} max={80} value={style.labelWidth ?? (item.tableLayout === "vertical" ? 70 : 50)} onChange={value => change("labelWidth", value)} /></label>
    <p className="text-slate-400">The remaining width is used for amounts. Side-by-side sections share the same widths.</p>
    {[["headerHeight", "Header row minimum height (px)"], ["entryHeight", "Entry row minimum height (px)"], ["totalHeight", "Total row minimum height (px)"]].map(([key, label]) => <label key={key} className="block">{label}<NumericProperty min={0} max={200} value={style[key] ?? 0} onChange={value => change(key, value)} /></label>)}
    {[["headerAlign", "Header alignment", item.tableLayout === "vertical" ? "left" : "center"], ["labelAlign", "Description alignment", "left"], ["amountAlign", "Amount alignment", "right"]].map(([key, label, fallback]) => <label key={key} className="block">{label}<select className={selectClass} value={style[key] || fallback} onChange={event => change(key, event.target.value)}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>)}
    {[["headerBold", "Bold headers", true], ["entryBold", "Bold entries", false], ["totalBold", "Bold totals", true]].map(([key, label, fallback]) => <label key={key} className="flex items-center gap-2"><input type="checkbox" checked={style[key] ?? fallback} onChange={event => change(key, event.target.checked)} />{label}</label>)}
  </div>;
}

const EDITABLE_TABLE_LABELS = {
  earningsHeading: "Earnings", deductionsHeading: "Deductions",
  earningsDescriptionHeading: "Description", deductionsDescriptionHeading: "Description",
  earningsAmountHeading: "Amount", deductionsAmountHeading: "Amount",
  earningsTotalLabel: "Total earnings", deductionsTotalLabel: "Total deductions", netLabel: "Net salary",
};

export function EarningsCellProperties({ item, position, update }) {
  if (!position) return <p className="rounded-lg bg-blue-50 p-2 text-xs text-blue-700">Click a cell in the table to edit it.</p>;
  const cell = item.earningsCells?.[position] || {};
  const change = changes => update({ earningsCells: { ...(item.earningsCells || {}), [position]: { ...cell, ...changes } } });
  const style = item.earningsStyle || {};
  const isAmount = /Amount(?:Heading)?$|:amount$/.test(position);
  const defaultWidth = item.tableLayout === "vertical" ? 70 : 50;
  const labelWidth = style.labelWidth ?? defaultWidth;
  const canChangeWidth = (position !== "netLabel" || item.tableLayout === "vertical") && (position.includes(":") || /(?:Total|net)(?:Label|Amount)$/.test(position) || /(?:Description|Amount)Heading$/.test(position));
  const input = "w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs";
  return <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-slate-700">
    <p className="font-bold text-blue-800">Selected cell</p>
    {EDITABLE_TABLE_LABELS[position] !== undefined && <label className="block">Cell text<input className={input} maxLength={120} value={cell.text ?? EDITABLE_TABLE_LABELS[position]} onChange={e => change({ text: e.target.value })} /></label>}
    {canChangeWidth && <label className="block">Column width (%)<NumericProperty min={20} max={80} value={isAmount ? 100 - labelWidth : labelWidth} onChange={value => update({ earningsStyle: { ...style, labelWidth: isAmount ? 100 - value : value } })} /></label>}
    <label className="block">Row minimum height (px)<NumericProperty min={0} max={200} value={cell.height ?? 0} onChange={value => change({ height: value })} /></label>
    <label className="block">Alignment<select className={input} value={cell.align || ""} onChange={e => change({ align: e.target.value || undefined })}><option value="">Table default</option><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
    <label className="block">Bold<select className={input} value={cell.bold === undefined ? "" : String(cell.bold)} onChange={e => change({ bold: e.target.value === "" ? undefined : e.target.value === "true" })}><option value="">Table default</option><option value="true">Bold</option><option value="false">Normal</option></select></label>
    <label className="flex items-center gap-2"><input type="checkbox" checked={!!cell.backgroundColor} onChange={e => change({ backgroundColor: e.target.checked ? "#eeeeee" : undefined })} />Custom background</label>
    {cell.backgroundColor && <label className="block">Cell colour<input className={input} type="color" value={cell.backgroundColor} onChange={e => change({ backgroundColor: e.target.value })} /></label>}
    <p className="text-slate-500">Column widths and row heights are shared by cells in the same column or row. Entry formatting follows its row position for each employee.</p>
  </div>;
}
export function CustomPayslipTable({ table = defaultTable(), valueFor, selectedPosition, onSelectCell, minimumHeight }) {
  const occupied = Array.from({ length: table.rows }, () => Array(table.columns).fill(false));
  const widths = table.columnWidths?.length === table.columns ? table.columnWidths : Array(table.columns).fill(100 / table.columns);
  return <table style={{ borderCollapse: "collapse", tableLayout: "fixed", width: "100%", height: minimumHeight, textAlign: "left" }}><colgroup>{widths.map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}</colgroup><tbody>
    {Array.from({ length: table.rows }, (_, row) => {
      const cells = [];
      for (let col = 0; col < table.columns;) {
        if (occupied[row][col]) { col++; continue; }
        const cell = tableCell(table, row, col) || { field: "text", text: "", span: 1 };
        let span = Math.max(1, Math.min(cell.span || 1, table.columns - col));
        while (span > 1 && Array.from({ length: span }, (_, i) => occupied[row][col + i]).some(Boolean)) span--;
        let rowSpan = Math.max(1, Math.min(cell.rowSpan || 1, table.rows - row));
        while (rowSpan > 1 && Array.from({ length: rowSpan }, (_, r) => Array.from({ length: span }, (_, c) => occupied[row + r][col + c]).some(Boolean)).some(Boolean)) rowSpan--;
        for (let r = row; r < row + rowSpan; r++) for (let c = col; c < col + span; c++) occupied[r][c] = true;
        const position = `${row}:${col}`;
        const select = event => { event.stopPropagation(); onSelectCell?.(position); };
        cells.push(<td key={col} colSpan={span} rowSpan={rowSpan} data-table-position={position} tabIndex={onSelectCell ? 0 : undefined} onPointerDown={onSelectCell ? event => { event.stopPropagation(); event.preventDefault(); onSelectCell(position); } : undefined} onClick={onSelectCell ? select : undefined} onKeyDown={onSelectCell ? event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); select(event); } } : undefined} style={{ ...cellStyle(table.borderColor), height: `${cell.height ?? table.rowHeights?.[row] ?? 24}px`, outline: onSelectCell && position === selectedPosition ? "2px solid #2563eb" : undefined, outlineOffset: "-2px", cursor: onSelectCell ? "pointer" : undefined, backgroundColor: cell.header ? table.headerColor : undefined, fontWeight: cell.bold ? "bold" : "normal", textAlign: cell.align || "left", verticalAlign: cell.field === "signature" ? "bottom" : "top" }}>{cell.field === "signature" ? <div style={{ paddingTop: 28, textAlign: "center" }}><div style={{ borderTop: "1px solid black" }} />{cell.text || "Signature"}</div> : cell.field === "text" ? cell.text : `${cell.text}${valueFor(cell.field)}`}</td>);
        col += span;
      }
      return <tr key={row} style={{ height: table.rowHeights?.[row] ? `${table.rowHeights[row]}px` : undefined }}>{cells}</tr>;
    })}
  </tbody></table>;
}

export function EarningsPayslipTable({ payslip, money, color = "#aaaaaa", headerColor = "#eeeeee", layout = "sideBySide", formatting = {}, cells = {}, selectedPosition, onSelectCell }) {
  const earnings = [{ type: "Basic salary", amount: payslip.basicSalary }, ...(payslip.allowances || [])];
  const deductions = payslip.deductions || [];
  const rows = Math.max(earnings.length, deductions.length);
  const labelWidth = formatting.labelWidth ?? (layout === "vertical" ? 70 : 50);
  const cell = { ...cellStyle(color), textAlign: formatting.labelAlign || "left" };
  const heading = { ...cell, height: formatting.headerHeight || undefined, backgroundColor: headerColor, fontWeight: (formatting.headerBold ?? true) ? "bold" : "normal", textAlign: formatting.headerAlign || (layout === "vertical" ? "left" : "center") };
  const amount = { ...cell, textAlign: formatting.amountAlign || "right", whiteSpace: "nowrap" };
  const entryStyle = { height: formatting.entryHeight || undefined, fontWeight: (formatting.entryBold ?? false) ? "bold" : "normal" };
  const totalStyle = { height: formatting.totalHeight || undefined, fontWeight: (formatting.totalBold ?? true) ? "bold" : "normal" };
  const renderCell = (key, content, baseStyle, options = {}) => {
    const settings = cells[key] || {};
    const select = event => { event.stopPropagation(); onSelectCell?.(key); };
    const props = {
      colSpan: options.colSpan, "data-table-position": key,
      tabIndex: onSelectCell ? 0 : undefined,
      onPointerDown: onSelectCell ? event => { event.stopPropagation(); event.preventDefault(); onSelectCell(key); } : undefined,
      onClick: onSelectCell ? select : undefined,
      onKeyDown: onSelectCell ? event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); select(event); } } : undefined,
      style: { ...baseStyle, ...(settings.height !== undefined ? { height: settings.height } : {}), ...(settings.align ? { textAlign: settings.align } : {}), ...(settings.bold !== undefined ? { fontWeight: settings.bold ? "bold" : "normal" } : {}), ...(settings.backgroundColor ? { backgroundColor: settings.backgroundColor } : {}), ...(onSelectCell && selectedPosition === key ? { outline: "2px solid #2563eb", outlineOffset: "-2px" } : {}), cursor: onSelectCell ? "pointer" : undefined },
    };
    const value = EDITABLE_TABLE_LABELS[key] !== undefined ? settings.text ?? content : content;
    return options.header ? <th key={key} {...props}>{value}</th> : <td key={key} {...props}>{value}</td>;
  };
  const header = (key, text, base = heading, colSpan) => renderCell(key, text, base, { header: true, colSpan });
  const entry = (group, data, index) => [
    renderCell(`${group}:${index}:label`, data?.type || "", cell),
    renderCell(`${group}:${index}:amount`, data ? money(data.amount) : "", amount),
  ];
  const earnTotal = money(Number(payslip.basicSalary || 0) + Number(payslip.totalAllowances || 0));
  const deductionTotal = money(payslip.totalDeductions);
  const net = money(payslip.netPay);
  const amountHeading = { ...heading, textAlign: formatting.amountAlign || "right" };
  if (layout === "vertical") return <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", textAlign: "left" }}><colgroup><col style={{ width: `${labelWidth}%` }} /><col style={{ width: `${100 - labelWidth}%` }} /></colgroup><tbody>
    <tr>{header("earningsHeading", "Earnings")}{header("earningsAmountHeading", "Amount", amountHeading)}</tr>
    {earnings.map((data, index) => <tr key={index} style={entryStyle}>{entry("earnings", data, index)}</tr>)}
    <tr style={totalStyle}>{renderCell("earningsTotalLabel", "Total earnings", cell)}{renderCell("earningsTotalAmount", earnTotal, amount)}</tr>
    <tr>{header("deductionsHeading", "Deductions")}{header("deductionsAmountHeading", "Amount", amountHeading)}</tr>
    {deductions.map((data, index) => <tr key={index} style={entryStyle}>{entry("deductions", data, index)}</tr>)}
    <tr style={totalStyle}>{renderCell("deductionsTotalLabel", "Total deductions", cell)}{renderCell("deductionsTotalAmount", deductionTotal, amount)}</tr>
    <tr style={totalStyle}>{renderCell("netLabel", "Net salary", cell)}{renderCell("netAmount", net, amount)}</tr>
  </tbody></table>;
  return <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", textAlign: "left" }}><colgroup><col style={{ width: `${labelWidth / 2}%` }} /><col style={{ width: `${(100 - labelWidth) / 2}%` }} /><col style={{ width: `${labelWidth / 2}%` }} /><col style={{ width: `${(100 - labelWidth) / 2}%` }} /></colgroup><tbody>
    <tr>{header("earningsHeading", "Earnings", heading, 2)}{header("deductionsHeading", "Deductions", heading, 2)}</tr>
    <tr>{header("earningsDescriptionHeading", "Description")}{header("earningsAmountHeading", "Amount", amountHeading)}{header("deductionsDescriptionHeading", "Description")}{header("deductionsAmountHeading", "Amount", amountHeading)}</tr>
    {Array.from({ length: rows }, (_, index) => <tr key={index} style={entryStyle}>{entry("earnings", earnings[index], index)}{entry("deductions", deductions[index], index)}</tr>)}
    <tr style={totalStyle}>{renderCell("earningsTotalLabel", "Total earnings", cell)}{renderCell("earningsTotalAmount", earnTotal, amount)}{renderCell("deductionsTotalLabel", "Total deductions", cell)}{renderCell("deductionsTotalAmount", deductionTotal, amount)}</tr>
    <tr style={totalStyle}>{renderCell("netLabel", "Net salary", cell, { colSpan: 3 })}{renderCell("netAmount", net, amount)}</tr>
  </tbody></table>;
}
