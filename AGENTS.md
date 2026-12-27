# Project maintenance
- The repository is the source of truth. Preserve account isolation and authenticated API safety.
- Never store app passwords, login poll tokens or secrets in JSON, frontend storage, logs, issues, CI, or commits.
- Maintain HTTPS validation, same-origin login flow, and no credential-bearing redirects.
- All external API data must be rendered as text, never arbitrary HTML.
- Update package.json, src-tauri/Cargo.toml, src-tauri/tauri.conf.json and CHANGELOG together on version bumps. GitHub Release notes must contain only the exact released version section; maintain cumulative history in CHANGELOG.md.
- CI must build both x86_64-pc-windows-msvc (NSIS setup EXE) and aarch64-apple-darwin (DMG) only; no MSI packages for preview or stable releases. Retain SHA256SUMS.txt and do not release if either build or smoke gate fails.
- Do not claim end-to-end or HPB compatibility without real-server testing.
- Product direction is now in-scope official Talk WebUI functional and interaction parity, implemented with a Rust/Tauri core and independently branded UI. Follow docs/PRODUCT-DIRECTION.md. Live audio/video, screen sharing and native conference controls are excluded; retain call/meeting notifications, chat signaling and asynchronous voice messages. No remote web workspace/browser fallback counts as native feature completion. Preserve multi-account isolation and thumbnail-on-demand behavior. Review licensing before importing upstream code/assets; do not claim official affiliation.
- Preserve the installed Windows startup smoke gate and record real-device/real-server test evidence before claiming feature parity.
- Preserve upgrade compatibility: Windows same install scope, bundle identifier and credential service; run the previous-to-new installer upgrade test before release. Never distribute unsigned automatic updates.

- Priorities: in-scope WebUI workflow alignment, Calendar, performance, then desktop integration and manual upgrades (no application auto-updater from v1.9.1). No independent Files manager or file synchronization; keep chat attachment operations.

- Every development iteration must commit a versioned docs/HANDOFF-vX.Y.Z.md (or update that version’s handoff when fixing CI) with base commit, scope, changes, tests/evidence, known limitations, real-environment acceptance and next steps. Keep CHANGELOG and version metadata aligned; distinguish pending CI from passed tests.
