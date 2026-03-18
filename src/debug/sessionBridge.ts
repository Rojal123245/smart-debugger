import * as path from "path";
import * as vscode from "vscode";
import { spawn } from "child_process";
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
    const useBinary = configuredEnginePath.trim().length > 0;
    const command = useBinary ? configuredEnginePath : "cargo";
    const args = useBinary
      ? []
      : [
          "run",
          "--quiet",
          "--manifest-path",
          path.resolve(this.context.extensionPath, "..", "engine", "Cargo.toml")
        ];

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
}
