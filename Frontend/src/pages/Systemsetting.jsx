import React, { useEffect, useRef, useState } from "react";
import SectionTitle from "components/ui/SectionTitle";
import { Input } from "components/ui/Input";
import CustomButton from "components/ui/CustomButton";
import { usePageHeader } from "components/AppPageHeader";
import axios from "api/axios";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { Building2, Banknote, CalendarDays, Fingerprint, Wifi, Users, Lock, History, AlertTriangle, Save, MessageCircle, QrCode, ArrowRight, Smartphone, LogOut } from "lucide-react";
import { HolidayCalendar } from "components/ui/HolidayCalendar";
import UpcomingHolidaysSidebar from "components/ui/UpcomingHolidaysSidebar";
import { useAuth } from "context/AuthContext";
import { DATE_FORMATS, setDateFormat } from "utils/dateFormat";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "components/ui/Dialog";
import WhatsAppScheduleDialog from "components/WhatsAppScheduleDialog";

const FieldGroup = ({ title, icon: Icon, accent = "border-l-blue-600", iconClass = "bg-blue-50 text-blue-600", gridClass = "grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4", children }) => (
  <div className={`p-4 sm:p-5 bg-white rounded-xl border border-slate-200/80 border-l-[3px] ${accent} shadow-[0_1px_3px_rgba(15,23,42,0.04)]`}>
    <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-slate-100">
      <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${iconClass}`}>
        <Icon size={18} />
      </div>
      <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">{title}</h3>
    </div>
    <div className={`grid ${gridClass} gap-4 sm:gap-5`}>
      {children}
    </div>
  </div>
);

const emptyMachineForm = { ip_address: "", username: "", password: "", status: "active" };

const Systemsetting = () => {
  const [taxSlabs, setTaxSlabs] = useState([]);
  const [useSalaryCycleForAbsent, setUseSalaryCycleForAbsent] = useState(true);
  const [formData, setFormData] = useState({
    name: "",
    page_title: "",
    address: "",
    city: "",
    state: "",
    post_code: "",
    country: "",
    telephone: "",
    email: "",
    // Working Hours
    weekday_start: "08:30:00",
    weekday_end: "17:00:00",
    is_saturday_workday: 0,
    saturday_start: "09:00:00",
    saturday_end: "13:00:00",
    saturday_work_type: "half_day",
    is_sunday_workday: 0,
    sunday_start: "09:00:00",
    sunday_end: "17:00:00",
    // Salary Cycle
    salary_start_day: "26",
    salary_end_day: "25",
    absent_cycle_end_day: "",
    payment_date: "30",
    // Payroll Rules
    grace_period: "15",
    shift_grace_counts_from_scheduled_time: 0,
    overtime_grace_period: "0",
    overtime_grace_counts_from_scheduled_time: 0,
    weekday_absent_amount: "0.00",
    saturday_absent_amount: "0.00",
    late_calculation_type: "rate",
    early_out_calculation_type: "tier",
    early_in_calculation_type: "tier",
    probation_months: 6,
    nopay_calculation_type: "basic_ratio",
    logo: null,
    favicon: null,
    is_tax: 0,
    loan_deduction_mode: "manual",
    date_format: "YYYY-MM-DD",
  });

  const [holidays, setHolidays] = useState([]);
  const [autoCheckoutSettings, setAutoCheckoutSettings] = useState(null);
  const [autoCheckoutDays, setAutoCheckoutDays] = useState("3");
  const [whatsappEnabled, setWhatsappEnabled] = useState(false);
  const [whatsappStatus, setWhatsappStatus] = useState({ status: "disconnected" });
  const [whatsappDialogOpen, setWhatsappDialogOpen] = useState(false);
  const [whatsappLogoutOpen, setWhatsappLogoutOpen] = useState(false);
  const [whatsappResetOpen, setWhatsappResetOpen] = useState(false);
  const [whatsappScheduleOpen, setWhatsappScheduleOpen] = useState(false);
  const [whatsappLoggingOut, setWhatsappLoggingOut] = useState(false);
  const [preview, setPreview] = useState({
    logo: null,
    favicon: null,
  });
  const [machines, setMachines] = useState([]);
  const [machineFormData, setMachineFormData] = useState(emptyMachineForm);
  const [editingMachineId, setEditingMachineId] = useState(null);
  // Retained temporarily only to preserve the existing settings payload shape.
  // Superadmin controls themselves now live on License Management.
  const [employeeCountInfo] = useState(null);
  const [licenseHistory] = useState([]);
  const [showLicenseHistory] = useState(false);
  const [loadingLicenseHistory] = useState(false);
  const machineFormRef = useRef(null);
  const isFixedAbsentRate = formData.nopay_calculation_type === "absent_rate";
  const isSuperAdmin = false;
  const { hasPermission, userRole } = useAuth();
  const canManageWhatsApp = String(userRole || "").toLowerCase() === "superadmin";
  const canViewSetting = hasPermission("system_setting.view");
  const canCreateSetting = hasPermission("system_setting.create");
  const canEditSetting = hasPermission("system_setting.edit");
  const canDeleteSetting = hasPermission("system_setting.delete");
  const canSaveAutomaticBackup = canCreateSetting || canEditSetting || canDeleteSetting;

  useEffect(() => {
    fetchData();
    fetchHolidays();
    fetchMachines();
  }, []);

  useEffect(() => {
    if (!canViewSetting) return;
    let active = true;
    axios.get("/company/auto-checkout").then(({ data }) => { if (active) { setAutoCheckoutSettings(data); setAutoCheckoutDays(String(data.days)); } }).catch(() => { if (active) toast.error("Could not load automatic checkout settings."); });
    return () => { active = false; };
  }, [canViewSetting]);

  useEffect(() => {
    if (!canViewSetting) return;
    let active = true;
    axios.get("/company/whatsapp-setting").then(({ data }) => { if (active) setWhatsappEnabled(data.enabled); }).catch(() => { if (active) toast.error("Could not load WhatsApp setting."); });
    return () => { active = false; };
  }, [canViewSetting]);

  useEffect(() => {
    if (!whatsappEnabled || !canManageWhatsApp || whatsappLoggingOut) return;
    let active = true;
    const refresh = () => axios.get("/company/whatsapp/status").then(({ data }) => { if (active) setWhatsappStatus(data); }).catch(() => { if (active) setWhatsappStatus({ status: "error", error: "Could not load connection status." }); });
    refresh();
    const timer = setInterval(refresh, 3000);
    return () => { active = false; clearInterval(timer); };
  }, [whatsappEnabled, canManageWhatsApp, whatsappLoggingOut]);

  const connectWhatsApp = async () => {
    setWhatsappDialogOpen(true);
    try { const { data } = await axios.post("/company/whatsapp/connect"); setWhatsappStatus(data); }
    catch (error) { setWhatsappStatus({ status: "error", error: error.response?.data?.error || "Could not start WhatsApp connection." }); }
  };

  const logoutWhatsApp = async () => {
    setWhatsappLoggingOut(true);
    try {
      await axios.post("/company/whatsapp/logout");
      setWhatsappStatus({ status: "disconnected" });
      setWhatsappLogoutOpen(false);
      toast.success("WhatsApp logged out successfully.");
    } catch (error) { toast.error(error.response?.data?.error || "Could not log out of WhatsApp."); }
    finally { setWhatsappLoggingOut(false); }
  };

  const resetWhatsApp = async () => {
    setWhatsappLoggingOut(true);
    try {
      await axios.post("/company/whatsapp/reset-session");
      setWhatsappResetOpen(false);
      setWhatsappStatus({ status: "connecting" });
      setWhatsappDialogOpen(true);
      try {
        const { data } = await axios.post("/company/whatsapp/connect");
        setWhatsappStatus(data);
      } catch (error) {
        setWhatsappStatus({ status: "error", error: error.response?.data?.error || "Session reset, but could not start a new connection." });
      }
    } catch (error) { toast.error(error.response?.data?.error || "Could not reset the WhatsApp session."); }
    finally { setWhatsappLoggingOut(false); }
  };

  useEffect(() => {
    if (whatsappStatus.status === "connected") setWhatsappDialogOpen(false);
  }, [whatsappStatus.status]);

  const fetchData = async () => {
    try {
      const token = localStorage.getItem("authToken");
      if (!token) return;
      const res = await axios.get("/company", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const taxResponse = await axios.get("/company/tax-settings", { headers: { Authorization: `Bearer ${token}` } });
      if (Array.isArray(taxResponse.data.data)) setTaxSlabs(taxResponse.data.data.map((row, index) => ({ ...row, id: String(index + 1).padStart(2, "0"), range: row.to == null ? `Above Rs. ${Number(row.from).toLocaleString()}` : `Rs. ${Number(row.from).toLocaleString()} to Rs. ${Number(row.to).toLocaleString()}`, calc: Number(row.rate) === 0 && Number(row.deduction) === 0 ? "Relief from Tax" : `${row.rate}% of monthly income less Rs. ${Number(row.deduction).toLocaleString()}` })));
      const data = res.data.data;
      setUseSalaryCycleForAbsent(data.absent_cycle_end_day == null || data.absent_cycle_end_day === "");
      if (data.is_tax !== undefined) data.is_tax = parseInt(data.is_tax, 10) || 0;
      if (data.is_saturday_workday !== undefined) data.is_saturday_workday = parseInt(data.is_saturday_workday, 10) || 0;
      if (data.is_sunday_workday !== undefined) data.is_sunday_workday = parseInt(data.is_sunday_workday, 10) || 0;
      setFormData((prev) => ({
        ...prev,
        ...data,
      }));
      setPreview({
        logo: data.logo || null,
        favicon: data.favicon || null,
      });
    } catch (err) {
      console.log("Error fetching data:", err.message);
    }
  };

  const fetchHolidays = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/public-holidays", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setHolidays(res.data.map((h) => ({ ...h, date: h.date.slice(0, 10) })));
    } catch (err) {
      console.error(err);
    }
  };

  const fetchMachines = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/fingerprint-machines", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setMachines(res.data);
    } catch (err) {
      console.log("Error fetching machines:", err.message);
    }
  };

  const handleChange = (e) => {
    const { name, value, type, files, checked } = e.target;

    if (type === "file") {
      const file = files[0];
      if (!file) return;

      setFormData((prev) => ({ ...prev, [name]: file }));
      setPreview((prev) => ({
        ...prev,
        [name]: URL.createObjectURL(file),
      }));
    } else if (type === "checkbox") {
      setFormData((prev) => ({
        ...prev,
        [name]: checked ? 1 : 0,
      }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const handleSubmit = async () => {
    try {
      const absentDay = formData.absent_cycle_end_day;
      if (!useSalaryCycleForAbsent && absentDay !== "" && absentDay != null && (!/^\d+$/.test(String(absentDay)) || Number(absentDay) < 1 || Number(absentDay) > 31)) {
        toast.error("Absent cycle end day must be a whole number from 1 to 31.");
        return;
      }
      if (autoCheckoutSettings?.enabled && (!/^\d+$/.test(autoCheckoutDays) || Number(autoCheckoutDays) < 1 || Number(autoCheckoutDays) > 365)) {
        toast.error("Automatic checkout delay must be a whole number from 1 to 365 days.");
        return;
      }
      const token = localStorage.getItem("authToken");
      const payload = new FormData();
      Object.keys(formData).forEach((key) => {
        if (key === "absent_cycle_end_day" && formData[key] == null) {
          payload.append(key, "");
          return;
        }
        if (formData[key] !== null) {
          if (key === "is_tax" || key === "is_saturday_workday" || key === "is_sunday_workday") {
            payload.append(key, formData[key] ? 1 : 0);
          } else {
            payload.append(key, formData[key]);
          }
        }
      });

      await axios.post("/company/save", payload, {
        headers: {
          "Content-Type": "multipart/form-data",
          Authorization: `Bearer ${token}`,
        },
      });
      setDateFormat(formData.date_format);
      if (autoCheckoutSettings?.enabled && canEditSetting) await axios.post("/company/auto-checkout/days", { days: Number(autoCheckoutDays) }, { headers: { Authorization: `Bearer ${token}` } });

      if (canSaveAutomaticBackup) {
        const backupDays = Number(formData.backup_every_days || 30);
        if (!Number.isInteger(backupDays) || backupDays < 1 || backupDays > 365) {
          toast.error("Backup Every (Days) must be a whole number from 1 to 365.");
          return;
        }
        await axios.post("/company/automatic-backup", {
          automatic_backup_enabled: Boolean(Number(formData.automatic_backup_enabled)),
          backup_every_days: backupDays,
        }, { headers: { Authorization: `Bearer ${token}` } });
      }

      toast.success("Settings updated successfully!");
    } catch (err) {
      toast.error("Update failed!");
    }
  };

  const handleMachineChange = (e) => {
    const { name, value } = e.target;
    setMachineFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleMachineSubmit = async () => {
    try {
      const token = localStorage.getItem("authToken");
      if (!machineFormData.ip_address || !machineFormData.username || !machineFormData.password) {
        toast.error("Please fill all machine fields");
        return;
      }

      if (editingMachineId) {
        await axios.put(`/fingerprint-machines/${editingMachineId}`, machineFormData, {
          headers: { Authorization: `Bearer ${token}` },
        });
        toast.success("Machine updated successfully!");
      } else {
        await axios.post("/fingerprint-machines", machineFormData, {
          headers: { Authorization: `Bearer ${token}` },
        });
        toast.success("Machine added successfully!");
      }

      setMachineFormData(emptyMachineForm);
      setEditingMachineId(null);
      fetchMachines();
    } catch (err) {
      toast.error(err.response?.data?.error || "Error saving machine");
    }
  };

  const handleMachineEdit = (m) => {
    setEditingMachineId(m.id);
    setMachineFormData({
      ip_address: m.ip_address,
      username: m.username,
      password: m.password,
      status: m.status,
    });
    // Bring the device form into view (works on any screen size)
    machineFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleMachineDelete = async (id) => {
    if (!window.confirm("Delete this device?")) return;
    try {
      const token = localStorage.getItem("authToken");
      await axios.delete(`/fingerprint-machines/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Device deleted");
      fetchMachines();
    } catch (err) {
      toast.error(err.response?.data?.error || "Error deleting device");
    }
  };

  const handleMachineCancel = () => {
    setEditingMachineId(null);
    setMachineFormData(emptyMachineForm);
  };

  const renderInput = (label, name, type = "text", placeholder = "") => (
    <div className="flex flex-col w-full gap-1">
      <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{label}</label>
      <Input
        type={type}
        name={name}
        value={formData[name] || ""}
        onChange={handleChange}
        placeholder={placeholder}
        className="focus:ring-2 focus:ring-blue-500 shadow-sm text-base sm:text-sm"
      />
    </div>
  );

  // Shared machine pieces for the table (md+) and the cards (mobile)
  const renderMachineStatus = (m) => (
    <span
      className={`inline-block px-2 py-1 rounded-full text-[10px] font-bold uppercase ${
        m.status === "active" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
      }`}
    >
      {m.status}
    </span>
  );

  const renderMachineActions = (m, chip = false) => (
    <div className={`flex gap-3 ${chip ? "" : "justify-center gap-4"}`}>
      {canEditSetting && (
        <button
          onClick={() => handleMachineEdit(m)}
          className={`text-blue-600 hover:text-blue-800 font-bold text-xs uppercase ${
            chip ? "px-4 py-2 rounded-lg border border-blue-200 bg-blue-50" : ""
          }`}
        >
          Edit
        </button>
      )}
      {canDeleteSetting && (
        <button
          onClick={() => handleMachineDelete(m.id)}
          className={`text-red-600 hover:text-red-800 font-bold text-xs uppercase ${
            chip ? "px-4 py-2 rounded-lg border border-red-200 bg-red-50" : ""
          }`}
        >
          Delete
        </button>
      )}
    </div>
  );

  const selectClasses =
    "w-full h-10 border border-gray-300 rounded-md px-3 text-base sm:text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white";
  const whatsappStatusDisplay = {
    connected: { label: "Connected", className: "bg-emerald-50 text-emerald-700 border-emerald-200", dot: "bg-emerald-500", description: "Your WhatsApp account is linked to this system." },
    connecting: { label: "Connecting", className: "bg-blue-50 text-blue-700 border-blue-200", dot: "bg-blue-500", description: "Preparing your WhatsApp connection." },
    qr: { label: "Awaiting scan", className: "bg-amber-50 text-amber-700 border-amber-200", dot: "bg-amber-500", description: "Scan the QR code with your phone to finish connecting." },
    disconnected: { label: "Not connected", className: "bg-slate-50 text-slate-600 border-slate-200", dot: "bg-slate-400", description: "Link your WhatsApp account to this system." },
    error: { label: "Connection issue", className: "bg-rose-50 text-rose-700 border-rose-200", dot: "bg-rose-500", description: "The connection could not be started." },
  }[whatsappStatus.status] || { label: "Not connected", className: "bg-slate-50 text-slate-600 border-slate-200", dot: "bg-slate-400", description: "Link your WhatsApp account to this system." };
  const licenseStatus = { label: "", tone: "neutral" };
  const licenseStatusClasses = { neutral: "" };

  usePageHeader(
    {
      actions: canEditSetting ? (
        <button
          type="button"
          onClick={handleSubmit}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm transition-all active:scale-[0.98]"
        >
          <Save className="w-3.5 h-3.5 shrink-0" />
          <span className="whitespace-nowrap">Save Changes</span>
        </button>
      ) : null,
    },
    [canEditSetting, formData]
  );

  return (
    <div className="w-full space-y-5">
      <ToastContainer />
      <div className="max-w-[1600px] mx-auto space-y-5">
        <div className="space-y-5">

          {/* Section 1: Company Profile */}
          <div>
            <FieldGroup title="Company Profile" icon={Building2} accent="border-l-blue-600" iconClass="bg-blue-50 text-blue-600">
              {renderInput("Company Name", "name")}
              {renderInput("Page Title", "page_title")}
              {renderInput("Telephone", "telephone", "tel")}
              {renderInput("Email Address", "email", "email")}
              {renderInput("Address", "address")}
              {renderInput("City", "city")}
              {renderInput("State", "state")}
              {renderInput("Post Code", "post_code")}
              {renderInput("Country", "country")}

              {/* Branding Row - Company Profile */}
              <div className="flex flex-col gap-1 w-full min-w-0">
                <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">Company Logo</label>
                <div className="flex items-center gap-3 p-2 border border-gray-300 rounded-md bg-gray-50 min-h-10 overflow-hidden">
                  <input type="file" name="logo" onChange={handleChange} className="text-[10px] w-full min-w-0 cursor-pointer" />
                  {preview.logo && (
                    <img src={preview.logo} className="h-8 w-8 shrink-0 object-contain border bg-white rounded shadow-sm" alt="Logo" />
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-1 w-full min-w-0">
                <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">Favicon</label>
                <div className="flex items-center gap-3 p-2 border border-gray-300 rounded-md bg-gray-50 min-h-10 overflow-hidden">
                  <input type="file" name="favicon" onChange={handleChange} className="text-[10px] w-full min-w-0 cursor-pointer" />
                  {preview.favicon && (
                    <img src={preview.favicon} className="h-6 w-6 shrink-0 object-contain border bg-white rounded shadow-sm" alt="Favicon" />
                  )}
                </div>
              </div>
            </FieldGroup>
          </div>

          {/* Automatic Backup settings. Salary periods are now configured under Payroll System Setup → Salary Cycles. */}
          {canViewSetting && (
            <div className="p-4 sm:p-5 bg-white rounded-xl border border-slate-200/80 border-l-[3px] border-l-violet-600 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-slate-100">
                <div className="h-8 w-8 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
                  <History size={18} />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">Automatic Backup</h3>
                  <p className="text-xs text-slate-500">Schedule automated server-side SQL database backups.</p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:items-start">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Enable Automatic Backup</label>
                  <label className="flex h-10 items-center gap-3 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-white px-3 cursor-pointer transition-colors">
                    <input
                      type="checkbox"
                      name="automatic_backup_enabled"
                      checked={Number(formData.automatic_backup_enabled) === 1}
                      onChange={handleChange}
                      disabled={!canSaveAutomaticBackup}
                      className="h-4 w-4 accent-blue-600"
                    />
                    <span className="text-xs sm:text-sm font-medium text-slate-800">Create database backups automatically</span>
                  </label>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Backup Every (Days)</label>
                  <Input
                    type="number"
                    name="backup_every_days"
                    min="1"
                    max="365"
                    value={formData.backup_every_days || 30}
                    onChange={handleChange}
                    disabled={!canSaveAutomaticBackup}
                    className="h-10 bg-white"
                  />
                  <p className="text-[11px] text-slate-500">The server checks hourly and creates a backup after this many days.</p>
                </div>
                <div className="rounded-lg border border-blue-200/70 bg-blue-50/60 px-3.5 py-2.5 text-xs leading-5 text-slate-700">
                  Automatic backup files are saved on the server in the <strong className="text-slate-900">Backup Payroll</strong> folder. Only the most recent three months of backups are retained.
                </div>
              </div>
            </div>
          )}

          {(autoCheckoutSettings?.enabled || whatsappEnabled) && <div className={`grid grid-cols-1 gap-5 ${autoCheckoutSettings?.enabled && whatsappEnabled ? "xl:grid-cols-2" : ""}`}>
          {autoCheckoutSettings?.enabled && <div className="p-4 sm:p-5 bg-white rounded-xl border border-slate-200/80 border-l-[3px] border-l-blue-500 shadow-sm">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">Automatic Missing Checkout</h3>
            <p className="mt-1 text-xs text-slate-500">After the scheduled shift ends, wait this many full days before using its end time as the missing checkout.</p>
            <label className="mt-4 block max-w-xs text-xs font-semibold uppercase text-slate-500">Delay (days)<Input type="number" min="1" max="365" step="1" value={autoCheckoutDays} onChange={e => setAutoCheckoutDays(e.target.value)} disabled={!canEditSetting} className="mt-1" /></label>
          </div>}
          {whatsappEnabled && <section className="p-4 sm:p-5 bg-white rounded-xl border border-slate-200/80 border-l-[3px] border-l-emerald-500 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><MessageCircle size={20} /></span><div><h3 className="text-sm sm:text-base font-bold text-slate-900">WhatsApp Connect</h3><p className="mt-0.5 text-xs text-slate-500">Manage your linked WhatsApp account.</p></div></div>
              {canManageWhatsApp && <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${whatsappStatusDisplay.className}`}><span className={`h-1.5 w-1.5 rounded-full ${whatsappStatusDisplay.dot}`} />{whatsappStatusDisplay.label}</span>}
            </div>
            {canManageWhatsApp ? <div className="pt-4">
              <p className="text-xs leading-5 text-slate-500">{whatsappStatusDisplay.description}</p>
              {whatsappStatus.error && <p role="alert" className="mt-1 text-xs text-rose-600">{whatsappStatus.error}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {whatsappStatus.status === "connected" && <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-100 bg-emerald-50/60 px-3 py-2"><Smartphone size={16} className="text-emerald-600" /><span className="text-sm font-semibold text-slate-800">{whatsappStatus.phoneNumber || "Connected number unavailable"}</span></div>}
                <button type="button" onClick={() => setWhatsappScheduleOpen(true)} className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"><CalendarDays size={15} />Schedule message</button>
                {whatsappStatus.status === "connected" ? <button type="button" onClick={() => setWhatsappLogoutOpen(true)} className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-200 bg-white px-4 py-2.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 sm:ml-auto"><LogOut size={15} />Log out</button> : <div className="flex flex-wrap items-center gap-2 sm:ml-auto"><button type="button" onClick={() => setWhatsappResetOpen(true)} disabled={whatsappLoggingOut} className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-200 bg-white px-4 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"><LogOut size={15} />Reset session</button><button type="button" onClick={connectWhatsApp} disabled={whatsappLoggingOut} className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"><QrCode size={15} />{["connecting", "qr"].includes(whatsappStatus.status) ? "View QR code" : "Connect WhatsApp"}<ArrowRight size={14} /></button></div>}
              </div>
            </div> : <p className="pt-4 text-xs text-slate-500">A superadmin can connect WhatsApp here.</p>}
          </section>}
          </div>}

          <Dialog open={whatsappDialogOpen} onOpenChange={setWhatsappDialogOpen}>
            <DialogContent className="max-w-sm rounded-xl bg-white">
              <DialogHeader><DialogTitle className="flex items-center gap-2 text-slate-900"><span className="rounded-lg bg-emerald-50 p-2 text-emerald-600"><MessageCircle size={18} /></span>Connect WhatsApp</DialogTitle><DialogDescription>Link your account securely using your phone.</DialogDescription></DialogHeader>
              <div className="flex min-h-48 flex-col items-center justify-center gap-3 py-3">
                {whatsappStatus.qrCode ? <img src={whatsappStatus.qrCode} alt="WhatsApp linking QR code" className="h-56 w-56 max-w-full rounded-xl border border-slate-200 p-2" /> : <p className="text-center text-sm text-slate-500">{whatsappStatus.status === "error" ? whatsappStatus.error : "Preparing your QR code..."}</p>}
                <p className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-xs leading-5 text-slate-600"><Smartphone size={16} className="mt-0.5 shrink-0 text-emerald-600" />On your phone, open WhatsApp → Linked Devices → Link a Device.</p>
                {whatsappStatus.status === "error" && <button type="button" onClick={connectWhatsApp} className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700">Try again</button>}
              </div>
            </DialogContent>
          </Dialog>

          <Dialog open={whatsappLogoutOpen} onOpenChange={setWhatsappLogoutOpen}>
            <DialogContent className="max-w-sm rounded-xl bg-white">
              <DialogHeader><DialogTitle>Log out of WhatsApp?</DialogTitle><DialogDescription>This unlinks the account from this system. You will need to scan a QR code to connect again.</DialogDescription></DialogHeader>
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setWhatsappLogoutOpen(false)} disabled={whatsappLoggingOut} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50">Cancel</button><button type="button" onClick={logoutWhatsApp} disabled={whatsappLoggingOut} className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"><LogOut size={14} />{whatsappLoggingOut ? "Logging out..." : "Log out"}</button></div>
            </DialogContent>
          </Dialog>

          <Dialog open={whatsappResetOpen} onOpenChange={setWhatsappResetOpen}>
            <DialogContent className="max-w-sm rounded-xl bg-white">
              <DialogHeader><DialogTitle>Reset WhatsApp session?</DialogTitle><DialogDescription>This removes the saved session from this system and starts a new QR connection. If the old device is still listed on your phone, you can remove it from WhatsApp Linked Devices.</DialogDescription></DialogHeader>
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setWhatsappResetOpen(false)} disabled={whatsappLoggingOut} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50">Cancel</button><button type="button" onClick={resetWhatsApp} disabled={whatsappLoggingOut} className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"><LogOut size={14} />{whatsappLoggingOut ? "Resetting..." : "Reset and show QR"}</button></div>
            </DialogContent>
          </Dialog>

          <WhatsAppScheduleDialog open={whatsappScheduleOpen} onOpenChange={setWhatsappScheduleOpen} />

          {/* Section 2: Payroll & Leave Rules */}
          <section className="space-y-4">
            <div className="flex items-center gap-2.5 px-1">
              <div className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Banknote size={18} />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">Payroll &amp; Leave Rules</h2>
                <p className="text-xs text-slate-500">Configure payroll calculations, leave deductions, and attendance rules.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5">
              <FieldGroup title="Date Display" icon={CalendarDays} accent="border-l-emerald-500" iconClass="bg-emerald-50 text-emerald-600" gridClass="grid-cols-1">
              <div className="flex flex-col gap-1 w-full">
                <label className="text-xs font-bold text-gray-500 uppercase">Date Format</label>
                <select name="date_format" value={formData.date_format || "YYYY-MM-DD"} onChange={handleChange} className={selectClasses}>
                  {Object.entries(DATE_FORMATS).map(([value, label]) => (
                    <option key={value} value={value}>{label} (e.g. {value.replace("YYYY", "2026").replace("MM", "11").replace("DD", "09")})</option>
                  ))}
                </select>
                <p className="text-xs text-gray-500">Controls displayed dates throughout the system. Date entry and stored values remain unchanged.</p>
              </div>
              </FieldGroup>

              <FieldGroup title="Leave & Probation Rules" icon={CalendarDays} accent="border-l-blue-500" iconClass="bg-blue-50 text-blue-600" gridClass="grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-gray-500 uppercase" htmlFor="absent-cycle-end">Absent deduction cycle end day</label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={useSalaryCycleForAbsent} onChange={(event) => { setUseSalaryCycleForAbsent(event.target.checked); if (event.target.checked) setFormData((prev) => ({ ...prev, absent_cycle_end_day: "" })); }} className="accent-blue-600" />
                    Use normal salary cycle
                  </label>
                  <Input id="absent-cycle-end" type="number" min="1" max="31" step="1" name="absent_cycle_end_day" value={formData.absent_cycle_end_day ?? ""} onChange={handleChange} disabled={useSalaryCycleForAbsent} placeholder="Day (1–31)" className="max-w-56" />
                </div>
                <p className="text-xs text-gray-500">Leave the day empty to use the normal salary cycle.</p>
                <p className="text-xs text-gray-500">For example, 20 includes the previous month's 21st through this month's 20th. Short months use their last day.</p>
              </div>
              {renderInput("Probation Period (Months)", "probation_months", "number")}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">No Pay Leave Deduct Mode</label>
                <div className="flex flex-wrap gap-x-4 gap-y-2 mt-1">
                  <label className="flex items-center gap-2 cursor-pointer group">
                    <input
                      type="radio"
                      name="nopay_calculation_type"
                      value="basic_ratio"
                      checked={formData.nopay_calculation_type === "basic_ratio" || !formData.nopay_calculation_type}
                      onChange={handleChange}
                      className="w-4 h-4 accent-blue-600 cursor-pointer"
                    />
                    <span className="text-sm font-medium text-gray-700 group-hover:text-blue-600 transition-colors">Basic Salary Ratio</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer group">
                    <input
                      type="radio"
                      name="nopay_calculation_type"
                      value="absent_rate"
                      checked={formData.nopay_calculation_type === "absent_rate"}
                      onChange={handleChange}
                      className="w-4 h-4 accent-blue-600 cursor-pointer"
                    />
                    <span className="text-sm font-medium text-gray-700 group-hover:text-blue-600 transition-colors">Fixed Absent Rate</span>
                  </label>
                </div>
              </div>
               <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">Loan Deduction Mode</label>
                <div className="flex flex-col gap-2 mt-1">
                  <label className="flex items-start gap-2 cursor-pointer group">
                    <input
                      type="radio"
                      name="loan_deduction_mode"
                      value="manual"
                      checked={formData.loan_deduction_mode !== "auto"}
                      onChange={handleChange}
                      className="w-4 h-4 mt-0.5 accent-blue-600 cursor-pointer"
                    />
                    <span className="text-sm font-medium text-gray-700 group-hover:text-blue-600 transition-colors">
                      Manual <span className="block text-xs font-normal text-gray-500">Add the loan salary deduction manually, as done currently.</span>
                    </span>
                  </label>
                  <label className="flex items-start gap-2 cursor-pointer group">
                    <input
                      type="radio"
                      name="loan_deduction_mode"
                      value="auto"
                      checked={formData.loan_deduction_mode === "auto"}
                      onChange={handleChange}
                      className="w-4 h-4 mt-0.5 accent-blue-600 cursor-pointer"
                    />
                    <span className="text-sm font-medium text-gray-700 group-hover:text-blue-600 transition-colors">
                      Automatic <span className="block text-xs font-normal text-gray-500">Deduct each active loan's current monthly installment when salaries are generated.</span>
                    </span>
                  </label>
                </div>
              </div>
              </FieldGroup>

              <FieldGroup title="Attendance & Deduction Rules" icon={Banknote} accent="border-l-amber-500" iconClass="bg-amber-50 text-amber-600" gridClass="grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">Late Deduction Mode</label>
                <select
                  name="late_calculation_type"
                  value={formData.late_calculation_type}
                  onChange={handleChange}
                  className={selectClasses}
                >
                  <option value="tier">Minute Range-Based (Tiers)</option>
                  <option value="rate">Salary Rate-Based (Basic/240)</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">Early Out Deduction Mode</label>
                <select
                  name="early_out_calculation_type"
                  value={formData.early_out_calculation_type}
                  onChange={handleChange}
                  className={selectClasses}
                >
                  <option value="tier">Minute Range-Based (Tiers)</option>
                  <option value="rate">Salary Rate-Based (Basic/240)</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">Early In Deduction Mode</label>
                <select
                  name="early_in_calculation_type"
                  value={formData.early_in_calculation_type}
                  onChange={handleChange}
                  className={selectClasses}
                >
                  <option value="tier">Minute Range-Based (Tiers)</option>
                  <option value="rate">Salary Rate-Based (Basic/240)</option>
                </select>
              </div>
              </FieldGroup>

              <FieldGroup title="Shift & Overtime Rules" icon={Banknote} accent="border-l-violet-500" iconClass="bg-violet-50 text-violet-600" gridClass="grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">Shift Grace Period (Minutes)</label>
                <Input
                  type="number"
                  name="grace_period"
                  min="0"
                  max="1440"
                  step="1"
                  value={formData.grace_period ?? 15}
                  onChange={handleChange}
                  className="w-full"
                />
                <p className="text-xs text-gray-500">
                  How many minutes after an employee&apos;s scheduled shift start can be ignored before late time is counted. Set 0 for no grace period.
                </p>
                <label className="mt-1 flex items-start gap-2 cursor-pointer group">
                  <input
                    type="checkbox"
                    name="shift_grace_counts_from_scheduled_time"
                    checked={Boolean(Number(formData.shift_grace_counts_from_scheduled_time))}
                    onChange={handleChange}
                    className="mt-0.5 h-4 w-4 accent-blue-600 cursor-pointer"
                  />
                  <span className="text-xs font-medium text-gray-700 group-hover:text-blue-600 transition-colors">
                    Once grace is exceeded, count late time from the scheduled shift start
                  </span>
                </label>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">Overtime Grace Period (Minutes)</label>
                <Input
                  type="number"
                  name="overtime_grace_period"
                  min="0"
                  max="1440"
                  step="1"
                  value={formData.overtime_grace_period ?? 0}
                  onChange={handleChange}
                  className="w-full"
                />
                <p className="text-xs text-gray-500">
                  How many minutes after the scheduled shift end are ignored before overtime is counted. Set 0 to count overtime immediately.
                </p>
                <label className="mt-1 flex items-start gap-2 cursor-pointer group">
                  <input
                    type="checkbox"
                    name="overtime_grace_counts_from_scheduled_time"
                    checked={Boolean(Number(formData.overtime_grace_counts_from_scheduled_time))}
                    onChange={handleChange}
                    className="mt-0.5 h-4 w-4 accent-blue-600 cursor-pointer"
                  />
                  <span className="text-xs font-medium text-gray-700 group-hover:text-blue-600 transition-colors">
                    Once grace is exceeded, count overtime from the scheduled shift end
                  </span>
                </label>
              </div>
              </FieldGroup>

              {isFixedAbsentRate && (
                <FieldGroup title="Absent Rules" icon={Banknote} accent="border-l-rose-500" iconClass="bg-rose-50 text-rose-600" gridClass="grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                  {renderInput("Weekday Absent Cut", "weekday_absent_amount", "number")}
                  {renderInput("Saturday Absent Cut", "saturday_absent_amount", "number")}
                </FieldGroup>
              )}

              <div className="xl:col-span-2 p-4 sm:p-5 bg-white rounded-xl border border-slate-200/80 border-l-[3px] border-l-cyan-500 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col gap-4">
                {/* Header & Toggle Row */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-lg bg-cyan-50 text-cyan-600 flex items-center justify-center shrink-0">
                      <Banknote size={18} />
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">Tax Settings</h3>
                  </div>
                  <div className="flex items-center gap-3 bg-white px-3 py-1.5 rounded-full border shadow-sm">
                    <label htmlFor="is_tax" className="text-[10px] font-bold text-gray-600">APPLY TAX?</label>
                    <input
                      id="is_tax"
                      type="checkbox"
                      name="is_tax"
                      checked={formData.is_tax === 1}
                      onChange={handleChange}
                      className="w-4 h-4 accent-blue-600 cursor-pointer"
                    />
                  </div>
                </div>

                {/* Tax schedule: cards on mobile, table from md up */}
                {formData.is_tax === 1 && (
                  <div className="overflow-hidden rounded-xl border-2 border-gray-300 shadow-md bg-white">
                    {/* Header Section */}
                    <div className="bg-gray-800 px-4 sm:px-6 py-3 sm:py-4 border-b-2 border-gray-300">
                      <h3 className="text-white font-bold text-xs sm:text-sm uppercase tracking-widest flex items-center gap-2">
                        <span className="w-2 h-4 bg-blue-500 rounded-sm italic shrink-0"></span>
                        Monthly Income Tax Schedule (APIT)
                      </h3>
                    </div>

                    {/* Mobile: cards */}
                    <ul className="md:hidden divide-y divide-gray-200">
                      {taxSlabs.map((row) => (
                        <li key={row.id} className="p-4 space-y-2">
                          <div className="flex items-start gap-3">
                            <span className="text-gray-400 font-mono text-[11px] pt-0.5">{row.id}.</span>
                            <span className="font-semibold text-[13px] text-gray-800">{row.range}</span>
                          </div>
                          <div className={`pl-7 text-[13px] ${row.isRelief ? "text-green-600" : "text-gray-600"}`}>
                            {row.isRelief ? (
                              <span className="font-bold uppercase tracking-tighter italic">— {row.calc} —</span>
                            ) : (
                              <span className="inline-block font-mono bg-gray-50 px-2 py-1 rounded border border-gray-100">
                                {row.calc}
                              </span>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>

                    {/* Desktop / tablet: table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left table-fixed border-collapse">
                        <thead>
                          <tr className="bg-gray-100 text-gray-700 uppercase text-[10px] font-black tracking-wider">
                            <th className="px-4 lg:px-6 py-4 border-b-2 border-r-2 border-gray-300 w-1/2">
                              Monthly Taxable Income Range (LKR)
                            </th>
                            <th className="px-4 lg:px-6 py-4 border-b-2 border-gray-300 w-1/2 text-right">
                              Tax Calculation Detail
                            </th>
                          </tr>
                        </thead>
                        <tbody className="text-[13px] font-medium text-gray-800">
                          {taxSlabs.map((row) => (
                            <tr key={row.id} className="hover:bg-blue-50/40 transition-colors">
                              <td className="px-4 lg:px-6 py-4 border-b border-r-2 border-gray-200">
                                <div className="flex items-center gap-4">
                                  <span className="text-gray-400 font-mono text-[11px]">{row.id}.</span>
                                  <span className="font-semibold tracking-tight">{row.range}</span>
                                </div>
                              </td>
                              <td className={`px-4 lg:px-6 py-4 border-b border-gray-200 text-right ${row.isRelief ? "text-green-600" : "text-gray-600"}`}>
                                {row.isRelief ? (
                                  <span className="font-bold uppercase tracking-tighter italic">— {row.calc} —</span>
                                ) : (
                                  <span className="font-mono bg-gray-50 px-2 py-1 rounded border border-gray-100">
                                    {row.calc}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Footer Note */}
                    <div className="bg-gray-50 px-4 sm:px-6 py-3 border-t-2 border-gray-300">
                      <p className="text-[10px] text-gray-500 font-bold uppercase italic flex flex-col sm:flex-row sm:justify-between gap-1">
                        <span>* Standard Individual Income Tax Rates</span>
                        <span className="text-blue-600">Calculated Monthly</span>
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Section 5: Superadmin-Only Employee License Limit */}
          {isSuperAdmin && (
            <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl p-4 sm:p-6 mt-3 shadow-xl">
              <div className="flex flex-wrap items-start sm:items-center gap-3 mb-5">
                <div className="p-2 bg-yellow-400/10 rounded-lg border border-yellow-400/20 shrink-0">
                  <Lock className="text-yellow-400" size={20} />
                </div>
                <div className="min-w-0 flex-1 basis-48">
                  <h3 className="text-white font-bold text-base sm:text-lg">Employee License Limit</h3>
                  <p className="text-slate-400 text-xs mt-0.5">Only visible to Superadmin. Controls the maximum number of employees allowed in the system.</p>
                </div>
                <span className="sm:ml-auto text-[10px] font-bold px-3 py-1 rounded-full bg-yellow-400/10 text-yellow-400 border border-yellow-400/20 uppercase tracking-wider whitespace-nowrap">Superadmin Only</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                {/* Limit Input */}
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Maximum Employee Count</label>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      min="0"
                      name="max_employees"
                      value={formData.max_employees || ""}
                      onChange={handleChange}
                      placeholder="e.g. 50  (leave blank = unlimited)"
                      className="flex-1 min-w-0 h-11 bg-slate-700 border border-slate-600 rounded-lg px-4 text-white text-base sm:text-sm placeholder-slate-500 focus:ring-2 focus:ring-yellow-400/50 focus:border-yellow-400/50 outline-none transition-all"
                    />
                  </div>
                  <p className="text-slate-500 text-[11px]">Set to 0 or leave blank for unlimited employees.</p>
                </div>

                {/* Live Count Display */}
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Current Usage</label>
                  {employeeCountInfo ? (
                    <div className="min-h-11 bg-slate-700/50 border border-slate-600 rounded-lg px-4 py-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Users className="text-slate-400 shrink-0" size={16} />
                      <span className="text-white font-bold text-lg">{employeeCountInfo.current}</span>
                      {employeeCountInfo.limitSet ? (
                        <>
                          <span className="text-slate-500">/</span>
                          <span className={`font-semibold ${employeeCountInfo.limitReached ? "text-red-400" : "text-emerald-400"}`}>
                            {employeeCountInfo.limit}
                          </span>
                          <span className={`sm:ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${
                            employeeCountInfo.limitReached
                              ? "bg-red-500/20 text-red-400 border border-red-500/30"
                              : "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                          }`}>
                            {employeeCountInfo.limitReached ? "⚠ Limit Reached" : "✓ Within Limit"}
                          </span>
                        </>
                      ) : (
                        <span className="text-slate-400 text-xs ml-1">/ Unlimited</span>
                      )}
                    </div>
                  ) : (
                    <div className="h-11 bg-slate-700/50 border border-slate-600 rounded-lg px-4 flex items-center">
                      <span className="text-slate-500 text-sm italic">Loading...</span>
                    </div>
                  )}
                  <p className="text-slate-500 text-[11px]">Total employees in the system (all statuses).</p>
                </div>
              </div>

              {employeeCountInfo?.limitReached && (
                <div className="mt-4 p-3 sm:p-4 bg-red-500/10 border border-red-500/30 rounded-xl flex items-start gap-3">
                  <span className="text-red-400 text-lg">⚠️</span>
                  <div>
                    <p className="text-red-400 font-semibold text-sm">Employee limit has been reached!</p>
                    <p className="text-red-400/70 text-xs mt-0.5">New employees cannot be added until the limit is increased or this setting is cleared.</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Section: License Period (Start / End Date) - Superadmin Only */}
          {isSuperAdmin && (
            <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl p-4 sm:p-6 mt-3 shadow-xl">
              <div className="flex flex-wrap items-start sm:items-center gap-3 mb-5">
                <div className="p-2 bg-yellow-400/10 rounded-lg border border-yellow-400/20 shrink-0">
                  <CalendarDays className="text-yellow-400" size={20} />
                </div>
                <div className="min-w-0 flex-1 basis-48">
                  <h3 className="text-white font-bold text-base sm:text-lg">License Period</h3>
                  <p className="text-slate-400 text-xs mt-0.5">Start and end date of the license. Saved together with "Save Changes" below.</p>
                </div>

                {/* Status badge - shows Active / Expiring Soon / Expired based on the end date */}
                <span className={`sm:ml-auto text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-wider flex items-center gap-1 ${licenseStatusClasses[licenseStatus.tone]}`}>
                  {licenseStatus.tone === "expired" && <AlertTriangle size={12} />}
                  {licenseStatus.label}
                </span>
              </div>

              {licenseStatus.tone === "expired" && (
                <div className="mb-5 p-3 sm:p-4 bg-red-500/10 border border-red-500/30 rounded-xl flex items-start gap-3">
                  <AlertTriangle className="text-red-400 mt-0.5 shrink-0" size={18} />
                  <div>
                    <p className="text-red-400 font-semibold text-sm">The license has expired.</p>
                    <p className="text-red-400/70 text-xs mt-0.5">Set a new end date below and click Save Changes to renew it.</p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                {/* License Start Date */}
                <div className="flex flex-col gap-2 min-w-0">
                  <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">License Start Date</label>
                  <input
                    type="date"
                    name="license_start_date"
                    value={formData.license_start_date || ""}
                    onChange={handleChange}
                    className="w-full h-11 bg-slate-700 border border-slate-600 rounded-lg px-4 text-white text-base sm:text-sm placeholder-slate-500 focus:ring-2 focus:ring-yellow-400/50 focus:border-yellow-400/50 outline-none transition-all [color-scheme:dark]"
                  />
                  <p className="text-slate-500 text-[11px]">
                    {formData.license_start_date
                      ? `License started on ${formData.license_start_date}.`
                      : "Date the license was purchased/activated."}
                  </p>
                </div>

                {/* License End Date */}
                <div className="flex flex-col gap-2 min-w-0">
                  <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">License End Date</label>
                  <input
                    type="date"
                    name="license_end_date"
                    value={formData.license_end_date || ""}
                    onChange={handleChange}
                    className="w-full h-11 bg-slate-700 border border-slate-600 rounded-lg px-4 text-white text-base sm:text-sm placeholder-slate-500 focus:ring-2 focus:ring-yellow-400/50 focus:border-yellow-400/50 outline-none transition-all [color-scheme:dark]"
                  />
                  <p className="text-slate-500 text-[11px]">
                    {formData.license_end_date
                      ? `License expires on ${formData.license_end_date}.`
                      : "Date the license/subscription ends."}
                  </p>
                </div>
              </div>

              {/* Action row: history toggle only — saving now happens via the main Save Changes button */}
              <div className="flex justify-end items-center gap-3 mt-6">
                <CustomButton
                  label={showLicenseHistory ? "Hide History" : "View History"}
                  onClick={() => {}}
                  color="gray"
                  className="w-full sm:w-auto px-6 font-bold flex items-center justify-center gap-2"
                />
              </div>

              {/* License History Panel */}
              {showLicenseHistory && (
                <div className="mt-6 overflow-hidden rounded-xl border border-slate-700 bg-slate-800/50">
                  <div className="px-4 sm:px-5 py-3 border-b border-slate-700 flex items-center gap-2">
                    <History className="text-yellow-400" size={16} />
                    <span className="text-white font-bold text-xs uppercase tracking-wider">License Renewal History</span>
                  </div>

                  {loadingLicenseHistory ? (
                    <div className="p-6 text-center text-slate-400 text-sm italic">Loading history...</div>
                  ) : licenseHistory.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[520px] text-left">
                        <thead>
                          <tr className="text-slate-400 text-[10px] uppercase font-bold border-b border-slate-700">
                            <th className="px-4 sm:px-5 py-3 whitespace-nowrap">Start Date</th>
                            <th className="px-4 sm:px-5 py-3 whitespace-nowrap">End Date</th>
                            <th className="px-4 sm:px-5 py-3 whitespace-nowrap">Changed By</th>
                            <th className="px-4 sm:px-5 py-3 whitespace-nowrap">Changed At</th>
                          </tr>
                        </thead>
                        <tbody>
                          {licenseHistory.map((entry) => (
                            <tr key={entry.id} className="border-b border-slate-700/50 text-sm text-slate-200">
                              <td className="px-4 sm:px-5 py-3 whitespace-nowrap">{entry.license_start_date ? String(entry.license_start_date).slice(0, 10) : "—"}</td>
                              <td className="px-4 sm:px-5 py-3 whitespace-nowrap">{entry.license_end_date ? String(entry.license_end_date).slice(0, 10) : "—"}</td>
                              <td className="px-4 sm:px-5 py-3">{entry.changed_by_name || "—"}</td>
                              <td className="px-4 sm:px-5 py-3 text-slate-400 whitespace-nowrap">{entry.changed_at ? new Date(entry.changed_at).toLocaleString() : "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-6 text-center text-slate-400 text-sm italic">No license changes recorded yet.</div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Action Buttons */}
          {canEditSetting && (
            <div className="flex justify-end gap-3 bg-white px-5 py-3.5 rounded-xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <CustomButton label="Save Changes" onClick={handleSubmit} color="blue" className="w-full sm:w-auto px-6" />
            </div>
          )}

          {/* Fingerprint Machine Configuration */}
          <div
            ref={machineFormRef}
            className="w-full bg-white rounded-xl p-4 sm:p-5 border border-slate-200/80 border-l-[3px] border-l-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.04)] scroll-mt-4"
          >
            <div className="flex items-start sm:items-center gap-3 mb-5 pb-3 border-b border-slate-100">
              <div className="h-9 w-9 bg-slate-100 rounded-lg flex items-center justify-center shrink-0">
                <Fingerprint className="text-slate-700" size={18} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">Biometric Device Management</h3>
                <p className="text-slate-500 text-xs">Configure your fingerprint machines for automatic attendance sync.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 mt-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex flex-col w-full gap-1">
                <label className="text-sm font-medium text-gray-700">IP Address</label>
                <Input
                  type="text"
                  name="ip_address"
                  value={machineFormData.ip_address}
                  onChange={handleMachineChange}
                  placeholder="e.g. 192.168.1.100"
                  className="text-base sm:text-sm"
                />
              </div>
              <div className="flex flex-col w-full gap-1">
                <label className="text-sm font-medium text-gray-700">Username</label>
                <Input
                  type="text"
                  name="username"
                  value={machineFormData.username}
                  onChange={handleMachineChange}
                  placeholder="admin"
                  className="text-base sm:text-sm"
                />
              </div>
              <div className="flex flex-col w-full gap-1">
                <label className="text-sm font-medium text-gray-700">Password</label>
                <Input
                  type="password"
                  name="password"
                  value={machineFormData.password}
                  onChange={handleMachineChange}
                  placeholder="********"
                  className="text-base sm:text-sm"
                />
              </div>
              <div className="flex flex-col w-full gap-1">
                <label className="text-sm font-medium text-gray-700">Status</label>
                <select
                  name="status"
                  value={machineFormData.status}
                  onChange={handleMachineChange}
                  className={selectClasses}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 mt-6">
              {(editingMachineId ? canEditSetting : canCreateSetting) && (
                <CustomButton
                  label={editingMachineId ? "Update Device" : "Add Device"}
                  onClick={handleMachineSubmit}
                  color={editingMachineId ? "green" : "blue"}
                  className="w-full sm:w-auto"
                />
              )}
              {editingMachineId && (
                <CustomButton
                  label="Cancel"
                  color="gray"
                  onClick={handleMachineCancel}
                  className="w-full sm:w-auto"
                />
              )}
            </div>

            {/* Mobile: device cards (below md) */}
            <div className="mt-8 md:hidden">
              {machines.length > 0 ? (
                <ul className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {machines.map((m) => (
                    <li key={m.id} className="p-4 space-y-3 bg-white">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono text-sm text-slate-700 break-all">{m.ip_address}</p>
                          <p className="text-sm text-slate-500 break-words mt-0.5">{m.username}</p>
                        </div>
                        <div className="shrink-0">{renderMachineStatus(m)}</div>
                      </div>
                      {(canEditSetting || canDeleteSetting) && renderMachineActions(m, true)}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="p-8 text-center text-slate-400 italic border border-slate-200 rounded-xl">
                  <div className="flex flex-col items-center gap-2">
                    <Wifi className="text-slate-200" size={40} />
                    <p>No biometric devices configured.</p>
                  </div>
                </div>
              )}
            </div>

            {/* Desktop / tablet: table (md and up) */}
            <div className="mt-8 hidden md:block overflow-x-auto">
              <table className="w-full border-collapse rounded-xl overflow-hidden shadow-sm border border-slate-200">
                <thead>
                  <tr className="bg-slate-50 text-slate-700 text-xs font-bold uppercase">
                    <th className="p-4 text-left border-b">IP Address</th>
                    <th className="p-4 text-left border-b">Username</th>
                    <th className="p-4 text-left border-b">Status</th>
                    <th className="p-4 text-center border-b">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {machines.length > 0 ? (
                    machines.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50 transition-colors bg-white">
                        <td className="p-4 border-b font-mono text-sm text-slate-600">{m.ip_address}</td>
                        <td className="p-4 border-b text-sm text-slate-600">{m.username}</td>
                        <td className="p-4 border-b">{renderMachineStatus(m)}</td>
                        <td className="p-4 text-center border-b">{renderMachineActions(m)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="4" className="p-10 text-center text-slate-400 italic bg-white">
                        <div className="flex flex-col items-center gap-2">
                          <Wifi className="text-slate-200" size={48} />
                          <p>No biometric devices configured.</p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Holiday Calendar Section */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 min-w-0">
              <div className="bg-white rounded-xl border border-slate-200/80 border-l-[3px] border-l-amber-500 shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                      <CalendarDays size={18} />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">Holiday Calendar</h3>
                      <p className="text-xs text-slate-500">Manage mercantile and public holidays for payroll.</p>
                    </div>
                  </div>
                </div>
                <div className="p-3 sm:p-5 min-h-[300px] lg:min-h-[400px] overflow-x-auto">
                  <HolidayCalendar holidays={holidays} setHolidays={setHolidays} />
                </div>
              </div>
            </div>

            {/* Sidebar */}
            <div className="space-y-4 min-w-0">
              <UpcomingHolidaysSidebar holidays={holidays} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Systemsetting;
