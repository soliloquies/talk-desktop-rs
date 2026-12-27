# v2.0.0-alpha.2 — Unified chrome and connectivity diagnostics

Base: main 4852ee12b6b1d2ed404115c17eb49a0ca2d5eb57 (v2.0.0-alpha.1).

## Changes
- Use one semantic chrome background for the account rail, sidebar, toolbar, composer and details; keep the chat canvas distinct. macOS titlebar overlay retains system traffic lights and adds a theme-matched draggable title strip; Windows keeps system decorations and receives theme preference via guarded native IPC.
- Settings select controls use rounded 40px targets, matched chevrons and focus states, and native select semantics; the expanded option popup retains OS rendering. No new dependency.
- Read-only diagnostics for the active account: authenticated OCS capabilities probe (8s timeout), advertised secure notify_push WSS handshake (5s timeout, no credentials), current HPB room signaling state from existing events. No push registration or delivery guarantee; no change to the notification or polling architecture. Requests run only while Diagnostics is visible, with one in flight, account/revision guards and 15s delay between completed checks. No secrets, endpoint query strings, or raw errors are displayed or logged.
- Version metadata and release notes updated together. Installer identifiers, target matrix, data and account isolation unchanged.

## Evidence
- Local Node syntax and 17 model tests passed; 4 release-note tests passed.
- Full local browser smoke attempted: system Chromium launcher has no browser binary. Rust toolchain absent locally. GitHub Actions must validate new UI assertions, Rust helpers and native EXE/DMG installed startup/upgrade gates before release. No real-device or real-server acceptance claimed.
- Real environment: confirm macOS traffic lights, titlebar drag/maximize, matching light/dark chrome, Windows native titlebar system tint, select keyboard navigation, and account switching. Check Nextcloud API result and latency, configured/unconfigured notify_push endpoint and disconnected/reconnected HPB. Push server reachability is only an unauthenticated handshake; actual notifications remain driven by existing mechanisms. HPB status is last reported session state, not a separate heartbeat measurement.
