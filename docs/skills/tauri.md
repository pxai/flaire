# Tauri Standards

## Config (`tauri.conf.json`)

Minimal, no speculative fields:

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
      "width": 900, "height": 700,
      "minWidth": 800, "minHeight": 600
    }],
    "security": { "csp": null }
  }
}
```

- `csp: null` because this is a local desktop app, not a web page
- Port 1420 is fixed — never change it without updating `vite.config.ts`
- No tray, no menu bar, no splash screen until a user story asks for them

## Capabilities

Declare only what the app actually uses. Current minimum:

```json
{
  "identifier": "default",
  "windows": ["main"],
  "permissions": ["core:default"]
}
```

Add `dialog:default` when file open/save dialogs are implemented. Add `fs:default` when reading/writing files. Never add permissions speculatively.

## Frontend API calls

Always import from the specific API module, not a barrel:

```typescript
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { readTextFile } from "@tauri-apps/plugin-fs";
```

Wrap Tauri calls in thin functions inside `src/utils/` — never call `invoke()` directly from a component.

## Dev vs production

The `TAURI_DEV_HOST` env var is set only during `tauri dev`. Use it to:
- Disable browser auto-open in Vite
- Enable devtools in dev windows only
- Skip TLS/security checks in dev

```typescript
const isTauri = !!process.env.TAURI_DEV_HOST;
```

## Icon

32×32 RGBA PNG at `src-tauri/icons/icon.png`. Use `npm run tauri icon <source>` to generate all required sizes from a 1024×1024 source.

## AI-specific rules

1. Never edit `src-tauri/gen/schemas/` — those are auto-generated
2. When adding a plugin, add its capability permission, npm package, and Rust crate in the same commit
3. The `identifier` must be reverse-domain (e.g., `com.flaire.app`) — never change it after first release
