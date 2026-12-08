import { useState, useEffect } from "react";
import axios from "api/axios";

const usePermissions = () => {
  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPermissions = async () => {
      try {
        const token = localStorage.getItem("authToken");
        if (!token) {
          setLoading(false);
          return;
        }
        const response = await axios.get("/my-permissions", {
          headers: { Authorization: `Bearer ${token}` },
        });
        setPermissions(response.data.permissions || []);
      } catch (error) {
        console.error("Error fetching user permissions", error);
      } finally {
        setLoading(false);
      }
    };

    fetchPermissions();
  }, []);

  const hasPermission = (moduleName, actionName) => {
    const userRole = localStorage.getItem("userRole");
    if (userRole === "superadmin") return true;

    if (actionName === "reject") {
      return (
        permissions.includes(`${moduleName}.approve`) ||
        permissions.includes(`${moduleName}.reject`)
      );
    }

    const exactKey = `${moduleName}.${actionName}`;
    return permissions.includes(exactKey);
  };

  return {
    permissions,
    loading,
    canView: (moduleName) => hasPermission(moduleName, "view"),
    canCreate: (moduleName) => hasPermission(moduleName, "create"),
    canEdit: (moduleName) => hasPermission(moduleName, "edit"),
    canDelete: (moduleName) => hasPermission(moduleName, "delete"),
    canApprove: (moduleName) => hasPermission(moduleName, "approve"),
    canReject: (moduleName) =>
      hasPermission(moduleName, "approve") ||
      hasPermission(moduleName, "reject"),
    canManage: (moduleName) => hasPermission(moduleName, "manage"),
    hasPermission,
  };
};

export default usePermissions;
