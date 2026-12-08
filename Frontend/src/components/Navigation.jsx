import React, { useEffect, useState } from "react";
import { IconUser, IconLogout, IconChevronDown, IconMenu2, IconBuilding, IconBell, IconClipboardCheck } from "@tabler/icons-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/DropdownMenu";
import { Button } from "./ui/Button";
import axios from "api/axios";
import { useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import { useAuth } from "context/AuthContext";

function getInitials(name) {
  const clean = String(name || "U").trim();
  if (!clean) return "U";
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

// onMenuClick: called when the menu button is tapped (mobile only) to open the drawer.
// menuOpen: when true the button is hidden (the drawer has its own close button).
export function Navbar({ onMenuClick, menuOpen = false }) {
  const [user, setUser] = useState({ name: "Guest", email: "", role: "" });
  const [companyName, setCompanyName] = useState("");
  const [approvals, setApprovals] = useState({ items: [], total: 0, partial: false });
  const [approvalError, setApprovalError] = useState(false);
  const [approvalLoading, setApprovalLoading] = useState(true);
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const canViewProfile = hasPermission("profile.manage");

  useEffect(() => {
    let active = true;
    const refresh = () => axios.get("/approval-notifications")
      .then(({ data }) => { if (active) { setApprovals(data); setApprovalError(false); } })
      .catch(() => { if (active) setApprovalError(true); })
      .finally(() => { if (active) setApprovalLoading(false); });
    refresh();
    const timer = setInterval(refresh, 60000);
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { active = false; clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("authToken");

    // Fetch company name with auth token
    axios
      .get("/company", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
      .then((res) => {
        setCompanyName(res.data.data.name);
      })
      .catch((err) => {
        console.error("Failed to fetch company name", err);
      });
    if (token) {
      try {
        const decoded = jwtDecode(token);
        setUser({
          name: decoded.name || "User",
          email: decoded.email || "",
          role: decoded.role || localStorage.getItem("userRole") || "",
        });
      } catch (err) {
        console.error("Failed to decode token", err);
        localStorage.removeItem("authToken");
        navigate("/login", { replace: true });
      }
    } else {
      navigate("/login", { replace: true });
    }
  }, [navigate]);

  const handleLogout = async () => {
    try {
      await axios.post(
        "/logout",
        {},
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("authToken")}`,
          },
        }
      );
      console.log("Logout API called");
    } catch (err) {
      console.error("Logout error:", err.response?.data || err.message);
    }
    localStorage.removeItem("authToken");
    console.log("Logged out, token removed");
    navigate("/login", { replace: true });
  };

  const handleProfile = () => {
    navigate("/profile");
  };

  return (
    <nav className="h-14 bg-white border-b border-slate-200/80 flex items-center justify-between gap-2 px-3 sm:px-5 shrink-0 z-30">
      {/* Left: mobile hamburger only */}
      <div className="flex items-center gap-2 min-w-0">
        {onMenuClick && (
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Open menu"
            aria-hidden={menuOpen}
            tabIndex={menuOpen ? -1 : 0}
            className={`lg:hidden shrink-0 h-9 w-9 flex items-center justify-center rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200/80 active:scale-95 transition ${
              menuOpen ? "invisible" : ""
            }`}
          >
            <IconMenu2 className="w-5 h-5" />
          </button>
        )}

        {/* Mobile: company name */}
        <h1 className="sm:hidden text-sm font-semibold text-slate-800 truncate">
          {companyName || "Payroll"}
        </h1>
      </div>

      {/* Company workspace badge - executive blue style (sm and up) */}
      <div className="hidden sm:flex justify-center flex-1 min-w-0 px-3">
        <div className="inline-flex items-center gap-2.5 rounded-xl border border-blue-200/70 bg-blue-50/45 backdrop-blur-sm px-3.5 py-1.5 shadow-[0_1px_3px_rgba(37,99,235,0.08)] transition-colors hover:bg-blue-50/75 max-w-full">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white shadow-xs">
            <IconBuilding className="h-3 w-3" strokeWidth={2.2} />
          </span>
          <span className="text-[13.5px] font-bold tracking-tight bg-gradient-to-r from-blue-700 to-indigo-600 bg-clip-text text-transparent truncate">
            {companyName || "Loading..."}
          </span>
          <span
            className="h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-emerald-500/20 shrink-0"
            title="Active workspace"
          />
        </div>
      </div>

      {/* User Info - right */}
      <div className="flex items-center gap-2 shrink-0">
        <DropdownMenu onOpenChange={open => { if (open) axios.get("/approval-notifications").then(({ data }) => { setApprovals(data); setApprovalError(false); }).catch(() => setApprovalError(true)); }}>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label={`Approval notifications${approvals.total ? `, ${approvals.total} pending` : ""}`} className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
              <IconBell className="h-5 w-5" />
              {approvals.total > 0 && <span className="absolute -right-1 -top-1 flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-rose-500 px-1 text-[9px] font-bold leading-none text-white">{approvals.total > 99 ? "99+" : approvals.total}</span>}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-2rem))] rounded-xl border-slate-200/80 p-0 shadow-lg">
            <div className="border-b border-slate-100 px-4 py-3"><p className="text-sm font-bold text-slate-900">Notifications</p><p className="mt-0.5 text-xs text-slate-500">Approvals waiting for your review</p></div>
            <div className="max-h-80 overflow-y-auto p-1.5">
              {approvalLoading ? <p className="px-3 py-4 text-sm text-slate-500">Loading approvals...</p> : approvalError ? <p className="px-3 py-4 text-sm text-rose-600">Could not load notifications. Open this menu to retry.</p> : approvals.items.length === 0 ? <p className="px-3 py-4 text-sm text-slate-500">No pending approvals.</p> : approvals.items.map(item => <DropdownMenuItem key={item.type} onSelect={() => navigate(item.path)} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 focus:bg-blue-50"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><IconClipboardCheck className="h-4 w-4" /></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800">{item.label}</span><span className="block text-xs text-slate-500">{item.count} pending · Open to review</span></span><span className="rounded-full bg-blue-50 px-2 py-1 text-xs font-bold text-blue-700">{item.count}</span></DropdownMenuItem>)}
              {approvals.partial && <p className="px-3 py-2 text-xs text-amber-700">Some approval counts could not be loaded.</p>}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="flex items-center gap-2.5 h-10 px-1.5 sm:px-2.5 rounded-lg hover:bg-slate-100/80"
            >
              <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center text-white text-xs font-semibold shadow-sm shrink-0">
                {getInitials(user.name)}
              </div>
              <div className="hidden sm:flex flex-col items-start text-left leading-tight">
                <span className="text-[13px] font-semibold text-slate-800 max-w-[140px] truncate">
                  {user.name}
                </span>
                {user.role && (
                  <span className="text-[11px] font-medium text-slate-500 capitalize max-w-[140px] truncate">
                    {user.role}
                  </span>
                )}
              </div>
              <IconChevronDown className="w-4 h-4 text-slate-400 hidden sm:inline shrink-0" />
            </Button>
          </DropdownMenuTrigger>

          <DropdownMenuContent align="end" className="w-56 rounded-xl border-slate-200/80 shadow-lg">
            {/* The name/role text is hidden on small screens, so show who is logged in here */}
            <div className="sm:hidden px-2.5 py-2 border-b border-slate-100 mb-1">
              <p className="text-sm font-semibold text-slate-800 truncate">{user.name}</p>
              {user.email && <p className="text-xs text-slate-500 truncate">{user.email}</p>}
            </div>
            {canViewProfile && (
              <DropdownMenuItem
                className="flex items-center gap-2 cursor-pointer text-slate-700"
                onClick={handleProfile}
              >
                <IconUser className="h-4 w-4 text-slate-500" />
                Profile
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              className="flex items-center gap-2 text-red-600 cursor-pointer focus:text-red-600"
              onClick={handleLogout}
            >
              <IconLogout className="w-4 h-4" />
              Logout
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </nav>
  );
}
