const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

// Resolve secure data directory (C:\ProgramData\PayrollSystem on Windows, fallback to local directory)
function getDataDirectory() {
  if (process.platform === "win32" && process.env.ALLUSERSPROFILE) {
    const programDataDir = path.join(process.env.ALLUSERSPROFILE, "PayrollSystem");
    try {
      if (!fs.existsSync(programDataDir)) {
        fs.mkdirSync(programDataDir, { recursive: true });
      }
      return programDataDir;
    } catch (_) {
      // Fallback if permission restricted
      return process.cwd();
    }
  }
  return process.cwd();
}

const SECURE_DIR = getDataDirectory();
const LICENSE_FILE_PATH = path.join(SECURE_DIR, "license.lic");
const TIMESTAMP_FILE_PATH = path.join(SECURE_DIR, ".sys_ts");
// Local fallback file check for portable testing
const LOCAL_LICENSE_FALLBACK = path.join(process.cwd(), "license.lic");

// Secret master salt used for signing / HMAC (Keep this secret)
const MASTER_SECRET = process.env.LICENSE_MASTER_SECRET || "PAYROLL_ENTERPRISE_SECRET_KEY_9921#*!";

/**
 * Reads permanent hardware identifiers to generate a unique Machine ID.
 * Works natively on Windows using PowerShell / WMI without external npm dependencies.
 */
function getMachineId() {
  let motherboardUUID = "";
  let cpuId = "";
  let diskSerial = "";

  if (process.platform === "win32") {
    try {
      // 1. Motherboard UUID
      motherboardUUID = execSync("wmic csproduct get uuid", { timeout: 3000, stdio: ["ignore", "pipe", "ignore"] })
        .toString()
        .replace(/UUID|\s+/gi, "")
        .trim();
    } catch {
      try {
        motherboardUUID = execSync('powershell -Command "(Get-CimInstance Win32_ComputerSystemProduct).UUID"', { timeout: 3000 })
          .toString()
          .trim();
      } catch (_) {}
    }

    try {
      // 2. CPU Processor ID
      cpuId = execSync("wmic cpu get processorid", { timeout: 3000, stdio: ["ignore", "pipe", "ignore"] })
        .toString()
        .replace(/ProcessorId|\s+/gi, "")
        .trim();
    } catch {
      try {
        cpuId = execSync('powershell -Command "(Get-CimInstance Win32_Processor).ProcessorId"', { timeout: 3000 })
          .toString()
          .trim();
      } catch (_) {}
    }

    try {
      // 3. Disk Serial
      diskSerial = execSync("wmic diskdrive get serialnumber", { timeout: 3000, stdio: ["ignore", "pipe", "ignore"] })
        .toString()
        .replace(/SerialNumber|\s+/gi, "")
        .trim();
    } catch (_) {}
  }

  // Fallback if not on Windows or hardware info restricted
  if (!motherboardUUID && !cpuId) {
    const os = require("os");
    motherboardUUID = `${os.hostname()}-${os.platform()}-${os.arch()}`;
  }

  const rawFingerprint = `${motherboardUUID}#${cpuId}#${diskSerial}`;
  
  // Create a 16-character cleanly formatted Machine ID: e.g. "A1B2-C3D4-E5F6-G7H8"
  const hash = crypto.createHash("sha256").update(rawFingerprint).digest("hex").toUpperCase();
  const machineId = hash.substring(0, 16).match(/.{1,4}/g).join("-");

  return machineId;
}

/**
 * Encrypt and sign a license payload (For YOU to generate licenses for clients)
 */
function generateLicenseKey({ machineId, clientName, expiryDate, maxEmployees = 500, features = ["all"] }) {
  const payload = {
    machineId: machineId.trim().toUpperCase(),
    clientName,
    expiryDate, // Format: "YYYY-MM-DD"
    maxEmployees,
    features,
    issuedAt: new Date().toISOString(),
  };

  const payloadString = JSON.stringify(payload);
  const signature = crypto.createHmac("sha256", MASTER_SECRET).update(payloadString).digest("hex");

  // Combine payload + signature encoded in Base64
  const licensePackage = {
    payload,
    signature,
  };

  return Buffer.from(JSON.stringify(licensePackage)).toString("base64");
}

