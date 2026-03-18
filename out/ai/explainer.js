"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.maybeExplain = maybeExplain;
async function maybeExplain(report, config) {
    if (!config.enabled) {
        return undefined;
    }
    if (config.provider === "openai") {
        const fromOpenAi = await tryOpenAiExplanation(report, config.model);
        if (fromOpenAi) {
            return fromOpenAi;
        }
    }
    return templateExplanation(report);
}
function templateExplanation(report) {
    const top = report.candidates[0];
    const location = top
        ? `${top.location.file_path}:${top.location.line}:${top.location.column}`
        : "unknown location";
    return `Most evidence points to ${location}. ${report.root_cause} Start with the first candidate, verify variable state, then apply the suggested next steps.`;
}
async function tryOpenAiExplanation(report, model) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
        return undefined;
    }
    const body = {
        model,
        input: [
            {
                role: "system",
                content: [
                    {
                        type: "input_text",
                        text: "You are a debugging assistant. Summarize root cause in 3 concise sentences."
                    }
                ]
            },
            {
                role: "user",
                content: [
                    {
                        type: "input_text",
                        text: JSON.stringify(report)
                    }
                ]
            }
        ]
    };
    try {
        const response = await fetch("https://api.openai.com/v1/responses", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${apiKey}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify(body)
        });
        if (!response.ok) {
            return undefined;
        }
        const data = (await response.json());
        return data.output_text;
    }
    catch {
        return undefined;
    }
}
//# sourceMappingURL=explainer.js.map