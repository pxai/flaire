import { defineConfig } from "vitest/config";
import { dictionaryAlias } from "./vite.config";

export default defineConfig({
  resolve: { alias: dictionaryAlias },
  test: {
    environment: "jsdom",
    globals: true,
    include: ["src/tests/**/*.test.ts"],
    setupFiles: ["./vitest.setup.ts"],
  },
});
