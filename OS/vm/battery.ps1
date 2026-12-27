# Sends this PC's battery to the virtual machine: "87 1" is 87 percent and plugged in.
# Started by run.ps1. Ends when the virtual machine does.
param([string]$Name = 'usbkit-vm')
Add-Type -AssemblyName System.Windows.Forms
$i = New-Object Diagnostics.ProcessStartInfo 'docker', "exec -i $Name sh -c `"cat > /tmp/battery.in`""
$i.UseShellExecute = $false; $i.RedirectStandardInput = $true; $i.CreateNoWindow = $true
$p = [Diagnostics.Process]::Start($i)
$last = ''; $n = 0
while (-not $p.HasExited) {
  $s = [Windows.Forms.SystemInformation]::PowerStatus
  # A PC without a battery sends nothing, and the desktop then shows no battery.
  if (-not ($s.BatteryChargeStatus -band 128) -and $s.BatteryLifePercent -le 1) {
    $now = '{0} {1}' -f [int]($s.BatteryLifePercent * 100), [int]($s.PowerLineStatus -eq 'Online')
    # At every change, and now and then again in case the desktop has started anew.
    if ($now -ne $last -or $n++ % 15 -eq 0) {
      $b = [Text.Encoding]::ASCII.GetBytes("$now`n")
      try { $p.StandardInput.BaseStream.Write($b, 0, $b.Length); $p.StandardInput.BaseStream.Flush() } catch { break }
      $last = $now
    }
  }
  Start-Sleep 2
}
