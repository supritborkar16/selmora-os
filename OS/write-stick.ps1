# Puts Selmora on a USB stick. A stick that already has Selmora can be updated: only the system is replaced, your files,
# settings and logins stay. Any other stick is erased. Double-click "Put Selmora on a stick.bat" to start it.
# It only takes drives in a USB port, never the disk Windows is on, and asks before it erases anything.
# The system it writes is made for real PCs and is empty: your files and login in the virtual machine are not in it.
# The new system goes next to the one that works, when the stick has room for two. So an update that stops halfway does no harm.
# A stick from before January 2027 is laid out differently. Its files are first copied to this PC, and put back in the new layout.
#   -Rebuild  makes that system again from today's code (needs Docker Desktop running)
#   -Disk 1   takes that drive instead of asking which. The checks and the last question stay.
# Keep this file plain ASCII: Windows PowerShell reads it wrongly otherwise.
param([int]$Disk = -1, [switch]$Rebuild, [string]$Image = "$PSScriptRoot\out\stick\selmora.img", [switch]$Go, [switch]$Keep, [string]$Get = '', [string]$Key = '')
$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.IO; using System.Runtime.InteropServices; using Microsoft.Win32.SafeHandles;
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
  // Takes a drive letter, or a part of a drive without one, away from other programs for as long as the answer is kept. Fails when a file on it is open.
  public static SafeFileHandle Lock(string letter) {
    var h = Open(letter.Length == 1 ? @"\\.\" + letter + ":" : letter, true); int n;
    for (int i = 0; !DeviceIoControl(h, 0x90018, IntPtr.Zero, 0, IntPtr.Zero, 0, out n, IntPtr.Zero); i++) {
      if (i == 20) { h.Dispose(); throw new IOException("Something on this PC is still using " + (letter.Length == 1 ? "drive " + letter + ":" : "the stick") + ". Close it and try again."); }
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
  public static long Compare(string image, string to) { return Compare(image, 0, to, 0, new FileInfo(image).Length); }
  static long Compare(string image, long from, string to, long start, long all) {
    using (var src = File.OpenRead(image)) using (var h = Open(to, false)) using (var dst = new FileStream(h, FileAccess.Read, 1, false)) {
      var a = new byte[Piece]; var b = new byte[Piece]; int n; long at = 0; src.Position = from; dst.Position = start;
      while (at < all && (n = Fill(src, a, (int)Math.Min(Piece, all - at))) > 0) {
        if (Fill(dst, b, n) != n) { Console.WriteLine(); return at; }
        for (int i = 0; i < n; i++) if (a[i] != b[i]) { Console.WriteLine(); return at + i; }
        at += n; Say("Checking", at, all);
      }
      Console.WriteLine(); return at == all ? -1 : at;
    }
  }
  // Where the named parts of the drive are: start and size. Stops when it is not a drive that pack.sh laid out, now or in 2026.
  static Dictionary<string, long[]> Parts(Stream s) {
    var b = new byte[34 * 512]; s.Position = 0; var no = new IOException("This is not a Selmora stick that can be updated. Nothing was changed.");
    if (Fill(s, b, b.Length) != b.Length || System.Text.Encoding.ASCII.GetString(b, 512, 8) != "EFI PART" || BitConverter.ToInt64(b, 512 + 72) != 2 || BitConverter.ToInt32(b, 512 + 84) != 128) throw no;
    var all = new Dictionary<string, long[]>(); long end = 2 * Head;
    for (int i = 1; i < 6; i++) {
      int e = 1024 + i * 128; long first = BitConverter.ToInt64(b, e + 32) * 512, size = (BitConverter.ToInt64(b, e + 40) + 1) * 512 - first;
      if (first == 0) break;
      if (first < end || first % Head != 0 || size < 2 * Head) throw no;   // in order, and never over each other
      end = first + size; var name = System.Text.Encoding.Unicode.GetString(b, e + 56, 72).TrimEnd('\0');
      if (all.ContainsKey(name)) throw no; all[name] = new long[] { first, size };
    }
    if (all.ContainsKey("persistence")) { all["selmora-data"] = all["persistence"]; all.Remove("persistence"); }
    if (!all.ContainsKey("selmora-data") || !(all.ContainsKey("USBKIT") || all.ContainsKey("selmora-boot") && all.ContainsKey("selmora-a"))) throw no;
    return all;
  }
  // The version of a system: the serial number of its file system. 0: there is none, or it is only half written.
  static long Version(Stream s, long at) {
    var b = new byte[512]; s.Position = at; Fill(s, b, 512);
    return b[510] == 0x55 && b[511] == 0xAA && System.Text.Encoding.ASCII.GetString(b, 71, 11).TrimEnd() == "USBKIT" ? (long)BitConverter.ToUInt32(b, 67) : 0;
  }
  // What the starter remembers, see grub.cfg: where it is, or -1, and the text.
  static long Memory(Stream s, long[] boot, out string text) {
    var b = new byte[boot[1]]; s.Position = boot[0]; int n = Fill(s, b, b.Length); long at = -1; text = "";
    for (int i = 0; i + 1024 <= n; i += 512) {
      if (b[i] != '#' || b[i + 1] != ' ' || b[i + 2] != 'G') continue;
      var t = System.Text.Encoding.ASCII.GetString(b, i, 1024); if (!t.StartsWith("# GRUB Environment Block\nselmora=1\n")) continue;
      if (at >= 0) { text = ""; return -1; }   // two: do not guess
      at = boot[0] + i; text = t;
    }
    return at;
  }
  static long Said(string text, string what) { long v = 0; foreach (var x in text.Split('\n')) if (x.StartsWith(what + "=")) long.TryParse(x.Substring(what.Length + 1), out v); return v; }
  // Replaces only the system. When the stick has room for two, the one that works stays, and starts again if the new one does not.
  // Your files and settings are in other parts, which are never written to. The answer is as in Compare.
  // As in Write the first 1 MB goes last, so half a system is never started. Updating again repairs it.
  public static long Update(string image, string to) {
    long from, start, all;
    using (var src = File.OpenRead(image)) using (var h = Open(to, true)) using (var dst = new FileStream(h, FileAccess.ReadWrite, 1, false)) {
      var a = Parts(src); var d = Parts(dst); string text; long[] room;
      if (!a.ContainsKey("selmora-a")) throw new IOException("The system file is from an older version. Run this again with -Rebuild. Nothing was changed.");
      if (!d.ContainsKey("selmora-a")) throw new IOException("This stick has the older layout. Nothing was changed.");
      from = a["selmora-a"][0]; room = d["selmora-a"]; long ver = Version(src, from), mem = Memory(dst, d["selmora-boot"], out text);
      if (d.ContainsKey("selmora-b")) {
        long va = Version(dst, room[0]), vb = Version(dst, d["selmora-b"][0]), good = Said(text, "good");
        bool keepB = vb != 0 && (vb == good || va != good && vb > va);
        if (ver < (keepB ? vb : va)) throw new IOException("The stick already has a newer version. Nothing was changed.");
        if (!keepB && va != 0) room = d["selmora-b"];
      }
      start = room[0]; var head = new byte[Head]; src.Position = from; Fill(src, head, Head);
      // The system says itself how big it is. The part it came in may be bigger.
      all = (long)BitConverter.ToUInt32(head, 32) * BitConverter.ToUInt16(head, 11);
      if (ver == 0 || all < 2 * Head || all % 512 != 0 || all > a["selmora-a"][1]) throw new IOException("The system file is not right. Nothing was changed.");
      if (all > room[1]) throw new IOException("The new system is " + ((all - room[1]) / Head + 1) + " MB too big for the room on this stick. Nothing was changed.");
      dst.Position = start; dst.Write(new byte[Head], 0, Head); dst.Flush(true);
      var b = new byte[Piece]; long at = Head; src.Position = from + Head; dst.Position = start + Head;
      while (at < all) {
        int n = Fill(src, b, (int)Math.Min(Piece, all - at)); if (n == 0) throw new IOException("The system file ended too early. Update again.");
        dst.Write(b, 0, n); at += n; Say("Writing", at, all);
      }
      // This very version did not start before: it gets its two tries again.
      if (mem >= 0 && (Said(text, "tried") == ver || Said(text, "again") == ver)) {
        var keep = new List<string>(); foreach (var x in text.TrimEnd('#').Split('\n')) if (x != "" && !x.StartsWith("tried=") && !x.StartsWith("again=")) keep.Add(x);
        dst.Position = mem; dst.Write(System.Text.Encoding.ASCII.GetBytes((string.Join("\n", keep) + "\n").PadRight(1024, '#')), 0, 1024);
      }
      dst.Flush(true); dst.Position = start; dst.Write(head, 0, Head); dst.Flush(true); Console.WriteLine();
    }
    return Compare(image, from, to, start, all);
  }
  // How big the system in an image is. 0: an image from before the new layout.
  public static long Needs(string image) {
    using (var s = File.OpenRead(image)) { var p = Parts(s); if (!p.ContainsKey("selmora-a")) return 0; var b = new byte[512]; s.Position = p["selmora-a"][0]; Fill(s, b, 512); return (long)BitConverter.ToUInt32(b, 32) * BitConverter.ToUInt16(b, 11); }
  }
  // Which pieces of your files' part are in use: start and length, counted from its start. Null when only reading all of it is safe.
  static List<long[]> Used(Stream s, long at, long size) {
    var b = new byte[4096]; s.Position = at; Fill(s, b, 4096); const int S = 1024;
    if (BitConverter.ToUInt16(b, S + 56) != 0xEF53 || System.Text.Encoding.ASCII.GetString(b, S + 120, 16).TrimEnd('\0') != "persistence") throw new IOException("Your files on the stick cannot be read. Nothing was changed.");
    uint features = BitConverter.ToUInt32(b, S + 96); bool wide = (features & 0x80) != 0;
    long count = BitConverter.ToUInt32(b, S + 4) + (wide ? (long)BitConverter.ToUInt32(b, S + 0x150) << 32 : 0);
    if (BitConverter.ToUInt32(b, S + 24) != 2 || count * 4096 > size) throw new IOException("Your files on the stick cannot be read. Nothing was changed.");
    // 4: it was switched off while writing, so its own list of what is in use may be old. 0x10: an unusual layout. 0x200: groups of blocks.
    if ((features & 0x14) != 0 || (BitConverter.ToUInt32(b, S + 100) & 0x200) != 0) return null;
    long per = BitConverter.ToUInt32(b, S + 32), inodes = BitConverter.ToUInt32(b, S + 40) * (long)BitConverter.ToUInt16(b, S + 88) / 4096;
    int d = wide ? BitConverter.ToUInt16(b, S + 254) : 32, groups = (int)((count + per - 1) / per);
    var table = new byte[(groups * (long)d + 4095) / 4096 * 4096]; s.Position = at + 4096; Fill(s, table, table.Length);
    long front = 1 + table.Length / 4096 + BitConverter.ToUInt16(b, S + 206); var used = new System.Collections.BitArray((int)count);
    Action<long, long> mark = (from, n) => { if (from < 0 || from + n > count) throw new IOException("Your files on the stick are damaged. Nothing was changed."); for (long i = from; i < from + n; i++) used[(int)i] = true; };
    for (int g = 0; g < groups; g++) {
      long first = g * per, here = Math.Min(per, count - first); int e = g * d; var w = new long[3];
      for (int i = 0; i < 3; i++) w[i] = BitConverter.ToUInt32(table, e + i * 4) + (d >= 64 ? (long)BitConverter.ToUInt32(table, e + 32 + i * 4) << 32 : 0);
      mark(w[0], 1); mark(w[1], 1); mark(w[2], inodes);
      bool spare = g < 2; foreach (int x in new[] { 3, 5, 7 }) for (long v = x; v <= g; v *= x) if (v == g) spare = true;
      if (spare) mark(first, Math.Min(front, here));
      if ((BitConverter.ToUInt16(table, e + 18) & 2) != 0) continue;   // nothing was ever put in this group
      s.Position = at + w[0] * 4096; Fill(s, b, 4096);
      for (int i = 0; i < here; i++) if ((b[i >> 3] >> (i & 7) & 1) != 0) used[(int)(first + i)] = true;
    }
    var list = new List<long[]>();
    for (int i = 0; i < count; i++) if (used[i]) { int from = i; while (i < count && used[i]) i++; list.Add(new long[] { from * 4096L, (i - from) * 4096L }); }
    return list;
  }
  static bool Empty(byte[] b, int n) { for (int i = 0; i < n; i++) if (b[i] != 0) return false; return true; }
  // Copies your files' part to a file on this PC, then reads both again and compares them. Only reads the stick. move.sh opens the file.
  public static long Rescue(string from, string to) {
    using (var h = Open(from, false)) using (var s = new FileStream(h, FileAccess.Read, 1, false)) {
      var r = Parts(s)["selmora-data"]; long at = r[0], size = r[1] / 4096 * 4096, all = 0, done = 0; var list = Used(s, at, size); bool whole = list == null;
      if (whole) { Console.WriteLine("Selmora was not shut down properly, so everything on the stick is read. This takes longer."); list = new List<long[]> { new long[] { 0, size } }; }
      foreach (var x in list) all += x[1];
      if (!whole && all + (1L << 30) > new DriveInfo(Path.GetPathRoot(to)).AvailableFreeSpace) throw new IOException("This PC has too little free space for your files. Nothing was changed.");
      var b = new byte[Piece]; var c = new byte[Piece]; var mark = new byte[16];
      using (var f = new FileStream(to, FileMode.CreateNew, FileAccess.ReadWrite)) {
        f.Write(System.Text.Encoding.ASCII.GetBytes("SELMORA1"), 0, 8); f.Write(BitConverter.GetBytes(size), 0, 8);
        Action<long, long> head = (p, n) => { f.Write(BitConverter.GetBytes(p), 0, 8); f.Write(BitConverter.GetBytes(n), 0, 8); };
        foreach (var x in list) for (long p = x[0], end = x[0] + x[1]; p < end; ) {
          int n = (int)Math.Min(Piece, end - p); s.Position = at + p; if (Fill(s, b, n) != n) throw new IOException("The stick could not be read. Nothing was changed.");
          if (!Empty(b, n)) { head(p, n); f.Write(b, 0, n); } p += n; done += n; Say("Copying your files to this PC", done, all);
        }
        head(-1, 0); f.Flush(true); Console.WriteLine();
        f.Position = 16; done = 0; all = f.Length;
        while (Fill(f, mark, 16) == 16 && BitConverter.ToInt64(mark, 0) >= 0) {
          int n = (int)BitConverter.ToInt64(mark, 8); s.Position = at + BitConverter.ToInt64(mark, 0);
          if (Fill(f, b, n) != n || Fill(s, c, n) != n) throw new IOException("The copy is not whole. Nothing was changed.");
          for (int i = 0; i < n; i++) if (b[i] != c[i]) throw new IOException("The stick gives different answers when it is read twice. It may be worn out. Nothing was changed.");
          Say("Checking the copy", f.Position, all);
        }
        Console.WriteLine(); return f.Length;
      }
    }
  }
}
'@

function Size($n) { if ($n -ge 1GB) { '{0:n1} GB' -f ($n / 1GB) } else { '{0:n0} MB' -f ($n / 1MB) } }
function Get-Letters($d) { @(Get-Partition -DiskNumber $d.Number -ErrorAction SilentlyContinue | Where-Object { [int]$_.DriveLetter } | ForEach-Object { [string]$_.DriveLetter }) }
# Is it a Selmora stick? 'new', 'old' (from before January 2027), or nothing. Only for the question: Update looks at the drive itself before it writes.
function Get-Layout($d) {
  $p = @(Get-Partition -DiskNumber $d.Number -ErrorAction SilentlyContinue | Sort-Object Offset); if ($p.Count -lt 3 -or $p[1].Offset -ne 2MB) { return }
  $linux = '0fc63daf-8483-4772-8e79-3d69d8477de4'; $start = "21686148-6449-6e6f-744e-656564454649 c12a7328-f81f-11d2-ba4b-00a0c93ec93b $linux"
  $is = ($p | ForEach-Object { "$($_.GptType)".Trim('{}') }) -join ' '
  if ($is -eq $start) { 'old' } elseif ($is -match "^$start $linux( $linux)?( ebd0a0a2-b9e5-4433-87c0-68b6b72699c7)?$") { 'new' }
}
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
  }
  if (Get-Layout $d) { Write-Host '       Selmora is on it.' }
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

# Your files from the stick and the new system become one image, moved.img. All of this happens on this PC.
function New-Moved($copy) {
  $out = "$PSScriptRoot\out\stick"; $ErrorActionPreference = 'Continue'
  docker build -q -f "$PSScriptRoot\Dockerfile" --target move -t selmora-move (Split-Path $PSScriptRoot) | Out-Null
  if ($LASTEXITCODE) { throw 'The part that moves your files could not be made. Nothing on the stick was changed.' }
  docker run --rm --privileged -e "KEEP=$copy" -e "SUM=$((Get-FileHash -LiteralPath "$out\$copy" -Algorithm SHA256).Hash)" -v "${out}:/o" selmora-move | Out-Host
  if ($LASTEXITCODE) { throw 'Your files could not be moved. Nothing on the stick was changed.' }
  Move-Item -Force "$out\moved.new.sha256" "$out\moved.img.sha256"; Move-Item -Force "$out\moved.new" "$out\moved.img"
}

function Start-Admin($more) {
  $a = '-NoProfile -ExecutionPolicy Bypass -File "{0}" -Go -Disk {1} -Key {2} {3}' -f $PSCommandPath, $Disk, (Get-Key (Get-Disk -Number $Disk)), $more
  (Start-Process powershell -Verb RunAs -ArgumentList $a -PassThru -Wait).ExitCode
}

function Test-Image {
  if ((Get-FileHash -LiteralPath $Image -Algorithm SHA256).Hash -ne ([IO.File]::ReadAllText("$Image.sha256")).Trim()) { throw 'The system file is damaged. Run this again with -Rebuild.' }
}

# This part runs with administrator rights, in a window of its own. It trusts nothing it was told: every check is made again.
function Write-Disk {
  if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators')) { throw 'This needs administrator rights.' }
  if (-not $Get) { Write-Host 'Checking the system file...'; Test-Image }
  $d = Get-Disk -Number $Disk
  if ((Get-Key $d) -cne $Key) { throw 'The drives changed since you chose. Nothing was erased. Start again.' }
  $no = Get-Refusal $d; if ($no) { throw "Drive $Disk is not used: $no." }
  if ($Get) {
    Write-Host 'Do not unplug the stick. It is only read now, nothing on it changes.'
    try { [void][Stick]::Rescue("\\.\PhysicalDrive$Disk", $Get) } catch { Remove-Item -LiteralPath $Get -ErrorAction SilentlyContinue; throw $_.Exception.GetBaseException() }
    return
  }
  $letters = Get-Letters $d; $held = @()
  if ($Keep) {
    try {
      foreach ($p in Get-Partition -DiskNumber $Disk) { foreach ($v in @($p.AccessPaths | Where-Object { $_ -like '\\?\Volume*' })) { $held += [Stick]::Lock($v.TrimEnd('\')) } }
      if ((Get-Key (Get-Disk -Number $Disk)) -cne $Key) { throw 'The stick was swapped or unplugged. Nothing was changed. Start again.' }
      Write-Host 'Do not unplug the stick.'
      if ([Stick]::Update($Image, "\\.\PhysicalDrive$Disk") -ne -1) { throw 'The stick did not keep what was written. Your files were not touched. Try the update once more. If it fails again, the stick may be worn out.' }
    } finally { $held | ForEach-Object { $_.Dispose() } }
    Write-Host "`nUpdated, and checked. Your files, settings and logins were not touched. Remove the stick safely, then start Selmora from it." -ForegroundColor Green
    return
  }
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
  Write-Host "`nDone, and checked. Windows may ask to format a drive now: choose Cancel. Remove the stick safely and start Selmora from it once.`nThat first start adds the SELMORA drive for your documents." -ForegroundColor Green
}

try {
  if ($Go) { Write-Disk; $code = 0 }
  else {
    if ($Rebuild -or -not (Test-Path -LiteralPath $Image)) { New-Image }
    elseif (-not [Stick]::Needs((Resolve-Path -LiteralPath $Image).Path)) { Write-Host 'The system on this PC is from before the new layout, so it is made again.'; New-Image }
    Write-Host "Selmora of $((Get-Item -LiteralPath $Image).LastWriteTime.ToString('d MMMM yyyy, HH:mm')). To make it from newer code, run write-stick.ps1 -Rebuild."
    if ($Disk -lt 0) {
      $ok = @(Get-Disk | Where-Object { "$($_.BusType)" -eq 'USB' } | Sort-Object Number | Where-Object { $no = Get-Refusal $_; if ($no) { Write-Host "Left out: $($_.FriendlyName), because $no." }; -not $no })
      if (-not $ok) { throw 'No USB stick to use. Plug one in and start again.' }
      Write-Host "`nUSB drives:"; $ok | ForEach-Object { Show-Drive $_ }
      $n = Read-Host "`nNumber of the stick to use (Enter to stop)"
      if (-not ($ok | Where-Object { "$($_.Number)" -eq $n.Trim() })) { throw 'Nothing was erased.' }
      $Disk = [int]$n
    }
    $d = Get-Disk -Number $Disk; $no = Get-Refusal $d
    if ($no) { throw "Drive $Disk ($($d.FriendlyName)) is not used: $no." }
    $moved = "$PSScriptRoot\out\stick\moved.img"; $again = $false
    if (Test-Path -LiteralPath $moved) {
      Write-Host "`nAn earlier move was not finished. The files from that stick are safe on this PC, as of $((Get-Item -LiteralPath $moved).LastWriteTime.ToString('d MMMM yyyy, HH:mm'))." -ForegroundColor Yellow; Show-Drive $d
      $again = (Read-Host 'Type PUT BACK to erase this stick and put them on it, with their system. Press Enter to leave them for now') -ceq 'PUT BACK'
      if ($again) { $Image = $moved; $no = Get-Refusal $d; if ($no) { throw "Drive $Disk is not used: $no." } }
    }
    if ($again) { }
    elseif ($layout = Get-Layout $d) {
      Write-Host ''; Show-Drive $d
      Write-Host "`nUPDATE puts this system on it and keeps your files, settings and logins. Shut Selmora down properly first.`nERASE wipes everything on it for good and starts empty."
      $a = Read-Host 'Type UPDATE or ERASE'; if ($a -eq 'UPDATE') { $Keep = $true } elseif ($a -cne 'ERASE') { throw 'Nothing was changed.' }
    } else {
      Write-Host "`nEverything on this drive will be erased for good:" -ForegroundColor Yellow; Show-Drive $d
      if ((Read-Host 'Type ERASE to go on') -cne 'ERASE') { throw 'Nothing was erased.' }
    }
    if ($Keep -and $layout -eq 'new') {
      $need = [Stick]::Needs((Resolve-Path -LiteralPath $Image).Path); $room = @(Get-Partition -DiskNumber $Disk | Sort-Object Offset)[2].Size
      if ($need -gt $room) { throw "The new system needs $(Size $need) and this stick has room for $(Size $room). Nothing was changed. To use it, copy your files off the SELMORA drive, run this again and choose ERASE." }
    }
    if ($Keep -and $layout -eq 'old') {
      Write-Host "`nThis stick gets the new layout, with a drive for your documents that Windows can open. Your files are copied to this PC first,`nand then put back. The stick is only erased when the copy is checked."
      Test-Image; $ErrorActionPreference = 'Continue'; docker info 2>$null | Out-Null; $off = $LASTEXITCODE; $ErrorActionPreference = 'Stop'
      if ($off) { throw 'This needs Docker Desktop. Start it and try again. Nothing was changed.' }
      $copy = "files-$(Get-Date -Format 'yyyy-MM-dd-HHmmss').keep"
      Write-Host 'Windows asks for permission twice: now to read the stick, and later to write it.'
      if (Start-Admin ('-Get "{0}\out\stick\{1}"' -f $PSScriptRoot, $copy)) { throw 'Your files could not be copied. Nothing on the stick was changed.' }
      New-Moved $copy; $Image = $moved; $Keep = $false
      if ((Get-Key (Get-Disk -Number $Disk)) -cne (Get-Key $d)) { throw 'The stick was swapped or unplugged. Nothing on it was changed. Start again.' }
      $no = Get-Refusal $d; if ($no) { throw "Drive $Disk is not used: $no. Nothing on it was changed." }
    }
    Write-Host 'Windows now asks for permission. The writing happens in a new window.'
    $code = Start-Admin ('-Image "{0}"{1}' -f (Resolve-Path -LiteralPath $Image).Path, $(if ($Keep) { ' -Keep' }))
    if ($code) { Write-Host 'The stick is not ready.' -ForegroundColor Red; if ($Image -eq $moved) { Write-Host 'Your files are safe on this PC. Start this again and type PUT BACK.' -ForegroundColor Yellow } }
    else {
      Write-Host 'Your Selmora stick is ready.' -ForegroundColor Green
      if ($Image -eq $moved) {
        Remove-Item -LiteralPath $moved, "$moved.sha256"
        Write-Host "A copy of your files and logins is still in $PSScriptRoot\out\stick, in the file that ends in .keep.`nStart Selmora from the stick first. When everything is there, delete that file: anyone who has it can use your logins." -ForegroundColor Yellow
      }
    }
  }
} catch { Write-Host "`n$($_.Exception.Message)" -ForegroundColor Red; $code = 1 }
if ($Go) { [void](Read-Host 'Press Enter to close this window') }
exit $code
