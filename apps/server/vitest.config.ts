import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Integration tests share one database; run files serially.
    fileParallelism: false,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://localhost:5432/pickflix_test",
      TMDB_API_KEY: "test",
    },
  },
});
