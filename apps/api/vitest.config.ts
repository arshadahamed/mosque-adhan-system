import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: false,
    environment: "node",
    // Whatever .env says, tests see direct callers and never reach a real store
    env: { TRUST_PROXY: "0", UPSTASH_REDIS_REST_URL: "", UPSTASH_REDIS_REST_TOKEN: "" },
    include: ["src/**/__tests__/**/*.test.ts"],
    poolOptions: { forks: { singleFork: true } },
  },
});
