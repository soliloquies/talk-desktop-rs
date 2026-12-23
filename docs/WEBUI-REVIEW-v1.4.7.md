# v1.4.7 — Local WebUI workspace review

> Historical snapshot. The 2026-12-23 [approved product direction](PRODUCT-DIRECTION.md) supersedes the earlier live media and conference roadmap; notifications only.

Reference: the user's official Talk Web screenshots, compared with their macOS v1.4.5 installed screenshot. The v1.4.6 published release remains the rollback baseline. The intent is equivalent workflows and density, independent RS branding and original geometry/icons; no upstream AGPL code/assets imported. Local WebView, no new external network access or dependencies. The Rust core and existing IPC commands are unchanged apart from version metadata.

## Scope
- Search, filter dropdown, Home (current account's recent rooms and unread totals), grouped conversations, account rail and settings; collapse conversation pane without closing active room.
- Conversation header: meeting fallback, server history search, compact action menu, details panel. Existing room actions and capability gates preserved. Global Threads view and native call lifecycle remain outstanding.
- Chat: compact text bubbles with inline time when suitable, image thumbnail retained, filename and separate download icon, grouped participants, independent line-icon actions.
- Composer: attachment/mention/poll disclosure, emoji inside input, voice where supported, compact send; existing queue, previews, clipboard, keyboard/IME, progress and scroll-follow.
- Shared and history pane: retain all v1.4.6 search, pagination, navigation, map and members workflows.

## Acceptance
- On a 1280×720, 900×500 and 760×480 window, header and composer buttons remain visible; side panel overlays when narrow; no document overflow. Test macOS Retina and Windows 125%/150% scaling, light/dark/system mode.
- Open/close menus with mouse, Tab and Escape; switch account, filter conversations, Home, settings, sidebar collapse, select room. Labels must stay accessible. Retest all v1.4.6 history, media, dates, context, map, paste and bottom-follow scenarios; retain startup and upgrade gates.
- Confirm click on a short text reply, inspect read markers, open image preview/download and file link, send Chinese IME, voice and poll. Compare the real official Web version and note discrepancies.
- CI screenshots only represent mocked accounts and messages; they do not prove real-device or server acceptance. Do not mark native calls, global thread navigation or official functionality complete.
