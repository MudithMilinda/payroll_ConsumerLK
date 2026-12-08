const jwt = require("jsonwebtoken");
const pool = require("../config/db");

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const SENSITIVE_FIELDS = new Set([
  "password",
  "currentpassword",
  "newpassword",
  "confirmpassword",
  "token",
  "authorization",
]);

// These values are maintained by the database/application, rather than being
// meaningful changes a user made.  Keep relationship fields such as
// `employee_id` intact; only the exact primary-key/audit/system fields are
// excluded.
const TECHNICAL_FIELDS = new Set([
  "id",
  "created_at",
  "updated_at",
  "created_by",
  "updated_by",
  "deleted_at",
  "deleted_by",
  "deleted",
  "is_deleted",
  "is_system",
  "system",
  "system_generated",
  "row_version",
]);

function normalizeFieldName(field) {
  return String(field)
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[-\s]/g, "_")
    .toLowerCase();
}

function isTechnicalField(field) {
  const normalized = normalizeFieldName(field);
  // This is the audit-log container for a deleted row, not a database field.
  // Its nested values are still filtered individually by safeDetails().
  if (normalized === "deleted_record") return false;
  return TECHNICAL_FIELDS.has(normalized)
    || normalized.startsWith("deleted_")
    || normalized.startsWith("system_");
}

// API path → table mapping for delete snapshots. The keys are matched from
// longest to shortest, so nested resources (for example asset categories)
// keep their own table instead of falling back to the parent resource.
const DELETE_SNAPSHOT_TABLES = [
  ["/api/assets/categories", "asset_categories"],
  ["/api/assets/history", "asset_assignments"],
  ["/api/assets", "assets"],
  ["/api/payroll/advance-payment", "advance_payments"],
  ["/api/payroll/deduction", "deductions"],
  ["/api/payroll/commission", "commissions"],
  ["/api/employee-promotions", "employee_promotion"],
  ["/api/employee-schedules", "employee_schedules"],
  ["/api/early-out-deductions", "early_out_deductions"],
  ["/api/late-deductions", "late_deductions"],
  ["/api/fingerprint-machines", "fingerprint_machines"],
  ["/api/public-holidays", "public_holidays"],
  ["/api/allowance-rules", "allowance_rules"],
  ["/api/allowance-option", "allowance_options"],
  ["/api/deduction-option", "deduction_options"],
  ["/api/payment-method", "payment_methods"],
  ["/api/employee-type", "employee_types"],
  ["/api/commission-type", "commission_types"],
  ["/api/incentive-types", "incentive_types"],
  ["/api/holiday-type", "holiday_types"],
  ["/api/overtime-settings", "overtime_settings"],
  ["/api/overtimesetting", "overtime_settings"],
  ["/api/advance-option", "advance_option"],
  ["/api/loan-option", "loan_options"],
  ["/api/basicsalary", "basic_salaries"],
  ["/api/lateabsent", "late_absent_records"],
  ["/api/earlyout", "early_out_records"],
  ["/api/overtime", "overtime_records"],
  ["/api/attendance", "attendance"],
  ["/api/leave-type", "leave_types"],
  ["/api/leave", "leaves"],
  ["/api/shifts", "shifts"],
  ["/api/branches", "branches"],
  ["/api/departments", "departments"],
  ["/api/designations", "designations"],
  ["/api/custom-fields", "custom_fields"],
  ["/api/payroll/loan", "loans"],
  ["/api/create-users", "users"],
  ["/api/user", "users"],
  ["/api/employee", "employees"],
];

function safeDetails(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== "object") return value;
  if (Buffer.isBuffer(value)) return "[binary data]";
  if (Array.isArray(value)) return value.map(safeDetails);

  const details = Object.entries(value).reduce((result, [key, fieldValue]) => {
    if (!SENSITIVE_FIELDS.has(key.toLowerCase()) && !isTechnicalField(key)) {
      result[key] = safeDetails(fieldValue);
    }
    return result;
  }, {});

  return Object.keys(details).length ? details : null;
}

async function captureRecord(resource, recordId) {
  if (!recordId) return null;

  const mapping = DELETE_SNAPSHOT_TABLES.find(([path]) =>
    resource === path || resource.startsWith(`${path}/`),
  );
  if (!mapping) return null;

  const [, table] = mapping;
  const [rows] = await pool.query(`SELECT * FROM ${table} WHERE id = ? LIMIT 1`, [recordId]);
  const record = rows[0] || null;

  if (record && table === "basic_salaries") {
    const [incentives] = await pool.query(
      "SELECT incentive_type_id, amount FROM basic_salary_incentives WHERE basic_salary_id = ? ORDER BY id",
      [recordId],
    );
    record.incentives = incentives;
  }

  if (record && table === "employees") {
    const [employeeTypes] = await pool.query(
      "SELECT employee_type_id FROM employee_employee_types WHERE employee_id = ? ORDER BY employee_type_id",
      [recordId],
    );
    const typeIds = employeeTypes.map(({ employee_type_id }) => String(employee_type_id));
    record.employeeTypeIds = typeIds;
    record.employeeTypeId = typeIds[0] || null;

    const [overtimes] = await pool.query(
      "SELECT overtimeId FROM employee_overtimes WHERE employeeId = ? ORDER BY overtimeId",
      [recordId],
    );
    record.overtimesettings = overtimes.map(({ overtimeId }) => String(overtimeId));
  }

  return record;
}

