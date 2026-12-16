import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'api/axios';
import { toast } from 'react-toastify';
import { Button } from 'components/ui/Button';
import { Input } from 'components/ui/Input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from 'components/ui/Dialog';
import usePermissions from 'hooks/usePermissions';
import { ChevronDown, Eye, Printer } from 'lucide-react';

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const money = value => Number(value || 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const statuses = { unpaid: 'Unpaid', paid: 'Paid', in_payslip: 'Included in payslip' };
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));

export default function OvertimePayments() {
  const current = new Date();
  const [month, setMonth] = useState(String(current.getMonth() + 1));
  const [year, setYear] = useState(String(current.getFullYear()));
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [data, setData] = useState({ records: [] });
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(null);
  const [viewSlip, setViewSlip] = useState(null);
  const [companyName, setCompanyName] = useState('');
  const [selectedEmployees, setSelectedEmployees] = useState([]);
  const [paymentDate, setPaymentDate] = useState(today());
  const [method, setMethod] = useState('Bank transfer');
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);
  const [acknowledgeIncluded, setAcknowledgeIncluded] = useState(false);
  const requestId = useRef(0);
  const { canReject } = usePermissions();

  const load = async () => {
    const id = ++requestId.current;
    setLoading(true);
    setData({ records: [] });
    try {
      const response = await axios.get('/overtime-payments', { params: { month, year } });
      if (id === requestId.current) setData(response.data);
    } catch (error) {
      if (id === requestId.current) toast.error(error.response?.data?.error || 'Could not load OT payments');
    } finally { if (id === requestId.current) setLoading(false); }
  };
  useEffect(() => { load(); return () => { requestId.current += 1; }; }, [month, year]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let active = true;
    axios.get('/company-settings').then(({ data: company }) => { if (active) setCompanyName(company?.data?.name || company?.name || ''); }).catch(() => {});
    return () => { active = false; };
  }, []);

  const groups = useMemo(() => {
    const grouped = new Map();
    for (const row of data.records || []) {
      // Payments with different dates/references remain separate in the history.
      const key = [row.employee_id, row.payment_status, row.payment_date || '', row.payment_method || '', row.reference_no || '', row.paid_by || ''].join('|');
      if (!grouped.has(key)) grouped.set(key, { ...row, ids: [], records: [], hours: 0, total: 0 });
      const item = grouped.get(key);
      item.ids.push(row.id);
      item.records.push(row);
      item.hours += Number(row.payment_status === 'paid' ? row.paid_hours : row.ot_hours) || 0;
      item.total += Number(row.payment_status === 'paid' ? row.paid_amount : row.amount) || 0;
    }
    return [...grouped.values()].filter(row => (filter === 'all' || row.payment_status === filter) && `${row.employee_name} ${row.employee_code}`.toLowerCase().includes(search.toLowerCase().trim()));
  }, [data, filter, search]);

  useEffect(() => { setSelectedEmployees([]); }, [month, year, filter, search]);
  const selectableGroups = groups.filter(row => row.payment_status !== 'paid' && row.total > 0);
  const selectedGroups = selectableGroups.filter(row => selectedEmployees.includes(row.employee_id));
  const canMarkPaid = canReject('overtime_payments');
  const openPayment = rows => {
    setSelected(rows);
    setPaymentDate(today());
    setMethod('Bank transfer');
    setReference('');
    setAcknowledgeIncluded(false);
  };

  const recordPayment = async () => {
    if (!paymentDate) return toast.error('Select a payment date.');
    setSaving(true);
    try {
      await axios.post('/overtime-payments', { month: Number(month), year: Number(year), payments: selected.map(row => ({ employeeId: row.employee_id, recordIds: row.ids, expectedAmount: Number(row.total.toFixed(2)), expectedHours: Number(row.hours.toFixed(2)) })), paymentDate, paymentMethod: method, referenceNo: reference, acknowledgeIncludedInPayslip: acknowledgeIncluded });
      toast.success('OT payment recorded');
      setSelected(null);
      setSelectedEmployees([]);
      await load();
    } catch (error) { toast.error(error.response?.data?.error || 'Could not record payment'); }
    finally { setSaving(false); }
  };

  const printSlip = row => {
    if (!row || row.payment_status !== 'paid') return;
    const printWindow = window.open('', '_blank', 'height=800,width=760');
    if (!printWindow) { toast.error('Please allow pop-ups to print the OT payment slip.'); return; }
    printWindow.onload = () => { printWindow.focus(); printWindow.print(); };
    const periodLabel = new Date(Number(year), Number(month) - 1, 1).toLocaleString('en', { month: 'long', year: 'numeric' });
    const records = row.records.map(record => `<tr><td>${escapeHtml(record.ot_date || '—')}</td><td>${escapeHtml(record.overtime_type || 'Overtime')}</td><td class="number">${money(record.paid_hours)}</td><td class="number">Rs. ${money(record.paid_amount)}</td></tr>`).join('');
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>OT Payment Slip - ${escapeHtml(row.employee_name)}</title><style>
      @page { size: A5; margin: 12mm; } * { box-sizing: border-box; } body { color: #172033; font-family: Arial, sans-serif; font-size: 12px; margin: 0; } .header { border-bottom: 2px solid #1d4ed8; margin-bottom: 18px; padding-bottom: 10px; } h1 { font-size: 18px; margin: 0 0 4px; } .muted { color: #64748b; } .details { display: grid; gap: 12px; grid-template-columns: 1fr 1fr; margin-bottom: 18px; } .label { color: #64748b; font-size: 10px; text-transform: uppercase; } .value { font-weight: 600; margin-top: 3px; } table { border-collapse: collapse; width: 100%; } th { background: #f1f5f9; color: #475569; font-size: 10px; text-align: left; text-transform: uppercase; } th, td { border-bottom: 1px solid #e2e8f0; padding: 8px 6px; } .number { text-align: right; } tfoot td { border-top: 2px solid #94a3b8; border-bottom: 0; font-size: 13px; font-weight: 700; } .payment { background: #f8fafc; border-radius: 6px; margin-top: 18px; padding: 12px; } .footer { color: #64748b; font-size: 10px; margin-top: 28px; text-align: center; }
    </style></head><body><section class="header"><h1>${escapeHtml(companyName || 'Overtime payment')}</h1><div class="muted">OT Payment Slip · ${escapeHtml(periodLabel)}</div></section><section class="details"><div><div class="label">Employee</div><div class="value">${escapeHtml(row.employee_name)}</div></div><div><div class="label">Employee code</div><div class="value">${escapeHtml(row.employee_code || '—')}</div></div><div><div class="label">Department</div><div class="value">${escapeHtml(row.department || '—')}</div></div><div><div class="label">Payment status</div><div class="value">Paid</div></div></section><table><thead><tr><th>Date</th><th>OT type</th><th class="number">Hours</th><th class="number">Amount</th></tr></thead><tbody>${records}</tbody><tfoot><tr><td colspan="2">Total</td><td class="number">${money(row.hours)}</td><td class="number">Rs. ${money(row.total)}</td></tr></tfoot></table><section class="payment"><div><span class="label">Payment date</span><span class="value"> ${escapeHtml(row.payment_date || '—')}</span></div><div><span class="label">Payment method</span><span class="value"> ${escapeHtml(row.payment_method || '—')}</span></div><div><span class="label">Reference</span><span class="value"> ${escapeHtml(row.reference_no || '—')}</span></div></section><div class="footer">This is a system-generated overtime payment slip.</div></body></html>`);
    printWindow.document.close();
  };

  const controlClass = 'h-9 rounded-md border border-slate-300 bg-white px-3 text-sm';
  return <div className="w-full space-y-5">
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-semibold text-slate-600">Month<span className="relative mt-1 block"><select aria-label="Month" value={month} onChange={e => setMonth(e.target.value)} className={`${controlClass} block w-full appearance-none pr-9`}>{Array.from({ length: 12 }, (_, i) => <option value={i + 1} key={i}>{new Date(2020, i, 1).toLocaleString('en', { month: 'long' })}</option>)}</select><ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" /></span></label>
        <label className="text-xs font-semibold text-slate-600">Year<input aria-label="Year" type="number" min="1900" max="9999" value={year} onChange={e => setYear(e.target.value)} className={`${controlClass} mt-1 block w-24`} /></label>
        <label className="text-xs font-semibold text-slate-600">Status<span className="relative mt-1 block"><select aria-label="Payment status" value={filter} onChange={e => setFilter(e.target.value)} className={`${controlClass} block w-full appearance-none pr-9`}><option value="all">All</option><option value="unpaid">Unpaid</option><option value="paid">Paid</option><option value="in_payslip">Included in payslip</option></select><ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" /></span></label>
        <label className="text-xs font-semibold text-slate-600">Employee<Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Name or employee code" className="mt-1 w-56" /></label>
        {canMarkPaid && selectedGroups.length > 0 && <Button type="button" disabled={loading} onClick={() => openPayment(selectedGroups)}>Mark selected as paid ({selectedGroups.length})</Button>}
      </div>
      {data.startDate && <p className="mt-3 text-xs text-slate-500">OT period: {data.startDate} to {data.endDate}</p>}
      <p className="mt-1 text-xs text-slate-500">Only approved OT is shown. “Included in payslip” means the existing payslip already contains OT; confirm it has been paid before marking it paid here.</p>
      {!canMarkPaid && <p className="mt-1 text-xs text-amber-700">Marking payments as paid requires OT Payments Approve / Reject permission.</p>}
    </div>
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3"><input type="checkbox" aria-label="Select all unpaid employees" disabled={!canMarkPaid || !selectableGroups.length} checked={selectableGroups.length > 0 && selectableGroups.every(row => selectedEmployees.includes(row.employee_id))} onChange={e => setSelectedEmployees(e.target.checked ? selectableGroups.map(row => row.employee_id) : [])} /></th>{['Employee', 'Department', 'Hours', 'Amount (Rs.)', 'Status', 'Payment details', 'Action'].map((label, index) => <th key={index} className="px-4 py-3">{label}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{groups.map((row, index) => <tr key={`${row.employee_id}-${row.payment_status}-${index}`}>
          <td className="px-4 py-3">{row.payment_status !== 'paid' && row.total > 0 && <input type="checkbox" aria-label={`Select ${row.employee_name}`} disabled={!canMarkPaid} checked={selectedEmployees.includes(row.employee_id)} onChange={e => setSelectedEmployees(current => e.target.checked ? [...current, row.employee_id] : current.filter(id => id !== row.employee_id))} />}</td>
          <td className="px-4 py-3 font-medium">{row.employee_name}<div className="text-xs text-slate-500">{row.employee_code}</div></td><td className="px-4 py-3">{row.department || '—'}</td><td className="px-4 py-3">{money(row.hours)}</td><td className="px-4 py-3">{money(row.total)}</td><td className="px-4 py-3">{statuses[row.payment_status]}</td>
          <td className="px-4 py-3 text-slate-600">{row.payment_status === 'paid' ? <>{row.payment_date} · {row.payment_method}{row.reference_no && <> · {row.reference_no}</>}</> : '—'}</td>
          <td className="px-4 py-3"><div className="flex items-center gap-2"><Button size="icon" variant="ghost" aria-label={`View OT payslip for ${row.employee_name}`} title="View OT payslip" onClick={() => setViewSlip(row)}><Eye className="h-4 w-4" /></Button>{row.payment_status === 'paid' && <Button size="icon" variant="ghost" aria-label={`Print OT payment slip for ${row.employee_name}`} title="Print OT payment slip" onClick={() => printSlip(row)}><Printer className="h-4 w-4" /></Button>}{row.payment_status !== 'paid' && <Button size="sm" disabled={!canMarkPaid || row.total <= 0} onClick={() => openPayment([row])}>Mark as paid</Button>}</div></td>
        </tr>)}{!groups.length && <tr><td colSpan="8" className="px-4 py-10 text-center text-slate-500">{loading ? 'Loading OT payments…' : 'No approved overtime found for this selection.'}</td></tr>}</tbody>
      </table>
    </div>
    <Dialog open={Boolean(viewSlip)} onOpenChange={open => { if (!open) setViewSlip(null); }}><DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
      <DialogHeader><DialogTitle>OT Payslip</DialogTitle><DialogDescription>Overtime payment details for {new Date(Number(year), Number(month) - 1, 1).toLocaleString('en', { month: 'long', year: 'numeric' })}</DialogDescription></DialogHeader>
      {viewSlip && <div className="rounded-lg border border-slate-200 bg-white p-5 text-sm text-slate-800">
        <div className="border-b border-slate-200 pb-3"><p className="text-base font-bold">{companyName || 'Overtime payment'}</p><p className="text-slate-500">OT Payslip · {new Date(Number(year), Number(month) - 1, 1).toLocaleString('en', { month: 'long', year: 'numeric' })}</p></div>
        <dl className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-2"><div><dt className="text-xs text-slate-500">Employee</dt><dd className="font-semibold">{viewSlip.employee_name}</dd></div><div><dt className="text-xs text-slate-500">Employee code</dt><dd>{viewSlip.employee_code}</dd></div><div><dt className="text-xs text-slate-500">Department</dt><dd>{viewSlip.department || '—'}</dd></div><div><dt className="text-xs text-slate-500">Payment status</dt><dd className="font-semibold">{statuses[viewSlip.payment_status]}</dd></div></dl>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-y border-slate-200 text-xs uppercase text-slate-500"><tr><th className="py-2 pr-2">Date</th><th className="py-2 pr-2">OT type</th><th className="py-2 pr-2 text-right">Hours</th><th className="py-2 text-right">Amount (Rs.)</th></tr></thead><tbody>{viewSlip.records.map(record => <tr key={record.id} className="border-b border-slate-100"><td className="py-2 pr-2">{record.ot_date || '—'}</td><td className="py-2 pr-2">{record.overtime_type || 'Overtime'}</td><td className="py-2 pr-2 text-right">{money(viewSlip.payment_status === 'paid' ? record.paid_hours : record.ot_hours)}</td><td className="py-2 text-right">{money(viewSlip.payment_status === 'paid' ? record.paid_amount : record.amount)}</td></tr>)}</tbody><tfoot><tr className="font-bold"><td colSpan="2" className="py-3">Total</td><td className="py-3 pr-2 text-right">{money(viewSlip.hours)}</td><td className="py-3 text-right">{money(viewSlip.total)}</td></tr></tfoot></table></div>
        {viewSlip.payment_status === 'paid' ? <div className="mt-2 border-t border-slate-200 pt-3 text-slate-600"><p>Payment date: {viewSlip.payment_date || '—'}</p><p>Payment method: {viewSlip.payment_method || '—'}</p><p>Reference: {viewSlip.reference_no || '—'}</p></div> : <p className="mt-2 border-t border-slate-200 pt-3 text-slate-500">{viewSlip.payment_status === 'in_payslip' ? 'OT is included in the existing salary payslip; payment has not been recorded here.' : 'Payment has not been recorded.'}</p>}
      </div>}
      <DialogFooter>{viewSlip?.payment_status === 'paid' && <Button onClick={() => printSlip(viewSlip)}><Printer className="mr-2 h-4 w-4" />Print slip</Button>}<Button variant="outline" onClick={() => setViewSlip(null)}>Close</Button></DialogFooter>
    </DialogContent></Dialog>
    <Dialog open={Boolean(selected)} onOpenChange={open => { if (!open && !saving) setSelected(null); }}><DialogContent>
      <DialogHeader><DialogTitle>Record OT payment</DialogTitle><DialogDescription>{selected?.length === 1 ? selected[0].employee_name : `${selected?.length || 0} employees`} · {money(selected?.reduce((sum, row) => sum + row.hours, 0))} hours · Rs. {money(selected?.reduce((sum, row) => sum + row.total, 0))}</DialogDescription></DialogHeader>
      {selected?.length > 1 && <div className="max-h-36 overflow-y-auto rounded border border-slate-200 p-2 text-sm">{selected.map(row => <div key={row.employee_id} className="flex justify-between gap-4 py-1"><span>{row.employee_name} ({row.employee_code})</span><span>Rs. {money(row.total)}</span></div>)}</div>}
      <p className="text-sm text-slate-600">Record this only after the payment has been made.</p>
      {selected?.some(row => row.payment_status === 'in_payslip') && <label className="flex items-start gap-2 rounded-md bg-amber-50 p-3 text-sm text-amber-900"><input type="checkbox" checked={acknowledgeIncluded} onChange={event => setAcknowledgeIncluded(event.target.checked)} className="mt-1" /><span>Some selected OT is already included in a payslip. I confirm it has been paid; this only records its paid status.</span></label>}
      <label className="text-sm font-medium">Payment date<Input type="date" value={paymentDate} onChange={e => setPaymentDate(e.target.value)} /></label>
      <label className="text-sm font-medium">Payment method<select value={method} onChange={e => setMethod(e.target.value)} className={`${controlClass} mt-1 block w-full`}><option>Bank transfer</option><option>Cash</option><option>Cheque</option></select></label>
      <label className="text-sm font-medium">Reference (optional)<Input value={reference} maxLength={150} onChange={e => setReference(e.target.value)} /></label>
      <DialogFooter><Button variant="outline" disabled={saving} onClick={() => setSelected(null)}>Cancel</Button><Button disabled={saving || (selected?.some(row => row.payment_status === 'in_payslip') && !acknowledgeIncluded)} onClick={recordPayment}>{saving ? 'Saving…' : 'Confirm payment'}</Button></DialogFooter>
    </DialogContent></Dialog>
  </div>;
}
