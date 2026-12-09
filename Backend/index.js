const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const path = require("path");
const fs = require("fs");
const { exec } = require("child_process");

// 1. Load internal/bundled .env (never overrides cPanel Application Manager env vars)
dotenv.config({ path: path.join(__dirname, ".env") });

// 2. Override with external .env ONLY when running as a packaged Windows .exe
const externalEnvPath = path.join(process.cwd(), ".env");
if (process.pkg && fs.existsSync(externalEnvPath)) {
  dotenv.config({ path: externalEnvPath, override: true });
}

// 3. Fallback to parent directory .env when running in dev/subfolder
const parentEnvPath = path.join(__dirname, "../.env");
if (fs.existsSync(parentEnvPath)) {
  dotenv.config({ path: parentEnvPath });
}

const branchRoutes = require("./routes/branchRoutes");
const departmentRoutes = require("./routes/departmentRoutes");
const companyRoutes = require("./routes/companyRoutes");
const designationRoutes = require("./routes/designationRoutes");
const employeeTypeRoutes = require("./routes/employeeTypeRoutes");
const allowanceOptionRoutes = require("./routes/allowanceOptionRoutes");
const paymentMethodRoutes = require("./routes/paymentMethodRoutes");
const deductionOptionRoutes = require("./routes/deductionOptionRoutes");
const loanOptionRoutes = require("./routes/loanOptionRoutes");

const overtimesettingRoutes = require("./routes/overtimesettingRoutes")
const userRoutes = require("./routes/userRoutes")
const employee = require("./routes/employee")
const customFieldsRoutes = require("./routes/customFields")
const loginRoutes = require('./routes/Login');
const permissionsRoute = require('./routes/permissions')

const publicHolidays = require("./routes/publicHolidays");
const attendanceRoutes = require("./routes/attendanceRoutes");
const userProfileRoutes = require("./routes/userProfileRoutes");
const leaveTypeRoutes = require("./routes/leaveTypeRoutes");
const leaveRoutes = require("./routes/leaveRoutes");
const basicSalaryRoutes = require("./routes/basicSalaryRoutes");
const allowanceRoutes = require("./routes/allowanceRoutes");
const shiftRoutes = require("./routes/shiftRoutes");
const overtimeSettingsRouter = require("./routes/overTimeSettingsRoutes");
const dashboardRouter = require("./routes/dashboardRoutes");
const overtimeRoutes = require("./routes/overtimeRoutes");
const overtimePaymentRoutes = require("./routes/overtimePaymentRoutes");
const commissionRouter = require("./routes/commissionRoutes");
const advanceRouter = require("./routes/advancePaymentRoutes");
const salaryRouter = require("./routes/salaryRoutes");
const loanRoutes = require("./routes/loanRoutes");
const deductionRouter = require("./routes/deductionRoutes");
const paysheetreportRoutes = require("./routes/paysheetreportRoutes");
const epfreportRoutes = require("./routes/epfreportRoutes");
const employeereportRoutes = require("./routes/employeereportRoutes");
const monthEndRoutes = require("./routes/monthEndRoutes");
const salarysheetRoute = require("./routes/salarysheetRoutes");
const loanReportRoutes = require("./routes/loanReportRoutes");
const lateabsentRoute = require("./routes/lateabsentRoutes");
const earlyOutRoute = require("./routes/earlyOutRoutes");
const latedeductionRoutes = require("./routes/latedeductionRoutes");
const earlyOutDeductionRoutes = require("./routes/earlyOutDeductionRoutes");
const earlyInAllowanceRoutes = require("./routes/earlyInAllowanceRoutes");
const earlyInRoutes = require("./routes/earlyInRoutes");
const overtimeReportRoute = require("./routes/overtimereportRoute");
const leaveReportRoutes = require("./routes/leavereportRoutes");
const advanceOptionRoutes = require("./routes/advanceOptionRoutes");
const employeeScheduleRoutes = require("./routes/employeeScheduleRoutes");
const allowanceRuleRoutes = require("./routes/allowanceRuleRoutes");
const attendanceSyncRoutes = require("./routes/attendanceSyncRoutes");
const syncAttendance = require("./jobs/attendanceSync.job");
const { ensureAutoBackupSchema, cleanupAutomaticBackups, runAutomaticBackupCheck } = require("./jobs/autoBackup.job");
const { ensureRejoinProbationSchema } = require("./utils/rejoinProbation");
const { ensureAutoCheckoutSchema } = require("./services/autoCheckoutSettings");
const { runAutoCheckout } = require("./jobs/autoCheckout.job");
const whatsappConnection = require("./services/whatsappConnection");
const { runScheduledWhatsApp } = require("./services/whatsappSchedule");
const { syncSriLankaHolidayTypes } = require("./services/sriLankaHolidays");
const assetRoutes = require("./routes/assetRoutes");
const holidayTypeRoutes = require("./routes/holidayTypeRoutes");
const employeeScheduleReportRoutes = require("./routes/employeeScheduleReportRoutes");
const commissionTypeRoutes = require("./routes/commissiontypeRoutes");
const employeePromotionRoutes = require("./routes/Employeepromotion");
const incentiveTypesRoutes = require("./routes/incentiveTypesRoutes");
const salaryCycleRoutes = require("./routes/salaryCycleRoutes");
const fingerprintReportRoutes = require("./routes/fingerprintReportRoutes");
const activityLogsRoutes = require("./routes/activityLogsRoutes");
const backupRoutes = require("./routes/backupRoutes");
const employee360Routes = require("./routes/employee360Routes");
const favoriteReportsRoutes = require("./routes/favoriteReportsRoutes");
const activityLogger = require("./middleware/activityLogger");
const createActivityLogsTable = require("./migrations/createActivityLogsTable");
const ensureShiftCodeColumn = require("./migrations/ensureShiftCodeColumn");
const ensureShiftColorColumn = require("./migrations/ensureShiftColorColumn");
const splitLateAbsentPermissions = require("./migrations/splitLateAbsentPermissions");
const ensureOvertimeGracePeriodColumn = require("./migrations/ensureOvertimeGracePeriodColumn");
const ensureMultipleFingerprintPunchesColumn = require("./migrations/ensureMultipleFingerprintPunchesColumn");
const ensureAttendanceBreakColumns = require("./migrations/ensureAttendanceBreakColumns");
const ensureAttendancePerformanceIndexes = require("./migrations/ensureAttendancePerformanceIndexes");
const app = express();
const PORT = process.env.PORT || 30030;
const AUTO_BACKUP_REQUEST_CHECK_INTERVAL_MS = 30 * 60 * 1000;
let lastAutomaticBackupRequestCheckAt = 0;

