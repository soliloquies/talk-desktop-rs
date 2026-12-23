# Talk Desktop RS v1.8.0 — Development handoff

Date: 2026-12-23 (Asia/Shanghai). Base: `33397db4f05e0dbedbfd7f34efb23115eb01575e` (v1.7.1). Previous CI [51227991224](https://github.com/soliloquies/talk-desktop-rs/actions/runs/51227991224) completed successfully when checked. This is the first v1.8 performance preview, not product-wide acceptance.

## User-reported issue
An existing emoji reaction shows below its original bubble, and a duplicate emoji appears as a centered system message later in the chat. The timeline previously excluded only edit/delete system events. Talk distinguishes `reaction`, `reaction_deleted` and `reaction_revoked` transport records from real chat content; see [Chat API](https://nextcloud-talk.readthedocs.io/en/stable/chat/) and [Signaling API](https://nextcloud-talk.readthedocs.io/en/latest/signaling-messages/).

- `src/model.js`: classify timeline mutations by exact systemMessage value, retain event IDs and apply authoritative parent reaction totals/self selections to already loaded originals. Replay is idempotent, no locally guessed increments. Do not insert an absent parent or apply to a deleted message or another mutation.
- `src/app.js`: use shared merge for live, history and encrypted cached rows; exclude mutation rows from timelines/local search/history results. A genuine user emoji-only message remains visible. No change to calendar or credentials.
- `src/features.js`, `src-tauri/src/features.rs`: filter hidden records in thread display and Rust history search, but still count scanned records and advance cursor. History search can defensively filter legacy responses.
- If the server supplies no usable parent snapshot, rely on authoritative reconciliation rather than guessing. Very old, unloaded targets show server counts when retrieved. No actual server trace was available; validate behavior against the user's Nextcloud.

## Performance increment
- Unchanged room polling responses no longer rebuild conversation/account elements, avatar observers or receipt badges. Changed rooms/errors still render; explicit account changes remain immediate.
- Timeline reconciliation computes display signature before layout/anchor calculation. Identical content no longer rebuilds message and media nodes even on a full refresh; offline/capability/search/expiration/pagination changes invalidate the signature. The native fetch cadence, history cursor, read markers and notification rules are unchanged.
- This is deliberately a low-risk first increment. No claim of faster server RTT, Rust idle resource reduction, or complete v1.8 performance exit criteria.

## Validation
- Local `npm run check`: 13 model tests passed, JS syntax checks passed.
- Local `python3 -m unittest discover -s tests -p test_release_notes.py`: 2 passed; v1.8.0 release notes extracted.
- Added Playwright regression fixture for reaction/revoke/deleted events, original count, normal emoji message, incremental cursor and node identity after unchanged full refresh, plus unchanged room and rail nodes. Local JS syntax passes. This environment has Playwright but no working Chromium binary; full UI smoke must run in GitHub CI. Rust toolchain also unavailable here; native tests/builds remain CI gates.
- Both Windows x64 and macOS ARM64 must pass existing installer/upgrade/startup smoke gates before Release publishing. Do not treat mocked tests as real-server validation.

## Acceptance on real server (Windows/macOS)
1. Open conversation from the reported scenario; one reaction pill beneath original bubble, no centered duplicate.
2. Add/remove reaction on another client; RS updates count/self state; refresh and restart; verify old messages and offline cached history. Ordinary sent emoji-only messages remain visible.
3. Open history search/date range and thread: hidden control records do not become results; actual text remains locatable.
4. Idle in chat, run manual refresh on unchanged data, scroll and open media; verify no lost focus/scroll and no unnecessary media recreation. Repeat with a new message and a changed unread count.
5. Verify v1.7.1 calendar aggregate, timezone and Reply controls, then cover-install without losing account or settings.

## Next increment
Measure p50/p95 cold startup, send acknowledgement, history page/search, sync receive and idle CPU/RSS for 1 vs multiple accounts, with fixed server/network and OS/WebView version. Collect anonymous elapsed timings only; no content, tokens or secrets. Then optimize sequential history search and background duplicate polling with bounded concurrency and account-safe scheduling. Avoid large cache/storage migration until measurements prove it useful.

Release is conditional on GitHub Actions completion. Each future development iteration must commit its versioned handoff with code and test status; see AGENTS.md.
