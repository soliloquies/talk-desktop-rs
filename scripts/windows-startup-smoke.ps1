$ErrorActionPreference = 'Stop'
$bundle = 'src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis'
$installer = @(Get-ChildItem $bundle -Filter '*-setup.exe' -File)
if ($installer.Count -ne 1) { throw "Expected exactly one NSIS installer" }
if ($installer[0].Length -gt 8MB) { throw "Core installer exceeds 8 MiB budget" }
$install = Join-Path $env:RUNNER_TEMP 'TalkRS-startup-test'
$baseline = Join-Path $env:RUNNER_TEMP 'TalkRS-baseline'
New-Item -ItemType Directory -Path $baseline -Force | Out-Null
# Use a known published NSIS package rather than rebuilding old code with new dependencies.
$oldExe = 'Talk.Desktop.RS_2.0.3_x64-setup.exe'
# GitHub normalizes spaces in the public asset name. Pin the published asset digest
# from the published GitHub asset digest.
$oldSha256 = '8ac1947903d31995859a85fb717d0ffb82fb24c448710bb971b0d4b18f479adb'
gh release download v2.0.3 --repo soliloquies/talk-desktop-rs --dir $baseline --pattern $oldExe
if ($LASTEXITCODE -ne 0) { throw 'Could not download baseline release' }
if ((Get-FileHash (Join-Path $baseline $oldExe) -Algorithm SHA256).Hash -ne $oldSha256) { throw 'Baseline installer checksum mismatch' }
function Invoke-Setup([string]$Path, [switch]$Fresh, [switch]$ExpectFailure) {
    $flags = @('/S')
    if ($Fresh) { $flags += "/D=$install" }
    # The upgrade deliberately has no /UPDATE and no /D argument.
    $setup = Start-Process -FilePath $Path -ArgumentList $flags -PassThru
    if (-not $setup.WaitForExit(180000)) { Stop-Process -Id $setup.Id -Force; throw 'NSIS install timed out' }
    if ($ExpectFailure) {
        if ($setup.ExitCode -eq 0) { throw 'Running-app upgrade should refuse to overwrite' }
    } elseif ($setup.ExitCode -ne 0) { throw "NSIS exit code $($setup.ExitCode)" }
}
# Verify exact decoded primary PE icon pixels, then exercise Windows Shell extraction.
# Compare the same extraction API on the original ICO rather than scaling a PNG
# with an unrelated resampler (especially inaccurate at 16px).
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class TalkShellIcon {
    [DllImport("shell32.dll", CharSet=CharSet.Unicode)]
    public static extern uint ExtractIconEx(string path, int index, out IntPtr large, out IntPtr small, uint count);
    [DllImport("user32.dll")] public static extern bool DestroyIcon(IntPtr icon);
}
"@
function Assert-EmbeddedIcon([string]$Path) {
    $canonical = (Resolve-Path 'src-tauri/icons/icon.ico').Path
    node scripts/verify-windows-icon.cjs "$Path" "$canonical"
    if ($LASTEXITCODE -ne 0) { throw "Embedded primary PE icon verification failed: $Path" }
    $large = [IntPtr]::Zero; $small = [IntPtr]::Zero
    $refLarge = [IntPtr]::Zero; $refSmall = [IntPtr]::Zero
    try {
        if ([TalkShellIcon]::ExtractIconEx($Path, 0, [ref]$large, [ref]$small, 1) -lt 1) { throw "No embedded icon: $Path" }
        if ([TalkShellIcon]::ExtractIconEx($canonical, 0, [ref]$refLarge, [ref]$refSmall, 1) -lt 1) { throw "Cannot extract canonical ICO" }
        $actualHandles = @($large, $small)
        $referenceHandles = @($refLarge, $refSmall)
        for ($i=0; $i -lt 2; $i++) {
            $handle = $actualHandles[$i]
            $refHandle = $referenceHandles[$i]
            if ($refHandle -eq [IntPtr]::Zero) { throw "Missing canonical shell icon" }
            if ($handle -eq [IntPtr]::Zero) { throw "Missing large/small icon: $Path" }
            $icon = [System.Drawing.Icon]::FromHandle($handle)
            $actual = $icon.ToBitmap()
            $expected = [System.Drawing.Icon]::FromHandle($refHandle).ToBitmap()
            try {
                if ($actual.Width -ne $expected.Width -or $actual.Height -ne $expected.Height) { throw "Shell icon dimensions differ: $Path" }
                $errorSum = 0.0
                for ($y=0; $y -lt $actual.Height; $y++) {
                    for ($x=0; $x -lt $actual.Width; $x++) {
                        $a=$actual.GetPixel($x,$y); $b=$expected.GetPixel($x,$y)
                        # Compare premultiplied RGBA so hidden transparent RGB is irrelevant.
                        $errorSum += [Math]::Abs($a.A-$b.A)
                        foreach ($channel in @('R','G','B')) {
                            $errorSum += [Math]::Abs(($a.$channel*$a.A-$b.$channel*$b.A)/255.0)
                        }
                    }
                }
                $mean=$errorSum/($actual.Width*$actual.Height*4)
                if ($mean -gt 8) { throw "Embedded icon differs from canonical artwork: $Path ($mean)" }
                Write-Host "Embedded icon verified: $Path ($($actual.Width)x$($actual.Height), mean error $mean)"
            } finally { $expected.Dispose(); $actual.Dispose(); $icon.Dispose() }
        }
    } finally {
        if ($large -ne [IntPtr]::Zero) { [void][TalkShellIcon]::DestroyIcon($large) }
        if ($small -ne [IntPtr]::Zero) { [void][TalkShellIcon]::DestroyIcon($small) }
        if ($refLarge -ne [IntPtr]::Zero) { [void][TalkShellIcon]::DestroyIcon($refLarge) }
        if ($refSmall -ne [IntPtr]::Zero) { [void][TalkShellIcon]::DestroyIcon($refSmall) }
    }
}
Assert-EmbeddedIcon $installer[0].FullName
# First exercise a clean current-version setup in the disposable runner profile.
Invoke-Setup $installer[0].FullName -Fresh
$cleanExe = Join-Path $install 'talk-desktop-rs.exe'
if (-not (Test-Path -LiteralPath $cleanExe)) { throw 'Fresh install missing executable' }
$uninstall = Join-Path $install 'uninstall.exe'
Assert-EmbeddedIcon $cleanExe
Assert-EmbeddedIcon $uninstall
if (Test-Path (Join-Path $install "talk-ffmpeg.exe")) { throw "Core installer unexpectedly contains codec" }
if (Test-Path (Join-Path $install "resources/codec")) { throw "Core installer unexpectedly contains codec sources" }
$un = Start-Process -FilePath $uninstall -ArgumentList @('/S', "_?=$install") -PassThru
if (-not $un.WaitForExit(180000) -or $un.ExitCode -ne 0) { throw 'Fresh install cleanup failed' }
if (Test-Path -LiteralPath $install) { Remove-Item -LiteralPath $install -Recurse -Force }
Invoke-Setup (Join-Path $baseline $oldExe) -Fresh
$profileDir = Join-Path $env:APPDATA 'io.github.soliloquies.talkdesktoprs'
New-Item -ItemType Directory -Path $profileDir -Force | Out-Null
# Only synthetic, non-secret metadata in the disposable runner profile.
$accounts = Join-Path $profileDir 'accounts.json'
$desktop = Join-Path $profileDir 'desktop.json'
[IO.File]::WriteAllText($accounts, "[`n]`n")
[IO.File]::WriteAllText($desktop, '{"callsEnabled":false,"trayEnabled":false}')
$offline = Join-Path $profileDir 'offline'
New-Item -ItemType Directory -Path $offline -Force | Out-Null
$cache = Join-Path $offline 'fixture.bin'
[IO.File]::WriteAllBytes($cache, [byte[]](1,2,3,4,5))
$files = @($accounts, $desktop, $cache)
$hashes = @{}; foreach ($f in $files) { $hashes[$f] = (Get-FileHash $f).Hash }
$exe = Join-Path $install 'talk-desktop-rs.exe'
$oldHash = (Get-FileHash $exe).Hash
$oldProcess = Start-Process -FilePath $exe -PassThru
try {
    Start-Sleep -Seconds 3
    $oldProcess.Refresh()
    if ($oldProcess.HasExited) { throw 'Baseline app exited before running-app test' }
    Invoke-Setup $installer[0].FullName -ExpectFailure
    $oldProcess.Refresh()
    if ($oldProcess.HasExited) { throw 'Installer terminated the running app' }
    if ((Get-FileHash $exe).Hash -ne $oldHash) { throw 'Running app executable was changed' }
} finally {
    $oldProcess.Refresh()
    if (-not $oldProcess.HasExited) { Stop-Process -Id $oldProcess.Id -Force; $oldProcess.WaitForExit() }
}
# Reproduce the unknown-version case using the pinned previous installer.
$uninstallKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Talk Desktop RS'
if (-not (Test-Path $uninstallKey)) { throw "Baseline registry key missing" }
Remove-ItemProperty -Path $uninstallKey -Name DisplayVersion
Invoke-Setup $installer[0].FullName
$installedVersion = (Get-ItemProperty -Path $uninstallKey -Name DisplayVersion).DisplayVersion
if ($installedVersion -ne (Get-Content package.json -Raw | ConvertFrom-Json).version) { throw "Upgrade did not repair DisplayVersion" }
$upgradedHash=(Get-FileHash $exe).Hash
Invoke-Setup (Join-Path $baseline $oldExe) -ExpectFailure
if ((Get-FileHash $exe).Hash -ne $upgradedHash) { throw "Downgrade changed executable" }
foreach ($f in $files) { if ((Get-FileHash $f).Hash -ne $hashes[$f]) { throw "Upgrade changed fixture: $f" } }
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$readyPattern = '^' + [regex]::Escape($version) + ' ui-ready$'
Write-Host "Baseline upgraded without /UPDATE or /D; account, settings, and offline fixture unchanged"
$exe = Join-Path $install 'talk-desktop-rs.exe'
if (-not (Test-Path -LiteralPath $exe)) { throw 'Installed executable is missing' }
Assert-EmbeddedIcon $exe
Assert-EmbeddedIcon (Join-Path $install 'uninstall.exe')
if (Test-Path (Join-Path $install "talk-ffmpeg.exe")) { throw "Core installer unexpectedly contains codec" }
if (Test-Path (Join-Path $install "resources/codec")) { throw "Core installer unexpectedly contains codec sources" }
$app = Start-Process -FilePath $exe -PassThru
$log = Join-Path ([System.IO.Path]::GetTempPath()) "TalkDesktopRS-startup-$($app.Id).log"
try {
    $deadline = (Get-Date).AddSeconds(90)
    $ready = $false
    while ((Get-Date) -lt $deadline) {
        $app.Refresh()
        if ($app.HasExited) { throw "App exited during startup: $($app.ExitCode)" }
        if ((Test-Path -LiteralPath $log) -and
            (Select-String -LiteralPath $log -Pattern $readyPattern -Quiet) -and
            $app.MainWindowHandle -ne [IntPtr]::Zero -and
            $app.MainWindowTitle -eq 'Talk Desktop RS') {
            $ready = $true
            break
        }
        Start-Sleep -Seconds 1
    }
    if (-not $ready) { throw 'Installed main window / native frontend readiness not observed' }
    Write-Host 'Upgraded NSIS application startup passed'
}
finally {
    if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log }
    $app.Refresh()
    if (-not $app.HasExited) { Stop-Process -Id $app.Id -Force }
}
