$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]

function Wait-WinRT($op, $typeName) {
  $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq "AsTask" -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq "IAsyncOperation``1"
  })[0]
  $task = $asTask.MakeGenericMethod(([type]$typeName)).Invoke($null, @($op))
  $task.Wait(-1) | Out-Null
  return $task.Result
}

$path = $args[0]
$file = Wait-WinRT ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) "Windows.Storage.StorageFile"
$stream = Wait-WinRT ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) "Windows.Storage.Streams.IRandomAccessStream"
$decoder = Wait-WinRT ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) "Windows.Graphics.Imaging.BitmapDecoder"
$bitmap = Wait-WinRT ($decoder.GetSoftwareBitmapAsync()) "Windows.Graphics.Imaging.SoftwareBitmap"
$lang = New-Object Windows.Globalization.Language "zh-Hans"
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
if (-not $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
if (-not $engine) { Write-Output "NO-ENGINE"; exit 0 }
$result = Wait-WinRT ($engine.RecognizeAsync($bitmap)) "Windows.Media.Ocr.OcrResult"
foreach ($line in $result.Lines) {
  foreach ($word in $line.Words) {
    $box = $word.BoundingRect
    Write-Output ("WORD|" + $word.Text + "|" + $box.X + "|" + $box.Y + "|" + $box.Width + "|" + $box.Height)
  }
}
