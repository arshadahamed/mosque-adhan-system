import type { NextConfig } from "next";
import path from "path";

// Set by scripts/live.mjs. The build for real screens has its own folder, so that no other build
// can overwrite the one that is running.
const live = process.env.LIVE === "1";

const nextConfig: NextConfig = {
  distDir: live ? ".live" : ".next",
  typescript: { tsconfigPath: live ? "tsconfig.live.json" : "tsconfig.json" },
  turbopack: {
    root: path.resolve(__dirname, "../.."),
  },
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1",
  },
  async rewrites() {
    const apiOrigin = process.env.API_INTERNAL_URL ?? "http://localhost:4000";
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiOrigin}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
