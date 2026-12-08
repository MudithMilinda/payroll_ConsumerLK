import React, { useState, useEffect } from "react";
import { IconCheck, IconX, IconUserCheck } from "@tabler/icons-react";
import axios from "api/axios";
import { toast } from "react-toastify";

export default function RejoinRequests({ onAction }) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchRequests = async () => {
    try {
      const res = await axios.get("/employee/rejoin-requests");
      setRequests(res.data || []);
    } catch (err) {
      console.error("Error fetching rejoin requests:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const handleApprove = async (id, name) => {
    try {
      const res = await axios.post(`/employee/rejoin/approve/${id}`);
      toast.success(res.data.message || `Rejoin request for ${name} approved!`);
      fetchRequests();
      if (onAction) onAction();
    } catch (err) {
      console.error("Error approving request:", err);
      toast.error(err.response?.data?.error || "Failed to approve rejoin request.");
    }
  };

  const handleReject = async (id, name) => {
    if (window.confirm(`Are you sure you want to reject the rejoin request for ${name}?`)) {
      try {
        const res = await axios.post(`/employee/rejoin/reject/${id}`);
        toast.success(res.data.message || `Rejoin request for ${name} rejected.`);
        fetchRequests();
        if (onAction) onAction();
      } catch (err) {
        console.error("Error rejecting request:", err);
        toast.error(err.response?.data?.error || "Failed to reject rejoin request.");
      }
    }
  };

  const getInitials = (name) => {
    return name
      ? name
          .split(" ")
          .map((n) => n[0])
          .join("")
          .toUpperCase()
      : "??";
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "-";
    try {
      return new Date(dateStr).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  if (loading) return null;
  if (requests.length === 0) return null;

  return (
    <section className="overflow-hidden rounded-xl border border-amber-200 bg-white shadow-sm anim-1">
      <div className="flex items-center justify-between gap-3 border-b border-amber-100 bg-amber-50/70 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-600"><IconUserCheck className="h-4 w-4" /></span>
          <div><h3 className="text-xs font-extrabold text-slate-800 sm:text-sm">Rejoin requests</h3><p className="text-[11px] text-slate-500">Review pending employee rejoin dates.</p></div>
        </div>
        <span className="shrink-0 rounded-full border border-amber-200 bg-white px-2.5 py-1 text-[10px] font-bold text-amber-700">{requests.length} pending</span>
      </div>
      <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
        {requests.map((req) => (
          <div key={req.id} className="flex flex-col gap-2.5 px-3 py-2.5 sm:px-4 lg:flex-row lg:items-center lg:gap-4">
            <div className="flex min-w-0 items-center gap-2.5 lg:w-1/4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-xs font-bold text-amber-700">{getInitials(req.name)}</span>
              <div className="min-w-0"><p className="truncate text-xs font-bold text-slate-800" title={req.name}>{req.name}</p><p className="truncate text-[11px] text-slate-500">{req.department || "No Department"} · ID: {req.employeeId}</p></div>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-slate-500 lg:flex-1">
              <span>Rejoin: <strong className="text-amber-700">{formatDate(req.pendingRejoinDate)}</strong></span>
              <span>Deactivated: <strong className="font-semibold text-slate-700">{formatDate(req.deactivationDate)}</strong></span>
              <span>Joined: <strong className="font-semibold text-slate-700">{formatDate(req.earlierJoinedDate)}</strong></span>
              {req.deactivationReason && <span className="break-words">Reason: <strong className="font-semibold text-slate-700">{req.deactivationReason}</strong></span>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={() => handleReject(req.id, req.name)} className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 px-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"><IconX className="h-3.5 w-3.5" />Reject</button>
              <button type="button" onClick={() => handleApprove(req.id, req.name)} className="inline-flex h-8 items-center gap-1 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700"><IconCheck className="h-3.5 w-3.5" />Approve</button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
