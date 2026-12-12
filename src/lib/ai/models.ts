import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText, streamText } from "ai";
import { z } from "zod";
import { Problem } from "../contracts";
import { config } from "../config/server";
import { prompts } from "./prompts";

type ModelTier = "fast" | "reasoning";
function model(tier: ModelTier) {
  const provider = createOpenAICompatible({
    name: "nebius",
    baseURL: "https://api.tokenfactory.nebius.com/v1",
    apiKey: process.env.NEBIUS_API_KEY,
  });
  return provider(
    tier === "fast"
      ? process.env.NEBIUS_FAST_MODEL!
      : process.env.NEBIUS_REASONING_MODEL!,
  );
}

export async function structured<T>(
  schema: z.ZodType<T>,
  task: string,
  data: unknown,
  fallback: () => T,
  tier: ModelTier = "reasoning",
): Promise<T> {
  if (!config.ai) return schema.parse(fallback());
  const prompt =
    task +
    "\nReturn only JSON matching this schema: " +
    JSON.stringify(z.toJSONSchema(schema)) +
    "\nInput: " +
    JSON.stringify(data);
  // Retry once with a repair instruction when generation or validation fails.
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const { text } = await generateText({
        model: model(tier),
        system: prompts.system,
        prompt:
          prompt +
          (attempt === 2
            ? "\nThe previous response was invalid. Check every required key, type, and supplied identifier."
            : ""),
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(55000),
      });
      return schema.parse(
        JSON.parse(
          text
            .trim()
            .replace(/^\x60{3}(json)?\s*/i, "")
            .replace(/\x60{3}$/, ""),
        ),
      );
    } catch {
      if (attempt === 2)
        throw new Problem(
          "Nebius could not complete this step. Check model IDs and credits, then retry.",
          502,
        );
    }
  }
  throw new Problem("Generation failed.");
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
  const result = streamText({
    model: model("fast"),
    system: prompts.system,
    prompt: prompts.reply + JSON.stringify(context),
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(45000),
  });
  yield* result.textStream;
}
