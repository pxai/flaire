import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

/** The dictionary-* packages only export a Node entry point; alias their folders to import the raw Hunspell files. */
export const dictionaryAlias = {
  "dictionary-en-files": fileURLToPath(new URL("./node_modules/dictionary-en", import.meta.url)),
  "dictionary-en-gb-files": fileURLToPath(new URL("./node_modules/dictionary-en-gb", import.meta.url)),
};

const host = process.env.TAURI_DEV_HOST;

const isTauri = !!host;

export default defineConfig(async () => ({
  clearScreen: false,
  resolve: { alias: dictionaryAlias },
  server: {
    port: 1420,
    strictPort: true,
    open: !isTauri,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
}));
