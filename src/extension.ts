import * as vscode from "vscode";
import { maybeExplain } from "./ai/explainer";
import { SessionBridge } from "./debug/sessionBridge";
import { DiagnosticPanel } from "./ui/diagnosticPanel";
import { DiagnosticReport } from "./types";

let panel: DiagnosticPanel | undefined;

export function activate(context: vscode.ExtensionContext): void {
  const bridge = new SessionBridge(context);
  panel = new DiagnosticPanel();

  const command = vscode.commands.registerCommand("smartDebugger.runAnalysis", async () => {
    const activeEditor = vscode.window.activeTextEditor;
    if (!activeEditor) {
      vscode.window.showErrorMessage("Open a file before running Smart Debugger analysis.");
      return;
    }

    const entryFile = activeEditor.document.uri.fsPath;
    vscode.window.showInformationMessage("Smart Debugger is analyzing the file...");

    const response = await bridge.analyzeFile(entryFile);
    if (response.status !== "ok" || !response.result) {
      vscode.window.showErrorMessage(response.message ?? "Smart Debugger failed.");
      return;
    }

    const config = vscode.workspace.getConfiguration("smartDebugger");
    response.result.ai_explanation = await maybeExplain(response.result, {
      enabled: Boolean(config.get("enableAiExplanation", false)),
      provider: String(config.get("aiProvider", "template")) as "template" | "openai",
      model: String(config.get("openaiModel", "gpt-4o-mini"))
    });

    await panel?.show(response.result);
    await showCandidateQuickPick(response.result);
    vscode.window.showInformationMessage(
      `Smart Debugger confidence: ${Math.round(response.result.confidence * 100)}%`
    );
  });

  context.subscriptions.push(command, panel);
}

export function deactivate(): void {
  panel?.dispose();
}

async function showCandidateQuickPick(report: DiagnosticReport): Promise<void> {
  const options = report.candidates
    .filter((candidate) => isNavigableFilePath(candidate.location.file_path))
    .slice(0, 8)
    .map((candidate) => ({
      label: `${Math.round(candidate.confidence * 100)}% - ${candidate.location.file_path}:${candidate.location.line}`,
      description: candidate.reason,
      location: candidate.location
    }));

  if (options.length === 0) {
    return;
  }

  const picked = await vscode.window.showQuickPick(options, {
    title: "Smart Debugger: Jump to a likely root-cause candidate",
    placeHolder: "Select a candidate frame to inspect"
  });
  if (!picked) {
    return;
  }

  try {
    const uri = vscode.Uri.file(picked.location.file_path);
    const doc = await vscode.workspace.openTextDocument(uri);
    const editor = await vscode.window.showTextDocument(doc, { preview: false });
    const line = Math.max(0, picked.location.line - 1);
    const col = Math.max(0, picked.location.column - 1);
    const position = new vscode.Position(line, col);
    editor.selection = new vscode.Selection(position, position);
    editor.revealRange(new vscode.Range(position, position), vscode.TextEditorRevealType.InCenter);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    vscode.window.showWarningMessage(`Could not open candidate location: ${message}`);
  }
}

function isNavigableFilePath(filePath: string): boolean {
  return filePath.startsWith("/") || /^[A-Za-z]:[\\/]/.test(filePath);
}
