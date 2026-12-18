import { AsyncLocalStorage } from "node:async_hooks";
import { z } from "zod";
import type { AiCall } from "../contracts";

// Each operation (including work scheduled after the response) owns its buffer.
const calls = new AsyncLocalStorage<AiCall[]>();

export function collectCalls<T>(buffer: AiCall[], task: () => Promise<T>) {
  return calls.run(buffer, task);
}

// The SDK normalizes an omitted reasoning count to zero. Preserve the difference.
const providerUsage = z.object({
  prompt_tokens_details: z
    .object({ cached_tokens: z.number().int().nonnegative().nullish() })
    .nullish(),
  completion_tokens_details: z
    .object({
      reasoning_tokens: z.number().int().nonnegative().nullish(),
    })
    .nullish(),
});

export function recordCall(
  stage: AiCall["stage"],
  model: string,
  started: number,
  usage: { inputTokens?: number; outputTokens?: number; raw?: unknown },
  failure?: AiCall["failure"],
) {
  const details = providerUsage.safeParse(usage.raw);
  const call: AiCall = {
    stage,
    model,
    ms: Math.max(0, Math.round(performance.now() - started)),
    input: usage.inputTokens ?? null,
    output: usage.outputTokens ?? null,
    cached: details.data?.prompt_tokens_details?.cached_tokens ?? null,
    thinking: details.data?.completion_tokens_details?.reasoning_tokens ?? null,
    failure,
    at: Date.now(),
  };
  calls.getStore()?.push(call);
  return call;
}
