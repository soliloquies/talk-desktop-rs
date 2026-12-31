# Talk Desktop RS

Unofficial multi-account Nextcloud Talk-compatible desktop client, Rust and Tauri 2, with independently designed lightweight UI.

**v2.0.6 — Streaming attachments and installer recovery (Stable Release)** — Windows 10/11 x64 and macOS 14+ Apple Silicon. See [development handoff](docs/HANDOFF-v2.0.6.md) and [releases](https://github.com/soliloquies/talk-desktop-rs/releases).

## Features
- Native account-scoped Nextcloud CalDAV calendar: month and daily agenda, details, new timed/all-day events and server VALARM reminders; safe conditional editing/deletion of supported RS-created events. Other/recurring/invitation events are read-only in this release.
- Login Flow v2 and app-password alternative; OS credential vault. Retains v0.1 account identity.
- Account-specific unread counters, starred/unread filters, compact responsive layout, appearance setting, and loaded-message search.
- Text history, replies, edit/delete own messages and searchable emoji reactions and reactor lists, copy text, same-account text forwarding, silent text sends and server message reminders; capability-gated where detected.
- Direct/group creation, favorites, mark unread, member list, invite by server user ID.
- Rich object placeholder resolution, authenticated conversation avatars and raster image previews. Files open in the system browser. Upload files up to 20 MiB using WebDAV and Talk OCS file share. Uploads use the account's configured Talk attachment folder (default `/Talk`). The original filename is preferred; conditional PUT prevents overwrites and a collision gets a unique suffix; a failed share may leave an uploaded file.
- Optional generic desktop notifications while app remains running. No push notification background daemon.
- Full Talk workspace launches the actual HTTPS server Talk UI in a separate, isolated web window for each account. Sign in independently; browser fallback remains for external SSO and popups. The separate workspace is not a supported RS live-call feature.
- Image viewer: thumbnail by default, original fetched through authenticated WebDAV only on zoom or explicit request, max 32 MiB. No original preview data persisted by the viewer.
- Conversation notification levels respected by generic notifications.
- Live audio/video calls, conference controls and screen sharing are explicitly excluded. Active call/meeting notifications and asynchronous voice messages remain. In-scope WebUI workflow alignment, Calendar integration, performance, desktop integration and manual installation are the roadmap, in that order. Independent Files management is excluded; chat attachments remain supported. See [product direction](docs/PRODUCT-DIRECTION.md).

## Build
Rust stable, Node.js 22+, Tauri prerequisites; Xcode command line tools on macOS, MSVC/WebView2 on Windows.
```sh
npm install
npm run icons
npm run check
cargo test --manifest-path src-tauri/Cargo.toml
npm run tauri -- build
```

See docs/TESTING.md for device tests. CI builds Windows x64 NSIS setup EXE and Apple Silicon DMG only, for preview and stable releases. Publication requires both installers and all build and smoke gates to pass; SHA256SUMS.txt is retained. v1.9.1 was the first non-prerelease; v1.9.2 is the formal maintenance release. Prior releases remain unchanged. Real-device acceptance is separate from CI. macOS packages use ad-hoc code signing and CI validates the shipped DMG signature, ARM64 architecture and copied-app startup. They are not Apple Developer ID signed or notarized; macOS may still require per-app approval. Windows installers are unsigned and may trigger SmartScreen. Verify SHA256 and test before rollout. Never disable system-wide protection. The Windows NSIS template is derived from Tauri bundler 2.11.1 (MIT; see [license](src-tauri/nsis/LICENSE-MIT)); CLI is pinned to 2.13.1 to match its template includes.

## Identity
Talk Desktop RS is independent and unofficial. The Slate Breeze double-bubble icon is original and intentionally distinguished from Nextcloud's official trademark artwork; no affiliation implied. See https://nextcloud.com/trademarks/ and https://github.com/nextcloud/talk-desktop/blob/main/REUSE.toml. Nextcloud APIs used for interoperability. Source remains private; license selection pending.

## Desktop interaction (v1.1)
Native image windows, emoji composer and IME-safe Enter, close-to-tray, and Rust background polling for new active calls. Call/meeting alerts can be dismissed or open the corresponding chat; they do not join calls. Application updates are manual only; there is no update check or download service in the client.

## Startup diagnostics
See [startup troubleshooting](docs/STARTUP.md) for Windows launch failures and privacy-safe startup logs.

## macOS Apple Silicon installation
Download the aarch64 DMG from the release, verify its SHA256 against the release manifest, open the DMG and drag Talk Desktop RS into Applications. If a verified package is blocked only because the developer is unverified, follow [Apple’s per-app Privacy & Security approval guidance](https://support.apple.com/en-us/102445). If the app is reported damaged or signature verification fails, do not bypass the warning: report the DMG hash and the output of `codesign --verify --deep --strict --verbose=2 '/Applications/Talk Desktop RS.app'`. No system-wide Gatekeeper changes are required. Full Developer ID signing and notarization require an Apple Developer account/certificate and CI credentials.

## Windows in-place upgrade
Download the matching x64 setup EXE and verify its SHA-256. Double-click to install or upgrade the existing per-user NSIS installation; no separate uninstall, CMD launcher or update parameters are needed. If Talk is running, save work and choose Quit Talk from Settings or the tray, then Retry in setup. The existing install directory is reused. Historical MSI installations cannot be upgraded in-place by EXE; no new MSI packages are produced. Existing MSI users should back up and plan a separate migration before installing the NSIS edition. No automatic migration is provided. See [Windows installation and manual upgrades](docs/UPDATER.md).

For current scope and acceptance milestones, see [Product direction](docs/PRODUCT-DIRECTION.md). Historical notes remain in [CHANGELOG.md](CHANGELOG.md); each release shows only its own version.

Windows user acceptance: [v1.4.0 test checklist](docs/TEST-V1.4.0.md).



### Streaming attachment playback

Original media uses a temporary, random loopback capability URL on 127.0.0.1. Rust resolves the original by authenticated file ID and account-scoped WebDAV lookup, passes single HTTP Range requests through to Nextcloud and streams chunks with backpressure. Credentials and WebDAV paths are never sent to the browser. Media responses are not stored in a persistent app cache; the OS WebView manages temporary buffering. Sessions expire after 30 minutes idle or are revoked on stop/close/account removal. Seeking requires upstream Range support and a supported video container/codec. There is no fixed original-video byte limit.

Use Video options → Save and open in system player to explicitly stream the validated original to Downloads and open the registered local player. Attachment downloads also stream directly to disk. The file stays in Downloads until removed; disk space and network interruptions remain practical limits. An interrupted download discards its partial file during orderly failure; a hard process kill can leave a .part file.

The shared Slate controls use the OS WebView (WebView2 on Windows, WKWebView on macOS). On decode failure one bounded optional local conversion is attempted if a trusted FFmpeg is installed. Conversion remains limited to 64 MiB and 180 seconds, not a limit on original playback or download. No codec is bundled or automatically downloaded. Configure an absolute TALK_RS_FFMPEG executable path, or install a trusted build via a normal system package manager. See [codec notices](docs/VIDEO-CODEC-NOTICES.md). Direct AVFoundation/Media Foundation rendering is not yet implemented; real large-file/HDR and native device acceptance are pending.
