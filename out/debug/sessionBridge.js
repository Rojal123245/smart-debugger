"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.SessionBridge = void 0;
const path = __importStar(require("path"));
const vscode = __importStar(require("vscode"));
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
class SessionBridge {
    context;
    constructor(context) {
        this.context = context;
    }
    async analyzeFile(entryFile) {
        const workspaceFolder = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(entryFile));
        const workingDirectory = workspaceFolder?.uri.fsPath ?? path.dirname(entryFile);
        const config = vscode.workspace.getConfiguration("smartDebugger");
        const payload = {
            entry_file: entryFile,
            working_directory: workingDirectory,
            runtime: {
                command: "node",
                args: ["--enable-source-maps"]
            },
            env: [],
            output_limit: 4000,
            trace_threshold: Number(config.get("traceThreshold", 0.75)),
            enable_tracing: Boolean(config.get("enableTracing", true))
        };
        return this.invokeEngine(payload, workingDirectory, String(config.get("enginePath", "")));
    }
    invokeEngine(payload, cwd, configuredEnginePath) {
        const configuredPath = configuredEnginePath.trim();
        const configuredBinary = configuredPath.length > 0 ? configuredPath : undefined;
        const bundledBinary = this.getBundledBinaryPath();
        const bundledManifest = path.resolve(this.context.extensionPath, "engine", "Cargo.toml");
        const devManifest = path.resolve(this.context.extensionPath, "..", "engine", "Cargo.toml");
        const manifestPath = [bundledManifest, devManifest].find((candidatePath) => fs.existsSync(candidatePath));
        if (configuredBinary && !fs.existsSync(configuredBinary)) {
            return Promise.resolve({
                status: "error",
                message: `Configured enginePath does not exist: ${configuredBinary}`
            });
        }
        const binaryPath = configuredBinary ?? bundledBinary;
        if (!binaryPath && !manifestPath) {
            return Promise.resolve({
                status: "error",
                message: "Smart Debugger engine was not found. Set smartDebugger.enginePath to the engine binary path, or reinstall/update the extension with a bundled engine."
            });
        }
        const command = binaryPath ?? "cargo";
        const args = binaryPath ? [] : ["run", "--quiet", "--manifest-path", manifestPath];
        return new Promise((resolve) => {
            const child = (0, child_process_1.spawn)(command, args, { cwd });
            let stdout = "";
            let stderr = "";
            child.stdout.on("data", (chunk) => {
                stdout += chunk.toString();
            });
            child.stderr.on("data", (chunk) => {
                stderr += chunk.toString();
            });
            child.on("error", (error) => {
                resolve({
                    status: "error",
                    message: `Failed to start engine: ${error.message}`
                });
            });
            child.on("close", () => {
                if (!stdout.trim()) {
                    resolve({
                        status: "error",
                        message: `Engine produced no JSON response.\n${stderr}`
                    });
                    return;
                }
                try {
                    resolve(JSON.parse(stdout.trim()));
                }
                catch {
                    resolve({
                        status: "error",
                        message: `Engine response parse failure.\nRaw stdout:\n${stdout}\nStderr:\n${stderr}`
                    });
                }
            });
            child.stdin.write(JSON.stringify(payload));
            child.stdin.end();
        });
    }
    getBundledBinaryPath() {
        const executableName = process.platform === "win32" ? "smart_debugger_engine.exe" : "smart_debugger_engine";
        const candidatePath = path.resolve(this.context.extensionPath, "bin", process.platform, executableName);
        return fs.existsSync(candidatePath) ? candidatePath : undefined;
    }
}
exports.SessionBridge = SessionBridge;
//# sourceMappingURL=sessionBridge.js.map