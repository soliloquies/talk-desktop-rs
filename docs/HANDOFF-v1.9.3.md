# Talk Desktop RS v1.9.3 — Chat viewport and message editing

Date: 2026-12-25 (Asia/Shanghai). Base: v1.9.2, a74a9d2012b57dfa016817fea33be2b9f19d3d91.

## Scope and implementation
- Reserve a 320 × 210 CSS-pixel timeline thumbnail frame, constrained to the card width. Placeholder and loaded thumbnail use the same footprint and object-fit contain; original image viewer and lazy authenticated preview queue are unchanged.
- User scrolling suspends latest-message follow immediately; following resumes at the actual bottom (4px tolerance) or via Latest messages. Redraws retain the first visible message/offset for history/prepending. Explicit message jumps center once, not repeatedly during resize.
- Own-message detection prefers the conversation's authenticated actorType/actorId over the login alias, scoped to the selected account and conversation. Edit is exposed in the hover toolbar and Message options for eligible own text messages. Server capability, read-only checks and server response remain authoritative. Attachments/non-text rich objects, deleted/system messages and isolated older-history browsing are excluded.
- Save uses the existing authenticated PUT and applies the returned message_edited event to the original message (or a directly returned original message), preserving reply context; cache the acknowledged event in the encrypted snapshot. Do not create a new chat message, jump to latest or discard the unsent draft. Cancel restores the draft; denial leaves the edit in the composer with a server error. Note that Talk documents an ordinary 24-hour edit window; no hard-coded client age limit, to accommodate note-to-self and server rules.
- Version fields aligned, changelog added; Windows upgrade smoke baseline now pins the published v1.9.2 installer SHA256. No installer identity changes. Owner authorized merging main and formal v1.9.3 publication on 2026-12-25, after mandatory CI; new versions other than the explicitly authorized versions retain preview defaults.

## Evidence and gates
- Local npm run check: JS syntax and 17 model tests passed.
- Python release-note tests: 2 passed; generated v1.9.3 notes. UI smoke syntax passed.
- Added mock browser cases: delayed preview, short upward scroll, history resize, ownership with login alias, hover and options Edit, cancel/draft restore, HTTP 403 retry, acknowledged event and exclusion of files/other users.
- Local browser run blocked at launch: /usr/bin/chromium exists but /usr/lib/chromium/chromium is absent. Browser regressions are not verified locally. Rust toolchain and target platforms unavailable locally; GitHub UI, Rust builds and both installation smoke gates remain pending. No real-server or device claim.

## Real-environment acceptance
1. Open a conversation with several large images on slow connection. Scroll upward slightly and then several screens; wait for all visible previews. Position should remain stable; latest messages should follow only while at bottom.
2. Jump to an older message via search or reply, then let previews complete and continue scrolling. Verify no automatic recenter; return to latest explicitly.
3. Hover an own recently sent text on Windows and macOS. Both Edit and Message options > Edit message should work. Verify an unsent draft survives cancel and successful edit, and the original message gains an edited marker on both RS and official Talk.
4. Check server-refused edits, other participants' messages, attachments, offline/read-only rooms and multiple accounts with differing login aliases. No unauthorized edits or duplicate messages.
5. Run mandatory Windows/macOS build, native smoke and previous-version upgrade checks; do not publish before gates pass.
