import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/db/migrate.ts"],
  format: "esm",
  target: "node22",
  platform: "node",
  clean: true,
  sourcemap: true,
  // Bundle the workspace package (it ships TS source); keep real deps external.
  noExternal: ["@pickflix/shared"],
});
