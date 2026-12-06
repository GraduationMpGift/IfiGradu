# Fills each folder of public\memories\ with stand-in pictures 1.jpg, 2.jpg, 3.jpg so the memories can
# be tried before the real photos and videos are in. It never touches a slot that already has a file
# (1.jpg, 1.mp4, 1.png, ...), so it is safe to run again after adding your own.
# Usage (from the city folder):  powershell -ExecutionPolicy Bypass -File tools\memory-placeholders.ps1
param([int]$Count = 3, [string]$Folder = "")   # -Folder 03 -Count 6: only that folder
Add-Type -AssemblyName System.Drawing
$root = Join-Path (Split-Path -Parent $PSScriptRoot) 'public\memories'
$colours = '#f4a6b8', '#f7c873', '#a8d8b9', '#9cc4e8', '#c9b3e6', '#f2b48c'
$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
$q = New-Object System.Drawing.Imaging.EncoderParameters 1
$q.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 80L
$big = New-Object System.Drawing.Font('Segoe Print', 120, [System.Drawing.FontStyle]::Bold)
$small = New-Object System.Drawing.Font('Segoe UI', 26)
$fmt = New-Object System.Drawing.StringFormat
$fmt.Alignment = 'Center'; $fmt.LineAlignment = 'Center'

$k = 0
foreach ($dir in Get-ChildItem $root -Directory | Where-Object { -not $Folder -or $_.Name -eq $Folder } | Sort-Object Name) {
  for ($i = 1; $i -le $Count; $i++) {
    if (Get-ChildItem $dir.FullName -File | Where-Object { $_.BaseName -eq "$i" }) { continue }
    $bmp = New-Object System.Drawing.Bitmap 800, 800
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = 'AntiAlias'; $g.TextRenderingHint = 'AntiAlias'
    $base = [System.Drawing.ColorTranslator]::FromHtml($colours[($k + $i) % $colours.Count])
    $light = [System.Drawing.Color]::FromArgb(255, [Math]::Min(255, $base.R + 45), [Math]::Min(255, $base.G + 45), [Math]::Min(255, $base.B + 45))
    $rect = New-Object System.Drawing.Rectangle 0, 0, 800, 800
    $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, $light, $base, (30 + $i * 25)
    $g.FillRectangle($brush, $rect)
    $soft = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(70, 255, 255, 255))
    foreach ($c in 0..5) { $r = 60 + (($k * 37 + $i * 53 + $c * 71) % 140); $g.FillEllipse($soft, (($c * 151 + $k * 29) % 760) - $r / 2, (($c * 97 + $i * 61) % 760) - $r / 2, $r, $r) }
    $white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(240, 255, 255, 255))
    $g.DrawString("$i", $big, $white, (New-Object System.Drawing.RectangleF 0, 200, 800, 320), $fmt)
    $g.DrawString("memories/$($dir.Name)/$i.jpg", $small, $white, (New-Object System.Drawing.RectangleF 0, 560, 800, 60), $fmt)
    $g.DrawString("replace me with a photo or a video", $small, $white, (New-Object System.Drawing.RectangleF 0, 610, 800, 60), $fmt)
    $bmp.Save((Join-Path $dir.FullName "$i.jpg"), $enc, $q)
    $g.Dispose(); $bmp.Dispose()
  }
  $k++
  "$($dir.Name) ready"
}
