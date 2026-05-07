# Vite 6.x

## Role in Project
Frontend build tool and development server — bundles TypeScript, serves hot-reloaded content, and produces production builds for Tauri.

## Version
`^6.0.0`

## Key Files
- `vite.config.ts` — build configuration
- `index.html` — entry HTML (must be at project root)

## Configuration
```typescript
import { defineConfig } from "vite";

export default defineConfig({
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    open: !process.env.TAURI_DEV_HOST,
    hmr: process.env.TAURI_DEV_HOST ? {
      protocol: "ws",
      host: process.env.TAURI_DEV_HOST,
      port: 1421,
    } : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
});
```

## Key Details
- **Port 1420** — fixed port for Tauri integration
- **TAURI_DEV_HOST** — set by `tauri dev`, enables HMR over WebSocket for the desktop window
- **`clearScreen: false`** — keeps console output visible when Tauri restarts
- **`open: !isTauri`** — auto-opens browser on `npm run dev`, but not during `tauri dev`
- **`strictPort: true`** — fails if port 1420 is taken

## Commands
```bash
npm run dev                # start dev server
npm run build              # production build (tsc + vite build)
npm run preview            # preview production build
```

## Build
- Output: `dist/`
- `frontendDist: "../dist"` in `tauri.conf.json` maps to this
- Tauri's `beforeBuildCommand: "npm run build"` runs tsc + vite build

## HTML Entry Point
```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Flaire</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

## Gotchas
- `index.html` must be at project root (not in `src/`)
- Tauri reads the Vite config for dev server port; mismatched ports break HMR
- Each production build runs tsc first via the `build` script
