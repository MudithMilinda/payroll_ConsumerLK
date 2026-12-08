/**
 * Master Build Script: Packages React + Express + Protected Bytecode into Windows Setup
 */

const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT_DIR = path.join(__dirname, "../..");
const BACKEND_DIR = path.join(__dirname, "..");
const FRONTEND_DIR = path.join(ROOT_DIR, "Frontend");
const ISS_FILE = path.join(BACKEND_DIR, "installer/setup-script.iss");

console.log("\n=======================================================");
console.log("🚀 STARTING COMPLETE WINDOWS SETUP BUILD PROCESS");
console.log("=======================================================\n");

// 1. Compile V8 Bytecode for license security
console.log("Step 1: Protecting backend with V8 machine bytecode...");
require("./build-protected");

// 2. Check Frontend Build
const frontendBuild = path.join(FRONTEND_DIR, "build");
if (!fs.existsSync(frontendBuild)) {
  console.log("\nStep 2: Building React production bundle...");
  execSync("npm run build", { cwd: FRONTEND_DIR, stdio: "inherit" });
} else {
  console.log("\nStep 2: Frontend build already exists at Frontend/build.");
}

// 3. Compile Backend with pkg
console.log("\nStep 3: Compiling Backend into standalone executable...");
const binDir = path.join(BACKEND_DIR, "bin");
if (!fs.existsSync(binDir)) {
  fs.mkdirSync(binDir, { recursive: true });
}

try {
  execSync("npx pkg . --targets node22-win-x64 --output bin/payroll-app.exe", {
    cwd: BACKEND_DIR,
    stdio: "inherit",
  });
  console.log("✅ Success: Backend compiled to bin/payroll-app.exe");
} catch (err) {
  console.error("❌ Failed to compile with pkg:", err.message);
}

// 4. Inno Setup Compilation
console.log("\nStep 4: Checking Inno Setup Compiler (ISCC)...");
const possibleISCCPaths = [
  "iscc",
  "C:\\Users\\Thusha\\AppData\\Local\\Programs\\Inno Setup 6\\ISCC.exe",
  path.join(process.env.LOCALAPPDATA || "", "Programs\\Inno Setup 6\\ISCC.exe"),
  "C:\\Program Files (x86)\\Inno Setup 6\\ISCC.exe",
  "C:\\Program Files\\Inno Setup 6\\ISCC.exe",
];

let isccExe = null;
for (const p of possibleISCCPaths) {
  try {
    execSync(`"${p}" /?`, { stdio: "ignore" });
    isccExe = p;
    break;
  } catch (_) {}
}

if (isccExe) {
  console.log(`Found Inno Setup at: ${isccExe}`);
  console.log("Building Windows Setup Installer (Payroll_Setup_v1.0.exe)...");
  execSync(`"${isccExe}" "${ISS_FILE}"`, { stdio: "inherit" });
  console.log("\n🎉 SUCCESS! Installer created at: dist-installer/Payroll_Setup_v1.0.exe");
} else {
  console.log("\n💡 Note: Inno Setup compiler is not yet installed on this PC.");
  console.log("To create the single Payroll_Setup_v1.0.exe file:");
  console.log("1. Download & install free Inno Setup: https://jrsoftware.org/isdl.php");
  console.log("2. Right-click 'Backend/installer/setup-script.iss' -> Select 'Compile'");
  console.log("   OR re-run: node scripts/build-installer.js");
}

console.log("\n=======================================================");
console.log("✅ BUILD PROCESS COMPLETE");
console.log("=======================================================\n");
