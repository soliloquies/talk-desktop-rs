# v1.3.0 integrated refactor — acceptance status

> Historical snapshot. See the 2026-12-23 [approved product direction](PRODUCT-DIRECTION.md); native live media and conference controls are no longer in scope.

This commit consolidates workstreams rather than releasing one build per roadmap row. It is an independent Rust/Tauri developer preview, **not full Nextcloud Talk Desktop parity**. A feature that opens the server workspace does not count as native completion.

| Area | Bundled implementation | Remaining |
|---|---|---|
| UI | Existing original light/dark workspace, added account/room scoped dialogs, chat tools, member controls and shared-item overview | Upstream release-pinned visual audit, localization, accessibility and on-device review |
| Messaging | Existing messages/replies/reactions/edit/delete, server-backed mentions, polls, bounded search across last 500 messages, shared items, authenticated file download, audio load, voice record/share | Full global server search, threads, rich formatting, forwarding, media compatibility and real-server validation |
| Rooms | Public/private groups, description, read-only, lobby, leave, promotion/demotion/removal; original chat settings retained | Guests/federation, archive, granular permissions, breakout rooms, calendar and file integration; server permissions verified only by actual API |
| Sync | Incremental active-room reads and regular latest-page reconciliation, memory-bounded timeline, account switching generation guards | Durable encrypted offline cache, whole-account sync, full edit/delete reconciliation across old history, push and reconnect/backoff |
| Calls | Existing background detection; signaling settings diagnostic only (no credentials returned); separately labeled browser/workspace meetings | Native signaling/HPB, ICE/TURN negotiation, audio/video, screen sharing, call/meeting control and real Windows/macOS sessions |
| Desktop | Existing tray, notifications, installed version, signed-update pipeline and NSIS in-place upgrade | Login autostart, single instance, deep links, signed channel configuration and on-device regression |
| Release | Existing CI UI, Rust tests, two OS builds, Windows installer smoke and upgrade test | CI pending, real-device tests and full upstream acceptance |

## Security and limitations

- All new OCS paths are allowlisted and built from validated room tokens; request credentials come from the OS vault. Never store secrets in frontend state or disk. Signaling diagnostics redact secrets at the Rust boundary.
- Search is bounded, read-only and not a universal Nextcloud search. The incremental poll is not a durable sync protocol. The server remains authoritative. File downloads go to a uniquely named file in the user's Downloads directory; explicit user action only.
- Voice recording depends on WebView microphone permission, MediaRecorder and supported codecs; it stops after one minute or on dialog/account change, and sharing requires a separate button. Playback uses limited recognized audio formats, no remote direct URL. No platform testing has yet occurred.
- Polls, media overview, voice and signaling diagnostics are capability-gated, with API permission enforcement. Server capability support and interoperability still need verification on supported Talk versions.
- No official assets or upstream implementation copied. APIs referenced: https://nextcloud-talk.readthedocs.io/en/stable/chat/ , https://nextcloud-talk.readthedocs.io/en/stable/poll/ , https://nextcloud-talk.readthedocs.io/en/stable/conversation/ , https://nextcloud-talk.readthedocs.io/en/latest/participant/ , https://nextcloud-talk.readthedocs.io/en/stable/signaling/
- Maintains the original per-user NSIS identity and credential service. Quit the running app (including tray) and run the new setup in update mode; never uninstall just to upgrade. Automatic signed update remains conditional on configured keys and feed.

## Verification

Local JavaScript syntax and model tests run via npm run check. UI smoke extended to cover server history, mention selection, shared items and poll creation against mock IPC, and existing old workflows remain. Local Chromium executable and Rust compiler unavailable; CI must compile Rust, execute UI tests, build both OS packages and run installed Windows upgrade/startup before publishing. No real-server or OS-device validation completed in this change.
