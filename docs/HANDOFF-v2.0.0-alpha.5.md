# v2.0.0-alpha.5 — Slate Breeze refinement

Based on alpha.4 (aefabf207eb19eb441ef2b153f388d7ff19bf0b6).

- Light theme: subtle neutral-sage canvas and integrated green reply inset (blue for received messages); dark palette stays unchanged.
- Image thumbnails retain a 210px reserved height to protect timeline position, with width adapted to the decoded aspect ratio (96–320px, responsive). Transparent letterbox instead of opaque panel. Full image viewer and attachment actions remain unchanged.
- macOS transparent PNG templates use one compact bubble with idle/unread variants, and the runtime update sets the image and template flag atomically. Real menu bar tint remains subject to OS appearance and requires real-device verification.
- No server, credentials, synchronization or installer identity changes. Keep the native packaging and upgrade checks.
