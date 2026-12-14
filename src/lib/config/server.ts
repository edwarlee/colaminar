import { version } from "../../../package.json";
import { Problem, type Config } from "../contracts";
import { defaultModelHost } from "../speech";
const env = process.env;
const val = (key: string) => env[key]?.trim() || "";
const supabaseKeys = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "DATABASE_URL",
];
const liveKitKeys = [
  "NEXT_PUBLIC_LIVEKIT_URL",
  "LIVEKIT_API_KEY",
  "LIVEKIT_API_SECRET",
];
const aiKeys = ["NEBIUS_API_KEY", "NEBIUS_FAST_MODEL", "NEBIUS_REASONING_MODEL"];
// PaddleOCR-VL behind an OpenAI-compatible endpoint. The key stays on the server.
const ocrKeys = ["OCR_API_URL", "OCR_MODEL"];

// A partial connection should report the missing keys instead of silently switching databases.
const hasAny = (keys: string[]) => keys.some((key) => !!val(key));
const offline = val("COLAMINAR_MODE") === "local";
export const cloud =
  !offline && (val("COLAMINAR_MODE") === "connected" || hasAny(supabaseKeys));

// Only expose a fixed label and release version, never raw branch names.
export function deploymentLabel(target: string, branch: string) {
  if (target === "production") return "Production";
  if (target === "staging" || (target === "preview" && branch === "staging"))
    return "Staging";
  if (target && target !== "development") return "Preview";
  return "Local";
}

export const config = {
  deployment: deploymentLabel(
    val("VERCEL_TARGET_ENV") || val("VERCEL_ENV"),
    val("VERCEL_GIT_COMMIT_REF"),
  ),
  version,
  cloud,
  ai: !offline && hasAny(aiKeys),
  voice: !offline && hasAny(liveKitKeys),
  ocr: !offline && hasAny([...ocrKeys, "OCR_API_KEY"]),
  // Browsers download the models once and transcribe locally. Tests use a simulated engine.
  speech: {
    engine: val("COLAMINAR_TEST") === "1" ? "simulated" : "moonshine",
    models: val("SPEECH_MODEL_URL") || defaultModelHost,
  },
} satisfies Config;

const localhost = (host: string) =>
  host === "localhost" || host === "127.0.0.1" || host === "[::1]";

function validUrl(raw: string, protocols: string[], allowHttpLocal = false) {
  try {
    const parsed = new URL(raw);
    if (!parsed.host) return false;
    if (protocols.includes(parsed.protocol)) return true;
    if (allowHttpLocal && localhost(parsed.hostname)) {
      if (protocols.includes("https:") && parsed.protocol === "http:")
        return true;
      if (protocols.includes("wss:") && parsed.protocol === "ws:") return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function checkConfig() {
  const mode = val("COLAMINAR_MODE");
  if (mode && !["auto", "local", "connected"].includes(mode))
    throw new Problem("Set COLAMINAR_MODE to auto, local or connected.", 503);
  const required: string[] = [];
  if (cloud) required.push(...supabaseKeys);
  if (config.voice) required.push(...liveKitKeys);
  if (config.ai) required.push(...aiKeys);
  if (config.ocr) required.push(...ocrKeys);
  const missing = required.filter((k) => !val(k));
  if (missing.length)
    throw new Problem(
      "Complete your .env configuration and restart. Missing " +
        missing.join(", "),
      503,
    );
  if (
    cloud &&
    (!validUrl(val("NEXT_PUBLIC_SUPABASE_URL"), ["https:"], true) ||
      !validUrl(val("DATABASE_URL"), ["postgres:", "postgresql:"]))
  )
    throw new Problem(
      "Check the Supabase project URL and PostgreSQL connection URI.",
      503,
    );
  if (config.voice && !validUrl(val("NEXT_PUBLIC_LIVEKIT_URL"), ["wss:"], true))
    throw new Problem("Use a WebSocket URL for LiveKit.", 503);
  if (config.ocr && !validUrl(val("OCR_API_URL"), ["https:"], true))
    throw new Problem(
      "Set OCR_API_URL to an HTTPS address of an OpenAI-compatible endpoint.",
      503,
    );
  const speechModels = config.speech.models;
  if (
    !/^\/(?!\/)/.test(speechModels) &&
    !validUrl(speechModels, ["https:"], true)
  )
    throw new Problem(
      "Set SPEECH_MODEL_URL to an HTTPS address or a path on this site.",
      503,
    );
  if (!cloud && env.VERCEL)
    throw new Problem("Configure Supabase for deployment.", 503);
}
