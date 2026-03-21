const fs = require("fs");
const path = require("path");

const platformMap = {
  darwin: "darwin",
  linux: "linux",
  win32: "win32"
};

const platformDir = platformMap[process.platform];
if (!platformDir) {
  throw new Error(`Unsupported platform for engine bundling: ${process.platform}`);
}

const executableName = process.platform === "win32" ? "smart_debugger_engine.exe" : "smart_debugger_engine";
const sourceBinary = path.resolve(
  __dirname,
  "..",
  "..",
  "engine",
  "target",
  "release",
  executableName
);
const targetDir = path.resolve(__dirname, "..", "bin", platformDir);
const targetBinary = path.resolve(targetDir, executableName);

if (!fs.existsSync(sourceBinary)) {
  throw new Error(
    `Engine binary not found at ${sourceBinary}. Build it first with: cargo build --release (from the engine folder).`
  );
}

fs.mkdirSync(targetDir, { recursive: true });
fs.copyFileSync(sourceBinary, targetBinary);
if (process.platform !== "win32") {
  fs.chmodSync(targetBinary, 0o755);
}

console.log(`Bundled engine binary: ${targetBinary}`);
