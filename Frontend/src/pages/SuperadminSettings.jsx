import React, { useEffect, useState } from "react";
import { usePageHeader } from "components/AppPageHeader";
import { AlertTriangle, ArrowRight, Calculator, CalendarDays, FileSpreadsheet, Fingerprint, History, Plus, Save, ShieldCheck, Trash2, Users } from "lucide-react";
import { Link } from "react-router-dom";
import axios from "api/axios";
import { toast, ToastContainer } from "react-toastify";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "components/ui/Dialog";

const licenseStatus = (end) => {
  if (!end) return ["No end date set", "slate"];
  const days = Math.round((new Date(end).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
  if (days < 0) return [`Expired ${Math.abs(days)} day(s) ago`, "rose"];
  if (days <= 14) return [days === 0 ? "Expires today" : `Expiring in ${days} day(s)`, "amber"];
  return [`Active · ${days} days left`, "emerald"];
};

const isEnteredNumber = (value) => value !== "" && value !== null && value !== undefined && Number.isFinite(Number(value));
const roundCurrency = (amount) => Math.round(amount + Number.EPSILON);

// Converts progressive tax brackets from `income × rate − deduction` form.
// The deduction makes the tax amount continuous at each slab boundary.
const calculateSlabDeductions = (slabs) => {
  let taxBeforeCurrentSlab = 0; 
  let previousSlabIsComplete = true;

  return slabs.map((slab) => {
    const hasFromAndRate = isEnteredNumber(slab.from) && isEnteredNumber(slab.rate);
    const deduction = hasFromAndRate && previousSlabIsComplete
      ? roundCurrency(Number(slab.from) * Number(slab.rate) / 100 - taxBeforeCurrentSlab)
      : "";
    const hasValidEnd = isEnteredNumber(slab.to) && Number(slab.to) > Number(slab.from);

    if (hasFromAndRate && hasValidEnd && previousSlabIsComplete) {
      taxBeforeCurrentSlab += (Number(slab.to) - Number(slab.from)) * Number(slab.rate) / 100;
    } else if (slab.to !== "" && slab.to !== null && slab.to !== undefined) {
      previousSlabIsComplete = false;
    }

    return { ...slab, deduction };
  });
};

const SuperadminSettings = () => {
  const [limit, setLimit] = useState("");
  const [usage, setUsage] = useState(null);
  const [license, setLicense] = useState({ start: "", end: "" });
  const [permissionMode, setPermissionMode] = useState("role");
  const [multiplePunches, setMultiplePunches] = useState(false);
  const [whatsappEnabled, setWhatsappEnabled] = useState(false);
  const [whatsappLoaded, setWhatsappLoaded] = useState(false);
  const [autoCheckout, setAutoCheckout] = useState(false);
  const [autoCheckoutLoaded, setAutoCheckoutLoaded] = useState(false);
  const [rejoinProbation, setRejoinProbation] = useState(false);
  const [rejoinProbationLoaded, setRejoinProbationLoaded] = useState(false);
  const [history, setHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [saving, setSaving] = useState(false);
  const [taxSlabs, setTaxSlabs] = useState([]);
  const [taxDialogOpen, setTaxDialogOpen] = useState(false);
  const [taxDraft, setTaxDraft] = useState([]);
  const [probationLeave, setProbationLeave] = useState({ enabled: false, period: "monthly", unit: "days", allowance: "", carryForward: false });
  const [probationDialogOpen, setProbationDialogOpen] = useState(false);
  const [probationDraft, setProbationDraft] = useState(null);
  const [probationLeaveError, setProbationLeaveError] = useState(false);
  const [probationLeaveLoading, setProbationLeaveLoading] = useState(true);
  const headers = { Authorization: `Bearer ${localStorage.getItem("authToken")}` };
  const toastOpts = { containerId: "superadmin-settings" };

  const load = async () => {
    setProbationLeaveLoading(true);
    setRejoinProbationLoaded(false);
    setAutoCheckoutLoaded(false);
    setWhatsappLoaded(false);
    try {
      const [company, employeeUsage] = await Promise.all([axios.get("/company", { headers }), axios.get("/company/employee-count-limit", { headers })]);
      const data = company.data?.data || {};
      setLimit(data.max_employees != null ? String(data.max_employees) : "");
      setLicense({ start: data.license_start_date ? String(data.license_start_date).slice(0, 10) : "", end: data.license_end_date ? String(data.license_end_date).slice(0, 10) : "" });
      setPermissionMode(data.permission_management_mode === "user" ? "user" : "role");
      setMultiplePunches(Boolean(Number(data.allow_multiple_fingerprint_punches)));
      const whatsappSetting = await axios.get("/company/whatsapp-setting", { headers });
      setWhatsappEnabled(whatsappSetting.data.enabled);
      setWhatsappLoaded(true);
      const checkoutSettings = await axios.get("/company/auto-checkout", { headers });
      setAutoCheckout(checkoutSettings.data.enabled);
      setAutoCheckoutLoaded(true);
      const rejoinSetting = await axios.get("/company/rejoin-probation", { headers });
      setRejoinProbation(rejoinSetting.data.enabled);
      setRejoinProbationLoaded(true);
      setUsage(employeeUsage.data);
      const tax = await axios.get("/company/tax-settings", { headers });
      setTaxSlabs(calculateSlabDeductions(tax.data?.data || []));
      try {
        const policy = await axios.get("/company/probation-leave-settings", { headers });
        setProbationLeave({ ...policy.data.data, allowance: String(policy.data.data.allowance ?? "") });
        setProbationLeaveError(false);
      } catch {
        setProbationLeaveError(true);
        toast.error("Unable to load probation leave settings.", toastOpts);
      }
    } catch (error) { setProbationLeaveError(true); toast.error(error.response?.data?.error || "Unable to load system settings.", toastOpts); }
    finally { setProbationLeaveLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const save = async () => {

    if (limit.trim() && (!/^\d+$/.test(limit.trim()) || Number(limit) < 0)) return toast.error("Employee limit must be a whole number of zero or more.");
    if (!rejoinProbationLoaded) return toast.error("Reload the page before saving rejoin probation settings.");
    if (!autoCheckoutLoaded) return toast.error("Reload the page before saving automatic checkout settings.");
    if (!whatsappLoaded) return toast.error("Reload the page before saving WhatsApp settings.");
    if (probationLeaveLoading || probationLeaveError) return toast.error("Reload the page before saving probation leave settings.");

    const probationAmount = probationLeave.allowance === "" ? 0 : Number(probationLeave.allowance);
    if (!Number.isFinite(probationAmount) || probationAmount < 0 || probationAmount > 366 || (probationLeave.enabled && probationAmount === 0) ||
      (probationLeave.unit === "days" ? !Number.isInteger(probationAmount * 2) : !Number.isInteger(probationAmount))) {
      return toast.error(probationLeave.unit === "days" ? "Enter leave days in 0.5-day increments." : "Enter a whole number of half-day sessions.", toastOpts);
    }
    setSaving(true);
    try {
      await axios.post("/company/tax-settings", { slabs: taxSlabs }, { headers });
      await Promise.all([
        axios.post("/company/employee-count-limit", { max_employees: limit.trim() }, { headers }),
        axios.post("/company/save-license", { license_start_date: license.start, license_end_date: license.end }, { headers }),
        axios.post("/company/permission-management-mode", { permission_management_mode: permissionMode }, { headers }),
        axios.post("/company/fingerprint-punch-mode", { allow_multiple_fingerprint_punches: multiplePunches }, { headers }),
        axios.post("/company/whatsapp-setting", { enabled: whatsappEnabled }, { headers }),
        axios.post("/company/auto-checkout/enabled", { enabled: autoCheckout }, { headers }),
        axios.post("/company/rejoin-probation", { enabled: rejoinProbation }, { headers }),
        axios.post("/company/probation-leave-settings", { ...probationLeave, allowance: probationAmount }, { headers }),
      ]);
      localStorage.setItem("permissionManagementMode", permissionMode);
      window.dispatchEvent(new Event("permission-management-mode-changed"));

      toast.success("System settings saved successfully.");

      load();
      if (showHistory) {
        axios.get("/company/license-history", { headers })
          .then((result) => setHistory(result.data?.data || []))
          .catch(() => toast.error("Settings were saved, but license history could not be refreshed.", toastOpts));
      }
    } catch (error) {

      toast.error(error.response?.data?.error || "Unable to save system settings.");

    } finally { setSaving(false); }
  };
  const toggleHistory = async () => {
    const next = !showHistory; setShowHistory(next); if (!next) return;
    try { const result = await axios.get("/company/license-history", { headers }); setHistory(result.data?.data || []); }
    catch (error) { toast.error(error.response?.data?.error || "Unable to load license history.", toastOpts); }
  };
  const updateTaxSlab = (index, field, value) => {
    setTaxDraft((currentSlabs) => calculateSlabDeductions(currentSlabs.map((slab, slabIndex) => (
      slabIndex === index ? { ...slab, [field]: value } : slab
    ))));
  };

  const [statusLabel, statusTone] = licenseStatus(license.end);
  const tone = { slate: "bg-slate-100 text-slate-600", emerald: "bg-emerald-50 text-emerald-700", amber: "bg-amber-50 text-amber-700", rose: "bg-rose-50 text-rose-700" }[statusTone];
  const input = "mt-2 h-9 w-full rounded-lg border border-slate-300 bg-slate-50/60 px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15";

  usePageHeader(
    {
      title: "System Setting",
      description: "Company license, capacity and access configuration.",
      parent: "Administration",
      actions: (
        <span className="w-fit rounded-full border border-slate-900/20 bg-slate-900 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
          Superadmin only
        </span>
      ),
    },
    []
  );

  return <div className="w-full space-y-3 pb-8">
    <ToastContainer containerId="superadmin-settings" position="top-right" autoClose={3000} />
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
      <section className="rounded-xl border border-slate-200/80 border-l-[3px] border-l-blue-500 bg-white p-4 shadow-xs">
        <div className="mb-4 flex items-start justify-between gap-3"><div className="flex gap-2.5"><div className="rounded-lg bg-blue-50 p-2 text-blue-600"><Users className="h-5 w-5" /></div><div><h2 className="text-sm font-bold text-slate-800">Employee License Limit</h2><p className="text-[11px] text-slate-400">Set 0 or leave blank for unlimited employees.</p></div></div><span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-500">{usage?.current ?? "—"} active</span></div>
        <div className="grid gap-3 sm:grid-cols-2"><label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Maximum employee count<input type="number" min="0" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="Unlimited" className={input} /></label><div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Current usage</p><div className="mt-2 flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs"><strong className="text-slate-800">{usage?.current ?? "—"}</strong><span className="text-slate-400">/ {usage?.limitSet ? usage.limit : "Unlimited"}</span></div></div></div>
        {usage?.limitReached && <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-rose-600"><AlertTriangle className="h-3.5 w-3.5" />Employee limit has been reached.</p>}
      </section>

      <section className="rounded-xl border border-slate-200/80 border-l-[3px] border-l-indigo-500 bg-white p-4 shadow-xs">
        <div className="mb-4 flex items-start justify-between gap-3"><div className="flex gap-2.5"><div className="rounded-lg bg-indigo-50 p-2 text-indigo-600"><CalendarDays className="h-5 w-5" /></div><div><h2 className="text-sm font-bold text-slate-800">License Period</h2><p className="text-[11px] text-slate-400">Review and renew the current subscription.</p></div></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${tone}`}>{statusLabel}</span></div>
        <div className="grid gap-3 sm:grid-cols-2"><label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">License start date<input type="date" value={license.start} onChange={(e) => setLicense({ ...license, start: e.target.value })} className={`${input} [color-scheme:light]`} /></label><label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">License end date<input type="date" value={license.end} onChange={(e) => setLicense({ ...license, end: e.target.value })} className={`${input} [color-scheme:light]`} /></label></div>
        <button onClick={toggleHistory} className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800"><History className="h-3.5 w-3.5" />{showHistory ? "Hide license history" : "View license history"}</button>
      </section>

      <section className="rounded-xl border border-slate-200/80 border-l-[3px] border-l-purple-500 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-start gap-2.5"><div className="shrink-0 rounded-lg bg-purple-50 p-2 text-purple-600"><ShieldCheck className="h-5 w-5" /></div><div><h2 className="text-sm font-bold text-slate-800">Permission Management</h2><p className="text-[11px] text-slate-400">Choose whether permissions are administered per individual user or per role.</p></div></div><label className="w-full sm:w-64"><span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Management mode</span><select value={permissionMode} onChange={(e) => setPermissionMode(e.target.value)} className={input}><option value="role">Role-wise</option><option value="user">User-wise</option></select></label></div>
      </section>
      <section className="rounded-xl border border-slate-200/80 border-l-[3px] border-l-indigo-500 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between">
          <div className="flex gap-2.5"><div className="rounded-lg bg-indigo-50 p-2 text-indigo-600"><CalendarDays className="h-5 w-5" /></div><div><h2 className="text-sm font-bold text-slate-800">Probation on Rejoin</h2><p className="text-[11px] text-slate-400">Apply the company probation period from the rejoin date for newly approved rejoins.</p></div></div>
          <label className="flex w-fit shrink-0 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" role="switch" aria-label="Apply probation on rejoin" checked={rejoinProbation} disabled={!rejoinProbationLoaded} onChange={e => setRejoinProbation(e.target.checked)} className="peer sr-only" /><span aria-hidden="true" className="relative h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-indigo-600 peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 peer-focus-visible:ring-offset-2 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-5" />{rejoinProbation ? "Enabled" : "Disabled"}</label>
        </div>
      </section>
      <section className="rounded-xl border border-slate-200/80 border-l-[3px] border-l-emerald-500 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between"><div><h2 className="text-sm font-bold text-slate-800">WhatsApp Connect</h2><p className="text-[11px] text-slate-400">Show WhatsApp connection settings in Company Settings.</p></div><label className="flex w-fit shrink-0 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" role="switch" aria-label="Enable WhatsApp connection" checked={whatsappEnabled} disabled={!whatsappLoaded} onChange={e => setWhatsappEnabled(e.target.checked)} className="peer sr-only" /><span aria-hidden="true" className="relative h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-emerald-600 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500 peer-focus-visible:ring-offset-2 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-5" />{whatsappEnabled ? "Enabled" : "Disabled"}</label></div>
      </section>
      <section className="rounded-xl border border-slate-200/80 border-l-[3px] border-l-cyan-500 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between"><div className="flex items-start gap-2.5"><div className="shrink-0 rounded-lg bg-cyan-50 p-2 text-cyan-600"><Fingerprint className="h-5 w-5" /></div><div><h2 className="text-sm font-bold text-slate-800">Fingerprint Punches</h2><p className="text-[11px] text-slate-400">When enabled, each IN/OUT pair is recorded. When disabled, only the first and last scan per shift are used.</p></div></div><label className="flex w-fit shrink-0 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" role="switch" checked={multiplePunches} onChange={(e) => setMultiplePunches(e.target.checked)} className="peer sr-only" /><span aria-hidden="true" className="relative h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-cyan-600 peer-focus-visible:ring-2 peer-focus-visible:ring-cyan-500 peer-focus-visible:ring-offset-2 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-5" />Allow multiple punches</label></div>
      </section>
      <section className="rounded-xl border border-slate-200/80 border-l-[3px] border-l-blue-500 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between">
          <div className="flex items-start gap-2.5"><div className="shrink-0 rounded-lg bg-blue-50 p-2 text-blue-600"><Fingerprint className="h-5 w-5" /></div><div><h2 className="text-sm font-bold text-slate-800">Automatic Missing Checkout</h2><p className="text-[11px] text-slate-400">Use the scheduled shift end after the delay set in Company Settings.</p></div></div>
          <label className="flex w-fit shrink-0 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" role="switch" aria-label="Enable automatic missing checkout" checked={autoCheckout} disabled={!autoCheckoutLoaded} onChange={e => setAutoCheckout(e.target.checked)} className="peer sr-only" /><span aria-hidden="true" className="relative h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-blue-600 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-5" />{autoCheckout ? "Enabled" : "Disabled"}</label>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200/80 border-l-[3px] border-l-teal-500 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between">
          <div className="flex gap-2.5"><div className="rounded-lg bg-teal-50 p-2 text-teal-600"><CalendarDays className="h-5 w-5" /></div><div><h2 className="text-sm font-bold text-slate-800">Probation Paid Leave</h2><p className="text-[11px] text-slate-400">Set a paid leave allowance for employees during probation.</p></div></div>
          <div className="flex flex-wrap items-center gap-3"><label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" role="switch" aria-label="Allow paid leave during probation" checked={probationLeave.enabled} disabled={probationLeaveLoading || probationLeaveError} onChange={e => setProbationLeave(current => ({ ...current, enabled: e.target.checked }))} className="peer sr-only" /><span aria-hidden="true" className="relative h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-teal-600 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-500 peer-focus-visible:ring-offset-2 peer-disabled:opacity-50 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-5" />{probationLeave.enabled ? "Enabled" : "Disabled"}</label>{probationLeave.enabled && <button type="button" disabled={probationLeaveLoading || probationLeaveError} onClick={() => { setProbationDraft({ ...probationLeave }); setProbationDialogOpen(true); }} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-700 transition hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-50"><Plus className="h-4 w-4" />Manage probation leave</button>}</div>
        </div>
        {probationLeaveError && <p role="alert" className="mt-2 text-xs text-rose-600">Could not load this setting. Reload the page to try again.</p>}
      </section>
      <section className="rounded-xl border border-slate-200/80 border-l-[3px] border-l-amber-500 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div className="flex gap-2.5"><div className="rounded-lg bg-amber-50 p-2 text-amber-600"><FileSpreadsheet className="h-5 w-5" /></div><div><h2 className="text-sm font-bold text-slate-800">Paysheet Design</h2><p className="text-[11px] text-slate-400">Open paysheet design settings.</p></div></div><Link to="/system-settings/paysheet-design" className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50">Open Paysheet Design <ArrowRight className="h-4 w-4" /></Link></div>
      </section>

    <section className="rounded-xl border border-slate-200/80 border-l-[3px] border-l-emerald-500 bg-white p-4 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600"><Calculator className="h-5 w-5" /></div>
          <div><h2 className="text-sm font-bold text-slate-800">Tax Settings</h2><p className="mt-0.5 text-[11px] text-slate-400">Configure monthly income tax slabs used in payroll.</p></div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-slate-100 px-2.5 py-1.5 text-[10px] font-bold text-slate-500">{taxSlabs.length} slabs</span>
          <button type="button" onClick={() => { setTaxDraft(taxSlabs.map(slab => ({ ...slab }))); setTaxDialogOpen(true); }} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"><Plus className="h-4 w-4" />Manage tax slabs</button>
        </div>
      </div>
    </section>
    </div>

    <Dialog open={probationDialogOpen} onOpenChange={setProbationDialogOpen}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden border border-slate-200 bg-white p-0 text-slate-800" style={{ width: "min(700px, 96vw)", maxWidth: "96vw" }}>
        <DialogHeader className="shrink-0 border-b border-slate-100 px-5 py-4 pr-12">
          <DialogTitle className="flex items-center gap-2 text-base font-bold"><span className="rounded-lg bg-teal-50 p-2 text-teal-600"><CalendarDays className="h-4 w-4" /></span>Probation Paid Leave</DialogTitle>
          <DialogDescription className="text-xs text-slate-500">Configure paid leave for employees during probation.</DialogDescription>
        </DialogHeader>
        {probationDraft && <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Allowance period<select value={probationDraft.period} className={input} onChange={e => setProbationDraft(current => ({ ...current, period: e.target.value, carryForward: e.target.value === "monthly" ? current.carryForward : false }))}><option value="monthly">Monthly</option><option value="probation">Entire probation period</option></select></label>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Allowance type<select value={probationDraft.unit} className={input} onChange={e => setProbationDraft(current => ({ ...current, unit: e.target.value, allowance: "" }))}><option value="days">Days (including half days)</option><option value="half_days">Number of half days</option></select></label>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{probationDraft.unit === "days" ? "Paid leave days" : "Number of half days"}<input className={input} type="number" min="0" max="366" step={probationDraft.unit === "days" ? "0.5" : "1"} value={probationDraft.allowance} placeholder={probationDraft.unit === "days" ? "e.g. 1.5" : "e.g. 2"} onChange={e => setProbationDraft(current => ({ ...current, allowance: e.target.value }))} /></label>
          </div>
          {probationDraft.period === "monthly" && <label className="flex items-start gap-2 rounded-lg border border-teal-100 bg-teal-50/50 px-3 py-3 text-xs font-semibold text-slate-700"><input type="checkbox" checked={probationDraft.carryForward} onChange={e => setProbationDraft(current => ({ ...current, carryForward: e.target.checked }))} className="mt-0.5 h-4 w-4 accent-blue-600" /><span>Carry unused monthly leave to the next month<span className="mt-1 block font-normal text-slate-500">Unused days carry forward during probation when checked.</span></span></label>}
          <p className="text-[11px] text-slate-500">{probationDraft.unit === "days" ? "1.5 days means one full day and one half day." : "Two half days can be used as one full day."} {probationDraft.period === "monthly" ? "The joining month receives the monthly allowance." : "The allowance covers the full probation period."}</p>
        </div>}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4"><p className="text-xs text-slate-500">Apply here, then use Save Changes on the settings page.</p><div className="flex gap-2"><button type="button" onClick={() => setProbationDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">Cancel</button><button type="button" onClick={() => { setProbationLeave(probationDraft); setProbationDialogOpen(false); toast.info("Probation leave updated. Click Save Changes to save.", toastOpts); }} className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">Apply changes</button></div></div>
      </DialogContent>
    </Dialog>

    <Dialog open={taxDialogOpen} onOpenChange={setTaxDialogOpen}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden border border-slate-200 bg-white p-0 text-slate-800" style={{ width: "min(900px, 96vw)", maxWidth: "96vw" }}>
        <DialogHeader className="shrink-0 border-b border-slate-100 px-5 py-4 pr-12">
          <DialogTitle className="flex items-center gap-2 text-base font-bold"><span className="rounded-lg bg-emerald-50 p-2 text-emerald-600"><Calculator className="h-4 w-4" /></span>Tax Settings</DialogTitle>
          <DialogDescription className="text-xs text-slate-500">Add or edit the monthly income tax slabs.</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
      <p className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">Tax = monthly income × rate − deduction. Deduction is calculated automatically to keep tax continuous between slabs. Start at 0, use continuous ranges and leave the final upper limit blank.</p>
      <div className="space-y-2">
        {taxDraft.map((slab, index) => <div key={index} className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
          <div className="mb-2 flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Tax slab {String(index + 1).padStart(2, "0")}</span><button type="button" aria-label={`Remove tax slab ${index + 1}`} className="flex items-center gap-1 text-[11px] font-semibold text-rose-500 hover:text-rose-700" onClick={() => setTaxDraft((currentSlabs) => calculateSlabDeductions(currentSlabs.filter((_, slabIndex) => slabIndex !== index)))}><Trash2 className="h-3.5 w-3.5" />Remove</button></div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Income from (Rs.)<input type="number" min="0" placeholder="0" className={input} value={slab.from ?? ""} onChange={e => updateTaxSlab(index, "from", e.target.value)} /></label>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Income to (Rs.)<input type="number" min="0" placeholder="No upper limit" className={input} value={slab.to ?? ""} onChange={e => updateTaxSlab(index, "to", e.target.value)} /></label>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Tax rate (%)<input type="number" min="0" max="100" step="any" placeholder="0" className={input} value={slab.rate ?? ""} onChange={e => updateTaxSlab(index, "rate", e.target.value)} /></label>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Deduction (Rs.)<input type="number" readOnly aria-readonly="true" tabIndex="-1" placeholder="Auto calculated" className={`${input} cursor-not-allowed bg-slate-100 text-slate-500`} value={slab.deduction ?? ""} /></label>
          </div>
        </div>)}
      </div>
      <div className="mt-4"><button type="button" className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50" onClick={() => setTaxDraft((currentSlabs) => calculateSlabDeductions([...currentSlabs, { from: "", to: "", rate: "", deduction: "" }]))}><Plus className="h-4 w-4" />Add slab</button></div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white px-5 py-4">
          <p className="text-xs text-slate-500">Apply here, then use Save Changes on the settings page.</p>
          <div className="flex gap-2"><button type="button" onClick={() => setTaxDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">Cancel</button><button type="button" onClick={() => { setTaxSlabs(taxDraft); setTaxDialogOpen(false); toast.info("Tax slabs updated. Click Save Changes to save.", toastOpts); }} className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">Apply changes</button></div>
        </div>
      </DialogContent>
    </Dialog>

    {showHistory && <section className="overflow-x-auto rounded-xl border border-slate-200/80 bg-white shadow-xs"><div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-600"><History className="h-4 w-4 text-blue-600" />License history</div><table className="w-full min-w-[560px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400"><tr><th className="px-4 py-3">Start</th><th className="px-4 py-3">End</th><th className="px-4 py-3">Changed by</th><th className="px-4 py-3">Changed at</th></tr></thead><tbody>{history.length ? history.map((item) => <tr key={item.id} className="border-t border-slate-100 text-slate-600"><td className="px-4 py-3">{String(item.license_start_date || "—").slice(0, 10)}</td><td className="px-4 py-3">{String(item.license_end_date || "—").slice(0, 10)}</td><td className="px-4 py-3">{item.changed_by_name || "—"}</td><td className="px-4 py-3">{item.changed_at ? new Date(item.changed_at).toLocaleString() : "—"}</td></tr>) : <tr><td colSpan="4" className="p-6 text-center text-slate-400">No license changes recorded yet.</td></tr>}</tbody></table></section>}
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-white p-3 shadow-xs sm:flex-row sm:items-center sm:justify-between"><p className="text-xs text-slate-400">Save changes to system and tax settings.</p><button type="button" onClick={save} disabled={saving} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"><Save className="h-4 w-4" />{saving ? "Saving..." : "Save Changes"}</button></div>
  </div>;
};

export default SuperadminSettings;
