import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "api/axios";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import {
  CalendarClock,
  DatabaseBackup,
  Download,
  FileText,
  HardDrive,
  History,
  LoaderCircle,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import usePermissions from "hooks/usePermissions";
import { Button } from "components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "components/ui/Card";
import { usePageHeader } from "components/AppPageHeader";

const formatSize = (bytes) => {
  if (!bytes) return "—";
  const units = ["B", "KB", "MB", "GB"];
  const unit = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / (1024 ** unit)).toFixed(unit ? 1 : 0)} ${units[unit]}`;
};

const formatDate = (value) => value
  ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
  : "—";

const backupFileName = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const date = Object.fromEntries(
    parts.filter(({ type }) => type !== "literal").map(({ type, value }) => [type, value]),
  );
  return `payroll_backup_${date.year}-${date.month}-${date.day}.sql`;
};

function StatTile({ icon: Icon, label, value, accentClass, iconBgClass }) {
  return (
    <div className={`flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 border-l-[3px] ${accentClass} bg-white px-4 py-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]`}>
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-700 truncate">{label}</p>
        <p className="mt-1 truncate text-xl font-extrabold tracking-tight text-slate-950 tabular-nums">{value}</p>
      </div>
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconBgClass}`}>
        <Icon className="h-4 w-4" />
      </div>
    </div>
  );
}

