# v1.3.1 desktop and chat acceptance

The v1.3.1 preview is a corrective release; v1.2 desktop acceptance and v1.3 messaging acceptance remain open. No new major-version work should start before closing these gates, except the chat-only signaling dependency needed for typing indicators. Real-server/device tests require the user's Windows device and actual Nextcloud Talk deployment.

## Windows installation and notifications

1. Quit Talk completely, including the tray menu. Run the v1.3.1 NSIS installer in update mode; verify same accounts and drafts/settings, no uninstall. Drafts in the current version are session-memory only, so save unsent drafts before quitting.
2. Settings → Desktop notifications and taskbar attention: enabled by default for new native settings. Click Send test notification. Check Windows Settings → System → Notifications, and Do Not Disturb / Focus Assist.
3. Use a second user (web or phone) to send a private message with Talk minimized. Expect unread count in conversation/account, red tray icon dot and tooltip, Windows taskbar overlay, attention/flash when unfocused and a generic Windows notification. Allow 5–10 seconds for background polling plus server/network latency; no real-time push claim.
4. Close main window to tray (not Quit). Send another message: expect tray dot and notification; there is no taskbar button to flash while hidden. Restore with tray click; read all messages; confirm red marker clears after next poll. Focusing stops flashing, unread stays until read. Test both accounts separately, including non-selected account.
5. Send repeated messages rapidly. No repeated notification for unchanged snapshot; batch behavior may coalesce multiple messages. Existing unread on launch should show badges but not replay historical notification.
6. Test room notification modes: direct/default, group/all, mentions-only (@mention vs ordinary), muted. Muted stays unread visually but no toast or attention. Send your own message on another device; no toast for it. Disable notifications; badges remain, no popups/flash. Disable background-call detection; message notifications must still work.
7. Active focused room at bottom should not alert for the already-visible conversation. Scroll back, minimize, or change room and test again. Windows may suppress system alerts under OS policies; compare the test notification and tray state.

## Message sending

1. Press Enter: input clears and a local **Sending…** bubble appears immediately. Server response replaces it with normal chat message. Measure time to local bubble separately from time to receipt on another device.
2. Try Chinese IME, Shift+Enter, multi-line, reply, edit and consecutive sends. While a request is pending, the same conversation will not launch a second send, but user can type. Server acknowledgement unlocks send without waiting for history refresh.
3. Interrupt network mid-send. Expect **Not confirmed** with Restore text / Dismiss and no automatic retry. Check server/web for the message before explicitly resending (network failure can occur after server accepts). Restore reply/edit context as appropriate. Switch accounts or conversations during a pending send to test isolation.
4. Verify active conversation refresh, old messages pagination, attachment download/image previews, poll creation/voting/results, mentions, history search and voice recording/playback with a real server.

## Not yet complete

Typing indicators require the real signaling protocol (startedTyping/stoppedTyping) and privacy settings. Neither a typing badge nor real-time HPB signaling is implemented here. Bring the chat-only signaling dependency forward within v1.3 before audio/video v1.5; do not fake typing. Threads, complete rich text/forwarding and real-server feature tests remain outstanding. v1.4+ remain separate acceptance stages.

Native taskbar / tray / Windows notifications are implemented but not yet physically verified. CI verifies UI, Rust protocol tests, compile and upgrade/startup only; test notification delivery and actual send latency with the real device. The installer baseline digest is pinned to GitHub release asset metadata, and asset filenames normalized before publishing.
