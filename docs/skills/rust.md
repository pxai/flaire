# Rust 1.75+

## Role in Project
Backend language for the Tauri desktop shell — file system operations, window management, and native IPC.

## Version
`1.75+` (edition 2021)

## Key Files
- `src-tauri/Cargo.toml` — crate manifest and dependencies
- `src-tauri/src/lib.rs` — application entry point (`run()`)
- `src-tauri/src/main.rs` — binary entry point
- `src-tauri/build.rs` — Tauri build script

## Dependencies
```toml
[dependencies]
tauri = { version = "2", features = [] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"

[build-dependencies]
tauri-build = { version = "2", features = [] }
```

## Patterns
- `lib.rs` declares `#[cfg_attr(mobile, tauri::mobile_entry_point)] pub fn run()`
- `main.rs` calls `flaire::run()`
- `build.rs` calls `tauri_build::build()`
- Use `#[tauri::command]` for IPC commands exposed to the frontend

## Commands
```bash
cargo check                # type-check only (fast)
cargo test                 # run Rust tests
cargo build                # debug build
cargo build --release      # release build (for Tauri production)
```

## Tauri Context
- `tauri::generate_context!()` macro reads `tauri.conf.json` at compile time
- Capabilities defined in `src-tauri/capabilities/default.json`
- Generated schemas in `src-tauri/gen/schemas/` (auto-generated, do not edit)

## Gotchas
- Tauri 2 `icon.png` must be RGBA PNG
- `cargo check` is preferred over `cargo build` for quick feedback in CI
- System deps required on Linux: `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, etc.
