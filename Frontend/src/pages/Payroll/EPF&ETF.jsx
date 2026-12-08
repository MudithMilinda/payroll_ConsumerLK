// src/pages/EPFandETF.jsx
import React, { useState, useEffect, useMemo, useCallback } from "react";
import { usePageHeader } from "components/AppPageHeader";
import axios from "api/axios";
import { toast, ToastContainer } from "react-toastify";
import { format } from "date-fns";
import {
    Search,
    AlertCircle,
    Calendar,
    CheckCircle2,
    Loader2,
    RotateCcw,
    Save,
} from "lucide-react";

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
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "components/ui/Card";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "components/ui/Select";
import { Badge } from "components/ui/Badge";
import { cn } from "lib/utils";
import usePermissions from "hooks/usePermissions";

const MONTHS = [
    { value: 1,  label: "January"   },
    { value: 2,  label: "February"  },
    { value: 3,  label: "March"     },
    { value: 4,  label: "April"     },
    { value: 5,  label: "May"       },
    { value: 6,  label: "June"      },
    { value: 7,  label: "July"      },
    { value: 8,  label: "August"    },
    { value: 9,  label: "September" },
    { value: 10, label: "October"   },
    { value: 11, label: "November"  },
    { value: 12, label: "December"  },
];

const currentYear = new Date().getFullYear();
const YEARS = Array.from({ length: 6 }, (_, i) => currentYear - 2 + i);

// ---------------------------------------------------------------------------
// Helper: month-difference between an employee's "EPF Applicable From" month
// and the month/year currently being viewed. Negative → the viewed month is
// BEFORE the employee's EPF start month, so EPF/ETF must not apply yet.
// Mirrors the same logic used server-side in the payroll /generate route.
// ---------------------------------------------------------------------------
function getEpfApplicableMonthIndex(applicableFrom, targetMonth, targetYear) {
    if (!applicableFrom) return null; // no restriction configured for this employee

    let startYear;
    let startMonthIndex;
    if (typeof applicableFrom === "string") {
        const [yearPart, monthPart] = applicableFrom.split("-").map(Number);
        startYear = yearPart;
        startMonthIndex = (monthPart || 1) - 1;
    } else {
        const startDate = new Date(applicableFrom);
        if (Number.isNaN(startDate.getTime())) return null;
        startYear = startDate.getFullYear();
        startMonthIndex = startDate.getMonth();
    }

    if (!Number.isFinite(startYear) || !Number.isFinite(startMonthIndex)) return null;

    const startMonth = new Date(startYear, startMonthIndex, 1);
    const targetDate  = new Date(Number(targetYear), Number(targetMonth) - 1, 1);

    return (
        (targetDate.getFullYear() - startMonth.getFullYear()) * 12 +
        (targetDate.getMonth() - startMonth.getMonth())
    );
}

// True when this employee's "EPF Applicable From" month is set and is later
// than the month currently being viewed.
function isEpfNotYetApplicable(emp, targetMonth, targetYear) {
    if (!emp.epf_applicable_month) return false;
    const idx = getEpfApplicableMonthIndex(emp.epf_applicable_month, targetMonth, targetYear);
    return idx !== null && idx < 0;
}

// "2025-06" / "2025-06-01" → "Jun 2025", for the on-screen badge.
function formatApplicableMonth(value) {
    if (!value) return "";
    const [yearPart, monthPart] = String(value).split("-").map(Number);
    if (!yearPart || !monthPart) return String(value);
    return format(new Date(yearPart, monthPart - 1, 1), "MMM yyyy");
}

