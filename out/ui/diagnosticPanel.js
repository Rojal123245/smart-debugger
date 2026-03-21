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
exports.DiagnosticPanel = void 0;
const vscode = __importStar(require("vscode"));
class DiagnosticPanel {
    panel;
    highlightDecoration;
    constructor() {
        this.highlightDecoration = vscode.window.createTextEditorDecorationType({
            backgroundColor: new vscode.ThemeColor("editor.wordHighlightStrongBackground"),
            border: "1px solid",
            borderColor: new vscode.ThemeColor("editor.wordHighlightStrongBorder")
        });
    }
    dispose() {
        this.highlightDecoration.dispose();
        this.panel?.dispose();
    }
    async show(report) {
        if (!this.panel) {
            this.panel = vscode.window.createWebviewPanel("smartDebuggerPanel", "Smart Debugger", vscode.ViewColumn.Beside, { enableScripts: false });
            this.panel.onDidDispose(() => {
                this.panel = undefined;
            });
        }
        this.panel.webview.html = this.renderHtml(report);
        await this.highlightTopCandidate(report);
    }
    renderHtml(report) {
        const candidates = report.candidates
            .slice(0, 5)
            .map((candidate) => `<li><strong>${candidate.location.file_path}:${candidate.location.line}:${candidate.location.column}</strong> - ${Math.round(candidate.confidence * 100)}%<br/>${escapeHtml(candidate.reason)}</li>`)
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
    async highlightTopCandidate(report) {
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
        }
        catch {
            // Ignore non-openable candidate locations (for example transient paths).
        }
    }
}
exports.DiagnosticPanel = DiagnosticPanel;
function escapeHtml(input) {
    return input
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");
}
function isNavigableFilePath(filePath) {
    return filePath.startsWith("/") || /^[A-Za-z]:[\\/]/.test(filePath);
}
//# sourceMappingURL=diagnosticPanel.js.map