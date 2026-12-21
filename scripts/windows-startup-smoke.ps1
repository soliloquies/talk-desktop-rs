$ErrorActionPreference = 'Stop'
$bundle = 'src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis'
$installer = @(Get-ChildItem $bundle -Filter '*-setup.exe' -File)
if ($installer.Count -ne 1) { throw "Expected exactly one NSIS installer" }
$install = Join-Path $env:RUNNER_TEMP 'TalkRS-startup-test'
$baseline = Join-Path $env:RUNNER_TEMP 'TalkRS-baseline'
New-Item -ItemType Directory -Path $baseline -Force | Out-Null
# Use a known published NSIS package rather than rebuilding old code with new dependencies.
$oldExe = 'Talk.Desktop.RS_1.4.0_x64-setup.exe'
# GitHub normalizes spaces in the public asset name. Pin the published asset digest
# independently of the legacy manifest's filename normalization.
$oldSha256 = '6998b423eb7ee1e5f369263c4908698f95fd78ee4fa3fbf2e72754397f8b3fb4'
gh release download v1.4.0 --repo soliloquies/talk-desktop-rs --dir $baseline --pattern $oldExe
if ($LASTEXITCODE -ne 0) { throw 'Could not download baseline release' }
if ((Get-FileHash (Join-Path $baseline $oldExe) -Algorithm SHA256).Hash -ne $oldSha256) { throw 'Baseline installer checksum mismatch' }
function Invoke-Setup([string]$Path, [switch]$Upgrade) {
    # NSIS requires /D= as the final argument, without enclosing quotes.
    $flags = @('/S')
    if ($Upgrade) { $flags += '/UPDATE' }
    $flags += "/D=$install"
    $setup = Start-Process -FilePath $Path -ArgumentList $flags -PassThru
    if (-not $setup.WaitForExit(180000)) { Stop-Process -Id $setup.Id -Force; throw 'NSIS install timed out' }
    if ($setup.ExitCode -ne 0) { throw "NSIS exit code $($setup.ExitCode)" }
}
Invoke-Setup (Join-Path $baseline $oldExe)
$profileDir = Join-Path $env:APPDATA 'io.github.soliloquies.talkdesktoprs'
New-Item -ItemType Directory -Path $profileDir -Force | Out-Null
# Only synthetic, non-secret metadata in the disposable runner profile.
$accounts = Join-Path $profileDir 'accounts.json'
$desktop = Join-Path $profileDir 'desktop.json'
[IO.File]::WriteAllText($accounts, "[`n]`n")
[IO.File]::WriteAllText($desktop, '{"callsEnabled":false,"trayEnabled":false}')
$accountsHash = (Get-FileHash $accounts).Hash
$desktopHash = (Get-FileHash $desktop).Hash
Invoke-Setup $installer[0].FullName -Upgrade
if ((Get-FileHash $accounts).Hash -ne $accountsHash -or (Get-FileHash $desktop).Hash -ne $desktopHash) { throw 'Upgrade changed local account or desktop metadata' }
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$readyPattern = '^' + [regex]::Escape($version) + ' ui-ready$'
Write-Host "Baseline upgraded in place; account and desktop metadata unchanged"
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
    Write-Host 'Upgraded NSIS application startup passed'
}
finally {
    if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log }
    $app.Refresh()
    if (-not $app.HasExited) { Stop-Process -Id $app.Id -Force }
}
