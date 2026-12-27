# Manual installation and upgrade (v1.9.1+)

Automatic updates are intentionally removed. GitHub Releases is the only release channel; no updater mirror, signing key, PAT, in-app downloader or scheduled update check is required.

## Windows (10/11 x64)

1. Download the new `Talk.Desktop.RS_VERSION_x64-setup.exe` and `SHA256SUMS.txt` from the same trusted private Release.
2. Verify the SHA-256 (PowerShell: `Get-FileHash .\Talk.Desktop.RS_VERSION_x64-setup.exe -Algorithm SHA256`). The digest must match the manifest.
3. Double-click the EXE. For a fresh installation, follow the normal wizard. For an existing per-user NSIS installation, setup detects the registered location, uses that location and skips the uninstall/installation-directory choices. No separate uninstall, command file or /UPDATE flag.
4. If Talk is running, save work, select Quit Talk in Settings or the tray menu, then choose Retry. Setup does not force-kill a running client on the same-scope upgrade path. Silent installation fails if the process still holds the executable. If the process cannot be verified as closed, setup refuses to replace it.
5. Finish setup and launch the new version. Verify accounts, existing session, cache, theme and notification settings.

The installer does not delete AppData, credentials, or WebView user data on the in-place path. Bundle identifier, credential service, account IDs and cache format are unchanged. Process-only caches and unsaved work are not durable across restart; save work before upgrading. Keep the same Windows user and install type. Downgrades, incomplete previous NSIS installs, a conflicting path, or a detected matching MSI are rejected. From v2.0.0-alpha.1 onward releases contain only the NSIS setup EXE and macOS DMG. Existing MSI installations are not eligible for automatic EXE in-place upgrade. Back up account/settings data and plan a separate migration before using NSIS; do not assume credential preservation across uninstall/reinstall. Historical MSI releases remain available. Windows may still show SmartScreen because Authenticode signing and reputation are separate from SHA-256 verification. Do not disable Windows security protections.

For older releases, their historical CMD launcher and /UPDATE behavior remain unchanged. They are not required for v1.9.1 and later. Existing release files are immutable.

## macOS (14+ Apple Silicon)

Quit Talk, validate the DMG SHA-256, drag the new app to Applications and choose Replace. Do not remove the application support directory or Keychain entries. The package uses ad-hoc signing; Developer ID signing/notarization is not configured.

## Acceptance

CI uses a disposable Windows runner, fresh package, pinned published v1.9.2 EXE, refusal while running, then new EXE /S with no /UPDATE or /D. It checks synthetic account/settings/offline cache hashes and the exact new UI-ready marker. This does not prove real credential-vault persistence or validate interactive install screens on physical Windows 10 and 11. Follow the versioned handoff for those tests.
