param(
    [Parameter(Mandatory)][IntPtr]$WindowHandle,
    [Parameter(Mandatory)][string]$ReferenceIcon,
    [Parameter(Mandatory)][string]$InstalledExe
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class TalkWindowIcon {
    [DllImport("user32.dll", SetLastError=true)]
    public static extern IntPtr SendMessageTimeout(
        IntPtr hwnd, uint msg, UIntPtr wParam, IntPtr lParam,
        uint flags, uint timeout, out IntPtr result);
}
'@
# Check the actual HWND icon, not an ICO merely present in the source tree.
# WM_GETICON returns a borrowed HICON; never destroy it.
function Get-LiveIcon([uint32]$Kind) {
    $handle = [IntPtr]::Zero
    $result = [TalkWindowIcon]::SendMessageTimeout($WindowHandle, 0x007F, [UIntPtr]::new($Kind), [IntPtr]::Zero, 2, 3000, [ref]$handle)
    if ($result -eq [IntPtr]::Zero -or $handle -eq [IntPtr]::Zero) { return $null }
    return [System.Drawing.Icon]::FromHandle($handle)
}
function Normalize-Icon([System.Drawing.Icon]$Icon) {
    $bitmap = New-Object System.Drawing.Bitmap 32,32
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $source = $Icon.ToBitmap()
    try {
        # Composite both on the same neutral background; account for DPI resizing.
        $graphics.Clear([System.Drawing.Color]::FromArgb(127,127,127))
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.DrawImage($source, 0, 0, 32, 32)
        return $bitmap
    } finally {
        $graphics.Dispose()
        $source.Dispose()
    }
}
function Assert-Icon([System.Drawing.Icon]$Actual,[string]$Label) {
    $expected = [System.Drawing.Icon]::new($ReferenceIcon, [System.Drawing.Size]::new($Actual.Width,$Actual.Height))
    $a = Normalize-Icon $Actual
    $b = Normalize-Icon $expected
    try {
        $sum = 0.0
        for ($y=0;$y -lt 32;$y++) {
            for ($x=0;$x -lt 32;$x++) {
                $p=$a.GetPixel($x,$y); $q=$b.GetPixel($x,$y)
                $sum += [Math]::Abs([int]$p.R-[int]$q.R) + [Math]::Abs([int]$p.G-[int]$q.G) + [Math]::Abs([int]$p.B-[int]$q.B)
            }
        }
        $mae = $sum / (32*32*3*255)
        Write-Host ("{0}: normalized RGB mean absolute error {1:F4}" -f $Label,$mae)
        # Tolerate platform resize differences but reject an unrelated icon.
        if ($mae -gt 0.12) { throw "$Label differs from canonical application icon" }
    } finally { $a.Dispose(); $b.Dispose(); $expected.Dispose() }
}
$large = Get-LiveIcon 1
if ($null -eq $large) { throw 'Active main window has no explicit large WM_GETICON icon' }
Assert-Icon $large 'Live window large icon'
$small = Get-LiveIcon 0
if ($null -ne $small) { Assert-Icon $small 'Live window small icon' }
$embedded = [System.Drawing.Icon]::ExtractAssociatedIcon($InstalledExe)
if ($null -eq $embedded) { throw 'Installed executable has no associated icon' }
try { Assert-Icon $embedded 'Installed executable icon' } finally { $embedded.Dispose() }
Write-Host 'Canonical embedded and runtime HWND icon verified; shell taskbar visual acceptance remains separate'
