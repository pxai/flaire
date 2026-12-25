import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

/** The dictionary-* packages only export a Node entry point; alias their folders to import the raw Hunspell files. */
export const dictionaryAlias = {
  "dictionary-en-files": fileURLToPath(new URL("./node_modules/dictionary-en", import.meta.url)),
  "dictionary-en-gb-files": fileURLToPath(new URL("./node_modules/dictionary-en-gb", import.meta.url)),
  "dictionary-es-files": fileURLToPath(new URL("./node_modules/dictionary-es", import.meta.url)),
  "dictionary-nl-files": fileURLToPath(new URL("./node_modules/dictionary-nl", import.meta.url)),
  "dictionary-eu-files": fileURLToPath(new URL("./node_modules/dictionary-eu", import.meta.url)),
};

const host = process.env.TAURI_DEV_HOST;

const isTauri = !!host;

export default defineConfig(async ({ mode }) => ({
  clearScreen: false,
  resolve: { alias: dictionaryAlias },
  // The spelling worker loads Hunspell's WebAssembly with top-level await and imports its dictionary on demand
  worker: { format: "es" as const },
  // Pre-bundling would move hunspell-wasm away from its .wasm file (found next to it at run time)
  optimizeDeps: { exclude: ["hunspell-wasm"] },
  // The online demo is served from a sub-folder of the website (…/flaire/demo/)
  ...(mode === "demo" ? { base: "./", build: { outDir: "dist-demo", emptyOutDir: true } } : {}),
  server: {
    port: 1420,
    strictPort: true,
    open: !isTauri && mode !== "demo",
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
