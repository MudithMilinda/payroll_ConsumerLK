import React from "react";
import { Navigate } from "react-router-dom";
import {jwtDecode} from "jwt-decode";

const PrivateRoute = ({ children }) => {
  const token = localStorage.getItem("authToken");

  if (!token) {
    console.log("No token, redirecting to login");
    return <Navigate to="/login" replace />;
  }

  try {
    const decoded = jwtDecode(token);
    const now = Date.now() / 1000; // JWT time is in seconds

    if (decoded.exp < now) {
      console.log("Token expired, redirecting to login");
      localStorage.clear();
      return <Navigate to="/login" replace />;
    }

    return children; // Valid token, show the page
  } catch (err) {
    console.error("Invalid token:", err);
    localStorage.clear();
    return <Navigate to="/login" replace />;
  }
};

export default PrivateRoute;
