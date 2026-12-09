import React, { useState, useEffect, useMemo, useRef } from "react";
import axios from "api/axios";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import {
    RefreshCw,
    ShieldCheck,
    Search,
    ChevronDown,
    RotateCcw,
    Lock,
    X,
} from "lucide-react";

/* ------------------------------------------------------------------ */
/* Error Boundary — shows the crash instead of a blank white page      */
/* ------------------------------------------------------------------ */

class PermissionErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { error: null, info: null };
    }
    static getDerivedStateFromError(error) {
        return { error };
    }
    componentDidCatch(error, info) {
        console.error("PermissionManagement crashed:", error, info);
        this.setState({ info });
    }
    handleReset = () => {
        this.setState({ error: null, info: null });
    };
    render() {
        if (this.state.error) {
            return (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-6 m-4">
                    <h2 className="mb-2 text-lg font-semibold text-red-700">
                        Something went wrong in Permission Management
                    </h2>
                    <p className="mb-3 text-sm text-red-600">
                        Copy the message below and send it back so it can be fixed properly.
                    </p>
                    <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-white p-3 text-xs text-red-800">
                        {this.state.error.message}
                        {"\n\n"}
                        {this.state.error.stack}
                        {this.state.info?.componentStack}
                    </pre>
                    <button
                        type="button"
                        onClick={this.handleReset}
                        className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-100"
                    >
                        Try again
                    </button>
                </div>
            );
        }
        return this.props.children;
    }
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const norm = (s) => (s || "").toLowerCase();

const isActionApplicable = (module, actionId) => {
    if (!module) return false;
    // Some modules expose only a small, explicit set of actions. Manual
    // Backup, for example, supports only its explicitly configured actions.
    if (Array.isArray(module.actions) && !module.actions.includes(actionId)) return false;
    const isReportsOrDashboard = module.category === "Reports" || module.category === "Dashboard";
    const isActivation = module.key === "employee_activation";
    const isApprovalModule = ["leave", "overtime", "overtime_payments", "late", "absent", "early_out", "loan", "salary_sheet"].includes(module.key);
    const isViewEditOnly = ["profile", "employee_360", "activity_logs", "epf_etf"].includes(module.key);
    const isPaysheetModule = module.key === "salary_sheet";

    if (isReportsOrDashboard && ["create", "edit", "delete", "approve"].includes(actionId)) return false;
    if (isActivation && ["create", "delete", "manage", "approve"].includes(actionId)) return false;
    if (isViewEditOnly && ["create", "delete", "approve"].includes(actionId)) return false;
    if (isPaysheetModule && ["edit", "delete"].includes(actionId)) return false;
    if (
        ["inventory_return", "inventory_replace"].includes(module.key) &&
        ["view", "edit", "delete", "approve", "manage"].includes(actionId)
    ) return false;
    if (actionId === "approve" && !isApprovalModule) return false;
    return true;
};

const toRoleSets = (mappings) => {
    const map = {};
    (Array.isArray(mappings) ? mappings : []).forEach((m) => {
        if (!m || !m.role) return;
        const r = norm(m.role);
        if (!map[r]) map[r] = new Set();
        map[r].add(m.permission_key);
    });
    return map;
};

const focusRing =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1";

/* ------------------------------------------------------------------ */
/* Toggle Switch                                                       */
/* ------------------------------------------------------------------ */

