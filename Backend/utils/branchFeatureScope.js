// Employee 360 is an employee-detail view, not an independent workforce
// scope.  Keep a separately saved Employee 360 rule authoritative, but when
// it has not been configured inherit the Employee module's branch access.
const FEATURE_FALLBACKS = {
  employee_360: "employee",
  inventory_assignments: "inventory",
  inventory_return: "inventory",
  inventory_replace: "inventory",
  // Allowance Report is a read-only view of Payroll Allowances.  Keep one
  // branch selection authoritative for both screens.
  reports_allowance: "allowance_rule",
  // Overtime Report is a read-only view of Payroll Overtime.
  reports_overtime: "overtime",
  // Deduction Report is a read-only view of Payroll Deductions.
  reports_deduction: "deduction",
  // Commission Report is a read-only view of Payroll Commissions.
  reports_commission: "commission",
  // Advance Report is a read-only view of Payroll Advance Payments.
  reports_advance: "advance",
  // Basic Salary Report is a read-only view of Payroll Basic Salary.
  reports_basicsalary: "basicsalary",
  // Employee reports are read-only views of the Employee workforce scope.
  reports_employee: "employee",
  reports_employee_promotion: "employee",
  reports_attendance: "attendance",
  reports_fingerprint: "attendance",
  reports_leave: "leave",
  reports_employee_schedule: "employee_schedule",
  reports_epf: "epf_etf",
  reports_etf: "epf_etf",
  // All loan reports display the same loan/employee data as Loan Management.
  reports_loan: "loan",
  reports_loan_installments: "loan",
};

const featureKeyFor = (feature) => feature;

const isScopedUser = (req) =>
  String(req.user?.permissionManagementMode || "role").toLowerCase() === "user" &&
  String(req.user?.role || "").toLowerCase() !== "superadmin";

const allowedBranchIds = (req, feature) => {
  if (!isScopedUser(req)) return null;
  const mappings = req.user?.branchFeaturePermissions || {};
  const directKey = featureKeyFor(feature);
  if (mappings[directKey]?.length) return mappings[directKey];
  const fallbackKey = FEATURE_FALLBACKS[directKey];
  return fallbackKey ? mappings[fallbackKey] || [] : [];
};

// Appends an employee branch predicate to a query that already has a WHERE.
// An empty list is deliberate: user-wise access with no selected branch must
// return no employee data rather than falling back to unrestricted data.
const appendEmployeeBranchScope = (req, feature, query, params, alias = "e") => {
  const branchIds = allowedBranchIds(req, feature);
  if (branchIds === null) return { query, params };
  if (!branchIds.length) return { query: `${query} AND 1 = 0`, params };
  return { query: `${query} AND ${alias}.branchId IN (?)`, params: [...params, branchIds] };
};

// Use this for routes that build a WHERE clause incrementally.  The user
// supplied branch filter is deliberately not trusted as the access boundary:
// this always intersects it with the branches assigned to the feature.
const appendBranchScope = (req, feature, where, params, column = "e.branchId") => {
  const branchIds = allowedBranchIds(req, feature);
  if (branchIds === null) return { where, params };
  if (!branchIds.length) return { where: `${where} AND 1 = 0`, params };
  return { where: `${where} AND ${column} IN (?)`, params: [...params, branchIds] };
};

// Verify mutations against the employee's current branch.  This prevents a
// caller from bypassing list filters by posting an employee or record ID.
const canAccessEmployeeBranch = async (connection, req, feature, employeeId) => {
  const branchIds = allowedBranchIds(req, feature);
  if (branchIds === null) return true;
  if (!branchIds.length) return false;
  const [rows] = await connection.query(
    "SELECT 1 FROM employees WHERE id = ? AND branchId IN (?) LIMIT 1",
    [employeeId, branchIds]
  );
  return rows.length > 0;
};

module.exports = { featureKeyFor, isScopedUser, allowedBranchIds, appendEmployeeBranchScope, appendBranchScope, canAccessEmployeeBranch };
