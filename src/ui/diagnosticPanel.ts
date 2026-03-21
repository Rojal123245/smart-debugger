import * as vscode from "vscode";
import { DiagnosticReport } from "../types";

export class DiagnosticPanel {
  private panel: vscode.WebviewPanel | undefined;
  private readonly highlightDecoration: vscode.TextEditorDecorationType;

  constructor() {
    this.highlightDecoration = vscode.window.createTextEditorDecorationType({
      backgroundColor: new vscode.ThemeColor("editor.wordHighlightStrongBackground"),
      border: "1px solid",
      borderColor: new vscode.ThemeColor("editor.wordHighlightStrongBorder")
    });
  }

  public dispose(): void {
    this.highlightDecoration.dispose();
    this.panel?.dispose();
  }

  public async show(report: DiagnosticReport): Promise<void> {
    if (!this.panel) {
      this.panel = vscode.window.createWebviewPanel(
        "smartDebuggerPanel",
        "Smart Debugger",
        vscode.ViewColumn.Beside,
        { enableScripts: false }
      );
      this.panel.onDidDispose(() => {
        this.panel = undefined;
      });
    }

    this.panel.webview.html = this.renderHtml(report);
    await this.highlightTopCandidate(report);
  }

  private renderHtml(report: DiagnosticReport): string {
    const candidates = report.candidates
      .slice(0, 5)
      .map(
        (candidate) =>
          `<li><strong>${candidate.location.file_path}:${candidate.location.line}:${candidate.location.column}</strong> - ${Math.round(
            candidate.confidence * 100
          )}%<br/>${escapeHtml(candidate.reason)}</li>`
      )
      .join("");
    const nextSteps = report.next_steps.map((step) => `<li>${escapeHtml(step)}</li>`).join("");

    return `<!DOCTYPE html>
<html>
  <body>
    <h2>Likely Root Cause</h2>
    <p><strong>Summary:</strong> ${escapeHtml(report.summary)}</p>
    <p><strong>Root cause:</strong> ${escapeHtml(report.root_cause)}</p>
    <p><strong>Confidence:</strong> ${Math.round(report.confidence * 100)}%</p>
    <p><strong>Tracing used:</strong> ${report.trace_used ? "Yes" : "No"}</p>
    ${report.ai_explanation ? `<p><strong>AI explanation:</strong> ${escapeHtml(report.ai_explanation)}</p>` : ""}
    <h3>Candidates</h3>
    <ol>${candidates || "<li>No candidates available.</li>"}</ol>
    <h3>Next steps</h3>
    <ol>${nextSteps || "<li>No suggested steps.</li>"}</ol>
    <h3>Error excerpt</h3>
    <pre>${escapeHtml(report.raw_error_excerpt)}</pre>
  </body>
</html>`;
  }

  private async highlightTopCandidate(report: DiagnosticReport): Promise<void> {
    const candidate = report.candidates.find((item) => isNavigableFilePath(item.location.file_path));
    if (!candidate) {
      return;
    }

    try {
      const uri = vscode.Uri.file(candidate.location.file_path);
      const doc = await vscode.workspace.openTextDocument(uri);
      const editor = await vscode.window.showTextDocument(doc, { preview: false });
      const lineIdx = Math.max(0, candidate.location.line - 1);
      const colIdx = Math.max(0, candidate.location.column - 1);
      const line = doc.lineAt(Math.min(lineIdx, doc.lineCount - 1));
      const start = new vscode.Position(line.lineNumber, Math.min(colIdx, line.text.length));
      const end = new vscode.Position(line.lineNumber, line.text.length);
      const range = new vscode.Range(start, end);
      editor.setDecorations(this.highlightDecoration, [range]);
      editor.selection = new vscode.Selection(start, start);
      editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
    } catch {
      // Ignore non-openable candidate locations (for example transient paths).
    }
  }
}

function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function isNavigableFilePath(filePath: string): boolean {
  return filePath.startsWith("/") || /^[A-Za-z]:[\\/]/.test(filePath);
}
