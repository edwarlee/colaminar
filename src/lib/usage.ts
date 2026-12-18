import type { AiCall } from "./contracts";

type Counts = {
  requests: number;
  input: number | null;
  output: number | null;
  thinking: number | null;
  thinkingReports: number;
  partial: boolean;
};

// Reasoning is a subset of completion tokens. Never add it to the billable total.
export function usageTotals(counts: Counts) {
  const { input, output, requests } = counts;
  return {
    ...counts,
    tokens:
      requests && input === null && output === null
        ? null
        : (input ?? 0) + (output ?? 0),
  };
}

export function summarizeCalls(calls: AiCall[]) {
  const sum = (field: "input" | "output" | "thinking") => {
    const values = calls
      .map((call) => call[field])
      .filter((value) => value != null);
    return values.length ? values.reduce((a, b) => a + b, 0) : null;
  };
  return usageTotals({
    requests: calls.length,
    input: sum("input"),
    output: sum("output"),
    thinking: sum("thinking"),
    thinkingReports: calls.filter((call) => call.thinking != null).length,
    partial: calls.some((call) => call.input === null || call.output === null),
  });
}

export type UsageSummary = ReturnType<typeof usageTotals>;
export type UsageReport = {
  total: UsageSummary;
  failed: number;
  cached: number | null;
  history?: {
    through: string;
    models: { model: string; input: number; cached: number; output: number }[];
    subsequent: number;
  };
  sessions: number;
  models: { model: string; usage: UsageSummary }[];
  tasks: { stage: AiCall["stage"]; requests: number }[];
};
