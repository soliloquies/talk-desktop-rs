# v1.4.0 Windows / Nextcloud Talk acceptance

This is a developer preview. CI does not prove live-server feature parity. Use a second account in the official web client, preferably Nextcloud 33 with HPB 2.2.1. Keep old app credentials/settings intact.

| Area | Scenario / success criterion |
|---|---|
| Install | Run new NSIS setup over v1.3.1 without uninstall; accounts and settings survive, app launches. Validate version in Settings. |
| Login | Add an account; enter valid HTTPS URL, pause 1–2 seconds, click Continue in browser. Chrome already open: record click-to-visible tab (target ≤1 s once preflight completed). Record displayed server preparation and browser dispatch timings; dispatch is not visual launch latency. Try invalid URL, closing dialog, server without TLS, and manual app password. |
| Notifications | In foreground different conversation, minimized, hidden tray, and normal focus: send from browser. Check red badge/tray, flash, toast, dedup, mute/mention; Windows notification settings / Focus Assist may suppress toast. |
| Send | Send text with Enter, Shift+Enter, Chinese IME; pending bubble immediately, confirmed only after ID; disconnect mid-send, restore unconfirmed text without automatic retry. Compare click-to-confirm with Chrome. |
| Typing/HPB | Select same room in separate accounts. Type in official client and observe indicator; stop or switch conversation and verify it disappears. Repeat reverse direction, privacy private, reconnect, multiple participants, and existing simultaneous browser call; verify no disconnection. If HPB unavailable, confirm REST chat still works and UI shows polling. |
| Chat | Reply, edit, delete, reaction; attachments/image viewer, download, audio/voice, poll, mentions, history search. Check enabled capability and permissions. Create thread, enter thread, reply, refresh, load older. |
| Conversations | Archive/unarchive and filter; rename, read-only, public/private, lobby, member changes; test per-attendee permission allow/remove/reset in a non-production group. |
| Offline | Load rooms/history, disconnect, restart; saved conversations and messages marked read-only, no fake success. Reconnect and check authoritative data, edits/deletes, account removal, cache clear. Cached text is encrypted; no attachments offline. |
| Sync | New messages arriving during history pagination, rapid account/room changes, network outage/reconnect, missed messages, unread counts; no cross-account typing or chat content. |
| Upgrade | Confirm new installer and signed updater independently; no uninstall. |

Known boundaries: current-room HPB signaling is experimental, session conflict is not forced; REST polling remains fallback. No native media engine, no full-text indexed offline search, no offline send queue, no full conversation event resume, no feature-parity claim. Cache bounded to 8 MiB, 20 rooms and 100 messages (latest-page sync can replace this with a smaller page); Linux vault support depends on host. Cache fallback only after network error. Real-world Windows launch timings and server integration are not measured by headless smoke.
