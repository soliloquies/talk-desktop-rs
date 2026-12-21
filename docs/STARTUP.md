# Startup troubleshooting (Windows)
The v1.1.0 release built successfully, but the workflow did not execute the installed
application. A missing tray, invalid account metadata or a native/WebView startup
failure may prevent launch. The exact cause on a particular machine requires diagnostics.

v1.1.1 writes a short per-process log to the temporary directory, available even
before the webview exists. No password, URL, account metadata, remote errors or
panic payloads are logged. Only version and fixed stage names are written.
Run PowerShell:
```powershell
Get-ChildItem "$env:TEMP\TalkDesktopRS-startup-*.log" |
 Sort-Object LastWriteTime -Descending | Select-Object -First 1 |
 Get-Content
```
`ui-ready` means the packaged UI loaded its local account list and rendered its initial view and called native IPC.
`tray-unavailable` is nonfatal. `account-load` followed by `startup-failed` may
indicate unreadable/invalid metadata. Do not delete accounts.json or reset the vault;
back up the file before considering repairs. If there is no startup log, inspect
Windows Event Viewer (Application) for the app executable and confirm WebView2 Runtime
is installed. A log cannot capture failures occurring before main() or process termination
by the OS. A fatal returned startup error displays a native Windows dialog.
The signed updater is used only when the build has both a configured base URL and public key.

CI runs the actual NSIS-installed executable with a clean runner profile and requires
a visible main window and the UI readiness marker. This checks launch, not real server
authentication, HPB compatibility, or upgrading an existing user profile.
