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
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const explainer_1 = require("./ai/explainer");
const sessionBridge_1 = require("./debug/sessionBridge");
const diagnosticPanel_1 = require("./ui/diagnosticPanel");
let panel;
function activate(context) {
    const bridge = new sessionBridge_1.SessionBridge(context);
    panel = new diagnosticPanel_1.DiagnosticPanel();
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
        response.result.ai_explanation = await (0, explainer_1.maybeExplain)(response.result, {
            enabled: Boolean(config.get("enableAiExplanation", false)),
            provider: String(config.get("aiProvider", "template")),
            model: String(config.get("openaiModel", "gpt-4o-mini"))
        });
        await panel?.show(response.result);
        await showCandidateQuickPick(response.result);
        vscode.window.showInformationMessage(`Smart Debugger confidence: ${Math.round(response.result.confidence * 100)}%`);
    });
    context.subscriptions.push(command, panel);
}
function deactivate() {
    panel?.dispose();
}
async function showCandidateQuickPick(report) {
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
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        vscode.window.showWarningMessage(`Could not open candidate location: ${message}`);
    }
}
function isNavigableFilePath(filePath) {
    return filePath.startsWith("/") || /^[A-Za-z]:[\\/]/.test(filePath);
}
//# sourceMappingURL=extension.js.map