import { defineConfig } from "vitest/config";

/* Deno Edge Function helpers are pure TS, so they run under Node/Vitest. */
export default defineConfig({
  test: {
    include: ["**/*.test.ts"],
    environment: "node",
  },
});
