import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { APICallError, generateText, streamText } from "ai";
import { z } from "zod";
import { Problem } from "../contracts";
import { config } from "../config/server";
import { responseFormat } from "./response-format";
import { recordCall } from "./activity";
import { prompts } from "./prompts";

type ModelTier = "fast" | "reasoning";
const flash = "deepseek-ai/DeepSeek-V4.1-Flash-1017";
type Stage =
  "draft" | "verify" | "grade" | "plan" | "hint" | "memory" | "discussion";
export function modelId(tier: ModelTier, stage?: Stage) {
  const base = process.env.NEBIUS_REASONING_MODEL?.trim();
  const fast = process.env.NEBIUS_FAST_MODEL?.trim();
  const solver = base === flash ? flash + "-fast" : base;
  if (stage === "memory")
    return process.env.NEBIUS_MEMORY_MODEL?.trim() || solver!;
  if (stage === "verify")
    return process.env.NEBIUS_VERIFY_MODEL?.trim() || solver!;
  if (stage === "grade")
    return process.env.NEBIUS_GRADE_MODEL?.trim() || solver!;
  if (stage === "hint") return process.env.NEBIUS_HINT_MODEL?.trim() || fast!;
  return (tier === "fast" ? fast : base)!;
}
function model(tier: ModelTier, stage?: Stage) {
  return createOpenAICompatible({
    name: "nebius",
    includeUsage: true,
    baseURL: "https://api.tokenfactory.nebius.com/v1",
    apiKey: process.env.NEBIUS_API_KEY?.trim(),
  })(modelId(tier, stage));
}

const budgets = {
  memory: { tokens: 9600, ms: 45000 },
  discussion: { tokens: 2600, ms: 15000 },
  draft: { tokens: 800, ms: 10000 },
  verify: { tokens: 1500, ms: 15000 },
  grade: { tokens: 3200, ms: 24000 },
  plan: { tokens: 1200, ms: 15000 },
  hint: { tokens: 400, ms: 12000 },
};

export async function structured<T>(
  schema: z.ZodType<T>,
  task: string,
  data: unknown,
  fallback: (() => T) | null,
  tier: ModelTier = "reasoning",
  options: {
    signal?: AbortSignal;
    temperature?: number;
    stage?: Stage;
    activity?: Stage | "nudge" | "revisit" | "material";
    outputLimit?: number;
    attemptTimeoutMs?: number;
  } = {},
): Promise<T> {
  if (!config.ai) {
    if (!fallback)
      throw new Problem("This review needs a configured AI model.", 503);
    return schema.parse(fallback());
  }
  const format = responseFormat(schema);
  const stage = options.stage;
  const budget = stage && budgets[stage];
  const selected = model(tier, stage);
  const deepseek = [flash, flash + "-fast"].includes(selected.modelId);
  const prompt =
    task +
    "\nUse valid JSON escapes, including double backslashes for LaTeX commands." +
    "\nGenerate a JSON object with actual values." +
    "\nInput: " +
    JSON.stringify(data);
  // Avoid runaway whitespace and damaged LaTeX in constrained DeepSeek output.
  // Supply a field guide instead and validate both paths with the same schema.
  let native = !(deepseek && (stage === "draft" || stage === "memory"));
  let repair = "";
  const overall =
    options.signal ?? AbortSignal.timeout(budget ? 30000 : 110000);
  for (let attempt = 1; attempt <= 2; attempt++) {
    const signal = budget
      ? AbortSignal.any([
          overall,
          AbortSignal.timeout(options.attemptTimeoutMs ?? budget.ms),
        ])
      : overall;
    const start = performance.now();
    const operation = options.activity ?? stage;
    let recorded: ReturnType<typeof recordCall> | undefined;
    const meta = { stage, model: selected.modelId, attempt, native };
    try {
      const { text, finishReason, usage } = await generateText({
        model: selected,
        maxOutputTokens: options.outputLimit ?? budget?.tokens,
        temperature: options.temperature,
        system: prompts.system,
        prompt: prompt + (native ? "" : format.retryGuide) + repair,
        providerOptions: {
          nebius: {
            ...(native && { response_format: format.native }),
            ...(deepseek &&
              (stage === "draft" || stage === "hint") && {
                chat_template_kwargs: {
                  thinking: false,
                  enable_thinking: false,
                },
              }),
            ...(deepseek &&
              (stage === "verify" ||
                stage === "grade" ||
                stage === "memory") && {
                reasoningEffort: "low",
              }),
          },
        },
        maxRetries: 0,
        abortSignal: signal,
      });
      if (operation)
        recorded = recordCall(operation, selected.modelId, start, usage);
      if (stage)
        console.info("Nebius timing", {
          ...meta,
          ms: Math.round(performance.now() - start),
          finishReason,
          output: usage.outputTokens,
          reasoning: usage.outputTokenDetails.reasoningTokens,
        });
      if (finishReason === "length") throw new SyntaxError("Truncated output");
      return schema.parse(
        JSON.parse(
          text
            .replace(/<think>[\s\S]*?<\/think>/gi, "")
            .trim()
            .replace(/^\x60{3}(json)?\s*/i, "")
            .replace(/\x60{3}$/, ""),
        ),
      );
    } catch (error) {
      // SDK errors can include the entire request, including private answers.
      const status = APICallError.isInstance(error)
        ? error.statusCode
        : undefined;
      const invalid =
        error instanceof SyntaxError
          ? "json"
          : error instanceof z.ZodError
            ? "schema"
            : undefined;
      const timeout = signal.aborted || status === 408 || status === 504;
      if (recorded) recorded.failure = "invalid";
      else if (operation)
        recordCall(
          operation,
          selected.modelId,
          start,
          {},
          timeout ? "timeout" : "error",
        );
      console.warn("Nebius generation failed", {
        ...meta,
        ms: Math.round(performance.now() - start),
        status,
        invalid,
        timeout,
      });
      if (timeout) {
        if (
          stage === "draft" &&
          attempt === 1 &&
          !overall.aborted &&
          signal.aborted
        ) {
          native = false;
          repair = "\nUse compact JSON and one short sentence per field.";
          continue;
        }
        throw new Problem(
          "Nebius took too long" +
            (stage ? " during " + stage : "") +
            ". Try again.",
          504,
        );
      }
      if (invalid) {
        if (attempt === 2)
          throw new Problem(
            "Nebius returned an invalid response. Try again or choose another model.",
            502,
          );
        native = false;
        repair =
          "\nReturn one valid JSON object. Keep math inside $...$ and double every LaTeX backslash in JSON, for example $\\\\frac{1}{2}$. Write every expression in full. Check required keys, types, array lengths and supplied identifiers.";
        if (error instanceof z.ZodError) {
          const issues = error.issues.slice(0, 6).map((issue) => ({
            path: issue.path,
            code: issue.code,
          }));
          repair +=
            "\nCorrect these validation errors: " + JSON.stringify(issues);
        }
        continue;
      }
      // A rejected output format can still work with plain text generation.
      if (attempt === 1 && (status === 400 || status === 422)) {
        native = false;
        continue;
      }
      if (attempt === 1 && status && status >= 500) continue;
      throw providerProblem(status);
    }
  }
  throw new Problem("Generation failed.");
}

