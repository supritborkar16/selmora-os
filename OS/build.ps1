# Builds Selmora OS: OS\out\usbkit.qcow2. Needs Docker Desktop running.
# Your files and login inside it are kept. -Fresh starts empty instead.
# -Firmware adds the Wi-Fi and graphics files that real PCs need.
param([switch]$Firmware, [switch]$Fresh)
$ErrorActionPreference = 'Stop'
$top = Split-Path $PSScriptRoot
[void][Windows.Globalization.Calendar, Windows.Globalization, ContentType = WindowsRuntime]
$tz = ([Windows.Globalization.Calendar]::new()).GetTimeZone()
$base = 'https://raw.githubusercontent.com/google/fonts/main/ofl'
$fonts = 'barlow/Barlow-Regular','barlow/Barlow-Medium','barlow/Barlow-SemiBold','barlow/Barlow-Bold',
  'barlowcondensed/BarlowCondensed-Regular','barlowcondensed/BarlowCondensed-Medium','barlowcondensed/BarlowCondensed-SemiBold','barlowcondensed/BarlowCondensed-Bold',
  'gelasio/Gelasio[wght]','anton/Anton-Regular','patrickhand/PatrickHand-Regular','caveat/Caveat[wght]','cormorantupright/CormorantUpright-Medium','cormorantupright/CormorantUpright-Bold'
[void](New-Item -ItemType Directory -Force "$PSScriptRoot\fonts", "$PSScriptRoot\out")
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'
$web = New-Object Net.WebClient
foreach ($f in $fonts) {
  $to = "$PSScriptRoot\fonts\" + (($f -split '/')[1] -replace '[\[\]]', '_') + '.ttf'
  if (-not (Test-Path $to)) { $web.DownloadFile("$base/" + $f.Replace('[', '%5B').Replace(']', '%5D') + '.ttf', $to) }
}
$ErrorActionPreference = 'Continue'
docker build -f "$PSScriptRoot\Dockerfile" --target image --build-arg "TZ=$tz" --build-arg "FIRMWARE=$([int][bool]$Firmware)" --output "type=local,dest=$PSScriptRoot\out\new" --progress plain $top
if ($LASTEXITCODE) { throw 'The build stopped. The reason is above.' }
docker build -q -f "$PSScriptRoot\Dockerfile" --target vm -t usbkit-vm $top | Out-Null
# Shut the running one down properly before its disk is replaced.
docker exec usbkit-vm python3 /qmp.py off 2>$null | Out-Null; docker wait usbkit-vm 2>$null | Out-Null
docker run --rm --entrypoint bash -e "FRESH=$([int][bool]$Fresh)" -v "${PSScriptRoot}\out:/disk" usbkit-vm /keep.sh
if ($LASTEXITCODE) { throw 'The new system was built, but not put in place. The old one is unchanged.' }
Get-Content "$PSScriptRoot\out\sizes.txt"
