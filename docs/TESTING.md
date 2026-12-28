# v2.0.0-alpha.7 full-height device acceptance

- macOS: native traffic lights on the left, no full-width title strip; maximize/fullscreen, drag, collapse sidebar and keyboard focus. Windows: custom buttons, DPI 100/125/150%, minimize, maximize/restore, all eight resize directions, close-to-tray and native snap/keyboard behavior.
- Chat, empty, Home, Archived, Settings and Calendar maintain independent full-height navigation/workspace surfaces. Verify no controls overlap or disappear at 760 × 480. Inspect menus, shared history, media viewer, event editor and account login.
- Test each theme/preset, custom raster image, storage error, and wallpaper intensity; existing preferences survive upgrade. Light bubbles both white; dark both slate. Test message scroll with delayed thumbnails and reply/edit controls.
- Open Diagnostics under both accounts with different ports. Verify actual server latency and last conversation-list refresh, independent Talk signaling status, account-switch safety and no /push/ws probes. Close Diagnostics and verify checks stop.
- Browser mock tests do not establish native OS behavior or actual account health; require native manual acceptance before stable release.

# Current scope: v1.5.1 and later

- Verify no call preparation/camera/ICE panel. Incoming active call/meeting alerts, dismissal, and navigation to the correct account/chat still work without joining. Test muted calls, repeat calls and tray behavior on both OSes. Scheduled Calendar reminders are future work.
- Voice messages and attachment media playback remain in scope. Live audio/video and screen sharing tests below are historical, not current release gates.
- Verify current-version-only Release notes and that CHANGELOG.md retains all versions.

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

## v1.1 desktop acceptance
- Enter sends, Shift+Enter inserts newline, IME Enter confirms composition; click Send and keyboard share logic; picker inserts emoji at caret.
- Image thumbnail opens another OS window; resize, wheel, +/-/Fit, drag to pan, Escape closes. Initial fetch preview only. Remove account closes its viewers and invalidates their IPC bindings.
- Close main window with tray enabled; restore via icon or menu; Quit truly exits. Disable tray mode and verify close behavior on both OSes.
- Start a new call from another user on each connected account while main is hidden, check OS notification and call banner, dismiss without server-side rejection, verify repeat call after end. This is polling, not HPB ringing; no detection when process is quit. Join opens the exact room in system browser; browser account may require login.
- Signed updater: configure test channel, publish a higher version, verify automatic discovery, confirmation and signature validation; corrupt a package and ensure install fails. Verify Windows and macOS update/restart. Unsigned preview must show disabled status.
