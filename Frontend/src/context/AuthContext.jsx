import React, { createContext, useContext, useEffect, useState } from "react";
import axios from "api/axios";

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState(localStorage.getItem("userRole") || "");

  useEffect(() => {
    const fetchPermissions = async () => {
      const token = localStorage.getItem("authToken");
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const res = await axios.get("/my-permissions", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        // Map objects back to array of names for backwards compatibility
        const permList = res.data.permissions 
            ? res.data.permissions.map(p => typeof p === 'object' ? p.name : p) 
            : [];
        setPermissions(permList);
      } catch (error) {
        console.error("Error fetching permissions:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchPermissions();
    // Individual permissions can be changed by a SuperAdmin while this user
    // is signed in. Refresh when the tab becomes active so the new grants
    // take effect without requiring the user to log out and back in.
    const refreshOnFocus = () => fetchPermissions();
    const refreshOnVisibility = () => {
      if (document.visibilityState === "visible") fetchPermissions();
    };
    window.addEventListener("focus", refreshOnFocus);
    document.addEventListener("visibilitychange", refreshOnVisibility);
    return () => {
      window.removeEventListener("focus", refreshOnFocus);
      document.removeEventListener("visibilitychange", refreshOnVisibility);
    };
  }, []);

  const hasPermission = (permName) => {
    if (String(userRole).toLowerCase() === "superadmin") return true;
    if (!permName) return false;

    // A module's Manage permission is the highest level of access. The
    // sidebar already uses it to expose the module, so it must also permit
    // the module route itself (which normally asks for `<module>.view`).
    // Without this, users could see a menu item but be redirected as soon as
    // they clicked it.
    const [module] = String(permName).split(".");
    return permissions.includes(permName) || permissions.includes(`${module}.manage`);
  };

  return (
    <AuthContext.Provider value={{ permissions, loading, userRole, hasPermission }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
