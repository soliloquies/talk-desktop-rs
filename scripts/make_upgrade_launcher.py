"""Generate a Windows launcher for the release's exact NSIS update installer."""
import hashlib
from pathlib import Path
import re
import sys

root = Path(sys.argv[1])
installers = list(root.glob("*-setup.exe"))
if len(installers) != 1:
    raise SystemExit("Expected exactly one NSIS setup executable")
installer = installers[0]
if not re.fullmatch(r"[A-Za-z0-9_.-]+-setup\.exe", installer.name):
    raise SystemExit("Unexpected installer filename")
digest = hashlib.sha256(installer.read_bytes()).hexdigest().upper()
# The checksum matches the installer in this release, not an Authenticode signature.
# Both files must come from the trusted release.
lines = [
    "@echo off",
    "setlocal",
    f'set "TALK_UPDATE_EXE=%~dp0{installer.name}"',
    'if not exist "%TALK_UPDATE_EXE%" (',
    '  echo Matching setup EXE not found. Download both files to the same folder.',
    '  pause',
    '  exit /b 1',
    ')',
    f'powershell.exe -NoProfile -Command "if ((Get-FileHash -LiteralPath $env:TALK_UPDATE_EXE -Algorithm SHA256).Hash -ne \'{digest}\') {{ exit 1 }}"',
    'if errorlevel 1 (',
    '  echo Installer verification failed. Download the original release again.',
    '  pause',
    '  exit /b 1',
    ')',
    'echo Quit Talk completely, including the tray icon, before starting an update.',
    'pause',
    'start "" /wait "%TALK_UPDATE_EXE%" /P /UPDATE /R',
    'if errorlevel 1 (',
    '  echo Upgrade failed. Existing account data should not be removed.',
    '  pause',
    '  exit /b 1',
    ')',
    'exit /b 0',
]
(root / "Update-TalkDesktopRS.cmd").write_bytes(("\r\n".join(lines) + "\r\n").encode("ascii"))
