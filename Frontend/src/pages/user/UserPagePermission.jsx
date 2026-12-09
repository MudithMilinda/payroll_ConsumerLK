import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "api/axios";
import {
  ArrowLeft,
  Building2,
  ChevronDown,
  FileKey2,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "react-toastify";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1";

const isActionApplicable = (module, actionId) => {
  if (!module) return false;
  if (Array.isArray(module.actions) && !module.actions.includes(actionId))
    return false;
  const isReportsOrDashboard =
    module.category === "Reports" || module.category === "Dashboard";
  const isActivation = module.key === "employee_activation";
  const isApprovalModule = [
    "leave",
    "overtime",
    "overtime_payments",
    "late",
    "absent",
    "early_out",
    "loan",
    "salary_sheet",
  ].includes(module.key);
  const isViewEditOnly = [
    "profile",
    "employee_360",
    "activity_logs",
    "epf_etf",
  ].includes(module.key);
  const isPaysheetModule = module.key === "salary_sheet";

  if (
    isReportsOrDashboard &&
    ["create", "edit", "delete", "approve"].includes(actionId)
  )
    return false;
  if (
    isActivation &&
    ["create", "delete", "manage", "approve"].includes(actionId)
  )
    return false;
  if (isViewEditOnly && ["create", "delete", "approve"].includes(actionId))
    return false;
  if (isPaysheetModule && ["edit", "delete"].includes(actionId)) return false;
  if (
    ["inventory_return", "inventory_replace"].includes(module.key) &&
    ["view", "edit", "delete", "approve", "manage"].includes(actionId)
  )
    return false;
  if (actionId === "approve" && !isApprovalModule) return false;
  return true;
};

const sameSet = (a, b) =>
  a.length === b.length && a.every((item) => b.includes(item));

/* ------------------------------------------------------------------ */
/* Toggle Switch                                                       */
/* ------------------------------------------------------------------ */

const ToggleSwitch = ({ checked, disabled, onChange, label }) => (
  <label
    className={`relative inline-flex items-center ${
      disabled ? "cursor-not-allowed" : "cursor-pointer"
    }`}
  >
    <input
      type="checkbox"
      className={`sr-only peer ${focusRing}`}
      checked={!!checked}
      disabled={disabled}
      onChange={onChange}
      aria-label={label}
    />
    <div
      className={`h-5 w-9 rounded-full border transition-colors duration-150 ${
        checked
          ? "border-indigo-600 bg-indigo-600"
          : "border-slate-300 bg-slate-200"
      } ${
        disabled ? "opacity-50" : "peer-hover:brightness-95"
      } peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 peer-focus-visible:ring-offset-1`}
    >
      <div
        className={`h-3.5 w-3.5 translate-y-[3px] rounded-full bg-white shadow transition-transform duration-150 ${
          checked ? "translate-x-[19px]" : "translate-x-[3px]"
        }`}
      />
    </div>
  </label>
);

/* ------------------------------------------------------------------ */
/* Search box                                                          */
/* ------------------------------------------------------------------ */

const SearchBox = ({ value, onChange, placeholder }) => (
  <div className="relative w-full sm:w-72">
    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
    <input
      type="text"
      autoComplete="off"
      placeholder={placeholder}
      aria-label={placeholder}
      className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-9 text-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
    {value && (
      <button
        type="button"
        onClick={() => onChange("")}
        aria-label="Clear search"
        className={`absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 ${focusRing}`}
      >
        <X className="h-3.5 w-3.5" />
      </button>
    )}
  </div>
);

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

const UserPagePermission = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const userId = params.get("userId");

  const [activeType, setActiveType] = useState("page");
  const [data, setData] = useState({ user: null, modules: [], actions: [] });
  const [permissions, setPermissions] = useState([]);
  const [savedPermissions, setSavedPermissions] = useState([]);
  const [userInfo, setUserInfo] = useState(null);
  const [branches, setBranches] = useState([]);
  const [branchIds, setBranchIds] = useState([]);
  const [savedBranchIds, setSavedBranchIds] = useState([]);
  const [branchFeatureAccess, setBranchFeatureAccess] = useState({});
  const [savedBranchFeatureAccess, setSavedBranchFeatureAccess] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [branchSearch, setBranchSearch] = useState("");
  const [collapsed, setCollapsed] = useState({});

  const cardRef = useRef(null);
  const [cardHeight, setCardHeight] = useState(null);

  const headers = {
    Authorization: `Bearer ${localStorage.getItem("authToken")}`,
  };

  /* ---------- card height ---------- */
  useEffect(() => {
    const updateHeight = () => {
      if (!cardRef.current || window.innerWidth < 1024) {
        setCardHeight(null);
        return;
      }
      const top = cardRef.current.getBoundingClientRect().top;
      setCardHeight(Math.max(window.innerHeight - top - 8, 680));
    };
    updateHeight();
    window.addEventListener("resize", updateHeight);
    return () => window.removeEventListener("resize", updateHeight);
  }, [isLoading]);

  /* ---------- load ---------- */
  useEffect(() => {
    if (!userId) {
      navigate("/user");
      return;
    }
    setIsLoading(true);
    Promise.all([
      axios.get(`/user-permissions/${userId}`, { headers }),
      axios.get(`/user/${userId}`, { headers }),
      axios.get("/branches", { headers }),
      axios.get(`/user-branch-feature-permissions/${userId}`, { headers }),
    ])
      .then(([permRes, user, branchList, featurePermissions]) => {
        const perms = Array.isArray(permRes.data?.permissions)
          ? permRes.data.permissions
          : [];
        setData({
          user: permRes.data?.user || null,
          modules: Array.isArray(permRes.data?.modules)
            ? permRes.data.modules
            : [],
          actions: Array.isArray(permRes.data?.actions)
            ? permRes.data.actions
            : [],
        });
        setPermissions(perms);
        setSavedPermissions(perms);
        setUserInfo(user.data);
        const ids = user.data.branch_ids || [];
        const assignedBranchIds = new Set(ids.map((id) => String(id)));
        // Branch & Feature permissions may only be granted within the user's
        // own branch assignments.  Do not present company-wide branches here.
        setBranches(
          (Array.isArray(branchList.data) ? branchList.data : []).filter((branch) =>
            assignedBranchIds.has(String(branch.id)),
          ),
        );
        setBranchIds(ids);
        setSavedBranchIds(ids);
        const featureAccess = (featurePermissions.data?.permissions || []).reduce((result, item) => {
          result[`${item.feature_key}:${item.branch_id}`] = true;
          return result;
        }, {});
        setBranchFeatureAccess(featureAccess);
        setSavedBranchFeatureAccess(featureAccess);
      })
      .catch((error) => {
        toast.error(
          error.response?.data?.message ||
            error.response?.data?.error ||
            "Unable to load user permissions",
        );
        navigate("/user");
      })
      .finally(() => setIsLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, navigate]);

  const { modules, actions } = data;

  /* ---------- permission helpers ---------- */
  const hasPermission = (moduleKey, actionId) => {
    if (actionId === "approve") {
      return (
        permissions.includes(`${moduleKey}.approve`) ||
        permissions.includes(`${moduleKey}.reject`)
      );
    }
    return permissions.includes(`${moduleKey}.${actionId}`);
  };

  const totalApplicable = useMemo(
    () =>
      modules.reduce(
        (n, m) => n + actions.filter((a) => isActionApplicable(m, a.id)).length,
        0,
      ),
    [modules, actions],
  );

  const grantedCount = useMemo(() => {
    let n = 0;
    modules.forEach((m) =>
      actions.forEach((a) => {
        if (!isActionApplicable(m, a.id)) return;
        const has =
          a.id === "approve"
            ? permissions.includes(`${m.key}.approve`) ||
              permissions.includes(`${m.key}.reject`)
            : permissions.includes(`${m.key}.${a.id}`);
        if (has) n++;
      }),
    );
    return n;
  }, [modules, actions, permissions]);

  const progress = totalApplicable
    ? Math.round((grantedCount / totalApplicable) * 100)
    : 0;
  const allSelected = totalApplicable > 0 && grantedCount === totalApplicable;
  const isPageDirty = !sameSet(permissions, savedPermissions);

  const groupedModules = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const filtered = modules.filter(
      (m) =>
        !q ||
        (m.label || "").toLowerCase().includes(q) ||
        (m.category && m.category.toLowerCase().includes(q)),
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
      }),
    );
    return { granted, total };
  };

  const togglePermission = (moduleKey, actionId) => {
    setPermissions((prev) => {
      const next = new Set(prev);
      const key = `${moduleKey}.${actionId}`;
      const approvalKeys = [`${moduleKey}.approve`, `${moduleKey}.reject`];
      const isApprovalSwitch = actionId === "approve";
      const isActive = isApprovalSwitch
        ? approvalKeys.some((k) => next.has(k))
        : next.has(key);

      if (isActive) {
        if (isApprovalSwitch) approvalKeys.forEach((k) => next.delete(k));
        else next.delete(key);
      } else {
        next.add(key);
      }
      return [...next];
    });
  };

  const setModulesGranted = (mods, grant) => {
    setPermissions((prev) => {
      const next = new Set(prev);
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
      return [...next];
    });
  };

  const handleSelectAllToggle = () => {
    if (allSelected) {
      setPermissions([]);
      return;
    }
    const all = new Set();
    modules.forEach((m) =>
      actions.forEach((a) => {
        if (isActionApplicable(m, a.id)) all.add(`${m.key}.${a.id}`);
      }),
    );
    setPermissions([...all]);
  };

  const handleDiscardPage = () => setPermissions(savedPermissions);

  const toggleCollapsed = (category) =>
    setCollapsed((prev) => ({ ...prev, [category]: !prev[category] }));

  /* ---------- branch helpers ---------- */
  const groupedBranchFeatures = useMemo(() => {
    const q = branchSearch.trim().toLowerCase();
    // Setup/master-data pages do not operate on a workforce branch scope.
    const excludedCategories = new Set(["user", "company setting", "system", "payroll system setup"]);
    const visibleModules = modules.filter((module) =>
      !excludedCategories.has(String(module.category || "").toLowerCase()) &&
        !["reports_allowance", "reports_overtime", "reports_deduction", "reports_commission", "reports_advance", "reports_basicsalary", "reports_employee", "reports_employee_promotion", "reports_attendance", "reports_fingerprint", "reports_leave", "reports_employee_schedule", "reports_epf", "reports_etf", "reports_loan", "reports_loan_installments"].includes(module.key) && (
        !q ||
        (module.label || "").toLowerCase().includes(q) ||
        (module.category || "").toLowerCase().includes(q)
      ),
    );
    const collapsedCategories = {
      employee: { key: "employee", label: "Employee", category: "Employee" },
      // `inventory` is the persisted permission key. Using a display-only
      // `asset` key made the API reject/discard Asset branch selections.
      asset: { key: "inventory", label: "Assets", category: "Asset" },
    };
    const filtered = visibleModules.reduce((result, module) => {
      // Employee Schedule has its own data scope and must remain selectable;
      // do not fold it into the general Employee row.
      const collapsed = module.key === "employee_schedule"
        ? null
        : collapsedCategories[String(module.category || "").toLowerCase()];
      if (!collapsed) return [...result, module];
      return result.some((item) => item.key === collapsed.key) ? result : [...result, collapsed];
    }, []);
    const groups = filtered.reduce((result, module) => {
      const category = module.category || "Other";
      if (!result[category]) result[category] = [];
      result[category].push(module);
      return result;
    }, {});
    return Object.entries(groups);
  }, [modules, branchSearch]);

  const branchFeatureCount = groupedBranchFeatures.reduce(
    (count, [, categoryModules]) => count + categoryModules.length,
    0,
  );

  const isBranchDirty = JSON.stringify(branchFeatureAccess) !== JSON.stringify(savedBranchFeatureAccess);
  const branchProgress = branches.length
    ? Math.round((branchIds.length / branches.length) * 100)
    : 0;
  const allBranchesSelected =
    branches.length > 0 && branchIds.length === branches.length;

  const toggleBranch = (id) =>
    setBranchIds((current) =>
      current.includes(id)
        ? current.filter((branchId) => branchId !== id)
        : [...current, id],
    );

  const handleBranchSelectAll = () =>
    setBranchIds(allBranchesSelected ? [] : branches.map((b) => b.id));

  const handleDiscardBranch = () => setBranchFeatureAccess(savedBranchFeatureAccess);

  const toggleFeatureAccess = (moduleKey, branchId) => {
    const key = `${moduleKey}:${branchId}`;
    setBranchFeatureAccess((current) => ({ ...current, [key]: !current[key] }));
  };

  const visibleBranchFeatures = groupedBranchFeatures.flatMap(
    ([, categoryModules]) => categoryModules,
  );
  const allVisibleBranchFeaturesSelected =
    branches.length > 0 &&
    visibleBranchFeatures.length > 0 &&
    visibleBranchFeatures.every((module) =>
      branches.every(
        (branch) => !!branchFeatureAccess[`${module.key}:${branch.id}`],
      ),
    );

  const handleBranchFeatureSelectAll = () => {
    setBranchFeatureAccess((current) => {
      const next = { ...current };
      visibleBranchFeatures.forEach((module) => {
        branches.forEach((branch) => {
          const key = `${module.key}:${branch.id}`;
          if (allVisibleBranchFeaturesSelected) delete next[key];
          else next[key] = true;
        });
      });
      return next;
    });
  };

  /* ---------- save ---------- */
  const savePagePermissions = async () => {
    setSaving(true);
    try {
      await axios.post(
        `/user-permissions/${userId}`,
        { permissions },
        { headers },
      );
      setSavedPermissions(permissions);
      toast.success("Page permissions saved successfully");
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Unable to save page permissions",
      );
    } finally {
      setSaving(false);
    }
  };

  const saveBranchPermissions = async () => {
    setSaving(true);
    try {
      const featurePermissions = Object.entries(branchFeatureAccess)
        .filter(([, granted]) => granted)
        .map(([key]) => {
          const [feature_key, branch_id] = key.split(":");
          return { feature_key, branch_id: Number(branch_id) };
        });
      await axios.post(`/user-branch-feature-permissions/${userId}`, { permissions: featurePermissions }, { headers });
      setSavedBranchFeatureAccess(branchFeatureAccess);
      toast.success(
        `Branch permissions saved successfully — ${featurePermissions.length} feature-branch access rule${featurePermissions.length === 1 ? "" : "s"} updated.`,
      );
    } catch (error) {
      toast.error(
        error.response?.data?.error ||
          error.response?.data?.message ||
          "Unable to save branch permissions",
      );
    } finally {
      setSaving(false);
    }
  };

  const person = data.user || userInfo;
  const isPageTab = activeType === "page";
  const isDirty = isPageTab ? isPageDirty : isBranchDirty;
  const saveDisabled =
    saving ||
    isLoading ||
    !isDirty ||
    (!isPageTab && (!userInfo || branches.length === 0));

  const tabClass = (type) =>
    `flex shrink-0 items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors ${focusRing} ${
      activeType === type
        ? "border-indigo-200 bg-indigo-50 text-indigo-900"
        : "border-transparent text-slate-600 hover:bg-white"
    }`;

  /* ------------------------------------------------------------------ */
  /* Render                                                              */
  /* ------------------------------------------------------------------ */

  return (
    <div className="p-2 sm:p-3">
      <div
        ref={cardRef}
        style={cardHeight ? { height: cardHeight } : undefined}
        className="flex min-h-[680px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
      >
        {/* ------------------------- Card header ------------------------- */}
        <div className="shrink-0 border-b border-slate-200 p-4 sm:px-6">
          <button
            type="button"
            onClick={() => navigate("/user")}
            className={`mb-3 flex items-center gap-1 rounded-md text-sm font-semibold text-slate-600 hover:text-slate-900 ${focusRing}`}
          >
            <ArrowLeft size={16} />
            Back to Users
          </button>
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {person ? person.name : "Loading user..."}
              </p>
              {person?.email && (
                <p className="text-xs text-slate-500">{person.email}</p>
              )}
            </div>
          </div>
        </div>

        {/* ------------------------- Card body ------------------------- */}
        {isLoading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-24">
            <RefreshCw className="h-8 w-8 animate-spin text-indigo-600" />
            <p className="text-sm text-slate-500">Loading permissions…</p>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            {/* --------------------------- Sidebar --------------------------- */}
            <aside className="shrink-0 border-b border-slate-200 bg-slate-50 p-3 lg:w-60 lg:overflow-y-auto lg:border-b-0 lg:border-r lg:p-4">
              <h2 className="mb-3 px-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Permission type
              </h2>
              <nav
                aria-label="Permission type"
                className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0"
              >
                <button
                  type="button"
                  onClick={() => setActiveType("page")}
                  aria-current={isPageTab ? "true" : undefined}
                  className={tabClass("page")}
                >
                  <span
                    className={`flex items-center gap-2 ${
                      isPageTab ? "font-semibold" : "font-medium"
                    }`}
                  >
                    <FileKey2 className="h-4 w-4" />
                    Page permission
                    {isPageDirty && (
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                        title="Unsaved changes"
                      />
                    )}
                  </span>
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      isPageTab ? "text-indigo-600" : "text-slate-400"
                    }`}
                  >
                    {grantedCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveType("branch")}
                  aria-current={!isPageTab ? "true" : undefined}
                  className={tabClass("branch")}
                >
                  <span
                    className={`flex items-center gap-2 ${
                      !isPageTab ? "font-semibold" : "font-medium"
                    }`}
                  >
                    <Building2 className="h-4 w-4" />
                    Branch permission
                    {isBranchDirty && (
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                        title="Unsaved changes"
                      />
                    )}
                  </span>
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      !isPageTab ? "text-indigo-600" : "text-slate-400"
                    }`}
                  >
                    {branches.length}
                  </span>
                </button>
              </nav>

              <p className="mt-8 hidden items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-3 text-xs leading-relaxed text-slate-500 shadow-sm lg:flex">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <span>
                  Manage this user's page actions and permitted branch access.
                </span>
              </p>
            </aside>

            {/* --------------------------- Main panel --------------------------- */}
            <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-white">
              {/* Summary + actions */}
              <div className="flex shrink-0 flex-col gap-4 border-b border-slate-200 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <h2 className="text-lg font-bold text-slate-900">
                      {isPageTab
                        ? "Page & Action Permissions"
                        : "Branch & Feature Permissions"}
                    </h2>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium tabular-nums text-slate-600">
                      {isPageTab
                        ? `${grantedCount} of ${totalApplicable} granted`
                        : `${branchFeatureCount} features · ${branches.length} branches`}
                    </span>
                    {isDirty && (
                      <span className="flex items-center gap-1.5">
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
                          Unsaved changes
                        </span>
                        <button
                          type="button"
                          onClick={isPageTab ? handleDiscardPage : handleDiscardBranch}
                          disabled={saving}
                          className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 ${focusRing}`}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Discard
                        </button>
                      </span>
                    )}
                  </div>
                  {isPageTab && <div
                    className="mt-3 h-1.5 w-48 overflow-hidden rounded-full bg-slate-100"
                    role="progressbar"
                    aria-valuenow={isPageTab ? progress : branchProgress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Permissions granted"
                  >
                    <div
                      className="h-full rounded-full bg-indigo-500 transition-[width] duration-300"
                      style={{
                        width: `${isPageTab ? progress : branchProgress}%`,
                      }}
                    />
                  </div>}
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  {isPageTab && <>
                  <button
                    type="button"
                    onClick={handleSelectAllToggle}
                    className={`h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 ${focusRing}`}
                  >
                    {allSelected ? "Deselect all" : "Select all"}
                  </button>
                  </>}
                  {!isPageTab && (
                    <button
                      type="button"
                      onClick={handleBranchFeatureSelectAll}
                      disabled={!branches.length || !visibleBranchFeatures.length}
                      className={`h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 ${focusRing}`}
                    >
                      {allVisibleBranchFeaturesSelected
                        ? "Deselect all"
                        : "Select all"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={isPageTab ? savePagePermissions : saveBranchPermissions}
                    disabled={saveDisabled}
                    className={`inline-flex h-10 items-center gap-2 rounded-lg px-5 text-sm font-medium shadow-sm transition-colors ${focusRing} ${
                      saveDisabled
                        ? "cursor-not-allowed bg-slate-100 text-slate-400"
                        : "bg-indigo-600 text-white hover:bg-indigo-700"
                    }`}
                  >
                    {saving && <RefreshCw className="h-4 w-4 animate-spin" />}
                    {saving ? "Saving…" : "Save changes"}
                  </button>
                </div>
              </div>

              {/* Search row */}
              <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 px-6 py-3">
                <p className="text-sm text-slate-500">
                  {isPageTab
                    ? "Choose which pages and actions this user can use."
                    : "Choose which features are available for each branch."}
                </p>
                {isPageTab ? (
                  <SearchBox
                    value={searchTerm}
                    onChange={setSearchTerm}
                    placeholder="Search modules or categories"
                  />
                ) : (
                  <SearchBox
                    value={branchSearch}
                    onChange={setBranchSearch}
                    placeholder="Search features"
                  />
                )}
              </div>

              {/* ----------------------- Page permission table ----------------------- */}
              {isPageTab ? (
                <div className="custom-scrollbar max-h-[70vh] overflow-auto bg-white lg:max-h-none lg:min-h-0 lg:flex-1">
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
                            <td
                              colSpan={actions.length + 1}
                              className="py-2.5 pl-4 pr-3"
                            >
                              <button
                                type="button"
                                onClick={() => toggleCollapsed(category)}
                                aria-expanded={!isCollapsed}
                                className={`flex items-center gap-2 rounded-md px-2 py-1 text-left font-semibold text-slate-800 ${focusRing}`}
                              >
                                <ChevronDown
                                  className={`h-4 w-4 text-slate-400 transition-transform ${
                                    isCollapsed ? "-rotate-90" : ""
                                  }`}
                                />
                                {category}
                                <span className="text-xs font-normal tabular-nums text-slate-400">
                                  {granted} of {total}
                                </span>
                              </button>
                            </td>
                            <td className="whitespace-nowrap py-2.5 pl-2 pr-6 text-right">
                              {total > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setModulesGranted(catModules, !catFull)
                                  }
                                  className={`rounded-md px-2 py-1 text-xs font-semibold text-indigo-600 transition-colors hover:bg-indigo-50 ${focusRing}`}
                                >
                                  {catFull
                                    ? "Clear category"
                                    : "Select category"}
                                </button>
                              )}
                            </td>
                          </tr>

                          {!isCollapsed &&
                            catModules.map((module) => {
                              const rowCount = countFor([module]);
                              const rowFull =
                                rowCount.total > 0 &&
                                rowCount.granted === rowCount.total;

                              return (
                                <tr
                                  key={module.key}
                                  className="group border-b border-slate-50 transition-colors hover:bg-slate-50/80"
                                >
                                  <td className="sticky left-0 z-10 bg-white py-3 pl-10 pr-3 font-medium text-slate-700 group-hover:bg-slate-50/80">
                                    {module.label}
                                  </td>

                                  {actions.map((action) => {
                                    if (
                                      !isActionApplicable(module, action.id)
                                    ) {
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
                                      <td
                                        key={action.id}
                                        className="px-3 py-2 text-center"
                                      >
                                        <ToggleSwitch
                                          checked={hasPermission(
                                            module.key,
                                            action.id,
                                          )}
                                          onChange={() =>
                                            togglePermission(
                                              module.key,
                                              action.id,
                                            )
                                          }
                                          label={`${action.label} — ${module.label}`}
                                        />
                                      </td>
                                    );
                                  })}

                                  <td className="whitespace-nowrap py-2 pl-2 pr-6 text-right">
                                    {rowCount.total > 0 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setModulesGranted([module], !rowFull)
                                        }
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
                        {modules.length === 0
                          ? "No modules available."
                          : `No modules match "${searchTerm}".`}
                      </p>
                      {searchTerm && (
                        <button
                          type="button"
                          onClick={() => setSearchTerm("")}
                          className={`mt-2 rounded-md px-3 py-1.5 text-sm font-medium text-indigo-600 hover:bg-indigo-50 ${focusRing}`}
                        >
                          Clear search
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                /* ----------------------- Branch permission list ----------------------- */
                <div className="custom-scrollbar max-h-[70vh] overflow-auto bg-white lg:max-h-none lg:min-h-0 lg:flex-1">
                  <table className="w-full min-w-[900px] border-collapse text-sm">
                    <thead>
                      <tr>
                        <th scope="col" className="sticky left-0 top-0 z-30 min-w-[280px] border-b border-slate-200 bg-white py-3 pl-6 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">Permission / Feature Access</th>
                        {branches.map((branch) => <th key={branch.id} scope="col" className="sticky top-0 z-20 min-w-[180px] border-b border-slate-200 bg-white px-3 py-3 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-400">{branch.name}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {groupedBranchFeatures.map(([category, categoryModules]) => (
                        <React.Fragment key={category}>
                          <tr className="border-b border-slate-100 bg-slate-50">
                            <td colSpan={branches.length + 1} className="py-2.5 pl-6 pr-3 text-sm font-semibold text-slate-800">
                              {category}
                              <span className="ml-2 text-xs font-normal text-slate-400">{categoryModules.length} pages</span>
                            </td>
                          </tr>
                          {categoryModules.map((module) => (
                            <tr key={module.key} className="group border-b border-slate-50 transition-colors hover:bg-slate-50/80">
                              <td className="sticky left-0 z-10 bg-white py-3 pl-10 pr-3 font-medium text-slate-700 group-hover:bg-slate-50/80">{module.label}</td>
                              {branches.map((branch) => {
                                const checked = !!branchFeatureAccess[`${module.key}:${branch.id}`];
                                return <td key={branch.id} className="px-3 py-2 text-center"><input type="checkbox" checked={checked} onChange={() => toggleFeatureAccess(module.key, branch.id)} aria-label={`${module.label} — ${branch.name}`} className="h-4 w-4 cursor-pointer rounded accent-indigo-600" /></td>;
                              })}
                            </tr>
                          ))}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>

                  {(branches.length === 0 || branchFeatureCount === 0) && (
                    <div className="px-6 py-14 text-center">
                      <p className="text-sm text-slate-600">
                        {branches.length === 0 ? "No branches have been created yet." : `No pages match "${branchSearch}".`}
                      </p>
                      {branchSearch && (
                        <button
                          type="button"
                          onClick={() => setBranchSearch("")}
                          className={`mt-2 rounded-md px-3 py-1.5 text-sm font-medium text-indigo-600 hover:bg-indigo-50 ${focusRing}`}
                        >
                          Clear search
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

export default UserPagePermission;
