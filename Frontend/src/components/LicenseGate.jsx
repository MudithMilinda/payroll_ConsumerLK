import React, { useState, useEffect } from "react";
import axios from "../api/axios";

export default function LicenseGate({ children }) {
  // `react-scripts start` always compiles with NODE_ENV=development.  Do not
  // interrupt local development with the activation UI; production builds
  // (including the build packaged with the Windows executable) still run the
  // complete license check below.
  const isCloudMode = () => {
    if (process.env.REACT_APP_DEPLOYMENT_MODE === "cloud") return true;
    if (process.env.REACT_APP_DEPLOYMENT_MODE === "onprem") return false;
    if (typeof window !== "undefined") {
      const host = window.location.hostname;
      if (host === "localhost" || host === "127.0.0.1") return true;
      if (host && host.includes(".svg.lk")) return true;
    }
    return false;
  };

  const isLocalDevelopment = process.env.NODE_ENV === "development";
  const shouldBypass = isCloudMode() || isLocalDevelopment;

  const [loading, setLoading] = useState(!shouldBypass);
  const [licenseStatus, setLicenseStatus] = useState(
    shouldBypass ? { valid: true, cloudMode: true } : null
  );
  const [licenseKeyInput, setLicenseKeyInput] = useState("");
  const [activating, setActivating] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [dismissWarning, setDismissWarning] = useState(false);

  const checkStatus = async () => {
    try {
      setLoading(true);
      setErrorMessage("");
      const res = await axios.get("/license/status");
      setLicenseStatus(res.data);
    } catch (err) {
      console.error("License check error:", err);
      // In case backend is unreachable or returns 403
      if (err.response?.status === 403 && err.response?.data?.error === "LICENSE_INVALID" && err.response?.data?.machineId) {
        setLicenseStatus(err.response.data);
      } else {
        // Fallback default
        setLicenseStatus({ valid: true, cloudMode: true });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (shouldBypass) return;
    checkStatus();
  }, [shouldBypass]);

  if (shouldBypass) {
    return children;
  }

  const handleCopyMachineId = () => {
    if (licenseStatus?.machineId) {
      navigator.clipboard.writeText(licenseStatus.machineId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleActivate = async (e) => {
    e.preventDefault();
    if (!licenseKeyInput.trim()) {
      setErrorMessage("Please enter or paste your license key.");
      return;
    }

    try {
      setActivating(true);
      setErrorMessage("");
      setSuccessMessage("");

      const res = await axios.post("/license/activate", {
        licenseKey: licenseKeyInput.trim(),
      });

      if (res.data.success) {
        setSuccessMessage("License activated successfully! Unlocking application...");
        setTimeout(() => {
          checkStatus();
        }, 1200);
      }
    } catch (err) {
      const errorMsg =
        err.response?.data?.error ||
        err.response?.data?.message ||
        "Activation failed. Please ensure the key is valid for this machine.";
      setErrorMessage(errorMsg);
    } finally {
      setActivating(false);
    }
  };

  // 1. Initial Loading Screen
  if (loading) {
    return (
      <div style={styles.loadingContainer}>
        <div style={styles.spinner}></div>
        <p style={{ marginTop: "16px", color: "#475569", fontWeight: 500 }}>
          Initializing system environment...
        </p>
      </div>
    );
  }

  // 2. Cloud Mode or Valid License -> Render normal App
  const isValid = licenseStatus?.cloudMode || licenseStatus?.valid;

  if (isValid) {
    return (
      <>
        {/* Subtle warning banner if license is expiring within 15 days in On-Prem mode */}
        {!licenseStatus?.cloudMode && licenseStatus?.expiringSoon && !dismissWarning && (
          <div style={styles.warningBanner}>
            <span>
              ⚠️ <strong>License Notice:</strong> Your license expires in{" "}
              <strong>{licenseStatus.daysRemaining} days</strong>. Please contact your administrator to renew.
            </span>
            <button onClick={() => setDismissWarning(true)} style={styles.bannerCloseBtn}>
              ✕
            </button>
          </div>
        )}
        {children}
      </>
    );
  }

  // 3. Unlicensed / Expired / Mismatched Machine -> Render Activation Screen
  return (
    <div style={styles.modalBackdrop}>
      <div style={styles.card}>
        {/* Header */}
        <div style={styles.cardHeader}>
          <div style={styles.iconCircle}>🔒</div>
          <h2 style={styles.title}>Product Activation Required</h2>
          <p style={styles.subtitle}>
            This installation requires a valid software license key to operate on this computer.
          </p>
        </div>

        {/* Machine ID Box */}
        <div style={styles.machineIdBox}>
          <div style={styles.machineIdLabel}>YOUR UNIQUE MACHINE ID</div>
          <div style={styles.machineIdRow}>
            <span style={styles.machineIdText}>
              {licenseStatus?.machineId || "FETCHING..."}
            </span>
            <button
              type="button"
              onClick={handleCopyMachineId}
              style={copied ? styles.copyBtnSuccess : styles.copyBtn}
            >
              {copied ? "✓ Copied" : "Copy ID"}
            </button>
          </div>
          <p style={styles.machineIdHelp}>
            Please send this Machine ID to your software vendor to receive your official license key.
          </p>
        </div>

        {/* Messages */}
        {licenseStatus?.message && !errorMessage && !successMessage && (
          <div style={styles.infoAlert}>{licenseStatus.message}</div>
        )}

        {errorMessage && <div style={styles.errorAlert}>{errorMessage}</div>}
        {successMessage && <div style={styles.successAlert}>{successMessage}</div>}

        {/* Activation Form */}
        <form onSubmit={handleActivate} style={{ marginTop: "20px" }}>
          <label style={styles.inputLabel}>ENTER YOUR LICENSE KEY</label>
          <textarea
            rows="3"
            value={licenseKeyInput}
            onChange={(e) => setLicenseKeyInput(e.target.value)}
            placeholder="Paste your base64 license key here..."
            style={styles.textarea}
            disabled={activating}
          />

          <button
            type="submit"
            disabled={activating}
            style={activating ? styles.submitBtnDisabled : styles.submitBtn}
          >
            {activating ? "Verifying License..." : "Activate Software"}
          </button>
        </form>

        {/* Footer info */}
        <div style={styles.footer}>
          Need help? Contact support or your IT administrator.
        </div>
      </div>
    </div>
  );
}

const styles = {
  loadingContainer: {
    height: "100vh",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f8fafc",
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  },
  spinner: {
    width: "40px",
    height: "40px",
    border: "4px solid #e2e8f0",
    borderTop: "4px solid #2563eb",
    borderRadius: "50%",
    animation: "spin 1s linear infinite",
  },
  warningBanner: {
    backgroundColor: "#fef3c7",
    color: "#92400e",
    padding: "10px 24px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    fontSize: "14px",
    borderBottom: "1px solid #fcd34d",
    position: "sticky",
    top: 0,
    zIndex: 9999,
  },
  bannerCloseBtn: {
    background: "transparent",
    border: "none",
    fontSize: "16px",
    cursor: "pointer",
    color: "#92400e",
    fontWeight: "bold",
  },
  modalBackdrop: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0f172a",
    padding: "20px",
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  },
  card: {
    maxWidth: "520px",
    width: "100%",
    backgroundColor: "#ffffff",
    borderRadius: "16px",
    boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
    padding: "36px",
    boxSizing: "border-box",
  },
  cardHeader: {
    textAlign: "center",
    marginBottom: "24px",
  },
  iconCircle: {
    fontSize: "36px",
    width: "64px",
    height: "64px",
    lineHeight: "64px",
    borderRadius: "50%",
    backgroundColor: "#eff6ff",
    margin: "0 auto 16px",
  },
  title: {
    fontSize: "22px",
    fontWeight: "700",
    color: "#0f172a",
    margin: "0 0 8px",
  },
  subtitle: {
    fontSize: "14px",
    color: "#64748b",
    margin: 0,
    lineHeight: 1.5,
  },
  machineIdBox: {
    backgroundColor: "#f1f5f9",
    border: "1px solid #cbd5e1",
    borderRadius: "10px",
    padding: "14px 16px",
    marginBottom: "16px",
  },
  machineIdLabel: {
    fontSize: "11px",
    fontWeight: "700",
    color: "#64748b",
    letterSpacing: "0.5px",
    marginBottom: "6px",
  },
  machineIdRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },
  machineIdText: {
    fontSize: "18px",
    fontWeight: "800",
    fontFamily: "monospace",
    color: "#1e293b",
    letterSpacing: "2px",
  },
  copyBtn: {
    backgroundColor: "#2563eb",
    color: "#ffffff",
    border: "none",
    borderRadius: "6px",
    padding: "6px 14px",
    fontSize: "12px",
    fontWeight: "600",
    cursor: "pointer",
    transition: "background-color 0.2s",
  },
  copyBtnSuccess: {
    backgroundColor: "#16a34a",
    color: "#ffffff",
    border: "none",
    borderRadius: "6px",
    padding: "6px 14px",
    fontSize: "12px",
    fontWeight: "600",
  },
  machineIdHelp: {
    fontSize: "12px",
    color: "#64748b",
    margin: "8px 0 0",
    lineHeight: 1.4,
  },
  infoAlert: {
    backgroundColor: "#fef2f2",
    color: "#991b1b",
    border: "1px solid #fecaca",
    borderRadius: "8px",
    padding: "10px 14px",
    fontSize: "13px",
    marginBottom: "16px",
  },
  errorAlert: {
    backgroundColor: "#fee2e2",
    color: "#b91c1c",
    border: "1px solid #fca5a5",
    borderRadius: "8px",
    padding: "10px 14px",
    fontSize: "13px",
    marginBottom: "16px",
  },
  successAlert: {
    backgroundColor: "#dcfce7",
    color: "#15803d",
    border: "1px solid #86efac",
    borderRadius: "8px",
    padding: "10px 14px",
    fontSize: "13px",
    marginBottom: "16px",
  },
  inputLabel: {
    display: "block",
    fontSize: "11px",
    fontWeight: "700",
    color: "#475569",
    letterSpacing: "0.5px",
    marginBottom: "6px",
  },
  textarea: {
    width: "100%",
    boxSizing: "border-box",
    padding: "10px 12px",
    borderRadius: "8px",
    border: "1px solid #cbd5e1",
    fontSize: "13px",
    fontFamily: "monospace",
    resize: "none",
    outline: "none",
  },
  submitBtn: {
    width: "100%",
    marginTop: "16px",
    backgroundColor: "#2563eb",
    color: "#ffffff",
    padding: "12px",
    borderRadius: "8px",
    fontSize: "14px",
    fontWeight: "600",
    border: "none",
    cursor: "pointer",
    transition: "background 0.2s",
  },
  submitBtnDisabled: {
    width: "100%",
    marginTop: "16px",
    backgroundColor: "#94a3b8",
    color: "#ffffff",
    padding: "12px",
    borderRadius: "8px",
    fontSize: "14px",
    fontWeight: "600",
    border: "none",
    cursor: "not-allowed",
  },
  footer: {
    textAlign: "center",
    marginTop: "20px",
    fontSize: "12px",
    color: "#94a3b8",
  },
};
