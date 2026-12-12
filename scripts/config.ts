import { loadEnvConfig } from "@next/env";
async function main() {
  const { loadedEnvFiles } = loadEnvConfig(process.cwd(), true);
  console.log(
    "Environment files",
    loadedEnvFiles.map((f) => f.path).join(", ") || "none",
  );
  const { checkConfig, config } = await import("../src/lib/config/server");
  checkConfig();
  console.table({
    "Accounts and data": config.cloud
      ? "Supabase + PostgreSQL"
      : "Embedded PostgreSQL",
    "Study facilitator": config.ai ? "Nebius" : "Scripted practice",
    Voice: config.voice ? "LiveKit" : "Local WebRTC",
    Transcription: config.stt ? "Deepgram EU (opt-in)" : "Unavailable",
  });
  console.log("Configuration only. No provider requests made.");
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