// ---------------------------------------------------------------------------
// Helper: calculate EPF/ETF for one employee
// overrideBase: if provided, skip salary-type formula and use this value directly
// targetMonth/targetYear: the payroll month/year currently being viewed — used
// to gate contributions against epf_applicable_month.
// ---------------------------------------------------------------------------
function calcEpfEtf(emp, workedDays, absentDeduction, overrideBase = null, targetMonth = null, targetYear = null) {
    // ── Non-EPF employee, or EPF not yet applicable for this month: contributions are always zero ──
    if (Number(emp.epf_active) === 0 || isEpfNotYetApplicable(emp, targetMonth, targetYear)) {
        return {
            payableBasic:      0,
            epfEmployee:       0,
            epfEmployer:       0,
            etfEmployer:       0,
            totalContribution: 0,
            netPayable:        0,
        };
    }

    const basic      = Number(emp.basic_salary) || 0;
    const wd         = workedDays        ?? 0;
    const absent     = absentDeduction   ?? 0;
    const salaryType = emp.salary_type   || "Monthly";

    let payableBasic;

    if (overrideBase !== null && overrideBase !== undefined) {
        // Manual override — use directly, bypass salary-type formula
        payableBasic = Math.max(0, Number(overrideBase));
    } else {
        payableBasic = 0;
        switch (salaryType) {
            case "Monthly":
                payableBasic = Math.max(0, (Number(emp.base_amount) || basic) - absent);
                break;
            case "Daily":
                payableBasic = (Number(emp.daily_rate) || 0) * wd;
                break;
            case "Shift":
                payableBasic = (Number(emp.shift_rate) || 0) * wd;
                break;
            case "Hybrid": {
                const base      = Number(emp.base_amount)    || 0;
                const baseDays  = Number(emp.base_days)      || 0;
                const extraRate = Number(emp.extra_day_rate) || 0;
                const extraDays = Math.max(0, wd - baseDays);
                payableBasic = base + extraRate * extraDays;
                break;
            }
            default:
                payableBasic = basic;
        }
    }

    const epfEmployee      = payableBasic * 0.08;
    const epfEmployer      = payableBasic * 0.12;
    const etfEmployer      = payableBasic * 0.03;
    const netPayable       = Math.max(0, payableBasic - epfEmployee);

    return {
        payableBasic:      Math.round(payableBasic),
        epfEmployee:       Math.round(epfEmployee),
        epfEmployer:       Math.round(epfEmployer),
        etfEmployer:       Math.round(etfEmployer),
        totalContribution: Math.round(epfEmployee + epfEmployer + etfEmployer),
        netPayable:        Math.round(netPayable),
    };
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
const EPFandETF = () => {
    const { canEdit } = usePermissions();
    const canEditEpfEtf = canEdit("epf_etf");
    const [employees,          setEmployees]          = useState([]);
    const [selectedMonth,      setSelectedMonth]      = useState(new Date().getMonth() + 1);
    const [selectedYear,       setSelectedYear]       = useState(currentYear);
    const [search,             setSearch]             = useState("");
    const [selectedDepartment, setSelectedDepartment] = useState("all");

    // workedDays  : { [employeeId]: number }  — read-only, from attendance
    // absentAmt   : { [employeeId]: number }  — read-only, from late_absent_records
    // manualBase  : { [employeeId]: number }  — optional manual override of Basic Base
    const [workedDays,    setWorkedDays]    = useState({});
    const [absentAmt,     setAbsentAmt]     = useState({});
    const [manualBase,    setManualBase]    = useState({});

    const [loading,          setLoading]          = useState(false);
    const [autoSaveStatus,   setAutoSaveStatus]   = useState("idle"); // idle | saving | saved | error
    const [lastSaved,        setLastSaved]        = useState(null);
    const [salaryPeriod,     setSalaryPeriod]     = useState(null);
    const [selectedPeriod,   setSelectedPeriod]   = useState(null);
    const [departments,      setDepartments]      = useState([]);
    const [requiresEpfBranchAccess, setRequiresEpfBranchAccess] = useState(false);

    // -----------------------------------------------------------------------
    // Static data fetches
    // -----------------------------------------------------------------------
    useEffect(() => {
        axios.get("/company/salary-period-current")
            .then(res => {
                const p = res.data.data;
                setSalaryPeriod(p);
                if (p) { setSelectedMonth(p.month); setSelectedYear(p.year); }
            })
            .catch(err => console.error("Failed to fetch salary period:", err));
    }, []);

    useEffect(() => {
        axios.get("/departments")
            .then(res => setDepartments(res.data || []))
            .catch(err => console.error("Failed to fetch departments:", err));
    }, []);

    // -----------------------------------------------------------------------
    // Salary period for selected month/year
    // -----------------------------------------------------------------------
    useEffect(() => {
        if (!selectedMonth || !selectedYear) return;
        axios.get(`/company/salary-period/${selectedMonth}/${selectedYear}`)
            .then(res => setSelectedPeriod(res.data.data))
            .catch(err => console.error("Failed to fetch period for month:", err));
    }, [selectedMonth, selectedYear]);

    // -----------------------------------------------------------------------
    // Days in period
    // -----------------------------------------------------------------------
    const daysInPeriod = useMemo(() => {
        const p = selectedPeriod || salaryPeriod;
        if (p) {
            const start = new Date(p.period_start);
            const end   = new Date(p.period_end);
            return Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1;
        }
        return new Date(selectedYear, selectedMonth, 0).getDate();
    }, [selectedPeriod, salaryPeriod, selectedYear, selectedMonth]);

    // -----------------------------------------------------------------------
    // Fetch employee salary configs (once — doesn't change per period)
    // NOTE: this expects /basicsalary/current to also return each employee's
    // `epf_applicable_month` field (same column as on the employees table) —
    // without it, the EPF-start-month gating below can't take effect.
    // -----------------------------------------------------------------------
    useEffect(() => {
        setLoading(true);
        axios.get("/my-branch-feature-access?feature=epf_etf")
            .then(access => {
                if (access.data?.scoped && !(access.data?.branchIds || []).length) {
                    setEmployees([]);
                    setRequiresEpfBranchAccess(true);
                    return null;
                }
                setRequiresEpfBranchAccess(false);
                return axios.get("/basicsalary/epf-etf-current");
            })
            .then(res => { if (res) setEmployees(res.data); })
            .catch(err => { console.error("Failed to load employees:", err); toast.error("Failed to load employee salary data"); })
            .finally(() => setLoading(false));
    }, []);

    // -----------------------------------------------------------------------
    // Auto-fetch + auto-save on every load
    // Flow:
    //   1. Read saved contributions → restore is_manual_override=1 rows into manualBase
    //   2. Fetch fresh normal_shifts from attendance_day_type_summary
    //   3. Upsert to DB — manual rows keep their base; auto rows recalculate
    // -----------------------------------------------------------------------
    useEffect(() => {
        if (!selectedMonth || !selectedYear || employees.length === 0) return;

        const run = async () => {
            setLoading(true);
            setAutoSaveStatus("saving");
            try {
                // ── Step 1: Restore manual overrides from DB ─────────────────────
                // Any row with is_manual_override = 1 must not be overwritten by
                // attendance recalculation — its contribution_base goes into manualBase.
                const savedRes = await axios.get(
                    `/contributions/monthly?year=${selectedYear}&month=${selectedMonth}`
                );
                const restoredManual = {};
                if (savedRes.data?.length > 0) {
                    savedRes.data.forEach(rec => {
                        if (rec.is_manual_override === 1 || rec.is_manual_override === true) {
                            restoredManual[rec.employee_id] = Number(rec.contribution_base);
                        }
                    });
                }
                // Merge with any in-memory overrides the user set this session
                // (in-memory wins over DB if both exist)
                setManualBase(prev => ({ ...restoredManual, ...prev }));
                const effectiveManual = { ...restoredManual, ...manualBase };

                // ── Step 2: Fetch fresh attendance data ──────────────────────────
                let summaryUrl = `/contributions/attendance-summary?year=${selectedYear}&month=${selectedMonth}`;
                if (selectedPeriod) {
                    summaryUrl = `/contributions/attendance-summary?dateFrom=${selectedPeriod.period_start}&dateTo=${selectedPeriod.period_end}`;
                }

                const summaryRes = await axios.get(summaryUrl);
                const summary    = summaryRes.data || {};

                const wd = {}, ad = {};
                employees.forEach(emp => {
                    const empId   = emp.employee_id;
                    const empData = summary[empId] || {};
                    // normal_shifts from attendance_day_type_summary (Mon-Sat non-holiday)
                    wd[empId] = Number(empData.worked_shifts || 0);
                    // absent deduction from late_absent_records
                    ad[empId] = Number(empData.total_absent_amount || 0);
                });

                setWorkedDays(wd);
                setAbsentAmt(ad);

                // ── Step 3: Upsert to DB with correct is_manual_override flag ────
                // Manual rows → use saved/in-memory base, flag = 1
                // Auto rows   → recalculate from attendance, flag = 0
                const payload = employees.map(emp => {
                    const empId   = emp.employee_id;
                    const override = effectiveManual[empId] ?? null;
                    const isManual = override !== null && override !== undefined;
                    const calc = calcEpfEtf(emp, wd[empId], ad[empId], override, selectedMonth, selectedYear);
                    return {
                        employee_id:        empId,
                        year:               selectedYear,
                        month:              selectedMonth,
                        basic_salary:       emp.basic_salary,
                        worked_days:        wd[empId] ?? 0,
                        absent_amount:      ad[empId] ?? 0,
                        late_amount:        0,
                        contribution_base:  calc.payableBasic,
                        epf_employee:       calc.epfEmployee,
                        epf_employer:       calc.epfEmployer,
                        etf_employer:       calc.etfEmployer,
                        net_payable:        calc.netPayable,
                        is_manual_override: isManual ? 1 : 0,
                    };
                });

                // Viewing EPF/ETF must not write contribution records. Only an
                // EPF & ETF editor may persist recalculated/manual values.
                if (canEditEpfEtf) {
                    await axios.post("/contributions/monthly", { records: payload });
                    setLastSaved(new Date());
                    setAutoSaveStatus("saved");
                } else {
                    setAutoSaveStatus("idle");
                }

            } catch (err) {
                console.error("EPF/ETF auto-load error:", err);
                toast.error("Could not load attendance data");
                setAutoSaveStatus("error");
            } finally {
                setLoading(false);
            }
        };

        run();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedMonth, selectedYear, employees, daysInPeriod, selectedPeriod, canEditEpfEtf]);


    // -----------------------------------------------------------------------
    // Derived data
    // -----------------------------------------------------------------------
    const filteredEmployees = useMemo(() => {
        let list = employees;
        if (selectedDepartment !== "all") {
            list = list.filter(e => String(e.department_id) === String(selectedDepartment));
        }
        if (search.trim()) {
            const term = search.toLowerCase();
            list = list.filter(
                e =>
                    e.employee_name?.toLowerCase().includes(term) ||
                    e.employee_id?.toLowerCase().includes(term)   ||
                    e.salary_type?.toLowerCase().includes(term)   ||
                    e.epfNo?.toLowerCase().includes(term)
            );
        }
        return list;
    }, [employees, search, selectedDepartment]);

    const grandTotals = useMemo(() =>
        filteredEmployees.reduce(
            (acc, emp) => {
                const c = calcEpfEtf(
                    emp,
                    workedDays[emp.employee_id],
                    absentAmt[emp.employee_id],
                    manualBase[emp.employee_id] ?? null,
                    selectedMonth,
                    selectedYear
                );
                acc.payableBasic      += c.payableBasic;
                acc.epfEmployee       += c.epfEmployee;
                acc.epfEmployer       += c.epfEmployer;
                acc.etfEmployer       += c.etfEmployer;
                acc.totalContribution += c.totalContribution;
                acc.netPayable        += c.netPayable;
                return acc;
            },
            { payableBasic: 0, epfEmployee: 0, epfEmployer: 0, etfEmployer: 0, totalContribution: 0, netPayable: 0 }
        ),
        [filteredEmployees, workedDays, absentAmt, manualBase, daysInPeriod, selectedMonth, selectedYear]
    );

    // Derived: has the user overridden any Basic Base value?
    const hasOverrides = Object.keys(manualBase).some(
        k => manualBase[k] !== null && manualBase[k] !== undefined
    );

    // -----------------------------------------------------------------------
    // Manual Base override handlers
    // -----------------------------------------------------------------------
    const handleBaseChange = (empId, value) => {
        if (!canEditEpfEtf) return;
        const num = value === "" ? null : Math.max(0, Number(value));
        setManualBase(prev => ({ ...prev, [empId]: num }));
    };

    const handleBaseReset = async (empId) => {
        if (!canEditEpfEtf) return;
        // 1. Clear from memory immediately (UI reverts to auto value at once)
        setManualBase(prev => {
            const next = { ...prev };
            delete next[empId];
            return next;
        });

        // 2. Persist the reset to DB: recalculate from attendance and set is_manual_override = 0
        try {
            const emp = employees.find(e => e.employee_id === empId);
            if (!emp) return;

            const calc = calcEpfEtf(emp, workedDays[empId] ?? 0, absentAmt[empId] ?? 0, null, selectedMonth, selectedYear);

            await axios.post("/contributions/monthly", {
                records: [{
                    employee_id:        empId,
                    year:               selectedYear,
                    month:              selectedMonth,
                    basic_salary:       emp.basic_salary,
                    worked_days:        workedDays[empId] ?? 0,
                    absent_amount:      absentAmt[empId]  ?? 0,
                    late_amount:        0,
                    contribution_base:  calc.payableBasic,
                    epf_employee:       calc.epfEmployee,
                    epf_employer:       calc.epfEmployer,
                    etf_employer:       calc.etfEmployer,
                    net_payable:        calc.netPayable,
                    is_manual_override: 0,   // ← cleared
                }]
            });
            setLastSaved(new Date());
            setAutoSaveStatus("saved");
            toast.success("Override cleared — reverted to auto-calculation");
        } catch (err) {
            console.error("Reset save error:", err);
            toast.error("Could not save reset to database");
        }
    };

    const saveOverrides = async () => {
        try {
            setAutoSaveStatus("saving");
            const payload = employees.map(emp => {
                const empId   = emp.employee_id;
                const override = manualBase[empId] ?? null;
                const isManual = override !== null && override !== undefined;
                const calc = calcEpfEtf(
                    emp,
                    workedDays[empId] ?? 0,
                    absentAmt[empId]  ?? 0,
                    override,
                    selectedMonth,
                    selectedYear
                );
                return {
                    employee_id:        empId,
                    year:               selectedYear,
                    month:              selectedMonth,
                    basic_salary:       emp.basic_salary,
                    worked_days:        workedDays[empId] ?? 0,
                    absent_amount:      absentAmt[empId]  ?? 0,
                    late_amount:        0,
                    contribution_base:  calc.payableBasic,
                    epf_employee:       calc.epfEmployee,
                    epf_employer:       calc.epfEmployer,
                    etf_employer:       calc.etfEmployer,
                    net_payable:        calc.netPayable,
                    is_manual_override: isManual ? 1 : 0,  // 1 = manual, 0 = auto
                };
            });
            await axios.post("/contributions/monthly", { records: payload });
            setLastSaved(new Date());
            setAutoSaveStatus("saved");
            toast.success("Manual overrides saved successfully");
        } catch (err) {
            console.error("Save overrides error:", err);
            toast.error("Failed to save overrides");
            setAutoSaveStatus("error");
        }
    };

    // -----------------------------------------------------------------------
    // Status indicator
    // -----------------------------------------------------------------------
    const StatusBadge = () => {
        if (loading || autoSaveStatus === "saving") {
            return (
                <Badge variant="secondary" className="flex items-center gap-1 bg-yellow-50 text-yellow-700 border-yellow-200 w-fit">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Auto-saving…
                </Badge>
            );
        }
        if (autoSaveStatus === "saved" && lastSaved) {
            return (
                <Badge variant="secondary" className="flex items-center gap-1 bg-green-50 text-green-700 border-green-200 w-fit">
                    <CheckCircle2 className="h-3 w-3" />
                    Saved {format(lastSaved, "dd MMM yyyy 'at' hh:mm a")}
                </Badge>
            );
        }
        if (autoSaveStatus === "error") {
            return (
                <Badge variant="secondary" className="flex items-center gap-1 bg-red-50 text-red-700 border-red-200 w-fit">
                    <AlertCircle className="h-3 w-3" />
                    Auto-save failed
                </Badge>
            );
        }
        return null;
    };

    usePageHeader(
        {
            badge: !requiresEpfBranchAccess ? (
                <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary" className="flex items-center gap-1 font-medium bg-blue-50 text-blue-700 border border-blue-200 text-xs">
                        <Calendar className="h-3.5 w-3.5" />
                        <span>
                            {selectedPeriod?.period_start || salaryPeriod?.period_start || "N/A"} to {selectedPeriod?.period_end || salaryPeriod?.period_end || "N/A"} ({daysInPeriod} days)
                        </span>
                    </Badge>
                    <StatusBadge />
                </div>
            ) : null,
            actions: !requiresEpfBranchAccess ? (
                <div className="flex flex-wrap items-center gap-2">
                    <Select value={selectedMonth.toString()} onValueChange={v => setSelectedMonth(Number(v))}>
                        <SelectTrigger className="w-36 h-9 border-[1.5px] border-blue-300 bg-blue-50 text-slate-900 font-semibold hover:bg-blue-100/70 hover:border-blue-400">
                            <SelectValue placeholder="Month" />
                        </SelectTrigger>
                        <SelectContent>
                            {MONTHS.map(m => <SelectItem key={m.value} value={m.value.toString()}>{m.label}</SelectItem>)}
                        </SelectContent>
                    </Select>

                    <Select value={selectedYear.toString()} onValueChange={v => setSelectedYear(Number(v))}>
                        <SelectTrigger className="w-24 h-9 border-[1.5px] border-blue-300 bg-blue-50 text-slate-900 font-semibold hover:bg-blue-100/70 hover:border-blue-400">
                            <SelectValue placeholder="Year" />
                        </SelectTrigger>
                        <SelectContent>
                            {YEARS.map(y => <SelectItem key={y} value={y.toString()}>{y}</SelectItem>)}
                        </SelectContent>
                    </Select>

                    {hasOverrides && canEditEpfEtf && (
                        <button
                            type="button"
                            onClick={saveOverrides}
                            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-sm transition-all active:scale-[0.98]"
                            title="Save manual Basic Base overrides to database"
                        >
                            <Save className="h-3.5 w-3.5 shrink-0" />
                            <span className="whitespace-nowrap">Save Overrides</span>
                        </button>
                    )}
                </div>
            ) : null,
        },
        [requiresEpfBranchAccess, selectedMonth, selectedYear, selectedPeriod, salaryPeriod, daysInPeriod, hasOverrides, canEditEpfEtf, lastSaved]
    );

    // -----------------------------------------------------------------------
    // Render
    // -----------------------------------------------------------------------
    if (requiresEpfBranchAccess) {
        return (
            <div className="container mx-auto py-6 px-4 max-w-7xl">
                <div className="mx-auto mt-16 max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-7 text-center shadow-sm">
                    <h1 className="text-xl font-bold text-amber-900">EPF &amp; ETF branch access is required</h1>
                    <p className="mt-2 text-sm leading-6 text-amber-800">
                        No branch has been assigned for EPF &amp; ETF. Ask an administrator to select the permitted branches in Branch Permission.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="w-full">
            <ToastContainer position="top-right" autoClose={3000} />

            {/* Summary Cards */}
            <Card className="mb-6">
                <CardHeader className="pb-2">
                    <CardTitle className="text-lg">Statutory Contribution Summary</CardTitle>
                    {lastSaved && (
                        <CardDescription>
                            Auto-saved: {format(lastSaved, "dd MMM yyyy 'at' hh:mm a")}
                        </CardDescription>
                    )}
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                        <div className="bg-muted/50 p-4 rounded-lg">
                            <p className="text-sm text-muted-foreground">Contribution Base</p>
                            <p className="text-2xl font-bold font-mono text-slate-700">Rs. {grandTotals.payableBasic.toLocaleString()}</p>
                        </div>
                        <div className="bg-muted/50 p-4 rounded-lg">
                            <p className="text-sm text-muted-foreground">EPF Employee (8%)</p>
                            <p className="text-xl font-bold font-mono text-blue-600">Rs. {grandTotals.epfEmployee.toLocaleString()}</p>
                        </div>
                        <div className="bg-muted/50 p-4 rounded-lg">
                            <p className="text-sm text-muted-foreground">EPF Employer (12%)</p>
                            <p className="text-xl font-bold font-mono text-green-600">Rs. {grandTotals.epfEmployer.toLocaleString()}</p>
                        </div>
                        <div className="bg-muted/50 p-4 rounded-lg">
                            <p className="text-sm text-muted-foreground">ETF Employer (3%)</p>
                            <p className="text-xl font-bold font-mono text-purple-600">Rs. {grandTotals.etfEmployer.toLocaleString()}</p>
                        </div>
                        <div className="bg-muted/50 p-4 rounded-lg border-2 border-primary">
                            <p className="text-sm text-muted-foreground">Total Contribution</p>
                            <p className="text-2xl font-bold font-mono">Rs. {grandTotals.totalContribution.toLocaleString()}</p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Employee Table */}
            <Card>
                <CardHeader>
                    <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
                        <CardTitle>Employee Contributions Details</CardTitle>
                        <div className="flex gap-4 w-full sm:w-auto">
                            <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                                <SelectTrigger className="w-full sm:w-48"><SelectValue placeholder="All Departments" /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Departments</SelectItem>
                                    {departments.map(dept => <SelectItem key={dept.id} value={String(dept.id)}>{dept.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                            <div className="relative w-full sm:w-64">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Search name, ID..."
                                    value={search}
                                    onChange={e => setSearch(e.target.value)}
                                    className="pl-9"
                                />
                            </div>
                        </div>
                    </div>
                </CardHeader>

                <CardContent>
                    <div className="rounded-md border overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-muted/50">
                                    <TableHead className="font-bold">Emp ID</TableHead>
                                    <TableHead className="font-bold">Name</TableHead>
                                    <TableHead className="text-center font-bold">Type</TableHead>
                                    <TableHead className="text-center font-bold">Days / Shifts</TableHead>
                                    <TableHead className="text-right font-bold">No-Pay (LKR)</TableHead>
                                    <TableHead className="text-right font-bold">Basic Base (LKR)</TableHead>
                                    <TableHead className="text-right font-bold text-blue-600">EPF 8%</TableHead>
                                    <TableHead className="text-right font-bold text-green-600">EPF 12%</TableHead>
                                    <TableHead className="text-right font-bold text-purple-600">ETF 3%</TableHead>
                                    <TableHead className="text-right font-bold bg-muted/30">Net Pay</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {loading ? (
                                    <TableRow>
                                        <TableCell colSpan={10} className="h-32 text-center text-lg">
                                            <div className="flex items-center justify-center gap-2 text-muted-foreground">
                                                <Loader2 className="h-5 w-5 animate-spin" />
                                                Loading attendance data…
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ) : filteredEmployees.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={10} className="h-32 text-center text-muted-foreground">
                                            No records found
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    filteredEmployees.map(emp => {
                                        const empId    = emp.employee_id;
                                        const wd       = workedDays[empId] ?? 0;
                                        const ad       = absentAmt[empId]  ?? 0;
                                        const ovr      = manualBase[empId] ?? null;
                                        const calc     = calcEpfEtf(emp, wd, ad, ovr, selectedMonth, selectedYear);
                                        const isOverridden = ovr !== null && ovr !== undefined;
                                        const isNonEpf = Number(emp.epf_active) === 0;
                                        // Employee IS EPF-active, but their configured start month hasn't
                                        // been reached yet for the month/year currently selected above.
                                        const isNotYetApplicable = !isNonEpf && isEpfNotYetApplicable(emp, selectedMonth, selectedYear);
                                        // Either case → zero contributions, dashed-out cells this month.
                                        const isZeroed = isNonEpf || isNotYetApplicable;

                                        return (
                                            <TableRow key={empId} className={cn(
                                                "hover:bg-muted/30 transition-colors",
                                                isZeroed     && "bg-slate-50/60 opacity-60",
                                                isOverridden && !isZeroed && "bg-amber-50/40"
                                            )}>
                                                <TableCell className="font-medium text-slate-600">{empId}</TableCell>
                                                <TableCell className="font-semibold">
                                                    <div className="flex items-center gap-2">
                                                        {emp.employee_name}
                                                        {isNonEpf && (
                                                            <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest text-slate-400 border-slate-300">
                                                                Non-EPF
                                                            </Badge>
                                                        )}
                                                        {isNotYetApplicable && (
                                                            <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest text-amber-600 border-amber-300">
                                                                EPF from {formatApplicableMonth(emp.epf_applicable_month)}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-center">
                                                    <Badge variant="outline" className="text-[10px] font-black uppercase tracking-widest">
                                                        {emp.salary_type || "Monthly"}
                                                    </Badge>
                                                </TableCell>
                                                {/* Days/Shifts — read-only */}
                                                <TableCell className="text-center">
                                                    <span className="inline-block w-16 text-center font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded px-2 py-1 text-sm">
                                                        {wd}
                                                    </span>
                                                </TableCell>
                                                {/* No-Pay — read-only */}
                                                <TableCell className="text-right">
                                                    <span className={cn(
                                                        "inline-block min-w-[5rem] text-right font-bold rounded px-2 py-1 text-sm",
                                                        ad > 0 ? "bg-red-50 text-red-600 border border-red-200" : "bg-slate-50 text-slate-500 border border-slate-200"
                                                    )}>
                                                        {ad.toLocaleString()}
                                                    </span>
                                                </TableCell>
                                                {/* Basic Base — editable for EPF-active months, read-only dash otherwise */}
                                                <TableCell className="text-right">
                                                    {isZeroed ? (
                                                        <span className="inline-block w-28 text-center font-bold text-slate-400 bg-slate-100 border border-slate-200 rounded px-2 py-1 text-sm">—</span>
                                                    ) : (
                                                        <div className="flex items-center justify-end gap-1">
                                                            <Input
                                                                type="number"
                                                                min="0"
                                                                value={isOverridden ? ovr : calc.payableBasic}
                                                                onChange={e => handleBaseChange(empId, e.target.value)}
                                                                disabled={!canEditEpfEtf}
                                                                className={cn(
                                                                    "w-28 text-right font-bold",
                                                                    isOverridden
                                                                        ? "bg-amber-50 border-amber-400 text-amber-800 ring-1 ring-amber-300"
                                                                        : "bg-white",
                                                                    !canEditEpfEtf && "cursor-not-allowed bg-slate-100 text-slate-500"
                                                                )}
                                                                title={canEditEpfEtf
                                                                    ? (isOverridden ? "Manual override — click ↺ to reset" : "Click to manually override Basic Base")
                                                                    : "You do not have permission to edit Basic Base"}
                                                            />
                                                            {isOverridden && canEditEpfEtf && (
                                                                <button
                                                                    onClick={() => handleBaseReset(empId)}
                                                                    className="text-amber-500 hover:text-amber-700 transition-colors"
                                                                    title="Reset to auto-calculated value"
                                                                >
                                                                    <RotateCcw className="h-3.5 w-3.5" />
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right font-mono font-bold text-blue-600">
                                                    {isZeroed ? <span className="text-slate-300">—</span> : calc.epfEmployee.toLocaleString()}
                                                </TableCell>
                                                <TableCell className="text-right font-mono font-bold text-green-600">
                                                    {isZeroed ? <span className="text-slate-300">—</span> : calc.epfEmployer.toLocaleString()}
                                                </TableCell>
                                                <TableCell className="text-right font-mono font-bold text-purple-600">
                                                    {isZeroed ? <span className="text-slate-300">—</span> : calc.etfEmployer.toLocaleString()}
                                                </TableCell>
                                                <TableCell className="text-right font-mono font-black bg-muted/20">
                                                    {isZeroed ? <span className="text-slate-300">—</span> : calc.netPayable.toLocaleString()}
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })

                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};

export default EPFandETF;
