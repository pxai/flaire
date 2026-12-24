#!/usr/bin/env node
// Fails when a Tauri plugin's Rust crate (Cargo.lock) and npm package (package-lock.json)
// are on different major.minor versions. `tauri build` refuses to build in that case,
// but `cargo check` does not notice, so CI runs this instead.
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const lock = fs.readFileSync(path.join(root, "src-tauri/Cargo.lock"), "utf8");
const npmLock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));

const crates = {};
for (const m of lock.matchAll(/\[\[package\]\]\nname = "(tauri-plugin-[\w-]+)"\nversion = "([^"]+)"/g)) crates[m[1]] = m[2];

const minor = v => v.split(".").slice(0, 2).join(".");
let failed = false;
for (const [name, info] of Object.entries(npmLock.packages || {})) {
  const m = name.match(/^node_modules\/@tauri-apps\/plugin-([\w-]+)$/);
  if (!m) continue;
  const crate = `tauri-plugin-${m[1]}`;
  if (!crates[crate]) continue;
  const ok = minor(crates[crate]) === minor(info.version);
  console.log(`${ok ? "ok      " : "MISMATCH"} ${crate} ${crates[crate]}  @tauri-apps/plugin-${m[1]} ${info.version}`);
  if (!ok) failed = true;
}
if (failed) {
  console.error("\nUpdate the npm package or the crate so both are on the same major.minor version.");
  process.exit(1);
}
