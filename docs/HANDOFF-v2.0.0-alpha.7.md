# Slate Aqua Full-height — v2.0.0-alpha.7

Baseline: alpha.6 (PR #8), including its original bundled wallpapers and existing attachment/scroll fixes.

## Implementation
- Remove the global titlebar DOM and CSS. macOS keeps Overlay + hiddenTitle, with native traffic lights over the left rail/conversation header safe area; collapsed navigation reserves 84px. Windows main window configuration disables decorations only on Windows; the local main capability permits minimize, maximize, close and native edge resize. Live workspace and image viewer windows retain their own native frames.
- Full-height main layout; settings and calendar use independent left navigation/control columns and right content areas. Empty state shows the wallpaper; Home is explicit. Keep existing conversation searches, members, shared media, drafts, attachments, calendar event/timezone logic and system notifications.
- Wallpaper preset cards expose existing and two new palettes, intensity slider and local custom raster image (PNG/JPEG/WebP under 1.5 MB; never uploaded). Theme and wallpaper keys remain backward-compatible. Default light bubbles white; dark bubbles slate; explicit no-bubble setting remains supported.
- Diagnostics: one authenticated Nextcloud capabilities check only, eight-second timeout. No push URL construction, WSS handshake, endpoint field or timer. The existing independent current-room Talk signaling state remains; conversation list sync displays the last real successful fresh refresh in this session, per account. Existing 15-second visible-page refresh and stale account guard retained.

## Gates
- Run npm run check, release-note tests and existing Playwright browser regression, including full-height geometry and mocked Windows controls.
- CI builds Windows x64 NSIS and macOS ARM64 DMG and executes existing native startup/upgrade smoke gates.
- Before release: verify on actual macOS/Windows (including Win10/11 scaling, maximize/restore, Windows snap keyboard/mouse behavior, resizing at all edges, close-to-tray, macOS fullscreen/traffic lights). Windows system-provided Snap Layout hover menu is not guaranteed for a custom frame.
- Confirm there is no diagnostic WebSocket traffic to /push/ws; Talk signaling may continue using independent WSS.
- Actual server/real account validation remains a separate device acceptance exercise; never use example/mock latency as a measurement.
