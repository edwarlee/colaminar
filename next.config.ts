import type { NextConfig } from "next";
const config: NextConfig = {
  devIndicators: false,
  turbopack: { root: process.cwd() },
  outputFileTracingRoot: process.cwd(),
  serverExternalPackages: ["@electric-sql/pglite", "unpdf", "postgres"],
  outputFileTracingIncludes: {
    "/api/*": ["./drizzle/**/*.sql", "./drizzle/meta/_journal.json"],
  },
  // On-device transcription runs multithreaded WebAssembly, which needs SharedArrayBuffer.
  // Browsers only allow that in cross-origin isolated pages. Every route needs the headers
  // because client navigation keeps the isolation state of the first document.
  // Cross-origin requests (Supabase, LiveKit, model downloads) must use CORS.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
      ],
    },
  ],
};
export default config;
