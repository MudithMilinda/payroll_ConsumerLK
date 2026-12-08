import React, { useCallback, useEffect, useState } from "react";
import axios from "api/axios";
import {
  Activity,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  LogOut,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import { usePageHeader } from "components/AppPageHeader";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "components/ui/Card";
import { Input } from "components/ui/Input";
import { Button } from "components/ui/Button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "components/ui/Table";

// --- Human-friendly labels for HTTP actions -------------------------------
const ACTION_CONFIG = {
  LOGIN: { label: "LOGIN", style: "bg-sky-100 text-sky-800" },
  LOGOUT: { label: "LOGOUT", style: "bg-violet-100 text-violet-800" },
  POST: { label: "INSERT", style: "bg-emerald-100 text-emerald-800" },
  PUT: { label: "UPDATES", style: "bg-blue-100 text-blue-800" },
  PATCH: { label: "PATCHED", style: "bg-amber-100 text-amber-800" },
  DELETE: { label: "DELETED", style: "bg-red-100 text-red-800" },
};
const DEFAULT_ACTION_STYLE = "bg-gray-100 text-gray-800";

// --- Per-resource area name + summary builder -----------------------------
const RESOURCE_CONFIG = [
  {
    match: (resource) => resource.includes("/payroll/deduction"),
    area: "Deduction",
    summary: ({ actionLabel, details, recordId }) => {
      const employee = details?.employee_id ? ` for employee #${details.employee_id}` : "";
      const amount = details?.amount ? ` (${details.amount})` : "";
      const id = recordId ? ` #${recordId}` : "";
      return `${actionLabel} deduction${id}${employee}${amount}`;
    },
  },
  {
    match: (resource) => resource.includes("/employees"),
    area: "Employee",
    summary: ({ actionLabel, details, recordId }) => {
      const name = details?.name || details?.full_name;
      const who = name ? ` ${name}` : recordId ? ` #${recordId}` : "";
      return `${actionLabel} employee${who}`;
    },
  },
];

const VERB_SEGMENTS = new Set(["create", "update", "edit", "delete", "remove", "add"]);

function humanizeSegment(segment) {
  return segment
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function fallbackArea(resource) {
  const segments = (resource || "")
    .split("/")
    .filter(Boolean)
    .filter((seg) => seg !== "api")
    .filter((seg) => !VERB_SEGMENTS.has(seg.toLowerCase()))
    .filter((seg) => !/^\d+$/.test(seg));
  const last = segments[segments.length - 1];
  return last ? humanizeSegment(last) : "General";
}

// Strip a leading /api so only the remaining path shows (e.g.
// "/api/payroll/deduction/create" -> "/payroll/deduction/create")
function stripApiPrefix(resource) {
  if (!resource) return "";
  return resource.replace(/^\/?api/, "") || "/";
}

// `details` can arrive as a plain object, a JSON string, or (in older rows)
// a double-encoded JSON string — normalize all of them into an object.
function parseDetails(details) {
  let value = details;
  for (let i = 0; i < 2 && typeof value === "string"; i += 1) {
    try {
      value = JSON.parse(value);
    } catch (_) {
      return null;
    }
  }
  return value && typeof value === "object" ? value : null;
}

function describeLog(log) {
  const actionLabel = ACTION_CONFIG[log.action]?.label || log.action;
  const config = RESOURCE_CONFIG.find((c) => c.match(log.resource || ""));
  const details = parseDetails(log.details);

  const area = details?.event === "login" ? "Login" : details?.event === "logout" ? "Logout" : details?.event === "salary_generation" ? "Salary" : details?.event === "advance_payment_import" ? "Advance Payment Import" : config?.area || fallbackArea(log.resource);
  const summary = details?.message || (config?.summary
    ? config.summary({ actionLabel, details, recordId: log.record_id })
    : `${actionLabel} ${area.toLowerCase()}${log.record_id ? ` #${log.record_id}` : ""}`);

  return { actionLabel, area, summary, details };
}

function formatDate(value) {
  const d = new Date(value);
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(d);
  const time = new Intl.DateTimeFormat(undefined, { timeStyle: "medium" }).format(d);
  return { date, time };
}

function formatValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}(T.*)?$/.test(value)) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
  }
  return String(value);
}

// Activity-log rows can include old records created before the API began
// filtering audit metadata. Hide those database-managed fields here too, while
// preserving meaningful relationship fields such as `employee_id`.
const TECHNICAL_FIELDS = new Set([
  "id", "created_at", "updated_at", "created_by", "updated_by",
  "deleted_at", "deleted_by", "deleted", "is_deleted", "is_system",
  "system", "system_generated", "row_version",
]);

