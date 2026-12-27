# v2.0.0-alpha.4 — Slate Breeze

Base: alpha.3 commit 97d36466ad83890a08af3db51ea091ef0455b41a (PR #6, native and UI CI passed).

- Clean white light chrome with a blue accent, original sage chat canvas and green outgoing bubbles. Dark mode uses midnight blue, slate, and blue outgoing bubbles. Keep stored appearance preferences.
- Bottom workspace navigation has Chats, Calendar, Archived, Home and Settings; server workspace accessible in the status strip. Preserve account rail and application handlers; distinct architecture and original icon assets.
- Palette-derived fallback avatar tones, refined search and normal-weight text, grouped settings, blue recoloring of independent double-bubble app mark, unchanged template PNG and native unread badge.
- No changes to connection logic, server API/push semantics, timeline anchoring, media geometry, data or upgrade policy. Diagnostics timeout must be investigated separately if reproducible.
- UI smoke includes exact light chrome/background checks, navigation order and fallback tone checks. Native packaging still gated on existing CI; real macOS/Windows verification remains required.
