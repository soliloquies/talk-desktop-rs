# v2.0.2 — Unified desktop branding and Calendar layout

Baseline: main 703dd5759158ed1b9bbb91dd4e6bf5e8fc5ef4e5 (v2.0.1).

## Scope and implementation
- The v2.0.1 ICO generator aligned packaging only; Windows tray drew a separate blue double-bubble icon in Rust, while the checked-in app SVG was a pale double-bubble design. The user screenshot shows a blue single-bubble icon, so restore the project's existing Modern Blue asset from d7c4315. Use one SVG/Tauri raster for ICNS, multi-resolution ICO, Windows runtime window icon and idle/unread tray PNGs; derive the corresponding transparent monochrome macOS menu-bar glyph and retain native unread badges. Drop obsolete separate tray assets.
- Keep NSIS per-user scope, application ID, vault and data unchanged. Refresh Explorer associations after copying the new resources without deleting caches or unpinning user shortcuts. Windows upgrade baseline is the published v2.0.1 installer with its SHA256 pinned.
- Calendar is a full-window dialog in the main WebView, not an independent native window. Use an independently aligned two-column layout, compact account label (full text via title), styled accessible native selects, single-row month arrows/title, separate Today/Refresh row and a 38px primary event button. Keep macOS native traffic lights and Windows bounded frame, light/dark themes and minimum-window scrolling.
- No changes to CalDAV data, API credentials, login flow, account isolation, calendar event semantics or messaging protocol.

## Local evidence
- `npm run icons` generated application/ICO/ICNS/runtime assets successfully; visually checked the 256px artwork and Windows 32px idle/unread PNGs.
- `npm run check` passed all 23 Node tests, including ICO alpha/frames and runtime icon derivation. Release-note checks passed 4 tests; `git diff --check` passed.
- UI regression added for simulated macOS platform at 1120x720 light and 760x480 dark. Local Playwright could not launch Chromium (executor lacks system Chromium binary; downloaded Chromium rejected socket creation). Real browser smoke remains pending on Actions.
- New Windows native gate extracts large and small embedded icons from setup, installed application and uninstaller and compares with the canonical raster. macOS DMG gate verifies bundled ICNS against generated file. Existing native startup and upgrade fixture checks are preserved. Native CI is pending; no release claim.

## Acceptance / next steps
- Require UI smoke and both native platform build/startup gates; confirm installed Explorer/Start/taskbar, tray idle/unread, setup/uninstaller and macOS Dock/menu bar. Windows pinned shortcuts or Explorer may still cache an older icon; if needed, restart Explorer or re-pin manually (no automated deletion).
- On actual macOS WebKit verify 1120x720 and minimum 760x480, light/dark, long account host/port and translated month names, both select popups and month navigation. Check calendar event creation and account switching using the user's server.
- Keep prior releases immutable. Publish 2.0.2 only after both native build gates pass and user visual acceptance; release pipeline runs on main, so keep this iteration on a PR for now.
