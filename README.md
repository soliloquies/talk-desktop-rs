# Talk Desktop RS

Unofficial multi-account Nextcloud Talk desktop client with a Rust/Tauri 2 core and independently designed lightweight web UI.

**v0.1.0 preview** — Windows 10/11 x64 and macOS 14+ Apple Silicon.

## Implemented in this preview
- Login Flow v2 in the system browser (including server-managed MFA), alternative application-password login.
- Separate account identities and app passwords in the platform credential vault (macOS Keychain / Windows Credential Manager).
- HTTPS custom ports and Nextcloud subdirectories; certificate validation remains enabled and HTTP redirects are not followed.
- Conversation list, unread counters, text messages and older history. Account lists refresh every 30 seconds; active chat refreshes every 8 seconds while the app is open.
- Browser handoff for calls. Direct HPB audio/video, notifications while closed, file transfers, offline history and auto-update are NOT yet implemented.

## Installation
Download the corresponding installer from the [Releases](https://github.com/soliloquies/talk-desktop-rs/releases) page after a successful build. The first preview is unsigned and unnotarized. It is intended for development testing, not organization-wide rollout. Windows WebView2 is required. A macOS security warning may appear; do not bypass warnings for an unverified download. Compare SHA256SUMS.txt and inspect the CI run.

## Build
Prerequisites: Rust stable, Node.js 22+, platform Tauri prerequisites, Xcode CLI tools on macOS, MSVC build tools and WebView2 on Windows.

```sh
npm install
npm run icons
npm run check
cargo test --manifest-path src-tauri/Cargo.toml
npm run tauri -- build
```

## Test checklist
- Login using Nextcloud Login Flow v2 and app password.
- Add two users on the same Nextcloud plus an account on a second server.
- Independently switch accounts, receive/send messages, load older history, restart, and remove an account.
- Verify custom HTTPS port, invalid certificates rejected, and temporary outage recovered.
- Check macOS Gatekeeper and Windows SmartScreen/signing before distributing.
- Verify the call opens the intended browser; native HPB/WebRTC is a future milestone.

No official Nextcloud client code or visual assets are copied. Nextcloud and Talk are trademarks of their respective owners. This is an independent project. License is not yet selected; source is private.
