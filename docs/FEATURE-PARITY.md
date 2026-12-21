# Historical v1.0.0 compatibility and acceptance matrix\n\n> For the current product target, v1.1.1 baseline and development order, see [Product direction](PRODUCT-DIRECTION.md). This historical matrix is not the current implementation status.

This is a **developer preview**, not a certification of feature parity. The Rust
client and the actual server-provided Talk web UI are distinct modes. The project
does not vendor or reproduce Nextcloud's proprietary trademark artwork or desktop
interface. Server features depend on the installed Talk version, capabilities,
permissions and backend. The alternate system-browser route remains available.

| Feature | Lightweight Rust UI | Server Talk workspace | Acceptance |
|---|---|---|---|
| Multiple Nextcloud accounts, same/different servers | Account rail, credential vault, scoped caches/drafts, independent polling | Separate account-scoped web window; explicit login | Test two users on same server and two ports |
| Text, history, unread, favorites, edit/delete, replies/reactions | Implemented | Server UI | Real-server test |
| Conversation creation, members, invite, rename, notification level | Implemented | Server UI | Real-server test |
| Images | Lazy thumbnails; zoom triggers original WebDAV download | Server UI behavior | Real JPEG/PNG/shared image, access revocation, large file |
| Local attachment upload | 20 MiB, WebDAV/OCS | Server UI behavior | Real-server test |
| Search | Loaded messages | Server UI search, subject to capabilities | Test remote search |
| Rich mentions, polls, threads, formatting, forwarding, voice messages | Not fully implemented | Server UI, when enabled | Test each capability |
| Guest/public/federated conversations, roles, lobby, moderation, breakout rooms | Limited | Server UI, when enabled | Test |
| Audio/video, screen share, device selection, recording, HPB/TURN | No native media stack | WebView browser APIs; not verified | Must test both OSes; use browser if blocked |
| Incoming call UI, call ringing, tray, push while closed, native meeting overlays | Not implemented | Server UI may notify while open | Not full Desktop parity |
| Automatic updater, OS integration, signing/notarization, offline cache | Not implemented | Not applicable | Required for production |

## Web workspace security / behavior

The user's HTTPS server supplies the web UI. No app password is injected into the
page. A separate sign-in using the same account is necessary; the app cannot
verify the web login identity. The workspace uses an isolated WebView data store
(Mac, macOS 14+) or unique WebView2 user-data directory (Windows) and requests
incognito mode. Use a current WebView2 runtime. Do not assume a web login will
persist after the window closes. On a second launch for an already-open account,
the existing window is focused rather than navigating away from a live call.
External top-level navigation and popups are blocked; external SSO and popup
workflows may require the browser. Remote windows have no configured IPC
capability, and the Rust commands additionally reject non-main window labels
and non-local origins. Closing/removing a workspace does not revoke the
server-side web session; sign out before removing an account if necessary.

## Image flow

Visible image attachments fetch an authenticated preview (640×400 requested;
2 MiB maximum). Clicking the preview opens the viewer without requesting any
original. Zooming in, or clicking Load original, resolves the file ID via
Nextcloud's authenticated WebDAV SEARCH, checks the returned URL and ID against
the configured server and user's DAV file root, then downloads the actual file
(up to 32 MiB). Only recognized PNG/JPEG/GIF/WebP bytes are displayed. No SVG/HTML
is accepted. No original data is written to disk by the viewer or retained
after the dialog is closed; an in-flight download may finish but is discarded.
The preview cache is account-keyed and bounded. Unsupported formats, oversized
files, and inaccessible DAV mounts fall back to the Nextcloud Files link.

References:
- https://github.com/nextcloud/talk-desktop
- https://docs.nextcloud.com/server/stable/developer_manual/client_apis/WebDAV/search.html
- https://nextcloud-talk.readthedocs.io/en/stable/conversation/
- https://nextcloud-talk.readthedocs.io/en/stable/constants/
