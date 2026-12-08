import React, { useState, useEffect, useMemo } from "react";
import axios from "api/axios";
import { toast } from "react-toastify";
import { Button } from "components/ui/Button";
import { Input } from "components/ui/Input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/Table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "components/ui/Select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "components/ui/Card";
import { Combobox } from "components/ui/combobox";
import {
  ArrowRightLeft,
  Search,
  Calendar,
  FileText,
  CheckCircle2,
  Clock,
  XCircle,
  RotateCcw,
  Eye,
  X,
  ArrowRight,
  Copy,
  Check,
  Building2,
} from "lucide-react";

const LeaveTransferTab = () => {
  const [transfers, setTransfers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [employees, setEmployees] = useState([]);

  // Filters
  const currentMonth = (new Date().getMonth() + 1).toString();
  const currentYear = new Date().getFullYear().toString();
  const [selectedMonth, setSelectedMonth] = useState("all");
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedSubstituteId, setSelectedSubstituteId] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");

  // Pagination
  const [entriesPerPage, setEntriesPerPage] = useState("10");
  const [currentPage, setCurrentPage] = useState(1);

  // Detail Modal & Copied state
  const [detailModalItem, setDetailModalItem] = useState(null);
  const [copiedNotes, setCopiedNotes] = useState(false);

  const years = Array.from({ length: 7 }, (_, i) => (Number(currentYear) - i + 1).toString());
  const months = [
    { value: "all", label: "All Months" },
    { value: "1", label: "January" },
    { value: "2", label: "February" },
    { value: "3", label: "March" },
    { value: "4", label: "April" },
    { value: "5", label: "May" },
    { value: "6", label: "June" },
    { value: "7", label: "July" },
    { value: "8", label: "August" },
    { value: "9", label: "September" },
    { value: "10", label: "October" },
    { value: "11", label: "November" },
    { value: "12", label: "December" },
  ];

  const fetchTransfers = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("authToken");
      const params = {};
      if (selectedMonth !== "all") params.month = selectedMonth;
      if (selectedYear) params.year = selectedYear;
      if (selectedSubstituteId !== "all") params.transfer_to_employee_id = selectedSubstituteId;
      if (selectedStatus !== "all") params.status = selectedStatus;
      if (searchTerm.trim()) params.search = searchTerm.trim();

      const res = await axios.get("/leave/transfers", {
        headers: { Authorization: `Bearer ${token}` },
        params,
      });
      setTransfers(res.data || []);
    } catch (err) {
      console.error("Error fetching leave transfers:", err);
      toast.error("Failed to load leave transfer records");
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployees = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const res = await axios.get("/employee?status=active", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setEmployees(res.data || []);
    } catch (err) {
      console.error("Error loading employees for filter:", err);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  useEffect(() => {
    fetchTransfers();
  }, [selectedMonth, selectedYear, selectedSubstituteId, selectedStatus]);

  const handleResetFilters = () => {
    setSelectedMonth("all");
    setSelectedYear(currentYear);
    setSelectedSubstituteId("all");
    setSelectedStatus("all");
    setSearchTerm("");
    setCurrentPage(1);
  };

  // Client-side search for instantaneous feedback
  const filteredTransfers = useMemo(() => {
    if (!searchTerm.trim()) return transfers;
    const term = searchTerm.toLowerCase();
    return transfers.filter((t) => {
      const fromName = (t.employee_name || "").toLowerCase();
      const fromCode = (t.employee_code || "").toLowerCase();
      const toName = (t.transfer_to_name || "").toLowerCase();
      const toCode = (t.transfer_to_code || "").toLowerCase();
      const leaveType = (t.leave_type || "").toLowerCase();
      const notes = (t.work_transfer_notes || "").toLowerCase();
      const reason = (t.reason || "").toLowerCase();
      return (
        fromName.includes(term) ||
        fromCode.includes(term) ||
        toName.includes(term) ||
        toCode.includes(term) ||
        leaveType.includes(term) ||
        notes.includes(term) ||
        reason.includes(term)
      );
    });
  }, [transfers, searchTerm]);

  // Pagination calculation
  const entries = parseInt(entriesPerPage, 10);
  const totalPages = Math.ceil(filteredTransfers.length / entries) || 1;
  const start = (currentPage - 1) * entries;
  const paginatedTransfers = filteredTransfers.slice(start, start + entries);

  const formatDayType = (type) => {
    if (type === "half_morning") return "Half Day (Morning)";
    if (type === "half_afternoon") return "Half Day (Afternoon)";
    return "Full Day";
  };

  const handleCopyNotes = (text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedNotes(true);
    toast.success("Handover instructions copied to clipboard!");
    setTimeout(() => setCopiedNotes(false), 2000);
  };

  return (
    <Card className="shadow-lg border border-gray-200 bg-white rounded-3xl">
      <CardHeader className="pb-4 border-b border-gray-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-md flex-shrink-0">
              <ArrowRightLeft className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-2xl font-bold text-gray-900">
                Leave Work Transfer Records
              </CardTitle>
              <CardDescription className="text-xs text-gray-500 mt-0.5">
                Overview of work handover assignments between employees on leave and their designated substitutes.
              </CardDescription>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              {transfers.length} Total Transfer{transfers.length === 1 ? "" : "s"}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchTransfers}
              className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 hover:text-blue-600 rounded-xl h-9"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-blue-600" : ""}`} />
              <span>Refresh</span>
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-6 space-y-5">
        {/* ================= FILTER & SEARCH BAR ================= */}
        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {/* Month */}
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                Leave Month
              </label>
              <Select
                value={selectedMonth}
                onValueChange={(val) => {
                  setSelectedMonth(val);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="w-full bg-white border-gray-300 h-9 text-xs rounded-xl">
                  <SelectValue placeholder="Month" />
                </SelectTrigger>
                <SelectContent>
                  {months.map((m) => (
                    <SelectItem key={m.value} value={m.value} className="text-xs">
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Year */}
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                Leave Year
              </label>
              <Select
                value={selectedYear}
                onValueChange={(val) => {
                  setSelectedYear(val);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="w-full bg-white border-gray-300 h-9 text-xs rounded-xl">
                  <SelectValue placeholder="Year" />
                </SelectTrigger>
                <SelectContent>
                  {years.map((y) => (
                    <SelectItem key={y} value={y} className="text-xs">
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Status */}
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                Leave Status
              </label>
              <Select
                value={selectedStatus}
                onValueChange={(val) => {
                  setSelectedStatus(val);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="w-full bg-white border-gray-300 h-9 text-xs rounded-xl">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">All Statuses</SelectItem>
                  <SelectItem value="pending" className="text-xs">Pending</SelectItem>
                  <SelectItem value="approved" className="text-xs">Approved</SelectItem>
                  <SelectItem value="rejected" className="text-xs">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Covering Substitute Filter */}
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                Covering Substitute
              </label>
              <Combobox
                value={selectedSubstituteId === "all" ? "" : selectedSubstituteId}
                onChange={(val) => {
                  setSelectedSubstituteId(val || "all");
                  setCurrentPage(1);
                }}
                placeholder="All Substitutes"
                options={[
                  { value: "", label: "All Substitutes" },
                  ...employees.map((e) => ({
                    value: e.id.toString(),
                    label: `${e.name} (${e.employeeId})`,
                  })),
                ]}
                className="w-full bg-white border-gray-300 h-9 text-xs"
              />
            </div>

            {/* Reset */}
            <div className="flex items-end">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="w-full h-9 text-xs font-semibold text-gray-600 hover:text-gray-900 border border-gray-300 bg-white hover:bg-gray-100 rounded-xl"
              >
                <RotateCcw className="h-3 w-3 mr-1.5" />
                Reset Filters
              </Button>
            </div>
          </div>

          {/* Search & Entries */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-200">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3.5 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search employee, substitute, tasks..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-10 pr-8 h-9 text-xs bg-white border-gray-300 rounded-xl w-full focus:ring-2 focus:ring-blue-500"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <span className="text-xs text-gray-500">Show</span>
              <Select
                value={entriesPerPage}
                onValueChange={(v) => {
                  setEntriesPerPage(v);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="w-16 h-8 text-xs bg-white rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["5", "10", "25", "50"].map((v) => (
                    <SelectItem key={v} value={v} className="text-xs">
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-xs text-gray-500">entries</span>
            </div>
          </div>
        </div>

        {/* ================= TABLE ================= */}
        <div className="border border-gray-200 rounded-2xl overflow-hidden shadow-sm bg-white">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="text-xs font-bold text-gray-700 py-3.5">
                    Transferred By
                  </TableHead>
                  <TableHead className="text-xs font-bold text-gray-700 py-3.5">
                    Transferred To (Substitute)
                  </TableHead>
                  <TableHead className="text-xs font-bold text-gray-700 py-3.5">
                    Applied On
                  </TableHead>
                  <TableHead className="text-xs font-bold text-gray-700 py-3.5">
                    Start Date
                  </TableHead>
                  <TableHead className="text-xs font-bold text-gray-700 py-3.5">
                    End Date
                  </TableHead>
                  <TableHead className="text-xs font-bold text-gray-700 py-3.5">
                    Total Days
                  </TableHead>
                  <TableHead className="text-xs font-bold text-gray-700 py-3.5">
                    Leave Type
                  </TableHead>
                  <TableHead className="text-xs font-bold text-gray-700 py-3.5">
                    Handover Tasks
                  </TableHead>
                  <TableHead className="text-xs font-bold text-gray-700 py-3.5 text-center">
                    Status
                  </TableHead>
                  <TableHead className="text-xs font-bold text-gray-700 py-3.5 text-center">
                    Action
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-12">
                      <div className="flex flex-col items-center justify-center gap-2 text-gray-500">
                        <RotateCcw className="h-6 w-6 animate-spin text-blue-600" />
                        <span className="text-sm font-medium">Loading transfer records...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedTransfers.length > 0 ? (
                  paginatedTransfers.map((item) => (
                    <TableRow key={item.id} className="hover:bg-blue-50/40 transition-colors">
                      {/* Transferred By */}
                      <TableCell className="py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center flex-shrink-0">
                            {(item.employee_name || "A").charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-gray-900 text-xs">
                              {item.employee_name}
                            </div>
                            <div className="text-[11px] text-gray-500 font-mono">
                              ({item.employee_code})
                              {item.employee_department && (
                                <span className="text-gray-400 font-sans ml-1">• {item.employee_department}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      {/* Transferred To */}
                      <TableCell className="py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center justify-center flex-shrink-0">
                            {(item.transfer_to_name || "S").charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-gray-900 text-xs">
                              {item.transfer_to_name || "Unassigned"}
                            </div>
                            <div className="text-[11px] text-emerald-700 font-mono">
                              ({item.transfer_to_code})
                              {item.transfer_to_department && (
                                <span className="text-gray-400 font-sans ml-1">• {item.transfer_to_department}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      {/* Applied On */}
                      <TableCell className="py-3 text-xs text-gray-600">
                        {new Date(item.applied_on).toLocaleDateString("en-CA")}
                      </TableCell>

                      {/* Start Date */}
                      <TableCell className="py-3 text-xs font-medium text-gray-800">
                        {new Date(item.start_date).toLocaleDateString("en-CA")}
                      </TableCell>

                      {/* End Date */}
                      <TableCell className="py-3 text-xs font-medium text-gray-800">
                        {new Date(item.end_date).toLocaleDateString("en-CA")}
                      </TableCell>

                      {/* Total Days & Day Type */}
                      <TableCell className="py-3 text-xs">
                        <span className="font-bold text-gray-900">{item.total_days}</span>
                        <span className="text-[11px] text-gray-500 block">
                          {formatDayType(item.day_type)}
                        </span>
                      </TableCell>

                      {/* Leave Type */}
                      <TableCell className="py-3">
                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 inline-block">
                          {item.leave_type}
                        </span>
                      </TableCell>

                      {/* Handover Tasks */}
                      <TableCell className="py-3 max-w-xs">
                        {item.work_transfer_notes ? (
                          <div
                            className="text-xs text-gray-700 line-clamp-2 bg-slate-50 p-2 rounded-lg border border-slate-200"
                            title={item.work_transfer_notes}
                          >
                            {item.work_transfer_notes}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400 italic">No notes</span>
                        )}
                      </TableCell>

                      {/* Status */}
                      <TableCell className="py-3 text-center">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${
                            item.status === "approved"
                              ? "bg-green-100 text-green-700 border border-green-200"
                              : item.status === "pending"
                              ? "bg-yellow-100 text-yellow-700 border border-yellow-200"
                              : "bg-red-100 text-red-700 border border-red-200"
                          }`}
                        >
                          {item.status === "approved" && <CheckCircle2 className="h-3 w-3" />}
                          {item.status === "pending" && <Clock className="h-3 w-3" />}
                          {item.status === "rejected" && <XCircle className="h-3 w-3" />}
                          {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                        </span>
                      </TableCell>

                      {/* Action */}
                      <TableCell className="py-3 text-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDetailModalItem(item)}
                          title="View Full Handover Details"
                          className="h-8 w-8 p-0 rounded-full hover:bg-blue-100 text-blue-600"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-12 text-gray-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <ArrowRightLeft className="h-7 w-7 text-gray-400" />
                        <p className="font-semibold text-gray-700">No leave transfer records found.</p>
                        <p className="text-xs text-gray-400">
                          {searchTerm || selectedMonth !== "all" || selectedSubstituteId !== "all" || selectedStatus !== "all"
                            ? "Try adjusting your filters above."
                            : "No leaves have been requested with work transfer."}
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        {/* ================= PAGINATION ================= */}
        {filteredTransfers.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-600 pt-2">
            <div>
              Showing <span className="font-semibold text-gray-800">{start + 1}</span> to{" "}
              <span className="font-semibold text-gray-800">
                {Math.min(start + entries, filteredTransfers.length)}
              </span>{" "}
              of <span className="font-semibold text-gray-800">{filteredTransfers.length}</span> entries
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="h-8 px-3 text-xs rounded-lg"
                >
                  Previous
                </Button>
                <span className="px-2 text-gray-700 font-medium">
                  Page {currentPage} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="h-8 px-3 text-xs rounded-lg"
                >
                  Next
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>

      {/* ================= DETAILS MODAL ================= */}
      {detailModalItem && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex justify-center items-center p-4 animate-fadeIn"
          onClick={() => setDetailModalItem(null)}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden border border-gray-100"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-5 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/20 rounded-xl backdrop-blur-md">
                  <ArrowRightLeft className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base">Work Handover Overview</h3>
                  <p className="text-xs text-blue-100">
                    Leave Record #{detailModalItem.id} • Applied {new Date(detailModalItem.applied_on).toLocaleDateString("en-CA")}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setDetailModalItem(null)}
                className="p-1 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Delegation Flow */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-gray-500 block mb-1">
                      Applicant (On Leave)
                    </span>
                    <p className="text-xs font-bold text-gray-900">{detailModalItem.employee_name}</p>
                    <p className="text-[11px] text-gray-500 font-mono">ID: {detailModalItem.employee_code}</p>
                    {detailModalItem.employee_department && (
                      <p className="text-[10px] text-gray-400 mt-0.5">{detailModalItem.employee_department}</p>
                    )}
                  </div>

                  <div className="flex flex-col items-center">
                    <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-sm">
                      <ArrowRight className="h-3.5 w-3.5" />
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] font-bold uppercase text-emerald-600 block mb-1">
                      Covering Colleague
                    </span>
                    <p className="text-xs font-bold text-gray-900">{detailModalItem.transfer_to_name}</p>
                    <p className="text-[11px] text-emerald-700 font-mono">ID: {detailModalItem.transfer_to_code}</p>
                    {detailModalItem.transfer_to_department && (
                      <p className="text-[10px] text-gray-400 mt-0.5">{detailModalItem.transfer_to_department}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Status and Type Pills */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-100">
                  <span className="text-[10px] font-bold uppercase text-blue-900 block">Leave Type</span>
                  <p className="text-xs font-bold text-blue-700 mt-0.5">{detailModalItem.leave_type}</p>
                </div>

                <div className="p-3 bg-indigo-50/60 rounded-xl border border-indigo-100">
                  <span className="text-[10px] font-bold uppercase text-indigo-900 block">Duration</span>
                  <p className="text-xs font-bold text-indigo-700 mt-0.5">
                    {detailModalItem.total_days} Day{Number(detailModalItem.total_days) > 1 ? "s" : ""}
                  </p>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-gray-500 block">Status</span>
                  <p className="text-xs font-bold text-gray-900 mt-0.5 capitalize">{detailModalItem.status}</p>
                </div>
              </div>

              {/* Date Interval */}
              <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-gray-800">
                <Calendar className="h-3.5 w-3.5 text-blue-600 flex-shrink-0" />
                <span>
                  <strong>{new Date(detailModalItem.start_date).toLocaleDateString("en-CA")}</strong> to{" "}
                  <strong>{new Date(detailModalItem.end_date).toLocaleDateString("en-CA")}</strong> ({formatDayType(detailModalItem.day_type)})
                </span>
              </div>

              {/* Reason */}
              <div>
                <label className="text-[11px] font-bold uppercase text-gray-500 block mb-1">
                  Reason for Leave
                </label>
                <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 text-xs text-gray-800">
                  {detailModalItem.reason || "No reason specified."}
                </div>
              </div>

              {/* Tasks & Instructions */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold uppercase text-blue-700 flex items-center gap-1">
                    <FileText className="h-3.5 w-3.5" />
                    Handover Tasks & Instructions
                  </label>
                  {detailModalItem.work_transfer_notes && (
                    <button
                      onClick={() => handleCopyNotes(detailModalItem.work_transfer_notes)}
                      className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1"
                    >
                      {copiedNotes ? <Check className="h-3 w-3 text-green-600" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedNotes ? "Copied" : "Copy Notes"}</span>
                    </button>
                  )}
                </div>
                <div className="p-3.5 bg-gradient-to-br from-blue-50/50 to-indigo-50/30 rounded-xl border border-blue-200 text-xs text-gray-800 whitespace-pre-wrap leading-relaxed">
                  {detailModalItem.work_transfer_notes || (
                    <span className="text-gray-400 italic">No specific tasks or instructions were entered.</span>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end">
              <Button
                variant="outline"
                onClick={() => setDetailModalItem(null)}
                className="px-5 py-2 text-xs font-semibold rounded-xl"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
};

export default LeaveTransferTab;