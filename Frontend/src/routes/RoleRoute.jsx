import React, { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import axios from "api/axios";

const RoleRoute = ({ allowedRoles, requiredPermissionMode, children }) => {
  const token = localStorage.getItem("authToken");
  const [permissionMode, setPermissionMode] = useState(null);

  useEffect(() => {
    if (!requiredPermissionMode || !token) return;
    axios.get("/company", { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => setPermissionMode(String(response.data?.data?.permission_management_mode || "").toLowerCase() === "role" ? "role" : "user"))
      .catch(() => setPermissionMode("user"));
  }, [requiredPermissionMode, token]);

  if (!token) return <Navigate to="/login" replace />;

  try {
    const decoded = jwtDecode(token);
    const userRole = String(decoded.role || "").toLowerCase();

    if (
      Array.isArray(allowedRoles) &&
      allowedRoles.length > 0 &&
      !allowedRoles.map((role) => String(role).toLowerCase()).includes(userRole)
    ) {
      return <Navigate to="/" replace />; // 🚫 Not allowed
    }

    if (requiredPermissionMode) {
      if (permissionMode === null) return <div>Loading...</div>;
      if (permissionMode !== requiredPermissionMode) return <Navigate to="/user" replace />;
    }

    return children; // ✅ Allowed
  } catch (err) {
    localStorage.clear();
    return <Navigate to="/login" replace />;
  }
};

export default RoleRoute;
