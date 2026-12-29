# v2.0.1 — Icon maintenance

Baseline: main 63cf0a147a58d42f41ffae936e7fc96f54f04eb3 (v2.0.0 release used internally alpha.7 installers).

- Preserve original Slate Breeze SVG and macOS ICNS generation. Generate Windows ICO from the shared 256px PNG, with 16/24/32/48/64/128px 32-bit DIB frames (alpha plus AND masks), and lossless 256px PNG frame. Configure the NSIS installer and uninstaller to use it. Keep existing tray/badge behavior.
- Align package, Cargo, Tauri, changelog and README versions. Do not change bundle identity, install scope, credential service, or account storage.
- Release policy: stable 2.0.1 only after UI, Windows x64 NSIS and macOS ARM64 DMG build and smoke gates pass; retain checksums. Upgrade smoke tests the previous stable v2.0.0 installer and fixture preservation. Unit regression checks ICO frame offsets, pixel format, alpha and canonical PNG preservation.
- CI/native results pending at implementation. On actual Windows, inspect Explorer, Start, taskbar, installer and uninstaller at 100/150/200% scaling (old shell icon cache may persist); confirm macOS Dock appearance. Real device/server acceptance remains pending; installers retain previous signing policy.
