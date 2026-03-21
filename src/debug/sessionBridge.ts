import * as path from "path";
import * as vscode from "vscode";
import { spawn } from "child_process";
import * as fs from "fs";
import { DiagnosticRequest, DiagnosticResponse } from "../types";

export class SessionBridge {
  constructor(private readonly context: vscode.ExtensionContext) {}

  public async analyzeFile(entryFile: string): Promise<DiagnosticResponse> {
    const workspaceFolder = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(entryFile));
    const workingDirectory = workspaceFolder?.uri.fsPath ?? path.dirname(entryFile);
    const config = vscode.workspace.getConfiguration("smartDebugger");

    const payload: DiagnosticRequest = {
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

  private invokeEngine(
    payload: DiagnosticRequest,
    cwd: string,
    configuredEnginePath: string
  ): Promise<DiagnosticResponse> {
    const configuredPath = configuredEnginePath.trim();
    const configuredBinary = configuredPath.length > 0 ? configuredPath : undefined;
    const bundledBinary = this.getBundledBinaryPath();
    const bundledManifest = path.resolve(this.context.extensionPath, "engine", "Cargo.toml");
    const devManifest = path.resolve(this.context.extensionPath, "..", "engine", "Cargo.toml");
    const manifestPath = [bundledManifest, devManifest].find((candidatePath) =>
      fs.existsSync(candidatePath)
    );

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
        message:
          "Smart Debugger engine was not found. Set smartDebugger.enginePath to the engine binary path, or reinstall/update the extension with a bundled engine."
      });
    }

    const command = binaryPath ?? "cargo";
    const args = binaryPath ? [] : ["run", "--quiet", "--manifest-path", manifestPath as string];

    return new Promise((resolve) => {
      const child = spawn(command, args, { cwd });
      let stdout = "";
      let stderr = "";

      child.stdout.on("data", (chunk: Buffer) => {
        stdout += chunk.toString();
      });
      child.stderr.on("data", (chunk: Buffer) => {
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
          resolve(JSON.parse(stdout.trim()) as DiagnosticResponse);
        } catch {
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

  private getBundledBinaryPath(): string | undefined {
    const executableName = process.platform === "win32" ? "smart_debugger_engine.exe" : "smart_debugger_engine";
    const candidatePath = path.resolve(this.context.extensionPath, "bin", process.platform, executableName);
    return fs.existsSync(candidatePath) ? candidatePath : undefined;
  }
}
