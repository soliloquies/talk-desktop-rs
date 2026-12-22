# Product direction — Talk Desktop RS

Approved direction (2026-12-21): a feature-complete, independent Rust/Tauri alternative to Nextcloud Talk Desktop, not a lightweight chat client.

## Product acceptance

- Match official Talk's interaction patterns, information architecture, density, responsive behavior, light/dark theme, accessibility, keyboard shortcuts and workflows. Use an original RS identity and assets, not official branding. Establish a visual review against the upstream application at each milestone.
- Implement the official client's functions within the bundled application; a remote server page or external-browser fallback is not counted as completed native functionality. Server-dependent features must respect advertised Talk capabilities, permissions, installed version, HPB/TURN configuration and administrative settings.
- Keep a multi-account experience: same or different server, concurrent accounts, scoped drafts/cache/notifications/calls, independently revocable credentials, no cross-account leakage.
- Retain thumbnails-first image previews with original-on-zoom and dedicated image windows.
- Rust owns the desktop lifecycle, persistent state, networking, auth/credential vault, OCS/WebDAV, synchronization, background call events, signaling, and update orchestration. Tauri uses a bundled web frontend (TypeScript/Vue is a candidate, not a mandate); rendering in the OS WebView is compatible with a Rust core. Evaluate WebRTC engine integration and permissions on actual platform devices before selecting a media backend. No Electron runtime.
- Preserve current Windows x64 and macOS Apple Silicon support. Evaluate other official platform/architecture distributions separately.
- Upstream code is AGPL-3.0; before importing upstream code/assets, review per-file licensing, trademark rules, attribution and distribution obligations. Existing independent implementation remains the baseline until a licensing decision. No copied proprietary assets or claims of official affiliation.

## v1.4.3 acceptance focus (2026-12-22)

Prioritize a bundled WebUI-style native desktop conversation workspace before adding more call features. Windows 10/11 x64 and macOS Apple Silicon are the primary platforms. Every top-level control must support an actual local workflow, not simply open a server page. Keep conversation navigation, grouped bubbles, compact action menus, read status, safe Markdown links, file/media/voice sidebar, history search and account switching in the acceptance checklist; assess visual usability against the official web client while preserving independent visual identity. Native read markers are server-authoritative; never infer peer read status from sending or from local activity. v1.4.4 replaces fixed history/search truncation with resumable pagination and a historical context window. Server retention and permissions still determine what is available. Full parity is not yet verified.

## Upstream reference

- https://github.com/nextcloud/talk-desktop
- https://github.com/nextcloud/spreed
- https://docs.nextcloud.com/server/stable/user_manual/en/talk/index.html
- https://nextcloud-talk.readthedocs.io/en/stable/

Pin the actual upstream release/commit and supported Nextcloud/Talk versions in each release's acceptance matrix. The current list is a scope baseline, not a verified exhaustive list; audit the upstream desktop UI, Talk web capabilities and release notes to close gaps.

## Roadmap (order, not a release promise)

| Workstream | Deliverable | Acceptance |
|---|---|---|
| UI foundation | Official-style conversation sidebar, account rail, chat timeline, composer, dialogs, menus, right pane, media gallery; light/dark, localization, keyboard/accessibility and scaling | Review at normal and narrow sizes on both platforms; no clipping; existing interactions retained |
| Messaging | Complete supported message lifecycle, formatting, mentions, reactions, replies, threads, forwards, edit/delete, polls, voice messages, search, links, attachments, rich objects, file previews and downloads | API-backed implementation, real-server multi-account tests; no webpage fallback counted |
| Conversation management | Direct/group/public/guest/federated conversations, favorites/archive, notification controls, participant/role permissions, sharing/invites, lobby, moderation and supported advanced settings | Capability and permission matrix; verify on compatible test server |
| Rust synchronization | Per-account incremental sync, efficient long polling/event subscriptions, reconnect/backoff, notification dedup, local cache with explicit retention and data separation | Offline/reconnect, account switching, failure recovery, no secret leakage |
| Calls and HPB | Native client signaling, incoming/outgoing call controls, ICE/STUN/TURN, HPB, audio/video, device selection, screen sharing, call layout, mute/camera, meeting chat and recording/transcription controls where provided by server | Real peer/group calls, NAT/TURN, HPB, screen sharing and permissions on both OSes; document actual interoperability |
| Integrations | Files/calendar and other Talk integrations, guest access, bots/commands, webinar/lobby, breakout rooms as upstream supports them | Test against installed server features; capability-aware graceful fallback |
| Desktop integration | Reliable tray/restore/quit, launch on login, notification/ringing, deep links, native shortcuts, single-instance handling, signed update channel and restart | Installed app/upgrade tests and per-OS smoke/regressions; platform limits documented |
| Release qualification | Full feature checklist with upstream reference, test status, known gaps and platform exceptions | No feature-parity or stable-release claim until verified; all release gates pass |

## Current baseline

v1.1.1 launches on the user's Windows installation (user-confirmed). The code provides core messaging, multi-account, previews, separate image windows, tray, polling-based active-call detection and configurable signed updates. Real signaling/media, full messaging and conversation features, synchronization, and production update deployment are still outstanding. Runtime features may be delivered in an integrated commit; only tested functionality may be marked verified. See [integrated acceptance](INTEGRATED-ACCEPTANCE.md) for v1.3.0 status.

## Release rules

- Keep three version files and changelog synchronized on runtime release bumps.
- Preserve installed-app startup smoke, Rust protocol tests, frontend tests, Windows x64 and macOS ARM64 CI gates. Add upgrade/persistence and media tests as functionality lands.
- Use explicit status labels: missing, partial, implemented-unverified, real-device verified, server/platform unavailable.
- Preserve v1.1.1 account data and credential service identity; avoid destructive migrations.

