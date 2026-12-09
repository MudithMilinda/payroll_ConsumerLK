import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useReactToPrint } from 'react-to-print';
import XLSX from 'xlsx-js-style';
import axios from 'api/axios';
import { ArrowLeft, FileSpreadsheet, Printer } from 'lucide-react';
import { Button } from 'components/ui/Button';
import { buildSixMonthEpfData, epfTotalContribution } from './sixMonthEpfData';

const currentMonth = () => {
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit' }).formatToParts(new Date());
  return `${parts.find(part => part.type === 'year').value}-${parts.find(part => part.type === 'month').value}`;
};
const monthRange = (from, to) => {
  const pattern = /^(19\d{2}|20\d{2}|21\d{2})-(0[1-9]|1[0-2])$/;
  if (!pattern.test(from) || !pattern.test(to)) return null;
  const [startYear, startMonth] = from.split('-').map(Number);
  const [endYear, endMonth] = to.split('-').map(Number);
  const startIndex = startYear * 12 + startMonth - 1;
  const endIndex = endYear * 12 + endMonth - 1;
  if (endIndex < startIndex) return null;
  return Array.from({ length: endIndex - startIndex + 1 }, (_, i) => {
    const index = startIndex + i;
    return `${Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}`;
  });
};
const monthLabel = value => {
  const [year, month] = value.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('en', { month: 'long', year: 'numeric' });
};
const money = value => value == null ? '—' : Number(value).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const employeeName = row => [row.last_name, String(row.first_name || '').split(/\s+/).filter(Boolean).map(part => part[0].toUpperCase()).join(' ')].filter(Boolean).join(' ') || '—';

