# v1.5.0 handoff: call preparation

> Historical snapshot. The 2026-12-23 [approved product direction](PRODUCT-DIRECTION.md) supersedes the earlier live media and conference roadmap; notifications only.

## Architecture
- Rust: calls.rs gets scoped OCS signaling settings, sanitizes ICE configuration, and delegates authenticated HPB hello/bye to signaling.rs. No participant join or call mutation.
- WebView: call-ui.js owns local capture and diagnostics; call.css styles the dialog. No remote description or media channel to a peer is created. TURN credentials are transient, not written to storage.
- Browser remains the actual call path. Do not mark native audio/video calls as implemented.

## Acceptance matrix (Windows 10/11 x64, Apple Silicon macOS)
1. Open Call setup from a private/group conversation; no camera/microphone access prompt until enabling the device, and no ring on another device.
2. Enable camera, select another camera, disable; lens indicator must turn off. Enable microphone, check the input level and select another device. Deny permission and confirm actionable error. Close the dialog and verify both device indicators turn off; reopen and verify capture stays disabled.
3. Test speaker; verify a short tone on default output.
4. With HPB configured, run connection test. Expect Authenticated (hello accepted), a reflexive candidate when STUN succeeds, and a relay candidate when TURN allocation succeeds. A successful candidate is not evidence of end-to-end media transport; inspect actual call connectivity separately. Run on both LAN and an external network, including blocked UDP / TCP/TLS TURN where provided.
5. Test without HPB/TURN; absent settings must show Not configured, not a fabricated success. Test invalid settings or network loss, and close during permission or network requests.
6. Open call in browser explicitly; verify existing calling behavior. Repeat keychain authorization upgrade tests from v1.4.10; signing policy unchanged.
7. Regression: message sends, notifications, history search/deep links, attachment upload, multi-account switching.

## Next milestones
- v1.5.1: room membership and session lifecycle, peer roster and HPB routing, incoming call lifecycle; real-server protocol tests.
- v1.5.2+: SDP/ICE exchange, actual two-party audio/video, mute/camera controls, TURN-only validation, reconnection; then multiparty/HPB SFU integration.
- v1.6: screen sharing and meeting/file/calendar integrations after native call interoperability.
- v1.7: platform integrations, automatic updates and performance.
- v2.0: feature-completeness and cross-platform acceptance against reference workflows.

No full call parity claim until end-to-end real-device tests pass.
