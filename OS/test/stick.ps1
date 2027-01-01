# Checks write-stick.ps1 without any stick: pretend drives for the rules, ordinary files for the writing.
#   powershell -ExecutionPolicy Bypass -File OS\test\stick.ps1
# On Linux, everything that does not need Windows itself:   docker run --rm -v "$PWD/OS:/t:ro" mcr.microsoft.com/powershell pwsh /t/test/stick.ps1
$ErrorActionPreference = 'Stop'; $e = $t = $null; $bad = 0; $path = (Resolve-Path "$PSScriptRoot\..\write-stick.ps1").Path
$ast = [Management.Automation.Language.Parser]::ParseFile($path, [ref]$t, [ref]$e); if ($e) { $e; exit 1 }
$w = Join-Path ([IO.Path]::GetTempPath()) ('stick-test-' + [guid]::NewGuid()); [void](New-Item -ItemType Directory $w)
function Is($n, $ok, $x) { if ($ok) { "PASS $n" } else { $script:bad++; "FAIL $n $x" } }
try {
  $add = $ast.Find({ $args[0] -is [Management.Automation.Language.StringConstantExpressionAst] -and $args[0].Value -match 'class Stick' }, $true); $code = $add.Value
  if ($IsLinux) {   # only how a drive is opened is different there
    $a = $code.IndexOf('    var h = CreateFileW('); $z = $code.IndexOf('    return h;', $a); $code = $code.Remove($a, $z - $a).Insert($a, "    var h = File.OpenHandle(path, FileMode.Open, write ? FileAccess.ReadWrite : FileAccess.Read, FileShare.ReadWrite);`n") }
  Add-Type -TypeDefinition $code
  $ast.FindAll({ $args[0] -is [Management.Automation.Language.FunctionDefinitionAst] }, $false) | ForEach-Object { . ([scriptblock]::Create($_.Extent.Text)) }
  $Image = "$w/selmora.img"; $r = New-Object Random 3; $b = New-Object byte[] (9MB + 512); $r.NextBytes($b); [IO.File]::WriteAllBytes($Image, $b)
  $script:letters = @{}
  function Get-Partition { param($DiskNumber) foreach ($l in $script:letters[$DiskNumber]) { [pscustomobject]@{ DriveLetter = [char]$l } } }
  function D($h) { $d = @{ Number = 7; BusType = 'USB'; IsBoot = $false; IsSystem = $false; IsReadOnly = $false; Size = 60GB; FriendlyName = 'Pretend'; UniqueId = 'u'; SerialNumber = 's' }; foreach ($k in $h.Keys) { $d[$k] = $h[$k] }; [pscustomobject]$d }
  $real = if ($IsLinux) { $env:SystemDrive = 'C:'; 'C' } else { [string]$env:SystemDrive[0] }
  Is 'a normal stick is allowed' (-not (Get-Refusal (D @{}))) (Get-Refusal (D @{}))
  foreach ($x in 'NVMe', 'SATA', 'RAID', 'SD', 'SCSI', 'File Backed Virtual', 'Unknown', '') { Is "refuses bus '$x'" (Get-Refusal (D @{ BusType = $x })) }
  Is 'refuses the start disk, even on USB' (Get-Refusal (D @{ IsBoot = $true })); Is 'refuses the system disk, even on USB' (Get-Refusal (D @{ IsSystem = $true }))
  $script:letters[7] = @($real); Is 'refuses a USB drive that holds Windows' (Get-Refusal (D @{})); $script:letters[7] = @()
  Is 'refuses a locked stick' (Get-Refusal (D @{ IsReadOnly = $true })); Is 'refuses a small stick' (Get-Refusal (D @{ Size = 512MB }))
  $k = Get-Key (D @{}); Is 'notices a swapped stick' (($k -cne (Get-Key (D @{ SerialNumber = 'other' }))) -and ($k -cne (Get-Key (D @{ Size = 61GB }))) -and ($k -ceq (Get-Key (D @{}))))
  # Writing, onto a "stick" full of old data whose size is not a round number.
  $to = "$w/stick"; $size = 20MB + 1536; $o = New-Object byte[] $size; for ($i = 0; $i -lt $size; $i += 512) { $o[$i] = 255 }; [IO.File]::WriteAllBytes($to, $o)
  [Stick]::Write($Image, $to, $size); Is 'what was written is the same' ([Stick]::Compare($Image, $to) -eq -1)
  $o = [IO.File]::ReadAllBytes($to); $end = 0; for ($i = $size - 1MB; $i -lt $size; $i += 512) { $end += $o[$i] }; Is 'old table at the end is gone, size unchanged' ($end -eq 0 -and $o.Length -eq $size)
  $o[5000000] = $o[5000000] -bxor 1; [IO.File]::WriteAllBytes($to, $o); Is 'one wrong bit is found' ([Stick]::Compare($Image, $to) -eq 5000000)
  $err = ''; try { [Stick]::Write($Image, $to, 9MB) } catch { $err = "$_" }; Is 'an image that is too big is refused' ($err -match 'does not fit') $err
  # Updating. A pretend drive is a list of parts: name, room, size of the system in it, version. Everything outside the changed part must stay.
  function Drive($file, $parts, $seed, $say = '') {
    $x = New-Object byte[] 40MB; (New-Object Random $seed).NextBytes($x); [Array]::Clear($x, 512, 33 * 512); [Text.Encoding]::ASCII.GetBytes('EFI PART').CopyTo($x, 512); $x[512 + 72] = 2; $x[512 + 84] = 128
    $i = 0; $pos = 1MB; $script:where = @{}
    foreach ($q in @(, @('', 1MB)) + $parts) {
      $at = 1024 + 128 * $i++; [BitConverter]::GetBytes([long]($pos / 512)).CopyTo($x, $at + 32); [BitConverter]::GetBytes([long](($pos + $q[1]) / 512 - 1)).CopyTo($x, $at + 40); [Text.Encoding]::Unicode.GetBytes($q[0]).CopyTo($x, $at + 56)
      if ($q[2]) { [BitConverter]::GetBytes([uint16]512).CopyTo($x, $pos + 11); [BitConverter]::GetBytes([uint32]($q[2] / 512)).CopyTo($x, $pos + 32); [BitConverter]::GetBytes([uint32]$q[3]).CopyTo($x, $pos + 67)
        [Text.Encoding]::ASCII.GetBytes('USBKIT     ').CopyTo($x, $pos + 71); $x[$pos + 510] = 0x55; $x[$pos + 511] = 0xAA }
      if ($q[0] -eq 'selmora-boot') { [Text.Encoding]::ASCII.GetBytes("# GRUB Environment Block`nselmora=1`n$say".PadRight(1024, '#')).CopyTo($x, $pos + 5120) }
      $script:where[$q[0]] = $pos; $pos += $q[1] }
    [IO.File]::WriteAllBytes($file, $x) }
  function Part($f, $from, $n) { $s = [IO.File]::OpenRead($f); try { $x = New-Object byte[] $n; $s.Position = $from; [void]$s.Read($x, 0, $n); [Convert]::ToBase64String([Security.Cryptography.SHA256]::Create().ComputeHash($x)) } finally { $s.Dispose() } }
  function Try-Update { try { [string][Stick]::Update("$w/new", "$w/old") } catch { "$_" } }
  function Memory { [Text.Encoding]::ASCII.GetString([IO.File]::ReadAllBytes("$w/old"), 2MB + 5120, 1024) }
  function New-Stick($a, $b, $say, $fs = 5MB) { Drive "$w/old" @(@('selmora-boot', 3MB), @('selmora-a', 6MB, $fs, $a), @('selmora-data', 4MB), @('selmora-b', 6MB, $fs, $b), @('SELMORA', 8MB)) 2 $say; if (-not $b) { $s = [IO.File]::OpenWrite("$w/old"); $s.Position = $where['selmora-b']; $s.Write((New-Object byte[] 1MB), 0, 1MB); $s.Dispose() } }
  $fs = 5MB + 512; Drive "$w/new" @(@('selmora-boot', 3MB), @('selmora-a', 9MB, $fs, 100), @('selmora-data', 4MB)) 1; $sys = Part "$w/new" 5MB $fs
  # a, b, what the starter remembers, which one must be replaced
  foreach ($c in @('an empty second part is used first', 50, 0, "good=50`n", 'b'), @('the older of two is replaced', 50, 60, "good=60`n", 'a'), @('the older of two is replaced, the other way round', 60, 50, "good=60`n", 'b'),
      @('a newer one that never started is replaced, not the one that works', 50, 60, "good=50`ntried=60`nagain=60`n", 'b'), @('nothing remembered: the newest stays', 50, 60, '', 'a')) {
    New-Stick $c[1] $c[2] $c[3]; $at = $where["selmora-$($c[4])"]; $before = Part "$w/old" 0 $at; $rest = Part "$w/old" ($at + $fs) (40MB - $at - $fs); $r = Try-Update
    Is "an update: $($c[0])" ($r -eq '-1' -and (Part "$w/old" $at $fs) -eq $sys -and $before -eq (Part "$w/old" 0 $at) -and $rest -eq (Part "$w/old" ($at + $fs) (40MB - $at - $fs))) $r }
  $s = [IO.File]::OpenWrite("$w/old"); $s.Position = $at; $s.Write((New-Object byte[] 3MB), 0, 3MB); $s.Dispose(); $r = Try-Update
  Is 'an update that stopped halfway can be done again, in the same part' ($r -eq '-1' -and (Part "$w/old" $at $fs) -eq $sys -and $rest -eq (Part "$w/old" ($at + $fs) (40MB - $at - $fs))) $r
  New-Stick 50 100 "good=50`ntried=100`nagain=100`n"; $r = Try-Update; $m = Memory
  Is 'the same version again gets its tries back' ($r -eq '-1' -and $m.Length -eq 1024 -and $m.TrimEnd('#') -ceq "# GRUB Environment Block`nselmora=1`ngood=50`n") $m.TrimEnd('#')
  Drive "$w/old" @(@('selmora-boot', 3MB), @('selmora-a', 6MB, 5MB, 50), @('selmora-data', 4MB)) 2 "good=50`n"; $r = Try-Update; Is 'a stick with room for one is updated in place' ($r -eq '-1' -and (Part "$w/old" 5MB $fs) -eq $sys) $r
  $none = @{ 'a stick that has a newer version' = @('newer version', { New-Stick 50 200 "good=200`n" }); 'a stick with the older layout' = @('older layout', { Drive "$w/old" @(@('USBKIT', 6MB, 5MB, 50), @('persistence', 4MB)) 2 })
    'a stick of something else' = @('not a Selmora', { Drive "$w/old" @(@('USBKIT', 6MB, 5MB, 50), @('other', 4MB)) 2 }); 'a system that is too big' = @('too big', { Drive "$w/old" @(@('selmora-boot', 3MB), @('selmora-a', 5MB, 4MB, 50), @('selmora-data', 4MB)) 2 }) }
  foreach ($n in $none.Keys) { & $none[$n][1]; $all = Part "$w/old" 0 40MB; $r = Try-Update; Is "an update refuses $n, and changes nothing" ($r -match $none[$n][0] -and $all -eq (Part "$w/old" 0 40MB)) $r }
  Is 'the size of a system' ([Stick]::Needs("$w/new") -eq $fs); Drive "$w/old" @(@('USBKIT', 6MB, 5MB, 50), @('selmora-data', 4MB)) 2; Is 'an image with the older layout is noticed' ([Stick]::Needs("$w/old") -eq 0)
  $t = @{ bios = '21686148-6449-6e6f-744e-656564454649'; efi = 'c12a7328-f81f-11d2-ba4b-00a0c93ec93b'; linux = '0fc63daf-8483-4772-8e79-3d69d8477de4'; files = 'ebd0a0a2-b9e5-4433-87c0-68b6b72699c7' }
  & { function Get-Partition { param($DiskNumber) $o = 1MB; foreach ($k in $script:kinds) { [pscustomobject]@{ Offset = $o; GptType = "{$($t[$k])}" }; $o += 1MB } }
    foreach ($c in @('old', 'bios efi linux'), @('new', 'bios efi linux linux'), @('new', 'bios efi linux linux files'), @('new', 'bios efi linux linux linux files'), @('', 'bios efi'), @('', 'efi files linux'), @('', 'bios efi linux files')) {
      $script:kinds = $c[1] -split ' '; Is "a stick with $($c[1]): '$($c[0])'" ("$(Get-Layout (D @{}))" -eq $c[0]) (Get-Layout (D @{})) } }
  $err = ''; [IO.File]::WriteAllText("$Image.sha256", 'nope'); try { Test-Image } catch { $err = "$_" }; Is 'a damaged system file is refused' ($err -match 'damaged') $err
  if ($IsLinux) { 'The rest needs Windows.'; return }
  if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators')) { $Disk = 0; $err = ''; try { Write-Disk } catch { $err = "$_" }; Is 'nothing is written without permission' ($err -match 'administrator') $err }
  Remove-Item function:Get-Partition; $in = Get-Disk | Where-Object { $_.IsBoot }; $no = Get-Refusal $in; Is "refuses this PC's own disk ($($in.FriendlyName))" $no; "     because $no"
} finally { Remove-Item -LiteralPath $w -Recurse -Force; "$bad failed"; if ($IsLinux) { exit $bad } }
exit $bad
