const bytenode = require("bytenode");
const fs = require("fs");
const path = require("path");

console.log("==========================================");
console.log("🔒 Compiling Backend to V8 Bytecode (.jsc)");
console.log("==========================================");

const filesToProtect = [
  path.join(__dirname, "../services/licenseService.js"),
];

filesToProtect.forEach((file) => {
  if (fs.existsSync(file)) {
    const jscFile = file.replace(/\.js$/, ".jsc");
    console.log(`Compiling: ${path.basename(file)} -> ${path.basename(jscFile)}`);
    bytenode.compileFile(file, jscFile);
    console.log(`✅ Success: ${path.basename(jscFile)} created (Machine Bytecode)`);
  }
});

console.log("==========================================");
console.log("🎉 All sensitive modules protected!");
console.log("==========================================");
