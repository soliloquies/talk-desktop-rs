# Talk Desktop RS

Unofficial multi-account Nextcloud Talk-compatible desktop client, Rust and Tauri 2, with independently designed lightweight UI.

**v1.4.7 integrated developer preview (build pending)** — Windows 10/11 x64 and macOS 14+ Apple Silicon. See [releases](https://github.com/soliloquies/talk-desktop-rs/releases).

## Development handoff

**Current baseline and restart guide:** [Project handoff, architecture, acceptance and roadmap (v1.4.6)](docs/HANDOFF-2026-12-22.md). Start here before making further changes. [Verified release](https://github.com/soliloquies/talk-desktop-rs/releases/tag/v1.4.6) · [Passing CI](https://github.com/soliloquies/talk-desktop-rs/actions/runs/50948756126). Real-device/real-server acceptance remains pending.

The [v1.4.7 WebUI workspace review](docs/WEBUI-REVIEW-v1.4.7.md) records the compact local workspace refactor and its acceptance checklist. The v1.4.6 handoff remains the last verified release baseline until new CI completes.

## Features
- Login Flow v2 and app-password alternative; OS credential vault. Retains v0.1 account identity.
- Account-specific unread counters, starred/unread filters, compact responsive layout, appearance setting, and loaded-message search.
- Text history, replies, edit/delete own messages and common emoji reactions; capability-gated where detected.
- Direct/group creation, favorites, mark unread, member list, invite by server user ID.
- Rich object placeholder resolution, authenticated conversation avatars and raster image previews. Files open in the system browser. Upload files up to 20 MiB using WebDAV and Talk OCS file share. Upload creates a unique folder in Files to avoid overwritten data; a failed share may leave an uploaded file.
- Optional generic desktop notifications while app remains running. No push notification background daemon.
- Full Talk workspace launches the actual HTTPS server Talk UI in a separate, isolated web window for each account. Sign in independently; browser fallback remains for unsupported webview media, external SSO and popups.
- Image viewer: thumbnail by default, original fetched through authenticated WebDAV only on zoom or explicit request, max 32 MiB. No original preview data persisted by the viewer.
- Conversation notification levels respected by generic notifications.
- Native calls, HPB WebRTC, desktop integration, screen sharing, offline DB, native rich rendering and automatic updates are not fully implemented. The actual server workspace is not proof of native feature parity. See [feature matrix](docs/FEATURE-PARITY.md).

## Build
Rust stable, Node.js 22+, Tauri prerequisites; Xcode command line tools on macOS, MSVC/WebView2 on Windows.
```sh
npm install
npm run icons
npm run check
cargo test --manifest-path src-tauri/Cargo.toml
npm run tauri -- build
```

See docs/TESTING.md for device tests. CI builds both platforms and publishes a versioned prerelease only if EXE/MSI/DMG are all uploaded. macOS packages use ad-hoc code signing and CI validates the shipped DMG signature, ARM64 architecture and copied-app startup. They are not Apple Developer ID signed or notarized; macOS may still require per-app approval. Windows installers are unsigned. Verify SHA256 and test before rollout.

## Identity
Talk Desktop RS is independent and unofficial. The blue RS icon is original and intentionally distinguished from Nextcloud's official trademark artwork; no affiliation implied. See https://nextcloud.com/trademarks/ and https://github.com/nextcloud/talk-desktop/blob/main/REUSE.toml. Nextcloud APIs used for interoperability. Source remains private; license selection pending.

## Desktop interaction (v1.1)
Native image windows, emoji composer and IME-safe Enter, close-to-tray, and Rust background polling for new active calls. Join opens the exact conversation in the browser. Signed updates require deployment setup: [UPDATER.md](docs/UPDATER.md).

## Startup diagnostics
See [startup troubleshooting](docs/STARTUP.md) for Windows launch failures and privacy-safe startup logs.

## macOS Apple Silicon installation
Download the aarch64 DMG from the release, verify its SHA256 against the release manifest, open the DMG and drag Talk Desktop RS into Applications. If a verified package is blocked only because the developer is unverified, follow [Apple’s per-app Privacy & Security approval guidance](https://support.apple.com/en-us/102445). If the app is reported damaged or signature verification fails, do not bypass the warning: report the DMG hash and the output of `codesign --verify --deep --strict --verbose=2 '/Applications/Talk Desktop RS.app'`. No system-wide Gatekeeper changes are required. Full Developer ID signing and notarization require an Apple Developer account/certificate and CI credentials.

## Windows in-place upgrade
Quit Talk (including its tray process) and run the new NSIS setup with `/P /UPDATE /R`, or use the release-provided Update-TalkDesktopRS.cmd beside the matching setup EXE. Keep your existing account data; see [UPDATER.md](docs/UPDATER.md).

For current native feature status and remaining acceptance gaps, use the [v1.4.6 handoff](docs/HANDOFF-2026-12-22.md). The earlier [Integrated acceptance matrix](docs/INTEGRATED-ACCEPTANCE.md) is a historical reference.

Windows user acceptance: [v1.4.0 test checklist](docs/TEST-V1.4.0.md).
