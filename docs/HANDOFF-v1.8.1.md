# Talk Desktop RS v1.8.1 — Sync optimization
Date: 2026-12-23 (Asia/Shanghai). Base: v1.8.0, 191259b45e6686f609d28cbaefd27bed28187215.

- Native background and frontend room GETs share a per-account async slot with a four-second reuse window for non-explicit calls. Forced calls only reuse requests started after the caller requested fresh data; failures replace snapshots; removal drops the slot. Existing auth and TLS paths are unchanged.
- Coalesce overlapping explicit room refreshes and preserve one forced/urgent timeline follow-up per generation. Full incremental batches with cursor progress trigger immediate continuation. Background notifications, periodic full reconciliation and read markers remain.
- Added Rust slot/expiry tests and mocked UI overlap regression; npm check (13 passed) and release notes tests (2 passed). Local Chromium wrapper has no executable and no Rust toolchain is installed; UI and native CI pending.
- Real acceptance: send/receive under a slow network while refreshing, add/remove reaction, switch accounts during in-flight requests, verify unread/meeting alerts while minimized and verify no extra requests after sign-out. Compare authenticated GET counts and receive latency with v1.8.0; no real-server performance numbers yet.
- Next: first-result history latency, cursor safety and pagination throughput.
