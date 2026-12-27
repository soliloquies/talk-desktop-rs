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
