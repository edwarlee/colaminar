import nextEnv from "@next/env";
nextEnv.loadEnvConfig(process.cwd(), true);
const {
  NEBIUS_API_KEY: key,
  NEBIUS_FAST_MODEL: fast,
  NEBIUS_REASONING_MODEL: reasoning,
} = process.env;
if (!key) throw Error("Set NEBIUS_API_KEY in .env.local or .env first.");
const res = await fetch("https://api.tokenfactory.nebius.com/v1/models", {
  headers: { Authorization: "Bearer " + key },
});
if (!res.ok)
  throw Error(
    "Nebius model lookup failed (HTTP " +
      res.status +
      "). Check the project and API key.",
  );
const ids = (await res.json()).data.map((model) => model.id).sort();
console.log(ids.join("\n"));
for (const id of [fast, reasoning])
  if (id && !ids.includes(id))
    throw Error("Configured model is unavailable: " + id);
