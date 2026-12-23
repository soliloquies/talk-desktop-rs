# Product direction — Talk Desktop RS

**Approved scope, 2026-12-23** (supersedes the earlier all-feature/native-media direction).

An independent Rust/Tauri desktop client for Nextcloud Talk messaging and productivity, Windows 10/11 x64 and macOS Apple Silicon. Align supported features and workflows with the official WebUI, using an original RS interface. No Electron runtime or remote web shell as a substitute for bundled features.

## Explicit boundaries

- Independent Files management is excluded: no file browser, sync drive, general file sharing manager or file search outside chat. Chat attachments, previews, downloads and history remain in scope.

- Included: multi-account messaging, asynchronous voice messages, attachment/video playback, safe Markdown, threads, polls, history/search, receipts, typing, conversations, permissions, calendar integration, background message/call/meeting alerts, desktop integration, synchronization, performance and manual upgrades.
- Calls/meetings: notifications and conversation navigation only. Calendar appointment and reminder integration is in scope; no native meeting control, starting/joining a call, live camera/microphone capture for calls, WebRTC media engine, ICE/TURN media connectivity, screen sharing, video conference or recording/control. Users can use an external browser independently for meetings. Chat HPB signaling/typing is not a media implementation; preserve it when useful.
- Ordinary voice-message recording/playback is distinct from live calls and remains supported. Generic server workspace is an optional compatibility entry, never credited as native feature completion.
- Rust owns authenticated OCS/WebDAV, credentials, isolated cache, sync, notification lifecycle and updates. No secrets in frontend storage/logs. Independent assets and accessible responsive light/dark UI; no official affiliation.

## Revised roadmap (not a release promise)

| Version | Scope | Exit criteria |
|---|---|---|
| v1.5.1 preview | Notification-only call/meeting scope; remove native media preparation; current-version-only release notes | Existing active call alert and dismissal/room navigation regression; no media preparation; UI and native CI gates |
| v1.5.x | Notification reliability, pending messaging and sync defects, WebUI workflow audit | Account isolation, muted/mention behavior, deduplication, tray/minimized/restore tests; no background alerts after full quit; distinguish active calls from scheduled calendar reminders |
| v1.6.x | In-scope WebUI workflow alignment (priority 1) | Chat actions, rich content, history, threads, conversation permissions, notification rules, responsive/accessibility and multi-account regression; maintain an audit of gaps |
| v1.7.x | Calendar integration (priority 2; v1.7.0 preview, see CALENDAR-v1.7.0.md) | CalDAV calendar/event list, detail, create/edit where permitted, reminders, timezone; server capability and permission tests |
| v1.8.x | Performance (priority 3) | Measured cold start, send acknowledgement, history pagination, responsiveness, idle CPU/memory and sync; no regression in correctness |
| v1.9.x | Desktop integration and manual installer polish (automatic updates excluded from v1.9.1) | Single instance, launch at login, links, tray/Dock/taskbar, notification navigation, shortcuts; direct same-scope installer upgrade retaining accounts and settings |
| v2.0.0 | Stable cross-platform qualification within the approved scope | Real-device and real-server acceptance, no claim of live-call or all-feature parity, documented exclusions |

v1.2–v1.4 are historical implementation phases, not completed acceptance certificates. v1.5.0 call preparation was an experimental preview superseded by v1.5.1. Background call discovery is polling-based while the process runs; this is not push ringing or complete scheduled-meeting reminders.

## Release rules

- Bump all three version files plus cumulative CHANGELOG.md. Generate GitHub release notes from the matching version section only. Fail CI on missing, duplicate or empty section.
- Preserve real Windows installed upgrade/startup gate, macOS ARM64 signature/architecture/startup gate, UI and Rust tests. Existing releases/assets remain immutable.
- Real server/system verification is separate from CI mocks. Preserve account IDs, OS credential service, encrypted caches, installer identity and signature validation; no unsigned automatic updates.
- Review upstream licensing and attribution before importing code/assets. Reference https://github.com/nextcloud/spreed and https://github.com/nextcloud/talk-desktop and https://nextcloud-talk.readthedocs.io/en/stable/; pin actual upstream version for each acceptance audit.
