# Talk Desktop RS

Unofficial multi-account Nextcloud Talk-compatible desktop client, Rust and Tauri 2, with independently designed lightweight UI.

**v0.2.0 preview** — Windows 10/11 x64 and macOS 14+ Apple Silicon. See [releases](https://github.com/soliloquies/talk-desktop-rs/releases).

## Features
- Login Flow v2 and app-password alternative; OS credential vault. Retains v0.1 account identity.
- Account-specific unread counters, starred/unread filters, compact responsive layout, appearance setting, and loaded-message search.
- Text history, replies, edit/delete own messages and common emoji reactions; capability-gated where detected.
- Direct/group creation, favorites, mark unread, member list, invite by server user ID.
- Rich object placeholder resolution, authenticated conversation avatars and raster image previews. Files open in the system browser. Upload files up to 20 MiB using WebDAV and Talk OCS file share. Upload creates a unique folder in Files to avoid overwritten data; a failed share may leave an uploaded file.
- Optional generic desktop notifications while app remains running. No push notification background daemon.
- Native calls, HPB WebRTC, screen sharing, offline DB, full Markdown/attachment rendering and automatic application updates not implemented yet; browser call handoff remains.

## Build
Rust stable, Node.js 22+, Tauri prerequisites; Xcode command line tools on macOS, MSVC/WebView2 on Windows.
```sh
npm install
npm run icons
npm run check
cargo test --manifest-path src-tauri/Cargo.toml
npm run tauri -- build
```

See docs/TESTING.md for device tests. CI builds both platforms and publishes a versioned prerelease only if EXE/MSI/DMG are all uploaded. Packages remain unsigned/unnotarized. Verify SHA256 and test before rollout.

## Identity
Talk Desktop RS is independent and unofficial. The blue RS icon is original and intentionally distinguished from Nextcloud's official trademark artwork; no affiliation implied. See https://nextcloud.com/trademarks/ and https://github.com/nextcloud/talk-desktop/blob/main/REUSE.toml. Nextcloud APIs used for interoperability. Source remains private; license selection pending.
