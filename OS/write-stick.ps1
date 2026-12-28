# Puts Selmora on a USB stick. Everything on that stick is erased. Double-click "Put Selmora on a stick.bat" to start it.
# It only takes drives in a USB port, never the disk Windows is on, and asks before it erases anything.
# The system it writes is made for real PCs and is empty: your files and login in the virtual machine are not in it.
#   -Rebuild  makes that system again from today's code (needs Docker Desktop running)
#   -Disk 1   takes that drive instead of asking which. The checks and the last question stay.
# Keep this file plain ASCII: Windows PowerShell reads it wrongly otherwise.
param([int]$Disk = -1, [switch]$Rebuild, [string]$Image = "$PSScriptRoot\out\stick\selmora.img", [switch]$Go, [string]$Key = '')
$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @'
using System; using System.IO; using System.Runtime.InteropServices; using Microsoft.Win32.SafeHandles;
public static class Stick {
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern SafeFileHandle CreateFileW(string n, uint access, uint share, IntPtr sec, uint how, uint flags, IntPtr t);
  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool DeviceIoControl(SafeFileHandle h, uint code, IntPtr a, int al, IntPtr b, int bl, out int got, IntPtr o);
  const int Piece = 4 << 20, Head = 1 << 20;
  static SafeFileHandle Open(string path, bool write) {
    var h = CreateFileW(path, write ? 0xC0000000u : 0x80000000u, 3, IntPtr.Zero, 3, 0, IntPtr.Zero);
    if (h.IsInvalid) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
    return h;
  }
  // Takes a drive letter away from other programs for as long as the answer is kept. Fails when a file on it is open.
  public static SafeFileHandle Lock(string letter) {
    var h = Open(@"\\.\" + letter + ":", true); int n;
    for (int i = 0; !DeviceIoControl(h, 0x90018, IntPtr.Zero, 0, IntPtr.Zero, 0, out n, IntPtr.Zero); i++) {
      if (i == 20) { h.Dispose(); throw new IOException("Something on this PC is still using drive " + letter + ":. Close it and try again."); }
      System.Threading.Thread.Sleep(250);
    }
    DeviceIoControl(h, 0x90020, IntPtr.Zero, 0, IntPtr.Zero, 0, out n, IntPtr.Zero);
    return h;
  }
  static int Fill(Stream s, byte[] b, int want) { int n = 0, r; while (n < want && (r = s.Read(b, n, want - n)) > 0) n += r; return n; }
  static void Say(string what, long at, long all) { Console.Write("\r" + what + " " + (at * 100 / all) + "%   "); }
  // The first 1 MB, which makes it a drive at all, goes last: a stick pulled out halfway is empty, not half a system.
  public static void Write(string image, string to, long size) {
    using (var src = File.OpenRead(image)) using (var h = Open(to, true)) using (var dst = new FileStream(h, FileAccess.ReadWrite, 1, false)) {
      long all = src.Length; if (all % 512 != 0 || all < 2 * Head || all > size - Head) throw new IOException("The image does not fit.");
      var none = new byte[Head]; var head = new byte[Head]; Fill(src, head, Head); var b = new byte[Piece];
      dst.Position = 0; dst.Write(none, 0, Head);
      dst.Position = size / Head * Head - Head; dst.Write(none, 0, Head);   // an older copy of the drive's table can sit at the end
      int tail = (int)(size % Head); if (tail > 0) dst.Write(none, 0, tail);
      dst.Position = Head; int n; while ((n = Fill(src, b, Piece)) > 0) { dst.Write(b, 0, n); Say("Writing", src.Position, all); }
      dst.Position = 0; dst.Write(head, 0, Head); dst.Flush(true); Console.WriteLine();
    }
  }
  // Reads everything back and compares it. The answer is where it differs, or -1.
  public static long Compare(string image, string to) {
    using (var src = File.OpenRead(image)) using (var h = Open(to, false)) using (var dst = new FileStream(h, FileAccess.Read, 1, false)) {
      var a = new byte[Piece]; var b = new byte[Piece]; int n; long at = 0;
      while ((n = Fill(src, a, Piece)) > 0) {
        if (Fill(dst, b, n) != n) { Console.WriteLine(); return at; }
        for (int i = 0; i < n; i++) if (a[i] != b[i]) { Console.WriteLine(); return at + i; }
        at += n; Say("Checking", at, src.Length);
      }
      Console.WriteLine(); return -1;
    }
  }
}
'@

function Size($n) { if ($n -ge 1GB) { '{0:n1} GB' -f ($n / 1GB) } else { '{0:n0} MB' -f ($n / 1MB) } }
function Get-Letters($d) { @(Get-Partition -DiskNumber $d.Number -ErrorAction SilentlyContinue | Where-Object { [int]$_.DriveLetter } | ForEach-Object { [string]$_.DriveLetter }) }
# What makes a drive this drive, so it cannot be swapped for another one between the question and the writing.
function Get-Key($d) { [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes((@($d.Number, $d.UniqueId, $d.SerialNumber, $d.FriendlyName, $d.Size) -join '|'))) }

# Why a drive must not be erased. Nothing when it may.
function Get-Refusal($d) {
  if ("$($d.BusType)" -ne 'USB') { return "it is inside this PC, not in a USB port ($($d.BusType))" }
  if ($d.IsBoot -or $d.IsSystem) { return 'Windows runs from it' }
  $mine = @($env:SystemDrive, $env:windir, $env:USERPROFILE, $PSScriptRoot, $Image | Where-Object { $_ } | ForEach-Object { $_.Substring(0, 1) })
  foreach ($l in Get-Letters $d) {
    if ($mine -contains $l) { return "Windows, your files or Selmora itself are on it ($l`:)" }
    if (Test-Path -LiteralPath "$l`:\Selmora backup\repo\config") { return "your PC backup is on it ($l`:)" }
  }
  if ($d.IsReadOnly) { return 'it is locked against writing. Some sticks have a small switch for that' }
  if ($d.Size -lt (Get-Item -LiteralPath $Image).Length + 1GB) { return "it is too small ($(Size $d.Size))" }
}

function Show-Drive($d) {
  Write-Host ("  {0}  {1}, {2}" -f $d.Number, $d.FriendlyName, (Size $d.Size))
  foreach ($l in Get-Letters $d) {
    $v = Get-Volume -DriveLetter $l -ErrorAction SilentlyContinue
    $in = @(Get-ChildItem -LiteralPath "$l`:\" -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name)
    Write-Host ("       {0}: {1}, {2} used: {3}{4}" -f $l, $v.FileSystemLabel, (Size ($v.Size - $v.SizeRemaining)), $(if ($in) { ($in | Select-Object -First 6) -join ', ' } else { 'nothing you can see' }), $(if ($in.Count -gt 6) { " and $($in.Count - 6) more" }))
    if ($v.FileSystemLabel -eq 'USBKIT') { Write-Host '       This stick already has Selmora. The files and logins you saved in it are erased too.' -ForegroundColor Yellow }
  }
}

function New-Image {
  Write-Host 'Making the system for real PCs. The first time this downloads a lot and takes several minutes.'
  $top = Split-Path $PSScriptRoot; $out = "$PSScriptRoot\out\stick"; [void](New-Item -ItemType Directory -Force $out)
  [void][Windows.Globalization.Calendar, Windows.Globalization, ContentType = WindowsRuntime]
  $tz = ([Windows.Globalization.Calendar]::new()).GetTimeZone()
  $ErrorActionPreference = 'Continue'
  docker build -f "$PSScriptRoot\Dockerfile" --target image --build-arg "TZ=$tz" --build-arg FIRMWARE=1 --output "type=local,dest=$out\new" $top
  if ($LASTEXITCODE) { throw 'The build stopped. The reason is above.' }
  docker build -q -f "$PSScriptRoot\Dockerfile" --target vm -t usbkit-vm $top | Out-Null
  # Its checksum is made before it leaves Docker: copying out has gone wrong before.
  docker run --rm --entrypoint bash -v "${out}:/o" usbkit-vm -c 'set -e; cd /o/new; sha256sum --quiet -c usbkit.sha256; qemu-img convert -O raw usbkit.qcow2 /tmp/i; sha256sum /tmp/i | cut -c1-64 > /o/selmora.new.sha256; cp --sparse=never /tmp/i /o/selmora.new'
  if ($LASTEXITCODE) { throw 'The system was built, but came out of Docker damaged. Try again.' }
  Move-Item -Force "$out\selmora.new" "$out\selmora.img"; Move-Item -Force "$out\selmora.new.sha256" "$out\selmora.img.sha256"; Remove-Item -Recurse -Force "$out\new"
}

function Test-Image {
  if ((Get-FileHash -LiteralPath $Image -Algorithm SHA256).Hash -ne ([IO.File]::ReadAllText("$Image.sha256")).Trim()) { throw 'The system file is damaged. Run this again with -Rebuild.' }
}

# This part runs with administrator rights, in a window of its own. It trusts nothing it was told: every check is made again.
function Write-Disk {
  if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators')) { throw 'This needs administrator rights.' }
  Write-Host 'Checking the system file...'; Test-Image
  $d = Get-Disk -Number $Disk
  if ((Get-Key $d) -cne $Key) { throw 'The drives changed since you chose. Nothing was erased. Start again.' }
  $no = Get-Refusal $d; if ($no) { throw "Drive $Disk is not used: $no." }
  $letters = Get-Letters $d; $held = @()
  try {
    $held += @($letters | ForEach-Object { [Stick]::Lock($_) })   # stops here, before anything is erased, when a file on it is open
    $held | ForEach-Object { $_.Dispose() }; $held = @()
    if ("$($d.PartitionStyle)" -ne 'RAW') { Clear-Disk -Number $Disk -RemoveData -RemoveOEM -Confirm:$false }
    foreach ($l in $letters) { try { $held += [Stick]::Lock($l) } catch { } }   # a letter that is gone needs no lock
    if ((Get-Key (Get-Disk -Number $Disk)) -cne $Key) { throw 'The stick was swapped or unplugged. Start again.' }
    Write-Host 'Do not unplug the stick.'
    [Stick]::Write($Image, "\\.\PhysicalDrive$Disk", $d.Size)
    if ([Stick]::Compare($Image, "\\.\PhysicalDrive$Disk") -ne -1) { throw 'The stick did not keep what was written. It may be worn out. Do not use it.' }
  } finally { $held | ForEach-Object { $_.Dispose() } }
  Write-Host "`nDone, and checked. Windows may ask to format a drive now: choose Cancel. Then remove the stick safely." -ForegroundColor Green
}

try {
  if ($Go) { Write-Disk; $code = 0 }
  else {
    if ($Rebuild -or -not (Test-Path -LiteralPath $Image)) { New-Image }
    Write-Host "Selmora of $((Get-Item -LiteralPath $Image).LastWriteTime.ToString('d MMMM yyyy, HH:mm')). To make it from newer code, run write-stick.ps1 -Rebuild."
    if ($Disk -lt 0) {
      $ok = @(Get-Disk | Where-Object { "$($_.BusType)" -eq 'USB' } | Sort-Object Number | Where-Object { $no = Get-Refusal $_; if ($no) { Write-Host "Left out: $($_.FriendlyName), because $no." }; -not $no })
      if (-not $ok) { throw 'No USB stick to use. Plug one in and start again.' }
      Write-Host "`nUSB drives:"; $ok | ForEach-Object { Show-Drive $_ }
      $n = Read-Host "`nNumber of the stick to ERASE (Enter to stop)"
      if (-not ($ok | Where-Object { "$($_.Number)" -eq $n.Trim() })) { throw 'Nothing was erased.' }
      $Disk = [int]$n
    }
    $d = Get-Disk -Number $Disk; $no = Get-Refusal $d
    if ($no) { throw "Drive $Disk ($($d.FriendlyName)) is not used: $no." }
    Write-Host "`nEverything on this drive will be erased for good:" -ForegroundColor Yellow; Show-Drive $d
    if ((Read-Host 'Type ERASE to go on') -cne 'ERASE') { throw 'Nothing was erased.' }
    Write-Host 'Windows now asks for permission. The writing happens in a new window.'
    $a = '-NoProfile -ExecutionPolicy Bypass -File "{0}" -Go -Disk {1} -Key {2} -Image "{3}"' -f $PSCommandPath, $Disk, (Get-Key $d), (Resolve-Path -LiteralPath $Image).Path
    $p = Start-Process powershell -Verb RunAs -ArgumentList $a -PassThru -Wait; $code = $p.ExitCode
    if ($code) { Write-Host 'The stick is not ready.' -ForegroundColor Red } else { Write-Host 'Your Selmora stick is ready.' -ForegroundColor Green }
  }
} catch { Write-Host "`n$($_.Exception.Message)" -ForegroundColor Red; $code = 1 }
if ($Go) { [void](Read-Host 'Press Enter to close this window') }
exit $code