function providerProblem(status?: number) {
  const messages: Record<number, string> = {
    401: "Nebius rejected the API key. Check NEBIUS_API_KEY for this deployment.",
    402: "Nebius requires payment. Check the project's balance.",
    403: "Nebius denied access. Check the project's key and model permissions.",
    404: "Nebius couldn't find the requested model. Check the configured model ID.",
    429: "Nebius reached a rate or quota limit. Wait a minute before retrying.",
  };
  if (!status)
    return new Problem("Could not get a response from Nebius. Try again.", 502);
  return new Problem(
    messages[status] ??
      `Nebius returned HTTP ${status}. Check the model and try again.`,
    502,
  );
}
export async function* reply(
  context: unknown,
  topic: string,
  options: {
    signal?: AbortSignal;
    instruction?: string;
    requireComplete?: boolean;
  } = {},
) {
  if (!config.ai) {
    if (options.requireComplete) throw new Problem("Live AI unavailable", 503);
    for (const part of [
      "Try a simple case of " + topic + ". ",
      "Which assumption matters most? ",
      "Ask a partner to change it and predict what happens.",
    ]) {
      yield part;
      await new Promise((r) => setTimeout(r, 140));
    }
    return;
  }
  const timeout = AbortSignal.timeout(budgets.hint.ms);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeout])
    : timeout;
  const selected = model("fast", "hint");
  const start = performance.now();
  let recorded = false;
  const result = streamText({
    model: selected,
    onEnd({ usage }) {
      recorded = true;
      recordCall("hint", selected.modelId, start, usage);
    },
    maxOutputTokens: budgets.hint.tokens,
    system: prompts.system,
    prompt: (options.instruction ?? prompts.reply) + JSON.stringify(context),
    maxRetries: 1,
    abortSignal: signal,
    // Never log raw SDK errors — they embed study material and chat context.
    onError({ error }) {
      console.warn("Nebius stream failed", {
        status: APICallError.isInstance(error) ? error.statusCode : undefined,
        timeout: signal.aborted,
      });
    },
  });
  try {
    yield* result.textStream;
    // A valid HTTP stream can still end at the provider's token limit.
    // Only send the demo's final frame for a completed model turn.
    if (options.requireComplete && (await result.finishReason) !== "stop")
      throw new Problem("Incomplete AI response", 502);
  } finally {
    if (!recorded)
      recordCall(
        "hint",
        selected.modelId,
        start,
        {},
        signal.aborted ? "timeout" : "error",
      );
  }
}
