"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Config } from "@/lib/contracts";
let provider: SupabaseClient | undefined;
export function supabase() {
  if (!provider) throw Error("Supabase isn't connected.");
  return provider;
}
export async function api<T = void>(
  path: string,
  body: unknown = {},
  method = "POST",
): Promise<T> {
  const token = (await provider?.auth.getSession())?.data.session?.access_token;
  const headers = new Headers({ "X-Colaminar": "1" });
  if (token) headers.set("Authorization", "Bearer " + token);
  if (!(body instanceof FormData))
    headers.set("Content-Type", "application/json");
  const result = await fetch("/api/" + path, {
    method,
    headers,
    body: body instanceof FormData ? body : JSON.stringify(body),
  });
  if (!result.ok)
    throw Error(
      (await result.json().catch(() => null))?.error ??
        "Connection lost. Please try again.",
    );
  return result.json();
}
export async function configure() {
  const cfg = await api<Config>("config");
  if (cfg.cloud && !provider)
    provider = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
  return cfg;
}
export async function guest(name: string) {
  if (!provider) return api("auth", { action: "guest", name });
  if ((await provider.auth.getSession()).data.session) return;
  const { error } = await provider.auth.signInAnonymously({
    options: { data: { display_name: name } },
  });
  if (error) throw error;
}
export async function logout() {
  if (provider) await provider.auth.signOut({ scope: "local" });
  else await api("auth", { action: "logout" });
  location.assign("/");
}
