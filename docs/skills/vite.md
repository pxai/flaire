# Vite Standards

## Config

```typescript
import { defineConfig } from "vite";

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    open: !host,            // browser only when not Tauri
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },
});
```

Port 1420 is the contract between Vite and Tauri. Never change it.

## Entry point

`index.html` at project root. Single `<div id="app">` and a `<script type="module" src="/src/main.ts">`. No other scripts or stylesheets in HTML — everything is imported from TypeScript.

## Build

The `build` script runs TypeScript type-checking before Vite:

```json
{ "build": "tsc && vite build" }
```

Tauri's `beforeBuildCommand` is `npm run build`. This ensures the Rust compiler sees the latest frontend output.

Output goes to `dist/`, which is `.gitignore`d and mapped by `tauri.conf.json` → `frontendDist: "../dist"`.

## Environment variables

Only two are recognized:
- `TAURI_DEV_HOST` — set by Tauri CLI during dev
- `CI` — set by GitHub Actions

No `.env` files. Configuration belongs in `tauri.conf.json` (desktop) or is hardcoded (frontend defaults).

## AI-specific rules

1. Never add a Vite plugin unless a user story explicitly requires it
2. The `defineConfig` function is the only export — no conditional configs
3. `clearScreen: false` is intentional — don't remove it
