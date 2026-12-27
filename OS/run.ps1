# Starts the system in a virtual machine, full screen in its own window.
# Nothing on this PC is touched: it only sees its own disk file.
# Ctrl+Alt+F switches between full screen and a small window. Shut down with the power icon in the dock.
# -Browser shows it in a web page instead (slow). -Throwaway saves nothing.
# -Test opens a door for automatic tests. Never use it with a real login inside.
param([switch]$OldPc, [switch]$Browser, [switch]$NoBrowser, [switch]$Test, [switch]$Throwaway)
$ErrorActionPreference = 'Continue'
wsl -d docker-desktop -e /sbin/modprobe kvm_amd 2>$null; wsl -d docker-desktop -e /sbin/modprobe kvm_intel 2>$null
docker build -q -f "$PSScriptRoot\Dockerfile" --target vm -t usbkit-vm (Split-Path $PSScriptRoot)
docker exec usbkit-vm python3 /qmp.py off 2>$null | Out-Null; docker wait usbkit-vm 2>$null | Out-Null
docker rm -f usbkit-vm 2>$null | Out-Null
$opt = @('-e', "BIOS=$([int][bool]$OldPc)", '-e', "SNAP=$([int][bool]$Throwaway)",
  '-e', "RTC=$(Get-Date -Format s)")   # like a real Windows PC, whose clock holds the local time
if ($Test) { $opt += '-e', 'TEST=1', '-p', '127.0.0.1:9223:9223' }
# The window needs WSLg, the part of Windows that shows Linux windows.
if (-not $Browser -and -not $NoBrowser) {
  wsl -d docker-desktop -e test -S /mnt/host/wslg/runtime-dir/wayland-0
  if ($LASTEXITCODE) { Write-Host 'No window possible on this PC, using the browser page.'; $Browser = $true }
}
if ($Browser -or $NoBrowser) {
  # A new password for the screen each time, so other programs and web pages cannot look in.
  $b = New-Object byte[] 8; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  $pw = -join ($b | ForEach-Object { 'abcdefghjkmnpqrstuvwxyz23456789'[$_ % 31] })
  $env:SCREENPW = $pw
  $opt += '-e', 'SCREENPW', '-p', '127.0.0.1:6080:6080'
} else {
  $opt += '-e', 'WINDOW=1', '-e', 'WAYLAND_DISPLAY=wayland-0', '-e', 'XDG_RUNTIME_DIR=/mnt/wslg/runtime-dir', '-v', '/mnt/host/wslg:/mnt/wslg'
  # Draw with the graphics card when Docker can reach it. Without it the processor does all the work.
  wsl -d docker-desktop -e test -e /dev/dxg
  if (-not $LASTEXITCODE) { $opt += '--device', '/dev/dxg', '-v', '/usr/lib/wsl:/usr/lib/wsl:ro', '-e', 'LD_LIBRARY_PATH=/usr/lib/wsl/lib', '-e', 'GALLIUM_DRIVER=d3d12' }
}
docker run -d --name usbkit-vm --device /dev/kvm @opt -v "${PSScriptRoot}\out:/disk" usbkit-vm
Start-Sleep 3
if (-not (docker ps -q -f name=usbkit-vm)) { Write-Host 'It did not start:'; docker logs usbkit-vm; exit 1 }
# Tells the desktop how full this PC's battery is. It ends by itself when the virtual machine does.
Start-Process powershell -WindowStyle Hidden -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSScriptRoot\vm\battery.ps1`""
if ($Browser -and -not $NoBrowser) { Start-Process "http://127.0.0.1:6080/vnc.html#autoconnect=true&resize=scale&password=$pw" }
