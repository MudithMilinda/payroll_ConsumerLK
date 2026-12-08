/**
 * Vendor CLI Tool to generate signed licenses for clients
 * Usage:
 *   node scripts/generate-license.js <MACHINE_ID> <CLIENT_NAME> <EXPIRY_DATE_YYYY-MM-DD> [MAX_EMPLOYEES]
 * 
 * Example:
 *   node scripts/generate-license.js 09D0-8737-C6E0-3667 "ABC Holdings" 2027-12-31 250
 */

const licenseService = require("../services/licenseService");

const args = process.argv.slice(2);

if (args.length < 3) {
  console.log(`
======================================================
  🔑 Payroll System - License Key Generator (VENDOR ONLY)
======================================================

Usage:
  node scripts/generate-license.js <MACHINE_ID> <CLIENT_NAME> <EXPIRY_DATE_YYYY-MM-DD> [MAX_EMPLOYEES]

Example:
  node scripts/generate-license.js 09D0-8737-C6E0-3667 "ABC Holdings" 2027-12-31 200
  `);
  process.exit(1);
}

const [machineId, clientName, expiryDate, maxEmployeesStr] = args;
const maxEmployees = maxEmployeesStr ? parseInt(maxEmployeesStr, 10) : 500;

try {
  const licenseKey = licenseService.generateLicenseKey({
    machineId,
    clientName,
    expiryDate,
    maxEmployees,
  });

  console.log(`
======================================================
  ✅ LICENSE KEY GENERATED SUCCESSFULLY
======================================================
Client Name   : ${clientName}
Machine ID    : ${machineId}
Expiry Date   : ${expiryDate}
Max Employees : ${maxEmployees}
------------------------------------------------------
LICENSE KEY (Send this string to your customer):
------------------------------------------------------
${licenseKey}
======================================================
  `);
} catch (error) {
  console.error("❌ Failed to generate license key:", error.message);
}
