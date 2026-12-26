<#
  Keeps the Android emulator's GPS at this laptop's real position, so the
  CivicWatch map shows where you actually are. The emulator has no GPS of its
  own and otherwise reports Mountain View, California.

  Start the emulator first, then run this and leave it running during the demo:
      powershell -ExecutionPolicy Bypass -File mobile\tool\use_laptop_location.ps1
  Stop it with Ctrl+C.

  The position never leaves this computer: it is read from Windows Location and
  sent only to the local emulator.
#>
param([int]$EverySeconds = 3)

$adb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
if (-not (Test-Path $adb)) { $adb = 'adb' }

Add-Type -AssemblyName System.Device
$watcher = New-Object System.Device.Location.GeoCoordinateWatcher([System.Device.Location.GeoPositionAccuracy]::High)
if (-not $watcher.TryStart($false, [TimeSpan]::FromSeconds(15)) -or $watcher.Permission -eq 'Denied') {
    Write-Host 'Windows Location is not available. Turn on Settings > Privacy & security > Location,' -ForegroundColor Red
    Write-Host 'including "Let desktop apps access your location", then run this again.' -ForegroundColor Red
    exit 1
}

Write-Host "Sending this laptop's location to the emulator every $EverySeconds seconds. Press Ctrl+C to stop."
$announced = $false
try {
    while ($true) {
        $loc = $watcher.Position.Location
        if ($loc.IsUnknown) {
            Write-Host 'Waiting for Windows to find the location...'
        } else {
            $lat = $loc.Latitude.ToString([Globalization.CultureInfo]::InvariantCulture)
            $lng = $loc.Longitude.ToString([Globalization.CultureInfo]::InvariantCulture)
            & $adb emu geo fix $lng $lat | Out-Null   # note: longitude first
            if (-not $announced) {
                Write-Host ("Location found (accurate to about {0} m). Keep this window open." -f [math]::Round($loc.HorizontalAccuracy)) -ForegroundColor Green
                $announced = $true
            }
        }
        Start-Sleep -Seconds $EverySeconds
    }
} finally {
    $watcher.Stop()
    $watcher.Dispose()
}
