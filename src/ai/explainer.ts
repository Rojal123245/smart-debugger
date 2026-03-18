import { DiagnosticReport } from "../types";

export interface AiConfig {
  enabled: boolean;
  provider: "template" | "openai";
  model: string;
}

export async function maybeExplain(
  report: DiagnosticReport,
  config: AiConfig
): Promise<string | undefined> {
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

function templateExplanation(report: DiagnosticReport): string {
  const top = report.candidates[0];
  const location = top
    ? `${top.location.file_path}:${top.location.line}:${top.location.column}`
    : "unknown location";
  return `Most evidence points to ${location}. ${report.root_cause} Start with the first candidate, verify variable state, then apply the suggested next steps.`;
}

async function tryOpenAiExplanation(
  report: DiagnosticReport,
  model: string
): Promise<string | undefined> {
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
    const data = (await response.json()) as {
      output_text?: string;
    };
    return data.output_text;
  } catch {
    return undefined;
  }
}
