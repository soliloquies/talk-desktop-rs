#!/usr/bin/env bash
# Check the actual distributed DMG, not merely the unbundled Rust executable.
set -euo pipefail
shopt -s nullglob
dmgs=(src-tauri/target/aarch64-apple-darwin/release/bundle/dmg/*.dmg)
[[ ${#dmgs[@]} == 1 ]] || { echo "Expected one ARM64 DMG"; exit 1; }
work=$(mktemp -d)
mount="$work/mount"
mkdir -p "$mount" "$work/install" "$work/logs"
mounted=0
pid=
cleanup() {
  if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi
  if [[ "$mounted" == 1 ]]; then hdiutil detach "$mount" -quiet || true; fi
  rm -rf "$work"
}
trap cleanup EXIT
hdiutil verify "${dmgs[0]}"
hdiutil attach "${dmgs[0]}" -readonly -nobrowse -mountpoint "$mount" -quiet
mounted=1
app="$mount/Talk Desktop RS.app"
test -d "$app"
codesign --verify --deep --strict --verbose=2 "$app"
codesign -dv --verbose=2 "$app"
plist="$app/Contents/Info.plist"
exe_name=$(/usr/libexec/PlistBuddy -c 'Print CFBundleExecutable' "$plist")
bundle_id=$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$plist")
version=$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' "$plist")
test "$bundle_id" = io.github.soliloquies.talkdesktoprs
icon_name=$(/usr/libexec/PlistBuddy -c 'Print CFBundleIconFile' "$plist")
[[ "$icon_name" == *.icns ]] || icon_name="$icon_name.icns"
cmp "$app/Contents/Resources/$icon_name" src-tauri/icons/icon.icns
echo "Bundled macOS icon matches generated canonical ICNS"
test "$version" = "$(node -p 'require("./package.json").version')"
test "$(lipo -archs "$app/Contents/MacOS/$exe_name")" = arm64
# Exercise a copied app as installed, preserving its signed bundle.
ditto "$app" "$work/install/Talk Desktop RS.app"
installed="$work/install/Talk Desktop RS.app"
codesign --verify --deep --strict --verbose=2 "$installed"
test ! -e "$installed/Contents/MacOS/talk-ffmpeg"
test ! -e "$installed/Contents/Resources/resources/codec"
size=$(stat -f %z "${dmgs[0]}")
[[ "$size" -le $((10*1024*1024)) ]] || { echo "DMG exceeds 10 MiB budget: $size"; exit 1; }
hdiutil detach "$mount" -quiet
mounted=0
TMPDIR="$work/logs/" "$installed/Contents/MacOS/$exe_name" >"$work/stdout" 2>"$work/stderr" &
pid=$!
ready="$work/logs/TalkDesktopRS-startup-$pid.log"
for ((i=0;i<60;i++)); do
  if ! kill -0 "$pid" 2>/dev/null; then echo "App exited before UI readiness"; cat "$ready" 2>/dev/null || true; exit 1; fi
  if [[ -f "$ready" ]] && grep -q ' ui-ready$' "$ready"; then echo "macOS ARM64 signed DMG startup and UI ready verified"; exit 0; fi
  sleep 1
done
echo "UI readiness timeout"
cat "$ready" 2>/dev/null || true
exit 1
