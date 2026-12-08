import React from "react";
import { useAuth } from "../context/AuthContext";

const PermissionRoute = ({ requiredPermissions = [], anyPermissions = [], anyPermissionGroups = [], children }) => {
  const { hasPermission, loading } = useAuth();

  if (loading) return <div>Loading...</div>;

  const hasRequiredAccess = requiredPermissions.every(p => hasPermission(p));
  const hasAnyAccess = anyPermissions.length === 0 || anyPermissions.some(p => hasPermission(p));
  const hasGroupedAccess =
    anyPermissionGroups.length === 0 ||
    anyPermissionGroups.some(group => group.every(p => hasPermission(p)));
  const hasAccess = hasRequiredAccess && hasAnyAccess && hasGroupedAccess;

  if (!hasAccess) {
    // Keep the user inside the current route instead of redirecting to `/`.
    // Redirecting could create a loop when the user does not have dashboard
    // access and made a valid URL appear to be broken.
    return (
      <div className="flex min-h-[50vh] items-center justify-center p-6">
        <div className="max-w-md rounded-lg border border-amber-200 bg-amber-50 p-5 text-center text-amber-900">
          <h2 className="text-lg font-semibold">Access restricted</h2>
          <p className="mt-2 text-sm">You do not have permission to view this page.</p>
        </div>
      </div>
    );
  }

  return children;
};

export default PermissionRoute;
