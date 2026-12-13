import nextEnv from "@next/env";
nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
const key = process.env.NEBIUS_API_KEY?.trim();
const fast = process.env.NEBIUS_FAST_MODEL?.trim();
const reasoning = process.env.NEBIUS_REASONING_MODEL?.trim();
if (!key) throw Error("Set NEBIUS_API_KEY in .env.local or .env first.");
const res = await fetch("https://api.tokenfactory.nebius.com/v1/models", {
  headers: { Authorization: "Bearer " + key },
  signal: AbortSignal.timeout(30_000),
});
if (!res.ok)
  throw Error(
    "Nebius model lookup failed (HTTP " +
      res.status +
      "). Check the project and API key.",
  );
const payload = await res.json();
if (!Array.isArray(payload?.data))
  throw Error("Unexpected model list response from Nebius.");
const ids = payload.data
  .map((model) => model?.id)
  .filter((id) => typeof id === "string")
  .sort();
console.log(ids.join("\n"));
for (const id of [fast, reasoning])
  if (id && !ids.includes(id))
    throw Error("Configured model is unavailable: " + id);
