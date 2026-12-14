import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { APICallError, generateText, streamText } from "ai";
import { z } from "zod";
import { Problem } from "../contracts";
import { config } from "../config/server";
import { responseFormat } from "./response-format";
import { prompts } from "./prompts";

type ModelTier = "fast" | "reasoning";
function model(tier: ModelTier) {
  const provider = createOpenAICompatible({
    name: "nebius",
    baseURL: "https://api.tokenfactory.nebius.com/v1",
    apiKey: process.env.NEBIUS_API_KEY?.trim(),
  });
  return provider(
    tier === "fast"
      ? process.env.NEBIUS_FAST_MODEL!.trim()
      : process.env.NEBIUS_REASONING_MODEL!.trim(),
  );
}

export async function structured<T>(
  schema: z.ZodType<T>,
  task: string,
  data: unknown,
  fallback: (() => T) | null,
  tier: ModelTier = "reasoning",
  options: {
    signal?: AbortSignal;
    temperature?: number;
    problemStage?: "draft" | "verify";
  } = {},
): Promise<T> {
  if (!config.ai) {
    if (!fallback)
      throw new Problem("This review needs a configured AI model.", 503);
    return schema.parse(fallback());
  }
  const format = responseFormat(schema);
  const selected = model(tier);
  // Only this Nebius deployment has been tested with these template flags.
  const stage =
    selected.modelId === "deepseek-ai/DeepSeek-V4.1-Flash-1017"
      ? options.problemStage
      : undefined;
  const prompt =
    task +
    "\nUse valid JSON escapes, including double backslashes for LaTeX commands." +
    "\nGenerate a JSON object with actual values." +
    "\nInput: " +
    JSON.stringify(data);
  let native = true;
  let repair = "";
  // Share the original two-attempt budget so a slow first answer can finish.
  const signal = options.signal ?? AbortSignal.timeout(110_000);
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const { text } = await generateText({
        model: selected,
        temperature: options.temperature,
        system: prompts.system,
        prompt: prompt + (native ? "" : format.retryGuide) + repair,
        providerOptions: {
          nebius: {
            ...(native && { response_format: format.native }),
            ...(stage === "draft" && {
              chat_template_kwargs: { thinking: false, enable_thinking: false },
            }),
            ...(stage === "verify" && { reasoningEffort: "low" }),
          },
        },
        maxRetries: 0,
        abortSignal: signal,
      });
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
      console.warn("Nebius generation failed", {
        tier,
        attempt,
        status,
        invalid,
        timeout,
      });
      if (timeout)
        throw new Problem("Nebius took too long to respond. Try again.", 504);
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
export async function* reply(context: unknown, topic: string) {
  if (!config.ai) {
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
  const signal = AbortSignal.timeout(45000);
  const result = streamText({
    model: model("reasoning"),
    system: prompts.system,
    prompt: prompts.reply + JSON.stringify(context),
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
  yield* result.textStream;
}
