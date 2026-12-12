import type { NextConfig } from "next";
const config: NextConfig = {
  devIndicators: false,
  turbopack: { root: process.cwd() },
  outputFileTracingRoot: process.cwd(),
  serverExternalPackages: ["@electric-sql/pglite", "unpdf", "postgres"],
  outputFileTracingIncludes: {
    "/api/*": ["./drizzle/**/*.sql", "./drizzle/meta/_journal.json"],
  },
};
export default config;
