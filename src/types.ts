export interface SourceLocation {
  file_path: string;
  line: number;
  column: number;
}

export interface CandidateIssue {
  reason: string;
  confidence: number;
  location: SourceLocation;
}

export interface DiagnosticReport {
  summary: string;
  root_cause: string;
  confidence: number;
  candidates: CandidateIssue[];
  next_steps: string[];
  raw_error_excerpt: string;
  trace_used: boolean;
  ai_explanation?: string | null;
}

export interface DiagnosticRequest {
  entry_file: string;
  working_directory: string;
  runtime: {
    command: string;
    args: string[];
  };
  env: [string, string][];
  output_limit: number;
  trace_threshold: number;
  enable_tracing: boolean;
}

export interface DiagnosticResponse {
  status: "ok" | "error";
  message?: string;
  result?: DiagnosticReport;
}
