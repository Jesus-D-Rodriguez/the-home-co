import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: false,
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    env: {
      NODE_ENV: "test",
      JWT_ACCESS_SECRET: "test-access-secret-not-for-production-004526",
      JWT_REFRESH_SECRET: "test-refresh-secret-not-for-production-9b4500",
      AUTO_SEED: "false",
      BCRYPT_ROUNDS: "4",
    },
  },
});
