# Talk Desktop RS v1.8.2 — History and pagination
Date: 2026-12-23 (Asia/Shanghai). Base: v1.8.1, f7c89b5efdcbf8af482928857ad23fb4748c21b6.

- Return one native page on initial history search, then up to five pages with a 350 ms budget checked between requests; cap native history searches at two simultaneously. Cursor dependencies forbid speculative parallel page requests. One slow HTTP request is still bounded by the existing HTTP timeout, not the batch budget.
- Preserve completed scan pages if a later HTTP request fails; retry from the returned cursor. Sort results by message ID descending, preserve date ranges, hidden control-event filtering, account guards and paused/resumed searches.
- Insert history/shared results in fragments; yield to the UI between batches instead of sleeping 140 ms. Queue a history-page click during active timeline sync and reject a non-progressing older cursor.
- Local npm check: 13 passed. Release notes tests: 2 passed. Rust helper tests added; Chromium binary and Rust toolchain unavailable locally, existing UI/Windows/macOS CI gates pending. Existing UI smoke covers pause/resume, locate, date range and shared gallery exceeding 100 items.
- Real acceptance: compare first visible result and complete 1,000-message scan, date range with DST, pause/resume, account switching and 100+ shared media. Capture elapsed timings only. No actual-server benchmark yet.
- Next: bounded media cache, background account resource optimization, benchmark protocol.
