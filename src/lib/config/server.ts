import { Problem, type Config } from "../contracts";
import { defaultModelHost } from "../speech";
const env = process.env;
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
const modelKeys = ["NEBIUS_FAST_MODEL", "NEBIUS_REASONING_MODEL"];
// PaddleOCR-VL behind an OpenAI-compatible endpoint. The key stays on the server.
const ocrKeys = ["OCR_API_URL", "OCR_MODEL"];

// A partial connection should report the missing keys instead of silently switching databases.
const hasAny = (keys: string[]) => keys.some((key) => !!env[key]);
const offline = env.COLAMINAR_MODE === "local";
export const cloud =
  !offline && (env.COLAMINAR_MODE === "connected" || hasAny(supabaseKeys));

// /api/config exposes only feature availability to the browser.
export const config = {
  cloud,
  ai: !offline && !!env.NEBIUS_API_KEY,
  voice: !offline && hasAny(liveKitKeys),
  ocr: !offline && !!env.OCR_API_URL,
  // Browsers download the models once and transcribe locally. Tests use a simulated engine.
  speech: {
    engine: env.COLAMINAR_TEST === "1" ? "simulated" : "moonshine",
    models: env.SPEECH_MODEL_URL?.trim() || defaultModelHost,
  },
} satisfies Config;

export function checkConfig() {
  if (
    env.COLAMINAR_MODE &&
    !["auto", "local", "connected"].includes(env.COLAMINAR_MODE)
  )
    throw new Problem("Set COLAMINAR_MODE to auto, local or connected.", 503);
  const required: string[] = [];
  if (cloud) required.push(...supabaseKeys);
  if (config.voice) required.push(...liveKitKeys);
  if (config.ai) required.push(...modelKeys);
  if (config.ocr) required.push(...ocrKeys);
  const missing = required.filter((k) => !env[k]);
  if (missing.length)
    throw new Problem(
      "Complete your .env configuration and restart. Missing " +
        missing.join(", "),
      503,
    );
  if (
    cloud &&
    (!/^https?:\/\//.test(env.NEXT_PUBLIC_SUPABASE_URL!) ||
      !/^postgres(ql)?:\/\//.test(env.DATABASE_URL!))
  )
    throw new Problem(
      "Check the Supabase project URL and PostgreSQL connection URI.",
      503,
    );
  if (config.voice && !/^wss?:\/\//.test(env.NEXT_PUBLIC_LIVEKIT_URL!))
    throw new Problem("Use a WebSocket URL for LiveKit.", 503);
  if (
    config.ocr &&
    !/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(
      env.OCR_API_URL!,
    )
  )
    throw new Problem(
      "Set OCR_API_URL to an HTTPS address of an OpenAI-compatible endpoint.",
      503,
    );
  if (
    !/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/]|\/)/.test(
      config.speech.models,
    )
  )
    throw new Problem(
      "Set SPEECH_MODEL_URL to an HTTPS address or a path on this site.",
      503,
    );
  if (!cloud && env.VERCEL)
    throw new Problem("Configure Supabase for deployment.", 503);
}
