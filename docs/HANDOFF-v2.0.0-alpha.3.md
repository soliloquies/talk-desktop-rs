# v2.0.0-alpha.3 — Slate Aqua
Base: main 5908b356410033eddfc685e17381c6df2fa47632 (alpha.2).

- Independent Slate Aqua palette, round conversation controls, account selection rail, double-bubble brand, consistent chrome light/dark. Preserve the timeline and stable thumbnail geometry, handlers, account isolation and installer identity.
- Settings occupies the workspace while retaining the native dialog lifecycle, close action, focus trapping and Diagnostics visibility guards. Theme cards use the original preference path. Other controls retain native select semantics; popup action menus get iconography and arrow/Home/End navigation.
- Dedicated black transparent template PNGs at 18/36 px (source SVGs in tray/), for normal and unread states; macOS uses the embedded 36px template with existing template mode and fallback. Windows keeps the colored native unread indicator and taskbar overlay. Dock badge remains numeric.
- Original SVG Dock/installer identity; existing CI icon-generation step handles bundle formats.
- Diagnostics keeps API and current Talk signaling verification separate from notify_push endpoint reachability. No registration or notification-delivery claim.
- No change to credentials, data, networking, sync or upgrade policy. Real device and server acceptance remains required; local source/model tests and PNG alpha checks are not native packaging validation.
