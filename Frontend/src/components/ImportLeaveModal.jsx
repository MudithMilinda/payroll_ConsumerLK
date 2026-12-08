import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "components/ui/Dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "components/ui/Table";
import { Button } from "components/ui/Button";
import { CheckCircle2, XCircle, AlertTriangle, Ban, PlusCircle, ListPlus } from "lucide-react";

// Formats decimal day values cleanly: 3 -> "3", 3.5 -> "3.5"
const formatDays = (val) => {
  if (val === undefined || val === null || val === "") return "-";
  const num = Number(val);
  if (Number.isNaN(num)) return "-";
  return Number.isInteger(num) ? num.toString() : num.toFixed(1);
};

// Formats an ISO-ish date string (yyyy-mm-dd) for display; falls back to "-"
const formatDate = (val) => {
  if (!val) return "-";
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString("en-CA");
};

/**
 * Shows the outcome of a bulk leave import — one row per imported record.
 *
 * NOTHING is auto-inserted anymore. On the initial upload every valid row
 * comes back as `readyToImport: true` and just sits there until the admin
 * clicks "Add" on that specific row, or "Add All" to confirm every ready
 * row in one go. Rows whose requested days exceed the employee's remaining
 * balance come back as `needsConfirmation: true` and always need an
 * individual "Import Anyway" or "Skip" decision — "Add All" never touches
 * those, on purpose.
 *
 * Props:
 *  - open: boolean, controls the dialog
 *  - onClose: () => void
 *  - summary: string — the top-level message from the API
 *  - results: array of {
 *      row, employeeId, employee_name, leave_type, status,
 *      start_date, end_date, requested_days, reason,
 *      success, needsConfirmation, readyToImport, skipped, message,
 *      total_days, used_days, remaining_days, isDuplicate
 *    }
 *  - onAddRow: (row, opts?: { force?: boolean }) => Promise<void>
 *      called when admin clicks "Add" (opts.force undefined/false) or
 *      "Import Anyway" (opts.force === true) on a single row
 *  - onAddAll: () => Promise<void>
 *      called when admin clicks "Add All" — parent should confirm-import
 *      every row currently flagged readyToImport
 *  - onSkip: (row) => void — called when admin clicks "Skip" on a warning row
 */