export default function ManualBackup() {
  const { canCreate, canDelete } = usePermissions();
  const isSuperadmin = (localStorage.getItem("userRole") || "").toLowerCase() === "superadmin";
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const hasDownloadableBackup = history.some((item) => item.has_downloadable_file);

  const stats = useMemo(() => {
    const totalBytes = history.reduce((sum, item) => sum + (Number(item.file_size) || 0), 0);
    return {
      count: history.length,
      latest: history[0]?.created_at ? formatDate(history[0].created_at) : "—",
      size: formatSize(totalBytes),
    };
  }, [history]);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const { data } = await axios.get("/backups/history", {
        params: {
          ...(fromDate ? { from: fromDate } : {}),
          ...(toDate ? { to: toDate } : {}),
        },
      });
      setHistory(data.logs || []);
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not load backup history");
    } finally {
      setLoadingHistory(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const createBackup = async () => {
    if (!window.confirm("Create and download a full database backup now?")) return;
    setCreating(true);
    try {
      const response = await axios.post("/backups/create", null, { responseType: "blob" });
      const disposition = response.headers["content-disposition"] || "";
      const matchedName = disposition.match(/filename="?([^";]+)"?/i);
      const fileName = matchedName?.[1] || backupFileName();
      const url = window.URL.createObjectURL(new Blob([response.data], { type: "application/sql" }));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", fileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Backup downloaded successfully");
      loadHistory();
    } catch (error) {
      let message = "Could not create backup";
      if (error.response?.data instanceof Blob) {
        try {
          const body = JSON.parse(await error.response.data.text());
          message = body.message || message;
        } catch (_) {
          // Keep the friendly fallback message.
        }
      }
      toast.error(message);
    } finally {
      setCreating(false);
    }
  };

  const deleteBackupRecord = async (item) => {
    if (!window.confirm(`Delete the history record for "${item.file_name}"? This cannot be undone.`)) return;
    setDeletingId(item.id);
    try {
      await axios.delete(`/backups/history/${item.id}`);
      setHistory((current) => current.filter((record) => record.id !== item.id));
      toast.success("Backup record deleted successfully");
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not delete backup record");
    } finally {
      setDeletingId(null);
    }
  };

  const downloadSavedBackup = async (item) => {
    setDownloadingId(item.id);
    try {
      const response = await axios.get(`/backups/history/${item.id}/download`, { responseType: "blob" });
      const disposition = response.headers["content-disposition"] || "";
      const matchedName = disposition.match(/filename="?([^";]+)"?/i);
      const url = window.URL.createObjectURL(new Blob([response.data], { type: "application/sql" }));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", matchedName?.[1] || item.file_name);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      let message = "Could not download the saved backup";
      if (error.response?.data instanceof Blob) {
        try {
          message = JSON.parse(await error.response.data.text()).message || message;
        } catch (_) {
          // Keep the friendly fallback message.
        }
      }
      toast.error(message);
    } finally {
      setDownloadingId(null);
    }
  };

  usePageHeader(
    {
      actions: isSuperadmin ? (
        <button
          type="button"
          onClick={createBackup}
          disabled={creating}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm transition-all active:scale-[0.98] disabled:opacity-50"
        >
          {creating ? <LoaderCircle className="h-3.5 w-3.5 animate-spin shrink-0" /> : <Download className="h-3.5 w-3.5 shrink-0" />}
          <span className="whitespace-nowrap">{creating ? "Creating backup…" : "Create Backup Now"}</span>
        </button>
      ) : null,
    },
    [isSuperadmin, creating]
  );

  return (
    <div className="w-full space-y-5">
      <ToastContainer position="top-right" autoClose={2500} />

      {/* Summary tiles */}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile icon={FileText} label="Backups Listed" value={loadingHistory ? "…" : stats.count} accentClass="border-l-blue-600" iconBgClass="bg-blue-50 text-blue-600" />
        <StatTile icon={CalendarClock} label="Latest Backup" value={loadingHistory ? "…" : stats.latest} accentClass="border-l-emerald-500" iconBgClass="bg-emerald-50 text-emerald-600" />
        <StatTile icon={HardDrive} label="Total Size" value={loadingHistory ? "…" : stats.size} accentClass="border-l-violet-600" iconBgClass="bg-violet-50 text-violet-600" />
      </div>

      {/* Retention notice */}
      <div className="flex items-center gap-2.5 rounded-xl border border-blue-200/70 bg-blue-50/70 px-4 py-2.5 text-xs font-medium text-slate-700">
        <ShieldCheck className="h-4 w-4 shrink-0 text-blue-600" />
        <span>
          Backup files include full payroll records and should be stored securely. Automatic backup files and history are retained for the most recent three months only.
        </span>
      </div>

      {/* History */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-end justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg"><History className="h-5 w-5 text-slate-600" /> Recent backup history</CardTitle>
            <CardDescription>Last 20 backup records available to your role.</CardDescription>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
              From date
              <input
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(event) => setFromDate(event.target.value)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-700 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
              To date
              <input
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(event) => setToDate(event.target.value)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-700 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
              />
            </label>
            {(fromDate || toDate) && (
              <Button type="button" variant="ghost" size="sm" onClick={() => { setFromDate(""); setToDate(""); }}>
                <X className="h-4 w-4" /> Clear dates
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="pt-2">
          {loadingHistory ? (
            <div className="space-y-3 py-4" aria-busy="true">
              {[0, 1, 2].map((row) => (
                <div key={row} className="h-12 animate-pulse rounded-lg bg-slate-100" />
              ))}
            </div>
          ) : history.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100">
                <DatabaseBackup className="h-6 w-6 text-slate-400" />
              </div>
              <p className="text-sm font-medium text-slate-700">No backups found</p>
              <p className="text-sm text-slate-500">
                {fromDate || toDate ? "Try a different date range." : "Create your first backup to see it here."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200/80">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <tr>
                    <th className="px-3 py-3">File</th>
                    <th className="px-3 py-3">Type</th>
                    <th className="px-3 py-3">Created by</th>
                    <th className="px-3 py-3">Size</th>
                    <th className="px-3 py-3">Created</th>
                    {((hasDownloadableBackup && canCreate("manual_backup")) || canDelete("manual_backup")) && <th className="px-3 py-3 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {history.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50">
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50">
                            <FileText className="h-4 w-4 text-blue-600" />
                          </div>
                          <span className="font-medium text-slate-700">{item.file_name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            item.backup_type === "automatic"
                              ? "bg-emerald-50 text-emerald-600"
                              : "bg-blue-50 text-blue-600"
                          }`}
                        >
                          {item.backup_type === "automatic" ? "Automatic" : "Manual"}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-slate-600">{item.created_by_name || "—"}</td>
                      <td className="px-3 py-3 text-slate-600">{formatSize(item.file_size)}</td>
                      <td className="px-3 py-3 text-slate-600">{formatDate(item.created_at)}</td>
                      {((item.has_downloadable_file && canCreate("manual_backup")) || canDelete("manual_backup")) && (
                        <td className="px-3 py-2 text-right">
                          <div className="flex justify-end gap-1">
                            {item.has_downloadable_file && canCreate("manual_backup") && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => downloadSavedBackup(item)}
                                disabled={downloadingId === item.id}
                                aria-label="Download saved backup"
                                title="Download saved backup"
                                className="rounded-lg text-blue-600 hover:bg-blue-50 hover:text-blue-700"
                              >
                                {downloadingId === item.id ? <LoaderCircle className="animate-spin" /> : <Download />}
                              </Button>
                            )}
                            {canDelete("manual_backup") && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => deleteBackupRecord(item)}
                                disabled={deletingId === item.id}
                                aria-label="Delete backup record"
                                title="Delete backup record"
                                className="rounded-lg text-red-600 hover:bg-red-50 hover:text-red-700"
                              >
                                {deletingId === item.id ? <LoaderCircle className="animate-spin" /> : <Trash2 />}
                              </Button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
