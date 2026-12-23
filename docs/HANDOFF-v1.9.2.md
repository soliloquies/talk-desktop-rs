# Talk Desktop RS v1.9.2 — Talk attachment storage

Date: 2026-12-23 (Asia/Shanghai). Base: v1.9.1, a86ba01609276307ae8dce3b6ee69bf559194f2f (first formal release, published). Owner authorized main merge and formal patch release after CI.

## Scope
- Photos and all existing chat attachment types use the current account's Talk attachment folder (capabilities > spreed > config > attachments > folder; absent/null defaults to /Talk). No per-upload TalkRS-UUID root directory. Respect attachments allowed=false. Do not change server settings. Nested configured folders are handled only if missing; invalid paths are refused.
- Upload original filename using WebDAV If-None-Match: *. Only HTTP 412 triggers bounded unique-name retry, retaining the usual extension; never overwrite. On missing parent (409/404), create configured folder components once, then retry conditionally. Share actual saved path via existing OCS room-share API; existing voice metadata and size limit unchanged. Ambiguous network failure or share failure reports path; no automatic delete or blind retry.
- Existing TalkRS-* files/shares remain untouched; do not automatically move or remove those folders, which might disrupt historical chat attachments. No change to cache, login, search or installer identity.
- Version fields aligned, CI release marks v1.9.2 formal/latest, previous releases immutable; Windows installed-upgrade baseline updated to pinned v1.9.1 asset hash.

## Evidence
Rust regression fixtures cover capability folder parsing, malformed/disabled configuration, Unicode paths, name collision suffix and scoped percent encoding. Local npm check: 16 model tests and JS syntax passed. UI smoke fixture syntax passed. Python release-note tests: 2 passed; v1.9.2 notes generated. Local Rust toolchain unavailable; native Rust/NSIS/macOS and browser CI required before release. No live Nextcloud upload has been tested here.

## Real-server acceptance
1. Existing Talk folder: upload a previously unused photo and confirm it appears at /Talk/original-name, then open from chat on another client.
2. Upload a different image with the same filename; both originals remain intact, second file has a suffix, and each chat message resolves its own file.
3. Upload multiple attachments, voice message, and document; verify no new TalkRS-* folders.
4. Check another account with a custom nested Talk attachment folder, missing-folder creation, Unicode, and disabled attachments. No permission bypass; report failures.
5. Upgrade from v1.9.1 without uninstall; verify history, old attachments and all accounts remain accessible. User may review historical folder cleanup separately, not automatically.