const ToggleSwitch = ({ checked, disabled, onChange, label }) => (
    <label className={`relative inline-flex items-center ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}>
        <input
            type="checkbox"
            className={`sr-only peer ${focusRing}`}
            checked={!!checked}
            disabled={disabled}
            onChange={onChange}
            aria-label={label}
        />
        <div
            className={`h-5 w-9 rounded-full border transition-colors duration-150 ${checked
                    ? "border-indigo-600 bg-indigo-600"
                    : "border-slate-300 bg-slate-200"
                } ${disabled ? "opacity-50" : "peer-hover:brightness-95"} peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 peer-focus-visible:ring-offset-1`}
        >
            <div
                className={`h-3.5 w-3.5 translate-y-[3px] rounded-full bg-white shadow transition-transform duration-150 ${checked ? "translate-x-[19px]" : "translate-x-[3px]"
                    }`}
            />
        </div>
    </label>
);

/* ------------------------------------------------------------------ */
/* Page (inner — wrapped by the error boundary at export)             */
/* ------------------------------------------------------------------ */

const PermissionManagementInner = () => {
    const [modules, setModules] = useState([]);
    const [actions, setActions] = useState([]);
    const [roleMappings, setRoleMappings] = useState([]);
    const [savedMappings, setSavedMappings] = useState([]);
    const [roles, setRoles] = useState([]);
    const [selectedRole, setSelectedRole] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [renderError, setRenderError] = useState(null);
    const [collapsed, setCollapsed] = useState({});

    const cardRef = useRef(null);
    const [cardHeight, setCardHeight] = useState(null);

    const selectedRoleRef = useRef(selectedRole);
    useEffect(() => {
        selectedRoleRef.current = selectedRole;
    }, [selectedRole]);

    useEffect(() => {
        const updateHeight = () => {
            if (!cardRef.current || window.innerWidth < 1024) {
                setCardHeight(null);
                return;
            }
            const top = cardRef.current.getBoundingClientRect().top;
            setCardHeight(Math.max(window.innerHeight - top - 16, 420));
        };
        updateHeight();
        window.addEventListener("resize", updateHeight);
        return () => window.removeEventListener("resize", updateHeight);
    }, []);

    useEffect(() => {
        fetchRolesAndPermissions();
    }, []);

    const fetchRolesAndPermissions = async ({ silent = false } = {}) => {
        if (!silent) setIsLoading(true);
        try {
            const token = localStorage.getItem("authToken");
            const headers = { Authorization: `Bearer ${token}` };

            const [rolesRes, permRes, mappingRes] = await Promise.all([
                axios.get("/roles", { headers }).catch(() => ({ data: [] })),
                axios.get("/permissions", { headers }).catch(() => ({ data: { modules: [], actions: [] } })),
                axios.get("/role-permissions", { headers }).catch(() => ({ data: [] })),
            ]);

            const safeRoles = Array.isArray(rolesRes.data) ? rolesRes.data : [];
            setRoles(safeRoles);
            setSelectedRole((prev) => prev || (safeRoles[0]?.name ?? ""));

            setModules(Array.isArray(permRes.data?.modules) ? permRes.data.modules : []);
            setActions(Array.isArray(permRes.data?.actions) ? permRes.data.actions : []);

            const mappings = Array.isArray(mappingRes.data) ? mappingRes.data : [];
            setRoleMappings(mappings);
            setSavedMappings(mappings);
        } catch (error) {
            console.error("Failed to load permissions data:", error);
            toast.error("Failed to fetch permissions data. You may not have access.");
            setRenderError("Failed to load permissions. Please refresh the page and try again.");
        } finally {
            setIsLoading(false);
        }
    };

    const isSuperAdmin = norm(selectedRole) === "superadmin";

    const activePermissionKeys = useMemo(() => {
        if (isSuperAdmin) return true;
        return roleMappings
            .filter((m) => m && norm(m.role) === norm(selectedRole))
            .map((m) => m.permission_key);
    }, [roleMappings, selectedRole, isSuperAdmin]);

    const activeKeys = Array.isArray(activePermissionKeys) ? activePermissionKeys : [];

    const hasPermission = (moduleKey, actionId) => {
        if (isSuperAdmin) return true;
        if (actionId === "approve") {
            return activeKeys.includes(`${moduleKey}.approve`) || activeKeys.includes(`${moduleKey}.reject`);
        }
        return activeKeys.includes(`${moduleKey}.${actionId}`);
    };

    const totalApplicable = useMemo(
        () =>
            modules.reduce(
                (n, m) => n + actions.filter((a) => isActionApplicable(m, a.id)).length,
                0
            ),
        [modules, actions]
    );

    const grantedByRole = useMemo(() => {
        const sets = toRoleSets(roleMappings);
        const result = {};
        roles.forEach((r) => {
            if (!r || !r.name) return;
            const rk = norm(r.name);
            if (rk === "superadmin") {
                result[rk] = totalApplicable;
                return;
            }
            const set = sets[rk] || new Set();
            let n = 0;
            modules.forEach((m) =>
                actions.forEach((a) => {
                    if (!isActionApplicable(m, a.id)) return;
                    const has =
                        a.id === "approve"
                            ? set.has(`${m.key}.approve`) || set.has(`${m.key}.reject`)
                            : set.has(`${m.key}.${a.id}`);
                    if (has) n++;
                })
            );
            result[rk] = n;
        });
        return result;
    }, [roles, roleMappings, modules, actions, totalApplicable]);

    const dirtyRoles = useMemo(() => {
        const current = toRoleSets(roleMappings);
        const saved = toRoleSets(savedMappings);
        const dirty = new Set();
        new Set([...Object.keys(current), ...Object.keys(saved)]).forEach((r) => {
            const a = current[r] || new Set();
            const b = saved[r] || new Set();
            if (a.size !== b.size || [...a].some((k) => !b.has(k))) dirty.add(r);
        });
        return dirty;
    }, [roleMappings, savedMappings]);

    const isDirty = dirtyRoles.has(norm(selectedRole));
    const grantedCount = grantedByRole[norm(selectedRole)] ?? 0;
    const progress = totalApplicable ? Math.round((grantedCount / totalApplicable) * 100) : 0;
    const allSelected = totalApplicable > 0 && grantedCount === totalApplicable;

    const groupedModules = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        const filtered = modules.filter(
            (m) =>
                !q ||
                (m.label || "").toLowerCase().includes(q) ||
                (m.category && m.category.toLowerCase().includes(q))
        );
        const groups = filtered.reduce((acc, module) => {
            const category = module.category || "Uncategorized";
            if (!acc[category]) acc[category] = [];
            acc[category].push(module);
            return acc;
        }, {});
        return Object.entries(groups);
    }, [modules, searchTerm]);

    const countFor = (mods) => {
        let granted = 0;
        let total = 0;
        mods.forEach((m) =>
            actions.forEach((a) => {
                if (!isActionApplicable(m, a.id)) return;
                total++;
                if (hasPermission(m.key, a.id)) granted++;
            })
        );
        return { granted, total };
    };

    const updateRoleKeys = (roleName, updaterFn) => {
        setRoleMappings((prev) => {
            const roleKey = norm(roleName);
            const currentSet = new Set(
                prev
                    .filter((m) => m && norm(m.role) === roleKey)
                    .map((m) => m.permission_key)
            );
            const nextSet = updaterFn(currentSet);
            const others = prev.filter((m) => m && norm(m.role) !== roleKey);
            const mine = [...nextSet].map((k) => ({ role: roleName, permission_key: k }));
            return [...others, ...mine];
        });
    };

    const handleTogglePermission = (moduleKey, actionId) => {
        try {
            const roleName = selectedRoleRef.current;
            updateRoleKeys(roleName, (keySet) => {
                const next = new Set(keySet);
                const key = `${moduleKey}.${actionId}`;
                const approvalKeys = [`${moduleKey}.approve`, `${moduleKey}.reject`];
                const isApprovalSwitch = actionId === "approve";
                const isActive = isApprovalSwitch
                    ? approvalKeys.some((k) => next.has(k))
                    : next.has(key);

                if (isActive) {
                    if (isApprovalSwitch) {
                        approvalKeys.forEach((k) => next.delete(k));
                    } else {
                        next.delete(key);
                    }
                } else {
                    next.add(key);
                }
                return next;
            });
        } catch (err) {
            console.error("Failed to toggle permission:", moduleKey, actionId, err);
            toast.error("Couldn't update that permission. Check the console for details.");
        }
    };

    const setModulesGranted = (mods, grant) => {
        try {
            const roleName = selectedRoleRef.current;
            updateRoleKeys(roleName, (keySet) => {
                const next = new Set(keySet);
                mods.forEach((m) => {
                    const keys = actions
                        .filter((a) => isActionApplicable(m, a.id))
                        .map((a) => `${m.key}.${a.id}`);
                    if (grant) {
                        keys.forEach((k) => next.add(k));
                    } else {
                        keys.forEach((k) => next.delete(k));
                        next.delete(`${m.key}.reject`);
                    }
                });
                return next;
            });
        } catch (err) {
            console.error("Failed to update module permissions:", err);
            toast.error("Couldn't update those permissions. Check the console for details.");
        }
    };

    const handleSelectAllToggle = () => {
        try {
            const roleName = selectedRoleRef.current;
            if (allSelected) {
                updateRoleKeys(roleName, () => new Set());
                return;
            }
            updateRoleKeys(roleName, () => {
                const allKeySet = new Set();
                modules.forEach((m) =>
                    actions.forEach((a) => {
                        if (isActionApplicable(m, a.id)) allKeySet.add(`${m.key}.${a.id}`);
                    })
                );
                return allKeySet;
            });
        } catch (err) {
            console.error("Failed to select/deselect all permissions:", err);
            toast.error("Couldn't update permissions. Check the console for details.");
        }
    };

    const handleDiscard = () => {
        setRoleMappings((prev) => {
            const roleKey = norm(selectedRoleRef.current);
            const others = prev.filter((m) => m && norm(m.role) !== roleKey);
            const original = savedMappings.filter((m) => m && norm(m.role) === roleKey);
            return [...others, ...original];
        });
    };

    const toggleCollapsed = (category) =>
        setCollapsed((prev) => ({ ...prev, [category]: !prev[category] }));

    const handleSavePermissions = async () => {
        if (isSuperAdmin) return;
        const keysToSave = Array.isArray(activePermissionKeys) ? activePermissionKeys : [];
        setIsSaving(true);
        try {
            const token = localStorage.getItem("authToken");
            await axios.post(
                "/role-permissions",
                { role: selectedRole, permissions: keysToSave },
                { headers: { Authorization: `Bearer ${token}` } }
            );

            toast.success(`${selectedRole} permissions saved successfully!`);
            fetchRolesAndPermissions({ silent: true });
        } catch (error) {
            console.error("Failed to save role permissions:", error);
            toast.error(error.response?.data?.message || "Failed to save permissions changes");
        } finally {
            setIsSaving(false);
        }
    };

    const saveDisabled = isSaving || isLoading || !isDirty || isSuperAdmin;

    return (
        <div>
            <ToastContainer position="top-right" autoClose={2000} />

            <div
                ref={cardRef}
                style={cardHeight ? { height: cardHeight } : undefined}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
            >
                {isLoading ? (
                    <div className="flex flex-col items-center justify-center gap-3 py-24">
                        <RefreshCw className="h-8 w-8 animate-spin text-indigo-600" />
                        <p className="text-sm text-slate-500">Loading permissions…</p>
                    </div>
                ) : renderError ? (
                    <div className="flex flex-col items-center justify-center gap-4 py-24">
                        <p className="text-sm font-medium text-red-600">{renderError}</p>
                        <button
                            type="button"
                            onClick={() => { setRenderError(null); fetchRolesAndPermissions(); }}
                            className={`inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 ${focusRing}`}
                        >
                            <RefreshCw className="h-4 w-4" /> Retry
                        </button>
                    </div>
                ) : (
                    <div className="flex flex-col lg:h-full lg:flex-row">
                        {/* --------------------------- Roles sidebar --------------------------- */}
                        <aside className="shrink-0 border-b border-slate-200 bg-slate-50 p-3 lg:w-60 lg:overflow-y-auto lg:border-b-0 lg:border-r lg:p-4">
                            <h2 className="mb-3 px-2 text-[11px] font-semibold text-slate-400 uppercase tracking-wide">Roles</h2>

                            {roles.length === 0 ? (
                                <p className="px-2 py-4 text-center text-sm text-slate-500">
                                    No manageable roles found.
                                </p>
                            ) : (
                                <nav
                                    aria-label="Roles"
                                    className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0"
                                >
                                    {roles.map((r) => {
                                        if (!r || !r.name) return null;
                                        const rk = norm(r.name);
                                        const isActive = rk === norm(selectedRole);
                                        const isRoleDirty = dirtyRoles.has(rk);
                                        const roleGranted = grantedByRole[rk] ?? 0;

                                        return (
                                            <button
                                                key={r.name}
                                                type="button"
                                                onClick={() => setSelectedRole(r.name)}
                                                aria-current={isActive ? "true" : undefined}
                                                className={`flex shrink-0 items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors ${focusRing} ${isActive
                                                        ? "border-indigo-200 bg-indigo-50 text-indigo-900"
                                                        : "border-transparent text-slate-600 hover:bg-white"
                                                    }`}
                                            >
                                                <span className={`flex items-center gap-1.5 capitalize ${isActive ? "font-semibold" : "font-medium"}`}>
                                                    {r.name}
                                                    {isRoleDirty && (
                                                        <span
                                                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                                                            title="Unsaved changes"
                                                        />
                                                    )}
                                                </span>
                                                <span className={`text-xs font-semibold tabular-nums ${isActive ? "text-indigo-600" : "text-slate-400"}`}>
                                                    {roleGranted}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </nav>
                            )}

                            <p className="mt-8 hidden items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-3 text-xs leading-relaxed text-slate-500 shadow-sm lg:flex">
                                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                                <span>You can only manage roles below your level, and you can't grant permissions you don't have.</span>
                            </p>
                        </aside>

                        {/* --------------------------- Main panel --------------------------- */}
                        <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-white">
                            <div className="flex shrink-0 flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-slate-600">
                                        {selectedRole ? `Editing permissions for ${selectedRole.name || selectedRole}` : "Pick a role, then choose which pages and actions it can use."}
                                    </p>
                                </div>

                                <div className="flex shrink-0 items-center gap-3">
                                    {selectedRole && !isSuperAdmin && (
                                        <button
                                            type="button"
                                            onClick={handleSelectAllToggle}
                                            className={`h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 ${focusRing}`}
                                        >
                                            {allSelected ? "Deselect all" : "Select all"}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={handleSavePermissions}
                                        disabled={saveDisabled}
                                        className={`inline-flex h-10 items-center gap-2 rounded-lg px-5 text-sm font-medium shadow-sm transition-colors ${focusRing} ${saveDisabled
                                                ? "cursor-not-allowed bg-slate-100 text-slate-400"
                                                : "bg-indigo-600 text-white hover:bg-indigo-700"
                                            }`}
                                    >
                                        {isSaving && <RefreshCw className="h-4 w-4 animate-spin" />}
                                        {isSaving ? "Saving…" : "Save changes"}
                                    </button>
                                </div>
                            </div>

                            {selectedRole ? (
                                <>
                                    <div className="flex shrink-0 flex-col gap-4 border-b border-slate-200 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                                                <h2 className="text-lg font-bold capitalize text-slate-900">
                                                    {selectedRole}
                                                </h2>
                                                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium tabular-nums text-slate-600">
                                                    {grantedCount} of {totalApplicable} granted
                                                </span>
                                                {isDirty && !isSuperAdmin && (
                                                    <span className="flex items-center gap-1.5">
                                                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
                                                            Unsaved changes
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={handleDiscard}
                                                            disabled={isSaving}
                                                            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 ${focusRing}`}
                                                        >
                                                            <RotateCcw className="h-3.5 w-3.5" />
                                                            Discard
                                                        </button>
                                                    </span>
                                                )}
                                            </div>
                                            <div
                                                className="mt-3 h-1.5 w-48 overflow-hidden rounded-full bg-slate-100"
                                                role="progressbar"
                                                aria-valuenow={progress}
                                                aria-valuemin={0}
                                                aria-valuemax={100}
                                                aria-label="Permissions granted"
                                            >
                                                <div
                                                    className="h-full rounded-full bg-indigo-500 transition-[width] duration-300"
                                                    style={{ width: `${progress}%` }}
                                                />
                                            </div>
                                        </div>

                                        <div className="relative w-full sm:w-72">
                                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                            <input
                                                type="text"
                                                id="permission-module-search"
                                                name="permission-module-search"
                                                autoComplete="off"
                                                placeholder="Search modules or categories"
                                                aria-label="Search modules"
                                                className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-9 text-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                                                value={searchTerm}
                                                onChange={(e) => setSearchTerm(e.target.value)}
                                            />
                                            {searchTerm && (
                                                <button
                                                    type="button"
                                                    onClick={() => setSearchTerm("")}
                                                    aria-label="Clear search"
                                                    className={`absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 ${focusRing}`}
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {isSuperAdmin && (
                                        <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 bg-indigo-50/60 px-6 py-2.5 text-sm text-indigo-800">
                                            <Lock className="h-4 w-4 shrink-0 text-indigo-400" />
                                            Superadmin always has full access, so its permissions can't be changed.
                                        </div>
                                    )}

                                    <div className="custom-scrollbar max-h-[70vh] overflow-auto lg:max-h-none lg:min-h-0 lg:flex-1 bg-white">
                                        <table className="w-full min-w-[760px] border-collapse text-sm">
                                            <thead>
                                                <tr>
                                                    <th
                                                        scope="col"
                                                        className="sticky left-0 top-0 z-30 border-b border-slate-200 bg-white py-3 pl-6 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400"
                                                    >
                                                        Module
                                                    </th>
                                                    {actions.map((action) => (
                                                        <th
                                                            key={action.id}
                                                            scope="col"
                                                            className="sticky top-0 z-20 min-w-[96px] whitespace-nowrap border-b border-slate-200 bg-white px-3 py-3 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-400"
                                                        >
                                                            {action.label}
                                                        </th>
                                                    ))}
                                                    <th
                                                        scope="col"
                                                        className="sticky top-0 z-20 border-b border-slate-200 bg-white px-4 py-3"
                                                    >
                                                        <span className="sr-only">Row actions</span>
                                                    </th>
                                                </tr>
                                            </thead>

                                            {groupedModules.map(([category, catModules]) => {
                                                const isCollapsed = !searchTerm && collapsed[category];
                                                const { granted, total } = countFor(catModules);
                                                const catFull = total > 0 && granted === total;

                                                return (
                                                    <tbody key={category}>
                                                        <tr className="border-b border-slate-100 bg-slate-50">
                                                            <td colSpan={actions.length + 1} className="py-2.5 pl-4 pr-3">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => toggleCollapsed(category)}
                                                                    aria-expanded={!isCollapsed}
                                                                    className={`flex items-center gap-2 rounded-md px-2 py-1 text-left font-semibold text-slate-800 ${focusRing}`}
                                                                >
                                                                    <ChevronDown
                                                                        className={`h-4 w-4 text-slate-400 transition-transform ${isCollapsed ? "-rotate-90" : ""
                                                                            }`}
                                                                    />
                                                                    {category}
                                                                    <span className="text-xs font-normal tabular-nums text-slate-400">
                                                                        {granted} of {total}
                                                                    </span>
                                                                </button>
                                                            </td>
                                                            <td className="whitespace-nowrap py-2.5 pl-2 pr-6 text-right">
                                                                {!isSuperAdmin && total > 0 && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setModulesGranted(catModules, !catFull)}
                                                                        className={`rounded-md px-2 py-1 text-xs font-semibold text-indigo-600 transition-colors hover:bg-indigo-50 ${focusRing}`}
                                                                    >
                                                                        {catFull ? "Clear category" : "Select category"}
                                                                    </button>
                                                                )}
                                                            </td>
                                                        </tr>

                                                        {!isCollapsed &&
                                                            catModules.map((module) => {
                                                                const rowCount = countFor([module]);
                                                                const rowFull =
                                                                    rowCount.total > 0 && rowCount.granted === rowCount.total;

                                                                return (
                                                                    <tr
                                                                        key={module.key}
                                                                        className="group border-b border-slate-50 hover:bg-slate-50/80 transition-colors"
                                                                    >
                                                                        <td className="sticky left-0 z-10 bg-white py-3 pl-10 pr-3 font-medium text-slate-700 group-hover:bg-slate-50/80">
                                                                            {module.label}
                                                                        </td>

                                                                        {actions.map((action) => {
                                                                            if (!isActionApplicable(module, action.id)) {
                                                                                return (
                                                                                    <td
                                                                                        key={action.id}
                                                                                        className="px-3 py-3 text-center text-slate-200"
                                                                                    >
                                                                                        <span
                                                                                            title="Not available for this module"
                                                                                            aria-label="Not available"
                                                                                        >
                                                                                            –
                                                                                        </span>
                                                                                    </td>
                                                                                );
                                                                            }

                                                                            return (
                                                                                <td key={action.id} className="px-3 py-2 text-center">
                                                                                    <ToggleSwitch
                                                                                        checked={hasPermission(module.key, action.id)}
                                                                                        disabled={isSuperAdmin}
                                                                                        onChange={() =>
                                                                                            handleTogglePermission(module.key, action.id)
                                                                                        }
                                                                                        label={`${action.label} — ${module.label}`}
                                                                                    />
                                                                                </td>
                                                                            );
                                                                        })}

                                                                        <td className="whitespace-nowrap py-2 pl-2 pr-6 text-right">
                                                                            {!isSuperAdmin && rowCount.total > 0 && (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => setModulesGranted([module], !rowFull)}
                                                                                    className={`rounded-md px-2 py-1 text-xs font-medium text-slate-400 opacity-0 transition-all hover:bg-slate-100 hover:text-slate-700 focus-visible:opacity-100 group-hover:opacity-100 ${focusRing}`}
                                                                                >
                                                                                    {rowFull ? "Clear row" : "Select row"}
                                                                                </button>
                                                                            )}
                                                                        </td>
                                                                    </tr>
                                                                );
                                                            })}
                                                    </tbody>
                                                );
                                            })}
                                        </table>

                                        {groupedModules.length === 0 && (
                                            <div className="px-6 py-14 text-center">
                                                <p className="text-sm text-slate-600">
                                                    No modules match "{searchTerm}".
                                                </p>
                                                <button
                                                    type="button"
                                                    onClick={() => setSearchTerm("")}
                                                    className={`mt-2 rounded-md px-3 py-1.5 text-sm font-medium text-indigo-600 hover:bg-indigo-50 ${focusRing}`}
                                                >
                                                    Clear search
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </>
                            ) : (
                                <div className="px-6 py-16 text-center text-sm text-slate-500">
                                    Select a role to view and edit its permissions.
                                </div>
                            )}
                        </section>
                    </div>
                )}
            </div>
        </div>
    );
};

const PermissionManagement = () => (
    <PermissionErrorBoundary>
        <PermissionManagementInner />
    </PermissionErrorBoundary>
);

export default PermissionManagement;
