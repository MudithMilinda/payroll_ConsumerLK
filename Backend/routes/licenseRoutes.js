const express = require("express");
const router = express.Router();
const licenseService = require("../services/licenseService");

// A process started directly with Node is the local development server. The
// packaged Windows application exposes `process.pkg`, so it must always keep
// the on-premise activation flow. Hosted deployments should run with
// NODE_ENV=production, which also keeps the activation flow enabled.
const isLocalDevelopment = () => !process.pkg && process.env.NODE_ENV !== "production";
const requiresActivation = () =>
  !isLocalDevelopment() &&
  (process.env.DEPLOYMENT_MODE || "onprem").toLowerCase() !== "cloud";

/**
 * GET /api/license/status
 * Returns current licensing status
 */
router.get("/status", (req, res) => {
  const isCloud = !requiresActivation();

  if (isCloud) {
    return res.json({
      cloudMode: true,
      valid: true,
      message: "Running in Cloud Mode (No local hardware locking)",
    });
  }

  const status = licenseService.getLicenseStatus();
  return res.json({
    cloudMode: false,
    ...status,
  });
});

/**
 * POST /api/license/activate
 * Accepts a license key and activates this machine
 */
router.post("/activate", (req, res) => {
  const isCloud = !requiresActivation();
  if (isCloud) {
    return res.status(400).json({ error: "Activation is not required in Cloud Mode." });
  }

  const { licenseKey } = req.body;
  if (!licenseKey) {
    return res.status(400).json({ error: "License key is required." });
  }

  const result = licenseService.saveLicenseKey(licenseKey);
  if (!result.valid) {
    return res.status(400).json({
      error: result.message || "Failed to activate license.",
      reason: result.reason,
    });
  }

  return res.json({
    success: true,
    message: "Product activated successfully!",
    payload: result.payload,
    daysRemaining: result.daysRemaining,
  });
});

module.exports = router;
