# Tauri 2.x

## Role in Project
Desktop application shell — wraps the web frontend in a native OS window with IPC for file dialogs, file I/O, and window management.

## Version
`^2.0.0` (npm CLI), `2.x` (Rust crate)

## Key Files
- `src-tauri/tauri.conf.json` — app metadata, window config, build commands
- `src-tauri/Cargo.toml` — Rust dependencies
- `src-tauri/capabilities/default.json` — permission declarations
- `src-tauri/src/lib.rs` — Rust application entry
- `vite.config.ts` — Vite config adapted for Tauri's dev server

## Configuration
```json
{
  "productName": "Flaire",
  "identifier": "com.flaire.app",
  "build": {
    "frontendDist": "../dist",
    "devUrl": "http://localhost:1420",
    "beforeDevCommand": "npm run dev",
    "beforeBuildCommand": "npm run build"
  },
  "app": {
    "windows": [{
      "title": "Flaire",
      "width": 900,
      "height": 700,
      "minWidth": 800,
      "minHeight": 600
    }]
  }
}
```

## Capabilities (Tauri 2)
- `core:default` — basic window and app functionality
- `dialog:default` — native file open/save dialogs
- `fs:default` — file system read/write access

Permissions are declared in `src-tauri/capabilities/default.json`, not in `tauri.conf.json`.

## Commands
```bash
npm run tauri dev           # dev mode (hot reload)
npm run tauri build         # production build
npm run tauri icon <file>   # generate app icons
```

## IPC Commands (Rust → Frontend)
```rust
#[tauri::command]
fn read_file(path: String) -> Result<String, String> { ... }

// In lib.rs:
tauri::Builder::default()
    .invoke_handler(tauri::generate_handler![read_file])
```

## Frontend API
```typescript
import { invoke } from "@tauri-apps/api/core";
const content = await invoke<string>("read_file", { path: "/path/to/file" });
```

## Gotchas
- Dev server runs on port 1420 by convention
- `TAURI_DEV_HOST` env var is set during `tauri dev`, used to distinguish Tauri from browser dev
- Vite `server.open` should be `false` during Tauri dev (opens desktop window instead)
- `csp: null` in config disables CSP for local development
