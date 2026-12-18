import type { NextConfig } from "next";

// Temporary iframe testing on the staging preview.
const allowAllFrames =
  process.env.VERCEL_ENV === "preview" &&
  process.env.VERCEL_GIT_COMMIT_REF === "staging";

const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  turbopack: { root: process.cwd() },
  outputFileTracingRoot: process.cwd(),
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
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
        { key: "X-Content-Type-Options", value: "nosniff" },
        {
          key: "Content-Security-Policy",
          value: allowAllFrames
            ? "frame-ancestors *"
            : "frame-ancestors https://merryshipmas.com https://*.merryshipmas.com",
        },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        {
          key: "Permissions-Policy",
          value: "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)",
        },
      ],
    },
  ],
};
export default config;
