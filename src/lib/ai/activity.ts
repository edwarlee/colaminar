import { AsyncLocalStorage } from "node:async_hooks";
import type { AiCall } from "../contracts";

// Each operation (including work scheduled after the response) owns its buffer.
const calls = new AsyncLocalStorage<AiCall[]>();

export function collectCalls<T>(buffer: AiCall[], task: () => Promise<T>) {
  return calls.run(buffer, task);
}

export function recordCall(
  stage: AiCall["stage"],
  model: string,
  started: number,
  usage: { inputTokens?: number; outputTokens?: number },
) {
  calls.getStore()?.push({
    stage,
    model,
    ms: Math.max(0, Math.round(performance.now() - started)),
    input: usage.inputTokens ?? null,
    output: usage.outputTokens ?? null,
    at: Date.now(),
  });
}
