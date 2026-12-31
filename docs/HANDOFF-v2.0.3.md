# Talk Desktop RS v2.0.3 — pre-release handoff

Base: main 9ebfcfda2036047b5b1e97ada400ae39581f4435 (PR #10). User-approved GitHub Pre-release. Do not change previous releases. Retain Calendar layout, account API/security, native startup and upgrade gates.

## Frozen acceptance scope

- Original v2.0.1 Slate Breeze SVG (pale rounded tile with two blue overlap bubbles); not the prior Modern Blue single bubble. Full-color Windows installer/executable/uninstaller, shortcut and taskbar, macOS app/Dock/Finder all use it. Multi-size ICO is generated from the canonical Tauri 256px raster; macOS ICNS shares the original SVG.
- Windows tray and macOS menu bar: transparent monochrome outline of the same two bubbles, separate same-tint unread dot. Windows chooses white/black from SystemUsesLightTheme; macOS uses native templates. Native taskbar/Dock unread badges unchanged. Windows Explorer caching may require re-pinning stale shortcuts.
- Attachment video: native WebView video first; if decoding fails, local FFmpeg fallback to MP4 H.264/AAC. On-demand thumbnail via existing authenticated preview, inline controls/duration, portrait/landscape, full-screen control where WebView supports, independent bound window, original open/download. No remote decoder or live call feature.
- FFmpeg is **not bundled** in this pre-release; install it separately (libx264) or use an absolute TALK_RS_FFMPEG path. The 64 MiB source/result and 180s conversion bounds are deliberate. The server preview may not provide a poster. Local temporary media is removed on normal/error completion; an abrupt OS termination can leave transient files in the user's temp directory. No claim of every codec or large streaming file support. Real iPhone HEVC, physical Windows/macOS icon appearance and live Nextcloud acceptance need user testing.

## Verification

- JavaScript syntax and model/icon tests; ICO generation and native package resource assertions in CI.
- Real synthetic portrait HEVC MOV -> H.264 MP4 conversion fixture with temporary cleanup, under the Rust native matrix with FFmpeg installed only for CI testing. See CI run for actual results.
- Windows upgrade baseline remains published v2.0.1 because v2.0.2 is not used as the published baseline. Both builds and native startup gates are required; release publishes exactly EXE, DMG and SHA256SUMS.txt as non-latest Pre-release.

## CI repair after run #63

Base: 1b4f4fde0bdf6ac759dc59254ba529bbbd21536f. Actual #63 evidence: UI passed, Windows all 37 Rust tests (including synthetic HEVC) and NSIS build passed; macOS Rust/build/DMG startup smoke passed. Windows startup gate stopped at the first installer icon check: 32px mean 18.29, small icon mean 37.19 against threshold 22. This prevented release before installation/upgrade tests. The old comparison used a GDI+ resized PNG rather than the frame Windows actually extracts; this is a plausible source of the discrepancy, not proof the failed package's resources were correct. Repair verifies every primary PE icon frame's decoded RGBA against the generated canonical ICO, including transparency, AND mask, and all nine sizes. Shell extraction then compares equivalent native extraction from the original ICO, with a stricter threshold of 8. No release gate skipped; fresh install, upgrade, uninstaller, installed executable and startup remain mandatory. Synthetic PE positive and mutated-frame negative tests added; Windows native results pending next CI. No change to icon artwork, video behavior, version or prior releases.

Local confirmation: all 24 JavaScript tests passed. The SHA256-pinned published v2.0.1 NSIS installer was parsed successfully: each of its seven primary icon frames is byte-identical and pixel-identical to the corresponding current canonical ICO frame. The two additional 20px and 40px frames are validated on the new build.
