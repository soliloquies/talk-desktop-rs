# v1.6.0 acceptance and handoff — messaging workflows

Scope: independent RS interface, official Talk workflow compatibility (not visual identity or all-feature parity). Follow PRODUCT-DIRECTION.md for the revised priorities.

| Workflow | Implementation | Acceptance |
|---|---|---|
| React and view reactors | Existing reaction counts, searchable emoji catalog, actor list, add/remove | Test with two users; count and actor names must match WebUI |
| Silent send | Capability-gated text/reply send with silent flag | Recipient receives message, but no ordinary message notification; attachments and edits excluded |
| Copy | Clipboard text or selectable fallback | Verify Markdown, Chinese and multiline text |
| Forward text | Explicit other conversation on the same account, new text send | Verify destination, no duplicate in source and no cross-account leakage |
| Message reminder | Server get/set/remove reminder | Verify reminder on server, notification and removal; local timezone, server delivery configuration |
| Existing history and attachments | Previously implemented date search, paging, jump-to-chat and previews | Repeat deep-history (>100 media, April 2026 message), clipboard/drop, scrolling and delete |
| Existing chat | Receipts, typing, threads, polls, voice messages | Test real server, including missing capabilities, permissions and muted rooms |

Text forwarding does not carry original sender metadata, replies, files or rich objects. Message reminders are server scheduled, not a guarantee of a native desktop notification outside the running client. Reaction catalog is finite, not a claim of exhaustive Unicode support.

## Remaining gaps
Full in-scope WebUI audit and high-frequency missing workflows (native forwards of rich objects if supported, additional emoji, conversation and thread actions, advanced settings and accessibility), then Calendar integration, performance and desktop integration/signed updates. Independent Files manager and live calls/screenshare are excluded. No web fallback is counted as completed native functionality.

## Device tests
Run on Windows 10/11 x64 and macOS Apple Silicon. Upgrade over prior version without uninstall, preserving both accounts. Test server without the two optional capabilities and permission/HTTP errors. Verify a background call alert opens chat without joining a meeting. For each tested feature record server/Talk version, platform, result and reproduction steps; do not consider CI mocks real-server evidence.

API references (stable docs; verify against the deployed server version):
- https://nextcloud-talk.readthedocs.io/en/stable/chat/
- https://nextcloud-talk.readthedocs.io/en/stable/reaction/
- https://nextcloud-talk.readthedocs.io/en/stable/capabilities/