function normalizeForComparison(value) {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || trimmed === "[]" || trimmed === "{}") return null;
    if (/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(trimmed)) return trimmed.slice(0, 10);
    try {
      return normalizeForComparison(JSON.parse(trimmed));
    } catch (_) {
      return trimmed.toLowerCase();
    }
  }
  if (Array.isArray(value)) {
    const normalized = value.map(normalizeForComparison).filter((item) => item !== null);
    return normalized.length ? normalized : null;
  }
  if (typeof value === "object") {
    const normalized = Object.entries(value).reduce((result, [key, item]) => {
      const normalizedItem = normalizeForComparison(item);
      if (normalizedItem !== null) result[key] = normalizedItem;
      return result;
    }, {});
    return Object.keys(normalized).length ? normalized : null;
  }
  return value;
}

function valuesMatch(previous, current) {
  const normalizedPrevious = normalizeForComparison(previous);
  const normalizedCurrent = normalizeForComparison(current);
  if (normalizedPrevious === normalizedCurrent) return true;
  if (normalizedPrevious === null || normalizedCurrent === null) return normalizedPrevious === normalizedCurrent;
  if (typeof normalizedPrevious === "object" || typeof normalizedCurrent === "object") {
    return JSON.stringify(normalizedPrevious) === JSON.stringify(normalizedCurrent);
  }
  const previousNumber = Number(normalizedPrevious);
  const currentNumber = Number(normalizedCurrent);
  if (!Number.isNaN(previousNumber) && !Number.isNaN(currentNumber)) {
    return previousNumber === currentNumber;
  }
  return String(normalizedPrevious) === String(normalizedCurrent);
}

function getChangedFields(previousRecord, submittedData) {
  if (!submittedData || typeof submittedData !== "object") return submittedData;

  return Object.entries(submittedData).reduce((changes, [field, newValue]) => {
    if (
      !SENSITIVE_FIELDS.has(field.toLowerCase())
      && !isTechnicalField(field)
      && !valuesMatch(previousRecord?.[field], newValue)
    ) {
      changes[field] = { from: safeDetails(previousRecord?.[field]), to: safeDetails(newValue) };
    }
    return changes;
  }, {});
}

async function activityLogger(req, res, next) {
  if (!MUTATING_METHODS.has(req.method) || req.path === "/api/activity-logs") {
    return next();
  }

  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  let user;

  try {
    user = token && jwt.verify(token, process.env.JWT_SECRET || "secret_key");
  } catch (_) {
    return next();
  }

  // Superadmin operations must never appear in the audit trail.
  if (!user || String(user.role || "").toLowerCase() === "superadmin") {
    return next();
  }

  const resource = req.baseUrl + req.path;
  const isLogout = resource === "/api/logout";
  const pathSegments = resource.split("/").filter(Boolean);
  const lastSegment = pathSegments.at(-1);
  const recordId = /^\d+$/.test(lastSegment || "") ? lastSegment : null;

  if (req.method === "DELETE" || req.method === "PUT" || req.method === "PATCH") {
    try {
      const existingRecord = await captureRecord(resource, recordId);
      if (existingRecord && req.method === "DELETE") {
        res.locals.activityLogDetails = { deleted_record: existingRecord };
      }
      if (existingRecord && (req.method === "PUT" || req.method === "PATCH")) {
        res.locals.activityLogBefore = existingRecord;
      }
    } catch (error) {
      // A failed audit snapshot must never prevent the requested change.
      console.error("Could not capture record for activity log:", error.message);
    }
  }

  res.on("finish", () => {
    if (res.statusCode < 200 || res.statusCode >= 300) return;

    pool.query(
      `INSERT INTO activity_logs
       (user_id, user_name, user_email, user_role, action, resource, record_id, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        user.id,
        user.name || user.email || "Unknown user",
        user.email || null,
        user.role || null,
        isLogout ? "LOGOUT" : req.method,
        resource,
        recordId,
        // DELETE requests normally have no request body. Routes can place a
        // snapshot of the record about to be deleted here, so the audit log
        // preserves what was actually removed.
        (() => {
          // Multipart employee requests are parsed by multer later in the
          // route chain, so req.body is read now, after the route has run.
          const requestDetails = safeDetails(req.body);
          const changedFields = getChangedFields(res.locals.activityLogBefore, requestDetails);
          const details = isLogout
            ? { event: "logout", message: "User logged out successfully." }
            : safeDetails(res.locals.activityLogDetails)
              || (res.locals.activityLogBefore ? { changed_fields: changedFields } : requestDetails);
          return details ? JSON.stringify(details) : null;
        })(),
      ],
    ).catch((error) => console.error("Could not save activity log:", error.message));
  });

  next();
}

module.exports = activityLogger;
