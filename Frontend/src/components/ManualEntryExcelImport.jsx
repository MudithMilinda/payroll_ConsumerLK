import { useState } from "react";
import * as XLSX from "xlsx";
import { Download, Upload } from "lucide-react";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "components/ui/Table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "components/ui/Dialog";
import { toast } from "react-toastify";
import axios from "api/axios";

export default function ManualEntryExcelImport({ title, valueColumn, valueKey, endpoint, employees, onComplete }) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);

  const close = () => { setFile(null); setRows([]); setOpen(false); };
  const template = () => {
    const sheet = XLSX.utils.json_to_sheet([
      { "Employee Code": "EMP001", Date: "2026-10-01", [valueColumn]: valueKey === "otHours" ? 2 : 30 },
      { "Employee Code": "EMP002", Date: "2026-10-02", [valueColumn]: valueKey === "otHours" ? 1.5 : 15 },
    ]);
    sheet["!cols"] = [{ wch: 18 }, { wch: 16 }, { wch: 20 }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "Manual Entries");
    XLSX.writeFile(workbook, `${title.replaceAll(" ", "_")}_Import_Template.xlsx`);
  };
  const preview = async () => {
    if (!file) return;
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
      const sourceRows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: "" });
      if (!sourceRows.length) throw new Error("The selected file has no rows.");
      setRows(sourceRows.map((row, index) => ({
        rowNumber: index + 2,
        employeeCode: String(row["Employee Code"] || row.EmployeeCode || "").trim(),
        date: row.Date instanceof Date ? row.Date.toISOString().slice(0, 10) : String(row.Date || "").slice(0, 10),
        value: row[valueColumn] || row.Value || "",
      })));
    } catch (error) { toast.error(error.message || "Failed to read the Excel file"); }
  };
  const confirm = async () => {
    const byCode = new Map(employees.map((employee) => [String(employee.employeeId).trim().toLowerCase(), employee]));
    const invalid = rows.find((row) => !byCode.get(row.employeeCode.toLowerCase()) || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !Number(row.value) || Number(row.value) <= 0);
    if (invalid) return toast.error(`Fix row ${invalid.rowNumber}: Employee Code, Date, and ${valueColumn} are required.`);
    setSaving(true);
    try {
      const results = await Promise.allSettled(rows.map((row) => axios.post(endpoint, { employeeId: byCode.get(row.employeeCode.toLowerCase()).id, date: row.date, [valueKey]: Number(row.value) })));
      const failed = results.filter((result) => result.status === "rejected").length;
      if (failed) toast.error(`${rows.length - failed} imported; ${failed} entries failed.`);
      else toast.success(`${rows.length} entries imported and approved.`);
      await onComplete();
      close();
    } catch { toast.error("Failed to import entries"); }
    finally { setSaving(false); }
  };

  return <><Button className="bg-slate-900 hover:bg-slate-800 text-white" onClick={() => { setFile(null); setRows([]); setOpen(true); }}><Upload className="w-4 h-4 mr-1.5" /> Import</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent className="w-[95vw] max-w-2xl"><DialogHeader><DialogTitle>Import Manual {title}</DialogTitle><DialogDescription>Upload a CSV or Excel file, preview it, then confirm the import.</DialogDescription></DialogHeader><div className="space-y-4"><div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800"><p className="font-semibold">Required columns</p><ul className="list-disc pl-5"><li>Employee Code — active employee code</li><li>Date — YYYY-MM-DD</li><li>{valueColumn} — positive number</li></ul></div>{rows.length === 0 ? <div className="rounded-lg border border-dashed p-4"><div className="flex items-center justify-between"><span className="font-medium">Step 1: Download format</span><Button variant="outline" onClick={template}><Download className="w-4 h-4 mr-2" /> Template</Button></div><label className="mt-4 mb-2 block font-medium">Step 2: Upload file</label><Input type="file" accept=".xlsx,.xls,.csv" onChange={(event) => setFile(event.target.files?.[0] || null)} />{file && <p className="mt-2 text-sm text-muted-foreground">Selected: {file.name}</p>}</div> : <div><div className="mb-2 flex items-center justify-between"><p className="font-medium">Preview — edit rows before confirming</p><Button size="sm" variant="outline" onClick={() => setRows([])}>Choose another file</Button></div><div className="max-h-72 overflow-auto border rounded-lg"><Table className="min-w-[600px]"><TableHeader><TableRow><TableHead>Row</TableHead><TableHead>Employee Code</TableHead><TableHead>Date</TableHead><TableHead>{valueColumn}</TableHead></TableRow></TableHeader><TableBody>{rows.map((row, index) => <TableRow key={row.rowNumber}><TableCell>{row.rowNumber}</TableCell><TableCell><Input value={row.employeeCode} onChange={(event) => setRows((items) => items.map((item, i) => i === index ? { ...item, employeeCode: event.target.value } : item))} /></TableCell><TableCell><Input type="date" value={row.date} onChange={(event) => setRows((items) => items.map((item, i) => i === index ? { ...item, date: event.target.value } : item))} /></TableCell><TableCell><Input type="number" min="0.01" step="0.25" value={row.value} onChange={(event) => setRows((items) => items.map((item, i) => i === index ? { ...item, value: event.target.value } : item))} /></TableCell></TableRow>)}</TableBody></Table></div></div>}</div><DialogFooter><Button variant="outline" onClick={close}>Cancel</Button>{rows.length === 0 ? <Button onClick={preview} disabled={!file}>Preview</Button> : <Button onClick={confirm} disabled={saving}>{saving ? "Importing..." : "Confirm & Import"}</Button>}</DialogFooter></DialogContent></Dialog></>;
}
