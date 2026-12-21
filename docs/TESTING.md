# v1.0 device acceptance additions

- Open two accounts on the same Nextcloud server, both Rust client and workspace. Verify each distinct login, simultaneous windows, separate cookies, and no cross-account content. Open another conversation while a workspace is already open: it focuses without interrupting the current meeting.
- Verify real server Talk advanced features using the matrix in FEATURE-PARITY.md. Test external SSO fallback, non-default Nextcloud port and subdirectory, browser media permissions, camera/mic, HPB group call, TURN and screen sharing separately on Windows 10/11 and Apple Silicon macOS 14+.
- Receive a JPEG/PNG from another user. Confirm thumbnail appears in chat, and opening preview at fit does not retrieve the original. Zoom in, verify original is fetched just once and full details are visible. Test close during download, account switch, deleted/revoked share, unsupported formats, and files above 32 MiB. PNG, JPEG, GIF and WebP originals are supported.
- Test server notification levels (muted, all, mentions, default), including multi-account unread synchronization and no duplicate alerts on first load.
- Verify app passwords inaccessible to remote workspace IPC and external navigation/popups do not leave the account origin. Test without re-entering real secret in a support log.
- Build success alone does not certify the device tests. Keep release marked prerelease.

# v0.2 device acceptance
- Upgrade over v0.1 without uninstalling: account list and credentials retained.
- Maximize and reduce the window (100%, 125%, 150% Windows scaling); account rail/top header/composer fixed, only conversation and message panes scroll.
- Toggle light/dark/system. Switch accounts while requests are running; no cross-account messages or avatars.
- Star and unstar, filter unread, mark unread, create direct/group conversation, invite server user ID, view members.
- Reply, edit, delete and react to a test message; verify on official web/desktop client.
- Test federated and ordinary rooms; server feature differences may return errors.
- Confirm file placeholders resolved; open file and preview supported images. Upload small text and image; verify recipient and server Files path. Verify 20 MiB limit and error behavior.
- Enable notifications, receive a new unread message on another account; no content is displayed. Disable and verify no new alerts.
- Browser call handoff remains, no native HPB call claim. Native audio/video and screenshare are planned.
- Verify Windows EXE installer icon and installed icon; original blue RS identity, not the official trademark.