/**
 * Decrypt & Verify a license string
 */
function verifyLicenseKey(licenseBase64) {
  try {
    const decoded = Buffer.from(licenseBase64, "base64").toString("utf-8");
    const { payload, signature } = JSON.parse(decoded);

    // 1. Verify cryptographic HMAC signature
    const expectedSignature = crypto.createHmac("sha256", MASTER_SECRET).update(JSON.stringify(payload)).digest("hex");
    if (signature !== expectedSignature) {
      return { valid: false, reason: "TAMPERED", message: "License key signature is invalid or has been modified!" };
    }

    // 2. Verify Machine ID
    const currentMachineId = getMachineId();
    if (payload.machineId !== currentMachineId) {
      return {
        valid: false,
        reason: "MACHINE_MISMATCH",
        message: `This license is registered to a different computer (Registered: ${payload.machineId}, Current: ${currentMachineId}).`,
      };
    }

    // 3. Verify Expiry Date
    const today = new Date();
    const expiry = new Date(payload.expiryDate);
    // Give expiry until end of day (23:59:59)
    expiry.setHours(23, 59, 59, 999);

    if (today > expiry) {
      return {
        valid: false,
        reason: "EXPIRED",
        message: `License expired on ${payload.expiryDate}. Please contact your software provider to renew.`,
      };
    }

    // 4. Anti-Clock Rollback Check
    if (fs.existsSync(TIMESTAMP_FILE_PATH)) {
      try {
        const lastRecorded = new Date(fs.readFileSync(TIMESTAMP_FILE_PATH, "utf-8").trim());
        if (today < lastRecorded) {
          return {
            valid: false,
            reason: "CLOCK_TAMPER",
            message: "System clock rollback detected! Please set your computer's clock to the current date and time.",
          };
        }
      } catch (_) {}
    }

    // Update last recorded timestamp
    try {
      fs.writeFileSync(TIMESTAMP_FILE_PATH, today.toISOString(), "utf-8");
    } catch (_) {}

    // Calculate days remaining
    const diffTime = expiry.getTime() - today.getTime();
    const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    return {
      valid: true,
      payload,
      daysRemaining,
      expiringSoon: daysRemaining <= 15,
    };
  } catch (error) {
    return { valid: false, reason: "INVALID_FORMAT", message: "Malformed or unreadable license key." };
  }
}

/**
 * Checks existing saved license file or returns current machine status
 */
function getLicenseStatus() {
  const currentMachineId = getMachineId();

  let targetPath = LICENSE_FILE_PATH;
  if (!fs.existsSync(targetPath) && fs.existsSync(LOCAL_LICENSE_FALLBACK)) {
    targetPath = LOCAL_LICENSE_FALLBACK;
  }

  if (!fs.existsSync(targetPath)) {
    return {
      installed: false,
      valid: false,
      machineId: currentMachineId,
      message: "No license installed on this machine.",
    };
  }

  const savedKey = fs.readFileSync(targetPath, "utf-8").trim();
  const result = verifyLicenseKey(savedKey);

  return {
    ...result,
    installed: true,
    machineId: currentMachineId,
  };
}

/**
 * Save new license key to disk
 */
function saveLicenseKey(licenseBase64) {
  const verification = verifyLicenseKey(licenseBase64.trim());
  if (!verification.valid) {
    return verification;
  }

  fs.writeFileSync(LICENSE_FILE_PATH, licenseBase64.trim(), "utf-8");
  return { success: true, ...verification };
}

module.exports = {
  getMachineId,
  generateLicenseKey,
  verifyLicenseKey,
  getLicenseStatus,
  saveLicenseKey,
};
