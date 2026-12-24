#!/usr/bin/env bash
# Copy the installers produced by `tauri build` into ./release-assets with stable,
# version-independent names, so docs/index.html can link to them permanently.
# Usage: scripts/collect-artifacts.sh <linux|macos|windows>
# Keep these names in sync with docs/index.html (checked by e2e/site.test.cjs).
set -euo pipefail

platform="${1:?usage: collect-artifacts.sh <linux|macos|windows>}"
bundle="src-tauri/target/release/bundle"
out="release-assets"
mkdir -p "$out"

copy() { # copy <glob> <stable-name>
  local found
  found="$(compgen -G "$1" | head -n 1 || true)"
  if [ -z "$found" ]; then
    echo "::error::No artifact matching $1" >&2
    exit 1
  fi
  cp "$found" "$out/$2"
  echo "$2  <-  $found"
}

case "$platform" in
  linux)
    copy "$bundle/appimage/*.AppImage" "Flaire-linux-x86_64.AppImage"
    copy "$bundle/deb/*.deb"           "Flaire-linux-amd64.deb"
    ;;
  macos)
    copy "src-tauri/target/universal-apple-darwin/release/bundle/dmg/*.dmg" "Flaire-macos-universal.dmg"
    ;;
  windows)
    copy "$bundle/nsis/*-setup.exe" "Flaire-windows-x64-setup.exe"
    copy "$bundle/msi/*.msi"        "Flaire-windows-x64.msi"
    ;;
  *)
    echo "Unknown platform: $platform" >&2
    exit 1
    ;;
esac
