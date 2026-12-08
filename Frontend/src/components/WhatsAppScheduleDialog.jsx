import React, { useEffect, useState } from "react";
import axios from "api/axios";
import { toast } from "react-toastify";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "components/ui/Dialog";

export default function WhatsAppScheduleDialog({ open, onOpenChange }) {
  const [employees, setEmployees] = useState([]);
  const [selected, setSelected] = useState([]);
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("all");
  const [message, setMessage] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [sendNow, setSendNow] = useState(true);
  const [date, setDate] = useState("");
  const [batches, setBatches] = useState([]);
  const [busy, setBusy] = useState(false);
  const [fileKey, setFileKey] = useState(0);
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    const { data } = await axios.get("/whatsapp-schedule");
    setBatches(data);
  };
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    Promise.all([axios.get("/whatsapp-schedule/employees"), axios.get("/whatsapp-schedule")])
      .then(([employeeResponse, batchResponse]) => { if (active) { setEmployees(employeeResponse.data); setBatches(batchResponse.data); } })
      .catch(() => { if (active) toast.error("Could not load WhatsApp schedules."); })
      .finally(() => { if (active) setLoading(false); });
    const timer = setInterval(() => { axios.get("/whatsapp-schedule").then(({ data }) => { if (active) setBatches(data); }).catch(() => {}); }, 5000);
    return () => { active = false; clearInterval(timer); };
  }, [open]);

  const submit = async e => {
    e.preventDefault();
    if (!selected.length) return toast.error("Select at least one employee.");
    if (!message.trim() && !attachment) return toast.error("Enter a message or choose an attachment.");
    if (!sendNow && (!date || Number.isNaN(new Date(date).getTime()) || new Date(date).getTime() <= Date.now())) return toast.error("Select a future date and time.");
    const form = new FormData();
    form.append("employeeIds", JSON.stringify(selected));
    form.append("message", message);
    form.append("sendNow", String(sendNow));
    if (!sendNow) form.append("scheduledAt", new Date(date).toISOString());
    if (attachment) form.append("attachment", attachment);
    setBusy(true);
    try {
      await axios.post("/whatsapp-schedule", form);
      toast.success(sendNow ? "Message queued for sending." : "Message scheduled successfully.");
      setMessage(""); setSelected([]); setAttachment(null); setFileKey(key => key + 1); setDate("");
      await refresh();
    } catch (error) { toast.error(error.response?.data?.error || "Could not schedule message."); }
    finally { setBusy(false); }
  };

  const cancel = async id => {
    try {
      const { data } = await axios.post(`/whatsapp-schedule/${id}/cancel`);
      toast.info(data.cancelled ? "Pending messages cancelled." : "No pending messages to cancel.");
      await refresh();
    } catch (error) { toast.error(error.response?.data?.error || "Could not cancel messages."); }
  };
  const departments = Array.from(new Map(employees.filter(e => e.departmentId != null).map(e => [String(e.departmentId), e.departmentName || "Unnamed department"])).entries()).sort((a, b) => a[1].localeCompare(b[1]));
  const visible = employees.filter(e => (department === "all" || (department === "unassigned" ? e.departmentId == null : String(e.departmentId) === department)) && `${e.name} ${e.code || ""}`.toLowerCase().includes(search.toLowerCase()));
  const allVisibleSelected = visible.length > 0 && visible.every(e => selected.includes(e.id));
  const toggleVisible = () => {
    const visibleIds = new Set(visible.map(e => e.id));
    setSelected(previous => allVisibleSelected ? previous.filter(id => !visibleIds.has(id)) : [...new Set([...previous, ...visibleIds])]);
  };

  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-3xl flex-col gap-0 overflow-hidden rounded-2xl bg-white p-0">
    <DialogHeader className="border-b border-slate-100 px-6 py-5 pr-12"><DialogTitle>Schedule WhatsApp message</DialogTitle><DialogDescription>Send to employees now or choose a date and time.</DialogDescription></DialogHeader>
    <div className="min-h-0 overflow-y-auto px-6 py-5"><form onSubmit={submit} className="space-y-4">
      <div><label htmlFor="wa-employee-search" className="text-sm font-semibold text-slate-700">Employees ({selected.length} selected)</label><div className="mt-2 flex flex-col gap-2 sm:flex-row"><input id="wa-employee-search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search employees..." className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" /><select aria-label="Filter by department" value={department} onChange={e => setDepartment(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"><option value="all">All departments</option>{departments.map(([id, name]) => <option key={id} value={id}>{name}</option>)}{employees.some(e => e.departmentId == null) && <option value="unassigned">No department</option>}</select></div><label className="mt-3 flex items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" checked={allVisibleSelected} disabled={!visible.length || loading} onChange={toggleVisible} />Select all shown ({visible.length})</label><div className="mt-2 max-h-36 overflow-y-auto rounded-lg border border-slate-200">{loading ? <p className="p-3 text-sm text-slate-500">Loading employees...</p> : visible.length === 0 ? <p className="p-3 text-sm text-slate-500">No employees with WhatsApp numbers found.</p> : visible.map(e => <label key={e.id} className="flex items-center gap-3 border-b border-slate-100 px-3 py-2 text-sm last:border-0"><input type="checkbox" checked={selected.includes(e.id)} onChange={() => setSelected(prev => prev.includes(e.id) ? prev.filter(id => id !== e.id) : [...prev, e.id])} /><span className="min-w-0 flex-1 text-slate-700">{e.name} {e.code ? `(${e.code})` : ""}{e.departmentName && <span className="block text-xs text-slate-400">{e.departmentName}</span>}</span><span className="text-xs text-slate-400">{e.whatsapp_number}</span></label>)}</div><p className="mt-1 text-xs text-slate-500">Only active employees with WhatsApp numbers are shown. Selections remain when filters change.</p></div>
      <div><label htmlFor="wa-message" className="text-sm font-semibold text-slate-700">Message</label><textarea id="wa-message" value={message} maxLength={4000} onChange={e => setMessage(e.target.value)} rows={3} placeholder="Write your message..." className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></div>
      <div><label htmlFor="wa-file" className="text-sm font-semibold text-slate-700">Attachment (optional)</label><input key={fileKey} id="wa-file" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.xls,.xlsx,.txt" onChange={e => setAttachment(e.target.files?.[0] || null)} className="mt-2 block w-full text-sm text-slate-600" /><p className="mt-1 text-xs text-slate-500">Image or document, up to 10 MB.</p></div>
      <div className="flex flex-wrap items-center gap-4 text-sm text-slate-700"><label className="flex items-center gap-2"><input type="radio" checked={sendNow} onChange={() => setSendNow(true)} />Send now</label><label className="flex items-center gap-2"><input type="radio" checked={!sendNow} onChange={() => setSendNow(false)} />Schedule</label>{!sendNow && <input type="datetime-local" value={date} onChange={e => setDate(e.target.value)} aria-label="Scheduled date and time" className="rounded-lg border border-slate-300 px-3 py-2" />}</div>
      <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs leading-5 text-blue-800">Times use this device’s time zone. The server must be running; if WhatsApp is disconnected when due, the message stays pending until it reconnects.</p>
      <button disabled={busy || loading} className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">{busy ? "Saving..." : sendNow ? "Send now" : "Schedule message"}</button>
    </form>
    <div className="mt-7 border-t border-slate-100 pt-5"><h3 className="text-sm font-semibold text-slate-900">Scheduled messages & results</h3><div className="mt-3 space-y-3">{batches.length === 0 ? <p className="text-sm text-slate-500">No messages yet.</p> : batches.map(batch => <div key={batch.id} className="rounded-xl border border-slate-200 p-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="whitespace-pre-wrap break-words text-sm text-slate-800">{batch.message || "Attachment"}</p><p className="mt-1 text-xs text-slate-500">{new Date(batch.scheduledAt).toLocaleString()} {batch.attachmentName ? ` · ${batch.attachmentName}` : ""}</p></div>{batch.recipients.some(r => r.status === "pending") && <button type="button" onClick={() => cancel(batch.id)} className="text-xs font-semibold text-rose-600 hover:text-rose-700">Cancel pending</button>}</div><ul className="mt-2 space-y-1">{batch.recipients.map(r => <li key={r.id} className="text-xs text-slate-600"><span className="font-medium">{r.name}</span> — <span className={r.status === "sent" ? "text-emerald-700" : ["failed", "unknown"].includes(r.status) ? "text-rose-700" : "text-slate-600"}>{r.status}</span>{r.error ? `: ${r.error}` : ""}</li>)}</ul></div>)}</div></div>
    </div>
  </DialogContent></Dialog>;
}
