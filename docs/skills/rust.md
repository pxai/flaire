# Rust Standards

## Philosophy: thin backend

The Rust layer exists only to do what the browser can't: file I/O, native dialogs, window management. All logic lives in the frontend. Keep the Rust side under 500 lines as long as possible.

## Project structure

```
src-tauri/
  src/
    lib.rs        # tauri::Builder, register commands
    main.rs       # calls flaire::run()
    commands/     # one file per IPC command group
      file.rs     # open, save, save_as
  Cargo.toml
  build.rs        # tauri_build::build()
  tauri.conf.json
  capabilities/
    default.json  # permission declarations
```

## IPC commands

Each command is a standalone `async fn` with a `Result` return type. No panics in commands.

```rust
#[tauri::command]
async fn read_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| e.to_string())
}
```

Register commands in `lib.rs`:

```rust
tauri::Builder::default()
    .invoke_handler(tauri::generate_handler![
        commands::file::read_file,
        commands::file::write_file,
    ])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
```

Error messages returned to the frontend must be user-readable strings, not debug dumps.

## Dependencies

Add dependencies only when there's a feature that truly needs them. Current minimum:

```toml
[dependencies]
tauri = "2"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
```

## Testing

All command functions must have at least one test. Use `#[cfg(test)]` modules:

```rust
#[cfg(test)]
mod tests {
    use super::*;
    // tempfile for file I/O tests
}
```

## AI-specific rules

1. Never `.unwrap()` or `.expect()` in command code — return `Result`
2. No `mod` files unless a directory has 3+ submodules
3. Keep `lib.rs` under 30 lines — it's a registry, not logic
