# v2.0.2 — Windows runtime icon correction (candidate)

Baseline: main 703dd5759158ed1b9bbb91dd4e6bf5e8fc5ef4e5 (v2.0.1, Actions #59). User screenshots showed the old blue taskbar tile beside a correct white/light-blue double-bubble jump-list icon. The actual v2.0.1 NSIS installer icon resource was extracted and verified visually as the double-bubble artwork. This distinguishes package artwork from the live window/shell icon; it does not establish whether Explorer caching also contributes.

## Scope
- Preserve the common SVG and macOS ICNS, Windows ICO, installer and uninstaller icon. Explicitly assign the canonical 256px PNG to the running main Windows window and auxiliary image/workspace windows. Preserve main window geometry, installation identity, old shortcuts, and app IDs.
- Windows tray uses the canonical 32px raster; unread version composites the red dot, and taskbar overlay remains separate. macOS Dock and menu-bar template unchanged.
- Advance candidate metadata to 2.0.2; Windows baseline is the released v2.0.1 installer with pinned digest. Add native tray tests and an installed-window WM_GETICON/associated EXE icon comparison. No new runner or release has been authorized for this candidate until the user elects to build.

## Validation / next steps
- Pending Windows and macOS native builds and smoke checks. Windows test compares live HWND icons and executable icon against generated ICO with a normalized pixel difference tolerance; it cannot measure the actual Explorer taskbar cache.
- Before stable release, verify on a real Windows 10/11 device: quit Talk completely, upgrade from 2.0.1, relaunch from Start, verify executable, desktop/Start shortcut, taskbar icon and right-click menu, image viewer, tray idle/unread, existing pinned taskbar icon after unpin/repin if necessary. If live window icon matches but Explorer does not, investigate app-specific shell cache rather than changing AppUserModelID or deleting global cache.
- Preserve account configuration, credential service, user data, separate unread badge, and signing policy. Native and real-server checks remain pending. Do not publish before the requested acceptance.

