import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { APICallError, generateText } from "ai";
import { Problem } from "../contracts";
import { recordCall } from "./activity";
import { config } from "../config/server";
import { materialLimits } from "../config/limits";

// PaddleOCR-VL reads one page image. Any OpenAI-compatible host works, including a
// self-hosted vLLM server. OCR_API_KEY is optional for hosts without authentication.
// Only the server calls this. The browser never learns the endpoint or the key.
function model() {
  const provider = createOpenAICompatible({
    name: "ocr",
    baseURL: process.env.OCR_API_URL!.trim(),
    apiKey: process.env.OCR_API_KEY?.trim() || undefined,
  });
  return provider(process.env.OCR_MODEL!.trim());
}

// PaddleOCR-VL is trained on task prompts. "OCR:" returns the page text in reading order.
const task = "OCR:";

export async function recognize(
  image: Uint8Array,
  mediaType: string,
  signal: AbortSignal,
) {
  if (!config.ocr) throw new Problem("Page reading isn't configured.", 503);
  const start = performance.now();
  const selected = model();
  const nebius =
    new URL(process.env.OCR_API_URL!).hostname ===
    "api.tokenfactory.nebius.com";
  try {
    const { text, usage } = await generateText({
      model: selected,
      messages: [
        {
          role: "user",
          content: [
            { type: "file", mediaType, data: image },
            { type: "text", text: task },
          ],
        },
      ],
      temperature: 0,
      maxRetries: 1,
      abortSignal: signal,
    });
    if (nebius) recordCall("ocr", selected.modelId, start, usage);
    return text.trim().slice(0, materialLimits.pageChars);
  } catch (error) {
    if (nebius)
      recordCall(
        "ocr",
        selected.modelId,
        start,
        {},
        signal.aborted ? "timeout" : "error",
      );
    // Never log the request. It contains the page image.
    const status = APICallError.isInstance(error)
      ? error.statusCode
      : undefined;
    console.warn("OCR failed", {
      status,
      timeout: signal.aborted,
    });
    if (status === 401 || status === 403 || status === 404)
      throw new Problem(
        "Page reading could not connect to the configured OCR model.",
        502,
      );
    return "";
  }
}