export default function SixMonthEpfReport({ contributionFor = epfTotalContribution }) {
  const navigate = useNavigate();
  const printRef = useRef(null);
  const requestId = useRef(0);
  const [range, setRange] = useState(() => {
    const to = currentMonth();
    const [year, month] = to.split('-').map(Number);
    const start = year * 12 + month - 1 - 5;
    return { from: `${Math.floor(start / 12)}-${String(start % 12 + 1).padStart(2, '0')}`, to };
  });
  const [branch, setBranch] = useState('');
  const [department, setDepartment] = useState('');
  const [search, setSearch] = useState('');
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [company, setCompany] = useState({});
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([axios.get('/branches?feature=reports_epf'), axios.get('/departments'), axios.get('/company-settings')])
      .then(([b, d, c]) => {
        if (!active) return;
        setBranches(Array.isArray(b.data) ? b.data : b.data?.data || []);
        setDepartments(Array.isArray(d.data) ? d.data : d.data?.data || []);
        setCompany(c.data?.data || c.data || {});
      }).catch(() => { if (active) setError('Could not load report filters.'); });
    return () => { active = false; requestId.current += 1; };
  }, []);

  useEffect(() => {
    const refreshCurrentMonth = () => {
      const to = currentMonth();
      if (to !== range.to) {
        requestId.current += 1;
        setReport(null); setLoading(false); setError('');
        setRange(current => ({ ...current, to }));
      }
    };
    refreshCurrentMonth();
    const timer = setInterval(refreshCurrentMonth, 60000);
    return () => clearInterval(timer);
  }, [range.to]);

  const invalidateReport = () => { requestId.current += 1; setReport(null); setLoading(false); setError(''); };
  const generate = async () => {
    const current = currentMonth();
    if (range.to !== current) {
      invalidateReport();
      setRange(previous => ({ ...previous, to: current }));
      setError('The current month has changed. Review the range and view the report again.');
      return;
    }
    const selected = monthRange(range.from, range.to);
    if (!selected) { setError('Select a valid From Month no later than the current month.'); return; }
    const id = ++requestId.current;
    setError(''); setReport(null); setLoading(true);
    try {
      const response = await axios.get('/epf/c-report', { params: { from_month: range.from, to_month: range.to, branch_id: branch || undefined, department_id: department || undefined, search: search.trim() || undefined } });
      if (id !== requestId.current) return;
      const scope = { branch: branches.find(item => String(item.id) === String(branch))?.name || 'All branches', department: departments.find(item => String(item.id) === String(department))?.name || 'All departments', search: search.trim() };
      setReport({ months: selected, scope, ...buildSixMonthEpfData(response.data.records || [], selected, contributionFor) });
    } catch (err) { if (id === requestId.current) setError(err.response?.data?.error || err.message || 'Could not load report.'); }
    finally { if (id === requestId.current) setLoading(false); }
  };
  const print = useReactToPrint({ contentRef: printRef, documentTitle: 'C_Report', pageStyle: '@page { size: A3 landscape; margin: 8mm; } @media print { thead { display: table-header-group; } tr { break-inside: avoid; } }' });
  const monthHeading = useMemo(() => report?.months.map(monthLabel) || [], [report]);

  const exportExcel = () => {
    if (!report?.rows.length) return;
    const top = ['No', 'Name of Member', 'Member No', 'National Identity Card No', 'Total Contributions', ...monthHeading.flatMap(label => [label, ''])];
    const sub = ['', '', '', '', '', ...monthHeading.flatMap(() => ['Total Earnings', 'Contribution'])];
    const rows = report.rows.map((row, i) => [i + 1, employeeName(row), row.epf_no || '', row.nic || '', row.total ?? '—', ...report.months.flatMap(month => [row.periods[month]?.earnings ?? '—', row.periods[month]?.contribution ?? '—'])]);
    const totals = ['', 'Total', '', '', report.total ?? '—', ...report.months.flatMap(month => [report.totals[month].earnings ?? '—', report.totals[month].contribution ?? '—'])];
    const columnCount = top.length;
    const sheet = XLSX.utils.aoa_to_sheet([[company.name || 'Company'], ['C REPORT'], [`Branch: ${report.scope.branch} | Department: ${report.scope.department}${report.scope.search ? ` | Search: ${report.scope.search}` : ''} | EPF = employee + employer; earnings = recorded EPF base; — = unavailable.`], [], top, sub, ...rows, totals]);
    sheet['!merges'] = [0, 1, 2].map(row => ({ s: { r: row, c: 0 }, e: { r: row, c: columnCount - 1 } }));
    for (let column = 0; column < 5; column += 1) sheet['!merges'].push({ s: { r: 4, c: column }, e: { r: 5, c: column } });
    for (let column = 5; column < columnCount; column += 2) sheet['!merges'].push({ s: { r: 4, c: column }, e: { r: 4, c: column + 1 } });
    sheet['!cols'] = [6, 26, 12, 18, 18, ...Array(report.months.length * 2).fill(16)].map(wch => ({ wch }));
    for (let r = 4; r <= 5; r += 1) for (let c = 0; c < columnCount; c += 1) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })];
      if (cell) cell.s = { font: { bold: true }, alignment: { horizontal: 'center', vertical: 'center', wrapText: true }, border: { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } } };
    }
    for (let r = 6; r <= 6 + rows.length; r += 1) for (let c = 4; c < columnCount; c += 1) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })];
      if (cell && typeof cell.v === 'number') cell.z = '#,##0.00';
    }
    const workbook = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(workbook, sheet, 'C Report'); XLSX.writeFile(workbook, 'C_Report.xlsx');
  };

  const inputClass = 'h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm';
  return <div className="min-h-screen bg-slate-50">
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm print:hidden">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><Button variant="outline" size="icon" onClick={() => navigate(-1)} aria-label="Back"><ArrowLeft /></Button><div><h1 className="text-base font-bold">C Report</h1><p className="text-xs text-slate-500">Choose a starting month; the end is always the current month.</p></div></div><div className="flex gap-2"><Button variant="outline" disabled={!report?.rows.length} onClick={exportExcel}><FileSpreadsheet /> Export Excel</Button><Button disabled={!report?.rows.length} onClick={print}><Printer /> Print</Button></div></div>
      <div className="flex flex-wrap items-end gap-3"><label className="text-xs font-semibold text-slate-600">From Month<input aria-label="From Month" type="month" max={range.to} value={range.from} onChange={event => { const from = event.target.value; invalidateReport(); setRange(current => ({ ...current, from })); }} className={`${inputClass} mt-1 block`} /></label>
        <label className="text-xs font-semibold text-slate-600">To Month<input aria-label="To Month" type="month" value={range.to} readOnly className={`${inputClass} mt-1 block bg-slate-50`} /></label>
        <label className="text-xs font-semibold text-slate-600">Branch<select value={branch} onChange={event => { invalidateReport(); setBranch(event.target.value); }} className={`${inputClass} mt-1 block`}><option value="">All branches</option>{branches.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-600">Department<select value={department} onChange={event => { invalidateReport(); setDepartment(event.target.value); }} className={`${inputClass} mt-1 block`}><option value="">All departments</option>{departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-600">Employee<input value={search} onChange={event => { invalidateReport(); setSearch(event.target.value); }} placeholder="Name, ID or NIC" className={`${inputClass} mt-1 block`} /></label>
        <Button onClick={generate} disabled={loading}>{loading ? 'Loading…' : 'View report'}</Button>
      </div>{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </div>
    <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white p-4 shadow-sm print:overflow-visible" ref={printRef}>
      <h2 className="text-lg font-bold uppercase">{company.name || 'Company'}</h2><p className="mb-3 text-sm font-semibold">C Report</p>
      {report && <><p className="mb-2 text-xs text-slate-600">{monthHeading.join(' · ')}</p><p className="mb-2 text-xs text-slate-600">Branch: {report.scope.branch} · Department: {report.scope.department}{report.scope.search && ` · Search: ${report.scope.search}`}</p><p className="mb-3 text-xs text-slate-600">Contributions combine recorded employee and employer EPF. Earnings are the recorded EPF contribution base. — means a contribution record or amount is unavailable; totals are shown only when complete.</p>
        <table className="min-w-[1500px] w-full border-collapse border border-black text-xs print:min-w-0"><thead><tr>
          <th rowSpan={2} className="border border-black p-2">No</th><th rowSpan={2} className="border border-black p-2 text-left">Name of Member</th><th rowSpan={2} className="border border-black p-2">Member No</th><th rowSpan={2} className="border border-black p-2">National Identity Card No</th><th rowSpan={2} className="border border-black p-2">Total Contributions</th>{report.months.map(month => <th key={month} colSpan={2} className="border border-black p-2">{monthLabel(month)}</th>)}
        </tr><tr>{report.months.map(month => <React.Fragment key={month}><th className="border border-black p-2">Total Earnings</th><th className="border border-black p-2">Contribution</th></React.Fragment>)}</tr></thead><tbody>
          {report.rows.map((row, index) => <tr key={row.employee_internal_id}><td className="border border-black p-2 text-center">{index + 1}</td><td className="border border-black p-2 uppercase">{employeeName(row)}</td><td className="border border-black p-2">{row.epf_no || '—'}</td><td className="border border-black p-2">{row.nic || '—'}</td><td className="border border-black p-2 text-right">{money(row.total)}</td>{report.months.map(month => <React.Fragment key={month}><td className="border border-black p-2 text-right">{money(row.periods[month]?.earnings)}</td><td className="border border-black p-2 text-right">{money(row.periods[month]?.contribution)}</td></React.Fragment>)}</tr>)}
          {!report.rows.length && <tr><td colSpan={5 + report.months.length * 2} className="p-8 text-center text-slate-500">No contribution records for the selected months and filters.</td></tr>}
        </tbody>{report.rows.length > 0 && <tfoot><tr className="font-bold"><td colSpan={4} className="border border-black p-2 text-right">Total</td><td className="border border-black p-2 text-right">{money(report.total)}</td>{report.months.map(month => <React.Fragment key={month}><td className="border border-black p-2 text-right">{money(report.totals[month].earnings)}</td><td className="border border-black p-2 text-right">{money(report.totals[month].contribution)}</td></React.Fragment>)}</tr></tfoot>}</table>
      </>}{!report && <p className="text-sm text-slate-500">Select a starting month and choose View report.</p>}
    </div>
  </div>;
}
