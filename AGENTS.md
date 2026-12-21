# Project maintenance
- The repository is the source of truth. Preserve account isolation and authenticated API safety.
- Never store app passwords, login poll tokens or secrets in JSON, frontend storage, logs, issues, CI, or commits.
- Maintain HTTPS validation, same-origin login flow, and no credential-bearing redirects.
- All external API data must be rendered as text, never arbitrary HTML.
- Update package.json, src-tauri/Cargo.toml, src-tauri/tauri.conf.json and CHANGELOG together on version bumps.
- CI must build both x86_64-pc-windows-msvc and aarch64-apple-darwin; do not release if either fails.
- Do not claim end-to-end or HPB compatibility without real-server testing.
- Initial version uses text chat plus browser call handoff; plan native notifications, offline cache, then dedicated media interoperability proof of concept.