// Local `node`/nodemon runs are kept free of hardware activation so developers
// can reach the normal login page. Production hosting uses NODE_ENV=production;
// a pkg-built executable has process.pkg and is always license-protected.
const isLocalDevelopment = !process.pkg && process.env.NODE_ENV !== "production";
const isCloudDeployment = () =>
  isLocalDevelopment || (process.env.DEPLOYMENT_MODE || "onprem").toLowerCase() === "cloud";

// Shared/cPanel hosting can recycle a Node process, so its in-memory timer is
// not a dependable background scheduler. Every few minutes, use an incoming
// API request as an opportunity to catch up an overdue automatic backup.
// `runAutomaticBackupCheck` has its own running lock, so concurrent requests
// cannot create duplicate backups.
function checkAutomaticBackupFromRequest() {
  const now = Date.now();
  if (now - lastAutomaticBackupRequestCheckAt < AUTO_BACKUP_REQUEST_CHECK_INTERVAL_MS) return;
  lastAutomaticBackupRequestCheckAt = now;
  runAutomaticBackupCheck();
}

app.use(
  cors({
    origin: true,
    credentials: true,
    exposedHeaders: ["Content-Disposition"],
  }),
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use("/api", (req, res, next) => {
  checkAutomaticBackupFromRequest();
  next();
});
app.use(activityLogger);

app.use("/api/branches", branchRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/company", companyRoutes);
app.use("/api/designations", designationRoutes);
app.use("/api/employee-type", employeeTypeRoutes);
app.use("/api/allowance-option", allowanceOptionRoutes);
app.use("/api/payment-method", paymentMethodRoutes);
app.use("/api/deduction-option", deductionOptionRoutes);
app.use("/api/loan-option", loanOptionRoutes);
app.use("/api/advance-option", advanceOptionRoutes);
app.use("/api/overtimesetting", overtimesettingRoutes);
app.use("/api/create-users", userRoutes);
app.use("/api/user", userRoutes);
app.use("/api/employee", employee);

app.use("/api/custom-fields", customFieldsRoutes);
app.use('/api', loginRoutes);
app.use('/api', permissionsRoute);

app.use("/api/public-holidays", publicHolidays);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/profile", userProfileRoutes);
app.use("/api/leave-type", leaveTypeRoutes);
app.use("/api/leave", leaveRoutes);
app.use("/api/leave/create-leave", leaveRoutes);
app.use("/api/leave/update-leave", leaveRoutes);
app.use("/api/basicsalary", basicSalaryRoutes);
app.use("/api/shifts", shiftRoutes);
app.use("/api/overtime-settings", overtimeSettingsRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/payroll/loan", loanRoutes);
app.use("/api/overtime", overtimeRoutes);
app.use("/api/overtime-payments", overtimePaymentRoutes);
app.use("/api/payroll/allowance", allowanceRoutes);
app.use("/api/payroll/deduction", deductionRouter);
app.use("/api/payroll/commission", commissionRouter);
app.use("/api/payroll/advance-payment", advanceRouter);
app.use("/api/salaries", salaryRouter);
app.use("/api/salarysheet", salarysheetRoute);
app.use("/api", paysheetreportRoutes);
app.use("/api/assets", assetRoutes);
app.use("/api/epf", epfreportRoutes);
app.use("/api/employees", employeereportRoutes);
app.use("/api/employee-promotions", employeePromotionRoutes);
app.use("/api/loan", loanReportRoutes);
app.use("/api/month-end", monthEndRoutes);
app.use("/api/lateabsent", lateabsentRoute);
app.use("/api/earlyout", earlyOutRoute);
app.use("/api/late-deductions", latedeductionRoutes);
app.use("/api/early-out-deductions", earlyOutDeductionRoutes);
app.use("/api/early-in-deductions", earlyInAllowanceRoutes);
app.use("/api/earlyin", earlyInRoutes);
app.use("/api/overtime-report", overtimeReportRoute);
app.use("/api/leave-report", leaveReportRoutes);
app.use("/api/contributions", require("./routes/contributionRoutes"));
app.use("/api/employee-schedules", employeeScheduleRoutes);
app.use("/api/allowance-rules", allowanceRuleRoutes);
app.use("/api/attendance-sync", attendanceSyncRoutes);
app.use("/api/punch", attendanceSyncRoutes);
app.use("/punch", attendanceSyncRoutes);
app.use("/api/holiday-type", holidayTypeRoutes);
app.use(
  "/api/fingerprint-machines",
  require("./routes/fingerprintMachineRoutes"),
);
app.use("/api/employee-schedule-report", employeeScheduleReportRoutes);
app.use("/api/advance-option", advanceOptionRoutes);
app.use("/api/commission-type", commissionTypeRoutes);
app.use("/api/incentive-types", incentiveTypesRoutes);
app.use("/api/salary-cycles", salaryCycleRoutes);
app.use("/api/fingerprint-report", fingerprintReportRoutes);
app.use("/api/activity-logs", activityLogsRoutes);
app.use("/api/session", require("./routes/session"));
app.use("/api/approval-notifications", require("./routes/approvalNotificationRoutes"));
app.use("/api/whatsapp-schedule", require("./routes/whatsappScheduleRoutes"));
app.use("/api", require("./routes/whatsappPayslipRoutes"));
app.use("/api/employees-360", employee360Routes);
app.use("/api/report-favorites", favoriteReportsRoutes);

app.use("/api/backups", backupRoutes);

app.use("/api/license", require("./routes/licenseRoutes"));

// ── On-Premise License Gate Middleware ───────────────────────
// In Cloud mode, this is 100% bypassed with zero overhead.
app.use("/api", (req, res, next) => {
  if (isCloudDeployment()) {
    return next();
  }

  // Allow license activation & status calls
  if (req.path.startsWith("/license")) {
    return next();
  }

  const licenseStatus = require("./services/licenseService").getLicenseStatus();
  if (!licenseStatus.valid) {
    return res.status(403).json({
      error: "LICENSE_INVALID",
      message: licenseStatus.message || "A valid software license is required.",
      machineId: licenseStatus.machineId,
      reason: licenseStatus.reason,
    });
  }

  next();
});


// ── Serve React Frontend Build ────────────────────────────────
const frontendBuildPath = path.join(__dirname, "../Frontend/build");
app.use(express.static(frontendBuildPath));

// Catch-all route for React client-side routing (Express 5 compatible)
app.use((req, res, next) => {
  if (req.method !== "GET" || req.originalUrl.startsWith("/api")) {
    return next();
  }
  const indexPath = path.join(frontendBuildPath, "index.html");
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(404).send("Frontend build not found. Please run 'npm run build' in the Frontend directory.");
  }
});

async function runStartupMigrations() {
  try { await require('./utils/overtimePaymentSchema').ensureOvertimePaymentSchema(require('./config/db')); }
  catch (error) { console.error('Overtime payment schema setup failed:', error.message); }
  try {
    await splitLateAbsentPermissions();
  } catch (error) {
    console.error("Late and absent permission migration failed:", error.message);
  }
  try { await require('./migrations/splitOvertimePaymentPermissions')(); }
  catch (error) { console.error('OT payment permission migration failed:', error.message); }
  try {
    await ensureShiftCodeColumn();
    await ensureShiftColorColumn();
    await ensureOvertimeGracePeriodColumn();
    await ensureMultipleFingerprintPunchesColumn();
    await ensureRejoinProbationSchema(require("./config/db"));
    await ensureAttendanceBreakColumns();
    await ensureAttendancePerformanceIndexes();
  } catch (error) {
    console.error("Shift display setup failed:", error.message);
  }
  await ensureAutoCheckoutSchema(require("./config/db"));

  try {
    await createActivityLogsTable();
    console.log("Activity logs are ready");
  } catch (error) {
    console.error("Activity log setup failed:", error.message);
  }

  try {
    await ensureAutoBackupSchema();
    await cleanupAutomaticBackups();
    console.log("Automatic backup storage is ready");
  } catch (error) {
    console.error("Automatic backup setup failed:", error.message);
  }
}

function startServer() {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    const isCloud = isCloudDeployment();
    console.log(`🚀 Deployment Mode: ${isCloud ? "CLOUD (SaaS)" : "ON-PREM (Hardware-Locked)"}`);
    if (whatsappConnection.hasSavedSession()) {
      whatsappConnection.getWhatsAppEnabled(require("./config/db"))
        .then(enabled => enabled && whatsappConnection.startWhatsApp())
        .catch(error => console.error("WhatsApp reconnect failed:", error.message));
    }

    // Run DB migrations after server is bound (required for Phusion Passenger / cPanel)
    runStartupMigrations();

    // Auto-open browser only on Windows in On-Premise mode
    if (!isCloud && process.platform === "win32" && process.env.AUTO_OPEN !== "false") {
      exec(`start http://localhost:${PORT}`);
    }

    // Schedule attendance sync every 5 minutes (300,000 ms)
    console.log("🕒 Attendance sync job scheduled (every 5 mins)");
    setInterval(async () => {
      try {
        await syncAttendance();
      } catch (error) {
        console.error("❌ Scheduled attendance sync error:", error.message);
      }
    }, 300000);

    // The backup cadence is evaluated hourly; an enabled schedule starts its
    // first run only after its configured interval has elapsed.
    console.log("🕒 Automatic backup check scheduled (hourly)");

    runScheduledWhatsApp();
    setInterval(runScheduledWhatsApp, 15000);
    // Check immediately too. This prevents a due backup from waiting up to an
    // hour after a deploy/restart, and lets a restarted service catch up as
    // soon as it becomes available.

    runAutomaticBackupCheck();
    setInterval(runAutomaticBackupCheck, 60 * 60 * 1000);
    runAutoCheckout();
    setInterval(runAutoCheckout, 60 * 60 * 1000);

    const syncHolidayTypes = () => {
      const year = Number(new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Colombo" }).format(new Date()));
      syncSriLankaHolidayTypes(require("./config/db"), year)
        .catch(error => console.warn("Sri Lanka holiday type sync failed:", error.message));
    };
    syncHolidayTypes();
    setInterval(syncHolidayTypes, 24 * 60 * 60 * 1000);
  });
}

startServer();
