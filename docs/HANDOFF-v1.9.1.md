# Talk Desktop RS v1.9.1 — desktop polish and manual installation

Date: 2026-12-23 (Asia/Shanghai). Base: v1.9.0, 47a04e9a221323575922f5519b7e6ccd37bf2423 (CI succeeded). User-approved scope: icon A (Modern Blue), no auto updater, direct Windows EXE upgrades, tray badges, regression and documentation. No changes to messaging, search semantics, CalDAV, identity, vault, encryption or API security.

## Implementation
- NSIS per-user template recognizes a registered same-scope install and selects its directory automatically, skips the maintenance/uninstall choice, blocks downgrade, inconsistent path or detected MSI. The prior app must exit normally via Settings/tray; setup prompts retry/cancel (silent fails), does not force terminate a running app. Installer remains interactive on double-click. MSI and DMG still built; no signed update feeds or extra update launcher.
- Template derived from MIT Tauri bundler 2.11.1, CLI pinned 2.13.1. See src-tauri/nsis/README.md and license. No identity changes. AppData/cache/vault not touched by upgrade; process-only caches are not persisted.
- Remove updater Rust module/dependency, IPC entries, front-end listeners/controls, startup and six-hour checks, CI secrets/manifest generation. Installed version remains visible. Manual release SHA-256 maintained.
- Icon A gradient blue rounded square with white speech bubble and three dots. Tiny tray version is independently rasterized with 4x supersampling, monochrome template on macOS and distinct unread dot; existing Dock count and taskbar attention retained.
- New fixtures: exact-version startup after parameter-free silent NSIS upgrade; fresh setup; refuse replacing running app; hash synthetic metadata/offline file; fresh WebView search and exact media navigation; tray rendering unit test.

## Evidence
Local npm check: 16 model tests and JS syntax passed. Python release notes: 2 passed. UI fixture syntax passed. Local UI execution attempted but Chromium launcher lacks actual browser binary; no Rust toolchain or platform SDK here. Native Rust, NSIS and macOS CI, full Playwright smoke and publication are pending until recorded by GitHub. No real device or live Nextcloud measurements made. No claims of verified Windows 10/11 UI, credential vault survival, real cache decryption or measured search latency yet.

## Real-environment acceptance
- Windows 10 and 11: download trusted EXE, verify SHA-256; fresh setup; double-click over v1.9.0 without flags; while app is open ensure retry prompt, save work, Quit Talk, Retry; verify installed entry, launch, existing account auth, history cache/offline use and theme/preferences. MSI users retain MSI. Confirm no unintended uninstall or re-login, no duplicate install. Check taskbar/tray icon unread/clear and DPI. Expect unsigned SmartScreen warning; don't disable protection.
- macOS ARM64: replace DMG app, verify account/session/config, launch-at-login, Dock icon, dark/light menu bar, unread/clear, tray navigation and full quit.
- Real server: fully quit/reopen; search a previously unused months-/years-old term, compare first hit and correct context, no-hit and full-scan fallback; use media search and Show in chat across a large room. Record elapsed time only, not chat content or credentials. No new search index or algorithm. Check multi-account isolation, muted/mention delivery, Calendar and attachment flow.
- Verify Settings has only installed version, no update checks/timers or release downloader. Releases are manually downloaded.
- If CI fails, fix within v1.9.1 before publishing; preserve immutable previous versions. Once real acceptance is complete, move to maintenance/v2.0 only on explicit approval.
