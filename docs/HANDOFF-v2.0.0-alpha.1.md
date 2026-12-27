# v2.0.0-alpha.1 — Modern Desktop UI V2
Base: main b54c6820eec4337d7e1deb60b7ff8347acde92b9 (v1.9.3).

## Owner-approved direction
Original desktop layout, matching graphite dark and frost light, avatar-only round account rail, no rail RS logo, account details on hover/focus. Preserve Tauri/Rust, native window controls, account isolation, chat and CalDAV scope, notification-only meeting support and manual installation. No native calls, screen sharing, independent Files or automatic updater.

## Changes
- Added final semantic CSS layer; no imported artwork, remote fonts or new dependencies. Retained media frame sizing and scroll-anchor code.
- Account buttons use the existing authenticated profile image pipeline with circular fallback, selection ring and unread count; delayed tooltip shows username, host (including custom port), actual sync/error/unknown status. Right click opens existing account management.
- Top-level Chats/Calendar/Archived, direct filter buttons plus existing filter menu, Home and server workspace still accessible. Responsive widths and existing right detail overlay retained.
- Settings grouped with existing controls and safe local preferences (theme, density, bubbles, text size and plain/gradient chat background). No new credentials or network API. Calendar enlarged but still uses guarded modal lifecycle; dedicated non-modal workspace and extra server-backed status/privacy categories deferred.
- Prerelease changelog parser accepts exact hyphenated versions; three version manifests updated. Workflow release gating unchanged.

## Tests
- Local node syntax/model tests (17 tests) and release notes tests (3 tests) pass.
- Full Chromium smoke attempted locally; executable is unavailable (system launcher exists without browser binary). Added mock UI assertions for rail, hover, theme, density, bubble, text size, background, navigation, settings. CI must run full UI smoke and both native build/installed smoke jobs. No claim of completed real-device validation.
- Windows installed upgrade test retains pinned 1.9.2 published baseline; real-device verification from 1.9.3 remains required.
- Follow up by reviewing light/dark screenshots at 760/900/1280 widths, keyboard navigation and account switches with different servers, long usernames and many accounts; test real Nextcloud history/media >100, pinned scroll, edit/reply, calendar time zones, OS notification, tray, and manual install upgrade.

## Release
Branch/PR preview only. Do not merge/release until CI is green and owner authorizes release. Remaining design settings (custom accent, custom wallpaper) and non-modal Calendar/Settings navigation are not included in this first alpha. No real-server results yet.

## CI repair (2026-12-27)
- Failing PR run #42, head `c525bdca49bdb6907d70e51ea567d295fc3c248a`: npm check and release notes passed; UI smoke timed out at `tests/ui-smoke.cjs:288`, expecting `1.9.3` despite mock IPC reporting `2.0.0-alpha.1`. Native build/publish jobs were skipped.
- Use `package.json` version as the shared mock IPC and Settings UI assertion input. Keep the exact assertion, all other smoke checks, and native build gates intact; no version bump or functional change.
- Post-fix local `npm run check`: 17/17 passed. Full UI smoke attempted but Chromium launcher has no installed browser binary; full PR CI and both native builds remain pending. Real-device and real-server acceptance still required.

- Follow-up PR run #43 passed the version assertion, then timed out on hidden `launchAtLogin` (Settings V2 group navigation). Smoke now selects About, Desktop, Diagnostics, Notifications, then Desktop again through actual navigation, checks the active section, and preserves every existing action and assertion. Full CI remains required.

## Installer scope change (2026-12-27)
- PR run #44 (`cbd4f87c898e83366c3393765f4208c84837bbf8`): UI smoke passed; macOS ARM64 DMG build and startup/signature checks passed. Windows Rust tests, release EXE compilation and NSIS bundling passed; WiX rejected the nonnumeric prerelease identifier, preventing Windows installed smoke and upload.
- Owner requested EXE and DMG only for all releases. Set Tauri default bundle targets to NSIS and DMG; limit each CI matrix job to its exact installer, remove MSI from artifact and publish gates, and retire the already-completed v1.9.3 one-time promotion job. Keep both-platform smoke and SHA256SUMS gates. No version bump, app code changes, user-data migration, or changes to previous releases. Historical MSI installs remain protected against in-place NSIS conversion.
- Add packaging policy regression to existing release validation. Native build and installed Windows/macOS smoke results for this commit remain pending; real-device acceptance and owner release approval still required.

## Owner-approved final visual polish and release (2026-12-27)
- Build #45 passed UI, Windows installed upgrade/startup, and macOS DMG signature/architecture/startup. Owner accepted the overall UI and requested icon centering, small alignment fixes, rounded rectangles, merge and direct release.
- Unified close and calendar navigation SVGs; centered rail, sidebar, toolbar/composer and attachment hit areas, corrected narrow rail dimensions/sidebar padding, aligned headers and rounded modal surfaces. Preserved message/preview sizing and all handlers. Added geometric centering assertions across 1280/900/760 widths, settings light/dark, details, Calendar and attachment controls.
- Native macOS frame remains rounded and decorated. Windows 11 requests DWM rounded corners using the native HWND; Windows 10 or unsupported states retain system geometry, without frameless/transparency, resize/snap or max behavior changes. Physical-window appearance requires real-device inspection; no claim of Windows 10 true outer rounding.
- Owner authorized merging and publishing this exact version after gates. New UI/native CI and release artifacts remain pending. Preserve EXE and DMG only; release as the current v2.0.0-alpha.1 prerelease, not a stable version. Real-server/device acceptance remains separate.
