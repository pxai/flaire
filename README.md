# Flaire

AI-powered book editor built with Tauri 2 and CodeMirror 6.

A distraction-free writing environment for authors and content creators.

## Download

Get the latest installers for Windows, macOS and Linux from the
[homepage](https://pxai.github.io/flaire/) or the
[latest build](https://github.com/pxai/flaire/releases/tag/latest-build) release. They are
rebuilt automatically after every merge to `master`.

## Prerequisites

- Node.js 22+
- Rust 1.75+
- System dependencies for Tauri (see [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/))

## Setup

```bash
npm install
```

## Development

```bash
npm run tauri dev
```

This starts the Vite dev server and opens the Tauri desktop window.

## Testing

```bash
# Unit and integration tests
npm test

# Type checking
npm run typecheck
```

## Build

```bash
npm run tauri build
```

## Project Structure

```
src/              # Frontend (TypeScript)
  components/     # UI components
  editor/         # CodeMirror setup
  themes/         # Editor themes — drop a *.json here to add one (see themes/README.md)
  utils/          # Utility functions
  tests/          # Unit and integration tests
src-tauri/        # Tauri backend (Rust)
  src/            # Rust source
```

## License

MIT