function normalizeFieldName(field) {
  return String(field)
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[-\s]/g, "_")
    .toLowerCase();
}

function isTechnicalField(field) {
  const normalized = normalizeFieldName(field);
  // `deleted_record` is an audit-log container. Keep it so its nested,
  // user-entered fields can be displayed; the nested technical fields are
  // filtered separately by withoutTechnicalFields().
  if (normalized === "deleted_record") return false;
  return TECHNICAL_FIELDS.has(normalized)
    || normalized.startsWith("deleted_")
    || normalized.startsWith("system_");
}

function withoutTechnicalFields(value) {
  if (Array.isArray(value)) return value.map(withoutTechnicalFields);
  if (!value || typeof value !== "object") return value;

  return Object.entries(value).reduce((cleaned, [field, fieldValue]) => {
    if (!isTechnicalField(field)) cleaned[field] = withoutTechnicalFields(fieldValue);
    return cleaned;
  }, {});
}

function ValueDisplay({ value }) {
  if (typeof value === "string" && (/^\[.*\]$/.test(value) || /^\{.*\}$/.test(value))) {
    try {
      return <ValueDisplay value={withoutTechnicalFields(JSON.parse(value))} />;
    } catch (_) {
      // Use the original value when it is not valid JSON.
    }
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return <span>—</span>;
    return <div className="space-y-1.5">{value.map((item, index) => (
      <div key={index} className="rounded border border-current/10 bg-white/30 px-2 py-1.5">
        {item && typeof item === "object" ? Object.entries(item).map(([key, itemValue]) => (
          <div key={key} className="grid grid-cols-[150px_1fr] gap-2"><span className="font-medium">{key}</span><span>{formatValue(itemValue)}</span></div>
        )) : formatValue(item)}
      </div>
    ))}</div>;
  }

  if (value && typeof value === "object") {
    return <div className="space-y-1">{Object.entries(value).map(([key, itemValue]) => (
      <div key={key} className="grid grid-cols-[150px_1fr] gap-2"><span className="font-medium">{key}</span><span>{formatValue(itemValue)}</span></div>
    ))}</div>;
  }

  return <span>{formatValue(value)}</span>;
}

