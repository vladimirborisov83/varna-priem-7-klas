<#
.SYNOPSIS
    Prepares the school photos for the site: two widths (600 and 1200 px), JPEG quality 80,
    lowercase file names, rotated according to the EXIF tag.

.EXAMPLE
    pwsh site/tools/optimize-images.ps1 -Source . -Destination site/images
#>
param(
    [Parameter(Mandatory)] [string] $Source,
    [Parameter(Mandatory)] [string] $Destination,
    [int[]] $Widths = @(600, 1200),
    [int] $Quality = 80
)

Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force -Path $Destination | Out-Null

$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
$params = New-Object System.Drawing.Imaging.EncoderParameters 1
$params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality, [long]$Quality)

# EXIF Orientation (0x0112) -> rotation required for correct display.
$rotations = @{
    2 = 'RotateNoneFlipX'; 3 = 'Rotate180FlipNone'; 4 = 'Rotate180FlipX'; 5 = 'Rotate90FlipX'
    6 = 'Rotate90FlipNone'; 7 = 'Rotate270FlipX'; 8 = 'Rotate270FlipNone'
}

Get-ChildItem -Path $Source -File | Where-Object { $_.Extension -match '^\.(jpe?g)$' } | ForEach-Object {
    $name = $_.BaseName.ToLowerInvariant()
    $img = [System.Drawing.Image]::FromFile($_.FullName)
    try {
        if ($img.PropertyIdList -contains 0x0112) {
            $orientation = [BitConverter]::ToUInt16($img.GetPropertyItem(0x0112).Value, 0)
            if ($rotations.ContainsKey([int]$orientation)) {
                $img.RotateFlip([System.Drawing.RotateFlipType]::($rotations[[int]$orientation]))
            }
        }
        foreach ($w in $Widths) {
            $targetW = [Math]::Min($w, $img.Width)
            $targetH = [int][Math]::Round($img.Height * $targetW / $img.Width)
            $bmp = New-Object System.Drawing.Bitmap $targetW, $targetH
            $g = [System.Drawing.Graphics]::FromImage($bmp)
            try {
                $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
                $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
                $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
                $g.DrawImage($img, 0, 0, $targetW, $targetH)
                $out = Join-Path $Destination "$name-$w.jpg"
                $bmp.Save($out, $codec, $params)
                "{0,-34} {1,5}x{2,-5} {3,7:N0} KB" -f (Split-Path $out -Leaf), $targetW, $targetH, ((Get-Item $out).Length / 1KB)
            } finally {
                $g.Dispose(); $bmp.Dispose()
            }
        }
    } finally {
        $img.Dispose()
    }
}