const ImportResultModal = ({
  open,
  onClose,
  summary,
  results = [],
  onAddRow,
  onAddAll,
  onSkip,
}) => {
  const [processingRow, setProcessingRow] = useState(null);
  const [isAddingAll, setIsAddingAll] = useState(false);

  const successCount = results.filter((r) => r.success).length;
  const readyRows = results.filter((r) => r.readyToImport && !r.success);
  const readyCount = readyRows.length;
  const needsReviewCount = results.filter(
    (r) => r.needsConfirmation && !r.success && !r.skipped
  ).length;
  const failCount = results.filter(
    (r) => !r.success && !r.needsConfirmation && !r.readyToImport && !r.skipped
  ).length;

  const anyRowProcessing = processingRow !== null || isAddingAll;

  const handleAdd = async (r, opts = {}) => {
    if (!onAddRow) return;
    setProcessingRow(r.row);
    try {
      await onAddRow(r, opts);
    } finally {
      setProcessingRow(null);
    }
  };

  const handleAddAll = async () => {
    if (!onAddAll || readyCount === 0) return;
    setIsAddingAll(true);
    try {
      await onAddAll();
    } finally {
      setIsAddingAll(false);
    }
  };

  const handleSkip = (r) => {
    onSkip?.(r);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-6xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Leave Import Results</DialogTitle>
          <DialogDescription>
            {summary ||
              `${readyCount} ready to import, ${successCount} imported, ${failCount} failed.`}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4">
          <div className="rounded-xl border border-sky-100 bg-sky-50 px-4 py-3">
            <p className="text-xs font-bold text-sky-700 uppercase tracking-wide">Ready</p>
            <p className="text-2xl font-black text-sky-800">{readyCount}</p>
          </div>
          <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3">
            <p className="text-xs font-bold text-emerald-700 uppercase tracking-wide">Imported</p>
            <p className="text-2xl font-black text-emerald-800">{successCount}</p>
          </div>
          <div className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3">
            <p className="text-xs font-bold text-amber-700 uppercase tracking-wide">Needs Review</p>
            <p className="text-2xl font-black text-amber-800">{needsReviewCount}</p>
          </div>
          <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3">
            <p className="text-xs font-bold text-red-700 uppercase tracking-wide">Failed</p>
            <p className="text-2xl font-black text-red-800">{failCount}</p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
            <p className="text-xs font-bold text-slate-700 uppercase tracking-wide">Total Rows</p>
            <p className="text-2xl font-black text-slate-800">{results.length}</p>
          </div>
        </div>

        <div className="border rounded-xl overflow-auto shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Row</TableHead>
                <TableHead>Employee</TableHead>
                <TableHead>Leave Type</TableHead>
                <TableHead>Start Date</TableHead>
                <TableHead>End Date</TableHead>
                <TableHead>Total Days</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Balance Leave Days</TableHead>
                <TableHead>Result</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {results.length > 0 ? (
                results.map((r, idx) => {
                  const isExhausted =
                    r.success &&
                    r.remaining_days !== null &&
                    r.remaining_days !== undefined &&
                    r.remaining_days <= 0;
                  const isWarning =
                    r.needsConfirmation && !r.success && !r.skipped;
                  const isReady = r.readyToImport && !r.success && !r.skipped;
                  const isSkipped = !!r.skipped;
                  const isRealFailure =
                    !r.success && !isWarning && !isReady && !isSkipped;
                  const isProcessing = processingRow === r.row;

                  return (
                    <TableRow
                      key={idx}
                      className={
                        isWarning
                          ? "bg-amber-50/50"
                          : isReady
                          ? "bg-sky-50/40"
                          : isSkipped
                          ? "bg-slate-50/60"
                          : isRealFailure
                          ? "bg-red-50/40"
                          : ""
                      }
                    >
                      <TableCell className="text-xs text-muted-foreground">{r.row}</TableCell>
                      <TableCell className="font-medium">
                        {r.employee_name
                          ? `${r.employee_name} (${r.employeeId})`
                          : r.employeeId || "-"}
                      </TableCell>
                      <TableCell>{r.leave_type || "-"}</TableCell>
                      <TableCell className="text-xs">{formatDate(r.start_date)}</TableCell>
                      <TableCell className="text-xs">{formatDate(r.end_date)}</TableCell>
                      <TableCell className="font-semibold text-xs">
                        {formatDays(r.requested_days)}
                      </TableCell>
                      <TableCell>
                        <span
                          className={`px-2 py-1 rounded-full text-xs font-medium ${
                            r.status === "approved"
                              ? "bg-green-100 text-green-700"
                              : r.status === "pending"
                              ? "bg-yellow-100 text-yellow-700"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {r.status || "-"}
                        </span>
                      </TableCell>
                      <TableCell>
                        {r.total_days !== null && r.total_days !== undefined ? (
                          <span
                            className={`px-2 py-1 rounded-full text-xs font-bold ${
                              isWarning
                                ? "bg-amber-100 text-amber-800"
                                : isExhausted
                                ? "bg-red-50 text-red-700"
                                : r.remaining_days > 3
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            {isExhausted && !isWarning
                              ? "Balance Exhausted"
                              : `${formatDays(r.remaining_days)} / ${formatDays(r.total_days)} days`}
                          </span>
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell>
                        {r.success ? (
                          <span className="flex items-center gap-1 text-emerald-600 text-xs font-semibold">
                            <CheckCircle2 className="h-4 w-4 shrink-0" /> Success
                          </span>
                        ) : isSkipped ? (
                          <span className="flex items-center gap-1 text-slate-500 text-xs font-semibold">
                            <Ban className="h-4 w-4 shrink-0" /> Skipped
                          </span>
                        ) : isWarning ? (
                          <div className="flex flex-col gap-1.5 max-w-[220px]">
                            <span
                              className="flex items-center gap-1 text-amber-700 text-xs font-semibold"
                              title={r.message}
                            >
                              <AlertTriangle className="h-4 w-4 shrink-0" />
                              {r.isDuplicate ? "Possible duplicate" : "Exceeds balance"}
                            </span>
                            <span className="text-[11px] text-amber-700/80 leading-snug">
                              {r.message}
                            </span>
                            <div className="flex gap-1.5 pt-0.5">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-[11px] border-amber-300 text-amber-800 hover:bg-amber-100"
                                disabled={isProcessing || isAddingAll}
                                onClick={() => handleAdd(r, { force: true })}
                              >
                                {isProcessing ? "..." : "Import Anyway"}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-[11px] text-slate-600 hover:bg-slate-100"
                                disabled={isProcessing || isAddingAll}
                                onClick={() => handleSkip(r)}
                              >
                                Skip
                              </Button>
                            </div>
                          </div>
                        ) : isReady ? (
                          <div className="flex flex-col gap-1.5 max-w-[220px]">
                            <span className="text-[11px] text-sky-700/80 leading-snug">
                              Ready to import
                            </span>
                            <div className="flex gap-1.5 pt-0.5">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-[11px] border-sky-300 text-sky-800 hover:bg-sky-100"
                                disabled={isProcessing || isAddingAll}
                                onClick={() => handleAdd(r)}
                              >
                                {isProcessing ? (
                                  "..."
                                ) : (
                                  <span className="flex items-center gap-1">
                                    <PlusCircle className="h-3.5 w-3.5" /> Add
                                  </span>
                                )}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-[11px] text-slate-600 hover:bg-slate-100"
                                disabled={isProcessing || isAddingAll}
                                onClick={() => handleSkip(r)}
                              >
                                Skip
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <span
                            className="flex items-center gap-1 text-red-600 text-xs font-semibold"
                            title={r.message}
                          >
                            <XCircle className="h-4 w-4 shrink-0" /> {r.message || "Failed"}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                    No results to show.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <div className="flex justify-end items-center gap-2 pt-4">
          <Button
            variant="outline"
            className="border-sky-300 text-sky-800 hover:bg-sky-100"
            disabled={readyCount === 0 || anyRowProcessing}
            onClick={handleAddAll}
          >
            <span className="flex items-center gap-1.5">
              <ListPlus className="h-4 w-4" />
              {isAddingAll ? "Adding..." : `Add All (${readyCount})`}
            </span>
          </Button>
          <Button onClick={onClose}>Close</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ImportResultModal;