import type { AiCall } from "./contracts";

export function summarizeCalls(calls: AiCall[]) {
  const count = (field: "input" | "output") => {
    const values = calls
      .map((call) => call[field])
      .filter((value) => value !== null);
    return calls.length && !values.length
      ? null
      : values.reduce((a, b) => a + b, 0);
  };
  const input = count("input");
  const output = count("output");
  return {
    requests: calls.length,
    input,
    output,
    tokens:
      input === null && output === null ? null : (input ?? 0) + (output ?? 0),
    partial: calls.some((call) => call.input === null || call.output === null),
  };
}

export type UsageSummary = ReturnType<typeof summarizeCalls>;
export type UsageReport = {
  total: UsageSummary;
  sessions: number;
  models: { model: string; usage: UsageSummary }[];
  tasks: { stage: AiCall["stage"]; requests: number }[];
};
