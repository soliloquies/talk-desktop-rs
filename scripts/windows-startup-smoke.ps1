$ErrorActionPreference = 'Stop'
$bundle = 'src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis'
$installer = @(Get-ChildItem $bundle -Filter '*-setup.exe' -File)
if ($installer.Count -ne 1) { throw "Expected exactly one NSIS installer" }
$install = Join-Path $env:RUNNER_TEMP 'TalkRS-startup-test'
# NSIS requires /D= as the final argument, without enclosing quotes.
$setup = Start-Process -FilePath $installer[0].FullName -ArgumentList @('/S', "/D=$install") -PassThru
if (-not $setup.WaitForExit(180000)) { Stop-Process -Id $setup.Id -Force; throw 'NSIS install timed out' }
if ($setup.ExitCode -ne 0) { throw "NSIS exit code $($setup.ExitCode)" }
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
            (Select-String -LiteralPath $log -Pattern '^\d+\.\d+\.\d+ ui-ready$' -Quiet) -and
            $app.MainWindowHandle -ne [IntPtr]::Zero -and
            $app.MainWindowTitle -eq 'Talk Desktop RS') {
            $ready = $true
            break
        }
        Start-Sleep -Seconds 1
    }
    if (-not $ready) { throw 'Installed main window / native frontend readiness not observed' }
    Write-Host 'Installed NSIS application startup passed'
}
finally {
    if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log }
    $app.Refresh()
    if (-not $app.HasExited) { Stop-Process -Id $app.Id -Force }
}
