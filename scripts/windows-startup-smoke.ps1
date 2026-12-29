$ErrorActionPreference = 'Stop'
$bundle = 'src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis'
$installer = @(Get-ChildItem $bundle -Filter '*-setup.exe' -File)
if ($installer.Count -ne 1) { throw "Expected exactly one NSIS installer" }
$install = Join-Path $env:RUNNER_TEMP 'TalkRS-startup-test'
$baseline = Join-Path $env:RUNNER_TEMP 'TalkRS-baseline'
New-Item -ItemType Directory -Path $baseline -Force | Out-Null
# Use a known published NSIS package rather than rebuilding old code with new dependencies.
$oldExe = 'Talk.Desktop.RS_2.0.1_x64-setup.exe'
# GitHub normalizes spaces in the public asset name. Pin the published asset digest
# from the published GitHub asset digest.
$oldSha256 = 'c478c9766699b37297b409769d46b45bf8b631c08818f588373cdb86cfb2f7b9'
gh release download v2.0.1 --repo soliloquies/talk-desktop-rs --dir $baseline --pattern $oldExe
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
# First exercise a clean current-version setup in the disposable runner profile.
Invoke-Setup $installer[0].FullName -Fresh
$cleanExe = Join-Path $install 'talk-desktop-rs.exe'
if (-not (Test-Path -LiteralPath $cleanExe)) { throw 'Fresh install missing executable' }
$uninstall = Join-Path $install 'uninstall.exe'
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
Invoke-Setup $installer[0].FullName
foreach ($f in $files) { if ((Get-FileHash $f).Hash -ne $hashes[$f]) { throw "Upgrade changed fixture: $f" } }
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$readyPattern = '^' + [regex]::Escape($version) + ' ui-ready$'
Write-Host "Baseline upgraded without /UPDATE or /D; account, settings, and offline fixture unchanged"
$exe = Join-Path $install 'talk-desktop-rs.exe'
if (-not (Test-Path -LiteralPath $exe)) { throw 'Installed executable is missing' }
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
    & "$PSScriptRoot/windows-window-icon-smoke.ps1" -WindowHandle $app.MainWindowHandle -ReferenceIcon (Join-Path (Get-Location) 'src-tauri/icons/icon.ico') -InstalledExe $exe
    Write-Host 'Upgraded NSIS application startup and window icon check passed'
}
finally {
    if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log }
    $app.Refresh()
    if (-not $app.HasExited) { Stop-Process -Id $app.Id -Force }
}