function formatFieldName(field) {
  const labels = {
    epf_active: "EPF Active", epfNo: "EPF Number", dateOfBirth: "Date of Birth",
    dateJoined: "Date Joined", employeeTypeIds: "Employee Types", employeeTypeId: "Employee Type",
    overtimesettings: "Overtime Settings", documentNames: "Documents", custom_fields: "Custom Fields",
    epf_applicable_month: "EPF Applicable Month",
  };
  return labels[field] || field.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function LogDetails({ details }) {
  if (details?.event === "login" || details?.event === "logout") {
    return <div className="mt-3 rounded-md border border-blue-100 bg-blue-50 px-3 py-2 text-sm text-blue-800">{details.message}</div>;
  }

  const cleanDetails = withoutTechnicalFields(details);
  const changedFields = cleanDetails?.changed_fields;
  if (changedFields && Object.keys(changedFields).length > 0) {
    return (
      <div className="mt-3 space-y-2 rounded-md border bg-white p-3">
        {Object.entries(changedFields).map(([field, values]) => (
          <div key={field} className="grid items-center gap-2 text-xs sm:grid-cols-[170px_minmax(0,1fr)_20px_minmax(0,1fr)]">
            <div className="font-semibold text-gray-700">{formatFieldName(field)}</div>
            <div className="min-w-0 break-words rounded bg-red-100 px-2 py-1.5 text-red-800 line-through decoration-red-400">
              <ValueDisplay value={values.from} />
            </div>
            <div className="hidden text-center text-base text-gray-500 sm:block">→</div>
            <div className="min-w-0 break-words rounded bg-emerald-100 px-2 py-1.5 text-emerald-800">
              <ValueDisplay value={values.to} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  const deletedRecord = cleanDetails?.deleted_record;
  if (deletedRecord && typeof deletedRecord === "object" && !Array.isArray(deletedRecord)) {
    const deletedFields = Object.entries(deletedRecord);
    if (deletedFields.length > 0) {
      return (
        <div className="mt-3 space-y-2 rounded-md border bg-white p-3 text-xs text-gray-700">
          {deletedFields.map(([field, value]) => (
            <div key={field} className="grid gap-1 sm:grid-cols-[170px_minmax(0,1fr)] sm:gap-2">
              <div className="font-semibold">{formatFieldName(field)}</div>
              <div className="min-w-0 break-words"><ValueDisplay value={value} /></div>
            </div>
          ))}
        </div>
      );
    }
  }

  const enteredFields = Object.entries(cleanDetails || {}).filter(([field]) => (
    field !== "event" && field !== "message" && field !== "changed_fields" && field !== "deleted_record"
  ));

  if (enteredFields.length > 0) {
    return (
      <div className="mt-3 space-y-2 rounded-md border bg-white p-3 text-xs text-gray-700">
        {enteredFields.map(([field, value]) => (
          <div key={field} className="grid gap-1 sm:grid-cols-[170px_minmax(0,1fr)] sm:gap-2">
            <div className="font-semibold">{formatFieldName(field)}</div>
            <div className="min-w-0 break-words"><ValueDisplay value={value} /></div>
          </div>
        ))}
      </div>
    );
  }

  return <div className="mt-3 rounded-md border bg-white p-3 text-xs text-gray-500">No user-entered details recorded.</div>;
}

// --- Helpers for the "Logged-in Users" tab --------------------------------
const ONLINE_THRESHOLD_MS = 5 * 60 * 1000;

function describeDevice(userAgent) {
  const ua = String(userAgent || "");
  if (!ua) return "—";

  let browser = "Unknown browser";
  if (/Edg\//.test(ua)) browser = "Edge";
  else if (/OPR\//.test(ua)) browser = "Opera";
  else if (/Firefox\//.test(ua)) browser = "Firefox";
  else if (/Chrome\//.test(ua)) browser = "Chrome";
  else if (/Safari\//.test(ua)) browser = "Safari";

  let os = "";
  if (/Windows/.test(ua)) os = "Windows";
  else if (/Android/.test(ua)) os = "Android";
  else if (/iPhone|iPad|iPod/.test(ua)) os = "iOS";
  else if (/Mac OS X|Macintosh/.test(ua)) os = "macOS";
  else if (/Linux/.test(ua)) os = "Linux";

  return os ? `${browser} · ${os}` : browser;
}

function formatDuration(ms) {
  const totalMinutes = Math.max(Math.floor(ms / 60000), 0);
  if (totalMinutes < 1) return "Just now";
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

// --- Tab 1: existing change logs ------------------------------------------
function ChangeLogsPanel() {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [userId, setUserId] = useState("");
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const limit = 25;

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await axios.get("/activity-logs", {
        params: { page, limit, search, startDate, endDate, userId },
      });
      setLogs(data.logs);
      setTotal(data.total);
    } catch (error) {
      console.error("Unable to load activity logs", error);
    } finally {
      setLoading(false);
    }
  }, [page, search, startDate, endDate, userId]);

  useEffect(() => {
    const timeout = setTimeout(loadLogs, 250);
    return () => clearTimeout(timeout);
  }, [loadLogs]);

  // Load the list of users once, to populate the "User" filter dropdown.
  useEffect(() => {
    const loadUsers = async () => {
      try {
        const { data } = await axios.get("/activity-logs/users");
        setUsers(data.users || []);
      } catch (error) {
        console.error("Unable to load users for filter", error);
      }
    };
    loadUsers();
  }, []);

  const pageCount = Math.max(Math.ceil(total / limit), 1);

  const toggleExpanded = (id) => {
    setExpandedId((current) => (current === id ? null : id));
  };

  const handleSearchChange = (event) => { setSearch(event.target.value); setPage(1); };
  const handleStartDateChange = (event) => { setStartDate(event.target.value); setPage(1); };
  const handleEndDateChange = (event) => { setEndDate(event.target.value); setPage(1); };
  const handleUserChange = (event) => { setUserId(event.target.value); setPage(1); };
  const clearFilters = () => {
    setSearch("");
    setStartDate("");
    setEndDate("");
    setUserId("");
    setPage(1);
  };
  const hasActiveFilters = Boolean(search || startDate || endDate || userId);

  return (
    <Card>
      <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-xl">
            <Activity className="h-5 w-5 text-blue-600" /> Active Logs
          </CardTitle>
          <CardDescription className="mt-1">
            Changes made by all users except super administrators.
          </CardDescription>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <Input
            value={search}
            onChange={handleSearchChange}
            placeholder="Search user, action or area"
            className="pl-9"
          />
        </div>
      </CardHeader>
      <CardContent>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-slate-500">From date</label>
            <Input type="date" value={startDate} onChange={handleStartDateChange} className="w-40" max={endDate || undefined} />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-slate-500">To date</label>
            <Input type="date" value={endDate} onChange={handleEndDateChange} className="w-40" min={startDate || undefined} />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-slate-500">User</label>
            <select
              value={userId}
              onChange={handleUserChange}
              className="h-9 w-48 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-[0_1px_2px_0_rgba(15,23,42,0.03)] focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
            >
              <option value="">All users</option>
              {users.map((u) => (
                <option key={u.user_id} value={u.user_id}>{u.user_name}</option>
              ))}
            </select>
          </div>
          {hasActiveFilters && (
            <Button variant="outline" size="sm" onClick={clearFilters}>Clear filters</Button>
          )}
        </div>
        <div className="rounded-xl border border-slate-200/80 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Area</TableHead>
                <TableHead>Change details</TableHead>
                <TableHead>Date & time</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={5} className="py-10 text-center text-gray-500">Loading activity logs…</TableCell></TableRow>
              ) : logs.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="py-10 text-center text-gray-500">No activity has been recorded yet.</TableCell></TableRow>
              ) : logs.map((log) => {
                const { actionLabel, area, summary, details } = describeLog(log);
                const isExpanded = expandedId === log.id;
                return (
                  <React.Fragment key={log.id}>
                    <TableRow
                      className="cursor-pointer hover:bg-gray-50"
                      onClick={() => toggleExpanded(log.id)}
                    >
                      <TableCell>
                        <div className="font-medium">{log.user_name}</div>
                        <div className="text-xs text-gray-500">{log.user_email || log.user_role}</div>
                      </TableCell>
                      <TableCell>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ACTION_CONFIG[log.action]?.style || DEFAULT_ACTION_STYLE}`}>
                          {actionLabel}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-gray-600">{area}</TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-gray-700">
                        <span className="inline-flex items-center gap-1">
                          {summary}
                          {isExpanded ? (
                            <ChevronUp className="h-3 w-3 text-gray-400 shrink-0" />
                          ) : (
                            <ChevronDown className="h-3 w-3 text-gray-400 shrink-0" />
                          )}
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {(() => {
                          const { date, time } = formatDate(log.created_at);
                          return (
                            <div className="flex flex-col leading-tight">
                              <span>{date}</span>
                              <span className="text-xs text-gray-500">{time}</span>
                            </div>
                          );
                        })()}
                      </TableCell>
                    </TableRow>
                    {isExpanded && (
                      <TableRow className="bg-gray-50">
                        <TableCell colSpan={5} className="py-3">
                          <div className="grid gap-2 text-xs text-gray-600 sm:grid-cols-2">
                            <div>
                              <span className="font-semibold">Path:</span>{" "}
                              {stripApiPrefix(log.resource)}{log.record_id ? ` #${log.record_id}` : ""}
                            </div>
                            <div><span className="font-semibold">Role:</span> {log.user_role || "—"}</div>
                          </div>
                          <LogDetails details={details} />
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                );
              })}
            </TableBody>
          </Table>
        </div>

        {/* Pagination footer: stacked on mobile, single row on sm+ */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-sm text-gray-500 whitespace-nowrap">
            {total} recorded change{total === 1 ? "" : "s"}
          </span>
          <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end">
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 whitespace-nowrap"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft className="h-4 w-4" /> Previous
            </Button>
            <span className="text-sm whitespace-nowrap">Page {page} of {pageCount}</span>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 whitespace-nowrap"
              disabled={page >= pageCount}
              onClick={() => setPage(page + 1)}
            >
              Next <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// --- Tab 2: currently logged-in users (super admin only) ------------------
function LoggedInUsersPanel() {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [terminatingId, setTerminatingId] = useState(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());

  const loadSessions = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const { data } = await axios.get("/activity-logs/sessions");
      setSessions(data.sessions || []);
      setError("");
    } catch (err) {
      console.error("Unable to load logged-in users", err);
      setError(err.response?.data?.message || "Unable to load logged-in users");
    } finally {
      setNow(Date.now());
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Initial load + auto refresh every 30 seconds while this tab is open.
  useEffect(() => {
    loadSessions();
    const interval = setInterval(() => loadSessions(true), 30000);
    return () => clearInterval(interval);
  }, [loadSessions]);

  const handleLogout = async (session) => {
    const confirmed = window.confirm(
      `Log out ${session.user_name}? They will be signed out immediately and will need to log in again.`,
    );
    if (!confirmed) return;

    setTerminatingId(session.id);
    try {
      await axios.post(`/activity-logs/sessions/${session.id}/terminate`);
      setSessions((current) => current.filter((item) => item.id !== session.id));
      setError("");
    } catch (err) {
      console.error("Unable to log out user", err);
      setError(err.response?.data?.message || "Unable to log out user");
      loadSessions(true);
    } finally {
      setTerminatingId(null);
    }
  };

  return (
    <Card>
      <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-xl">
            <Users className="h-5 w-5 text-blue-600" /> Logged-in Users
          </CardTitle>
          <CardDescription className="mt-1">
            Users who are currently signed in. Use the Log out button in the Action column to sign a user out.
          </CardDescription>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => loadSessions(true)}
          disabled={refreshing || loading}
        >
          <RefreshCw className={`h-4 w-4 mr-1 ${refreshing ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </CardHeader>
      <CardContent>
        {error && (
          <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</div>
        )}
        <div className="rounded-xl border border-slate-200/80 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Device / IP</TableHead>
                <TableHead>Logged in at</TableHead>
                <TableHead>Session length</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={7} className="py-10 text-center text-gray-500">Loading logged-in users…</TableCell></TableRow>
              ) : sessions.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="py-10 text-center text-gray-500">No other users are currently logged in.</TableCell></TableRow>
              ) : sessions.map((session) => {
                const { date, time } = formatDate(session.login_at);
                const lastActiveAgo = now - new Date(session.last_active_at).getTime();
                const isOnline = lastActiveAgo <= ONLINE_THRESHOLD_MS;
                const isBusy = terminatingId === session.id;
                return (
                  <TableRow key={session.id} className="hover:bg-gray-50">
                    <TableCell>
                      <div className="font-medium">{session.user_name}</div>
                      <div className="text-xs text-gray-500">{session.user_email || "—"}</div>
                    </TableCell>
                    <TableCell className="text-xs text-gray-600">{session.user_role || "—"}</TableCell>
                    <TableCell>
                      <div className="text-xs text-gray-700">{describeDevice(session.user_agent)}</div>
                      <div className="text-xs text-gray-500">{session.ip_address || "—"}</div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      <div className="flex flex-col leading-tight">
                        <span>{date}</span>
                        <span className="text-xs text-gray-500">{time}</span>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      <div className="flex flex-col leading-tight">
                        <span>{formatDuration(now - new Date(session.login_at).getTime())}</span>
                        <span className="text-xs text-gray-500">
                          Active {formatDuration(lastActiveAgo) === "Just now" ? "just now" : `${formatDuration(lastActiveAgo)} ago`}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${isOnline ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                        {isOnline ? "ONLINE" : "IDLE"}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleLogout(session)}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <LogOut className="h-4 w-4" />
                        {isBusy ? "Logging out…" : "Log out"}
                      </button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        <div className="mt-4 text-sm text-gray-500">
          {sessions.length} active session{sessions.length === 1 ? "" : "s"} · refreshes automatically every 30 seconds
        </div>
      </CardContent>
    </Card>
  );
}

// --- Page with tabs -------------------------------------------------------
export default function ActivityLogs() {
  const [activeTab, setActiveTab] = useState("logs");
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  useEffect(() => {
    const loadPermissions = async () => {
      try {
        const { data } = await axios.get("/activity-logs/permissions");
        setIsSuperAdmin(Boolean(data.isSuperAdmin));
      } catch (error) {
        console.error("Unable to load permissions", error);
      }
    };
    loadPermissions();
  }, []);

  const tabClass = (tab) => `inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs sm:text-[13px] font-medium transition-all ${
    activeTab === tab
      ? "bg-blue-600 text-white font-semibold shadow-sm shadow-blue-600/20"
      : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
  }`;

  usePageHeader(
    {
      title: "Activity Logs",
      description: "Monitor audit history, record changes, and active user sessions across the system.",
      actions: isSuperAdmin ? (
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button type="button" className={tabClass("logs")} onClick={() => setActiveTab("logs")}>
            <Activity className="h-4 w-4" /> Active Logs
          </button>
          <button type="button" className={tabClass("sessions")} onClick={() => setActiveTab("sessions")}>
            <Users className="h-4 w-4" /> Logged-in Users
          </button>
        </div>
      ) : null,
    },
    [activeTab, isSuperAdmin]
  );

  return (
    <div className="space-y-5">
      {activeTab === "sessions" && isSuperAdmin ? <LoggedInUsersPanel /> : <ChangeLogsPanel />}
    </div>
  );
}