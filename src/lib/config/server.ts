import { Problem, type Config } from "../contracts";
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
  stt: !offline && !!env.DEEPGRAM_API_KEY,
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
    config.stt &&
    env.NEXT_PUBLIC_DEEPGRAM_WS_URL &&
    env.NEXT_PUBLIC_DEEPGRAM_WS_URL !== "wss://api.eu.deepgram.com/v1/listen"
  )
    throw new Problem(
      "Use the Deepgram EU WebSocket URL from .env.example.",
      503,
    );
  if (!cloud && env.VERCEL)
    throw new Problem("Configure Supabase for deployment.", 503);
}
