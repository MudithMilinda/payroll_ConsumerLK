const requirePermission = (moduleName, actionName) => {
  return (req, res, next) => {
    // Superadmin bypass
    if (
      req.user &&
      req.user.role &&
      req.user.role.toLowerCase() === "superadmin"
    ) {
      return next();
    }

    const permissions = req.user?.permissions || [];

    // Check for exact match
    const requiredKey = actionName ? `${moduleName}.${actionName}` : moduleName;

    // Leave Management is an approver workspace. Its read endpoints are not
    // opened by leave.view; they require the Approve / Reject permission.
    const isLeaveManagementView = requiredKey === "leave.view";

    const hasDirectMatch =
      !isLeaveManagementView && permissions.includes(requiredKey);

    const hasLeaveApprovalViewMatch =
      isLeaveManagementView &&
      (permissions.includes("leave.approve") || permissions.includes("leave.reject"));

    const hasApproveRejectMatch =
      (actionName === "reject" || actionName === "approve") &&
      (permissions.includes(`${moduleName}.approve`) ||
        permissions.includes(`${moduleName}.reject`));

    const hasReportMatch =
      requiredKey === "attendance.view" &&
      permissions.includes("reports_attendance.view");

    const hasIncentiveTypesViewMatch =
      requiredKey === "incentive_types.view" &&
      permissions.includes("basicsalary.view");

    if (
      hasDirectMatch ||
      hasLeaveApprovalViewMatch ||
      hasApproveRejectMatch ||
      hasReportMatch ||
      hasIncentiveTypesViewMatch
    ) {
      next();
    } else {
      const errMsg = `Forbidden: Missing ${actionName} permission for ${moduleName}`;
      res.status(403).json({ error: errMsg, message: errMsg });
    }
  };
};

module.exports = requirePermission;
