## v0.2.0 — developer preview

- Reworked compact desktop UI: fixed account rail and composer, independent conversation and message scrolling, date separators, grouped messages, avatars, unread/starred filters, search in loaded history, appearance settings.
- Reply, edit/delete own messages, reactions, favorite/unfavorite, mark unread, direct/group conversation creation, member list and invitations.
- Resolve rich-object placeholders for messages and conversation previews. Bounded authenticated image thumbnails and attachment cards; open files in the system browser.
- Local file upload (20 MiB preview limit) via WebDAV to a unique per-upload folder and OCS Talk share creation. Failed sharing preserves the file and returns its path.
- Optional generic native notifications for new unread count while the application runs; no notification message contents.
- New independent blue RS icon on Windows, macOS and installers. No official Nextcloud trademark assets copied. Same bundle identifier and credential service preserve v0.1 accounts.
- Windows v0.1 user test passed; v0.2 must undergo real-server and device checks before production use.
- Remaining: persistent message cache, HPB signaling and in-app audio/video, screen share, calls while app is closed, full attachment download/preview coverage, remote search and richer management, signed installer/update support.

## v0.1.0 — developer preview

- Rust/Tauri app, multi-account authorization, text messages, recent history, account switching and browser call handoff.
- CI Windows x64 and macOS ARM64.
