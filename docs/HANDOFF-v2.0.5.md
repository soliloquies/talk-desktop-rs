# Talk Desktop RS v2.0.5 — Lightweight Slate Media Player (preview candidate)

Base: f5e54db464c2803f932949b71630334046c1f616, Actions #66. Windows passed; macOS failed in optional codec build at line 41 (empty Bash array with nounset). Windows Artifact ZIP grew from 4.62 MB to 18.70 MB in #66 vs #64.

## Changes
- Unified custom timeline/viewer controls; no native browser controls attribute. Centered full poster, seek/time, play/pause, mute/volume, speed, fullscreen, menu, keyboard. Real duration is shown only after metadata. Original aspect preserved. On decode failure, retry conversion once, show error if unavailable. Release Blob URL on detach.
- The core installer no longer builds or distributes FFmpeg/OpenH264 or codec source. CI still uses trusted system FFmpeg for a synthetic local conversion fixture, and checks that both actual installers omit codec and meet provisional 8 MiB EXE / 10 MiB DMG limits. Retain pinned v2.0.3 upgrade baseline, icon and startup gates.
- Explicit authenticated Save and open in system player action downloads a recognized original container to Downloads with a generated safe filename; no URL or credentials sent to external processes. The file remains until the user deletes it. It is not a direct embedded native decoder.
- Former v2.0.4 sidecar is not auto-discovered; optional local conversion still available with a trusted system FFmpeg or separately built talk-ffmpeg selected with TALK_RS_FFMPEG. Manual optional workflow builds and tests both platforms with restricted PATH, source and notices; no automatic download or release of its output. Empty array expansion fixed for Bash 3.2. Optional packages must not be inserted in signed macOS app.
- Version metadata aligned; v2.0.5 publish is explicitly Pre-release, gated on both platforms.

## Evidence and limitations
- Local Node syntax and 24 unit tests passed, 4 release-note tests passed; browser smoke could not start because local Chromium executable is missing. Expanded CI smoke verifies shared custom controls and optional fallback. Rust compiler is not present locally; native compilation, actual installer sizes and startup are pending GitHub Actions.
- Existing WKWebView/WebView2 remains the inline renderer. Independent direct AVFoundation/Media Foundation adapters, native texture compositing inside scrolling chat, HDR and hardware acceleration reporting are not delivered by this candidate. System-player fallback uses registered OS app, not a claim of native embedded parity.
- 64 MiB attachment bound and 180s conversion limit retained. No real server or user's exact MOV file supplied. Verify H.264 and HEVC/HDR MOV, portrait/landscape, playback/seek/audio, Windows 10/11 and macOS ARM64 real devices. Missing HEVC decoder requires optional conversion or an installed system player capable of decoding it. No live-call functionality changes.
- Next: validate candidate CI; prototype direct native API rendering on both platforms before replacing the WebView adapter. Do not claim parity or publish a final native-media release until these tests are completed.
