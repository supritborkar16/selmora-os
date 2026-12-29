# Checks write-stick.ps1 without any stick: pretend drives for the rules, ordinary files for the writing.
#   powershell -ExecutionPolicy Bypass -File OS\test\stick.ps1
$ErrorActionPreference = 'Stop'; $e = $t = $null; $bad = 0; $path = (Resolve-Path "$PSScriptRoot\..\write-stick.ps1").Path
$ast = [Management.Automation.Language.Parser]::ParseFile($path, [ref]$t, [ref]$e); if ($e) { $e; exit 1 }
$w = Join-Path $env:TEMP ('stick-test-' + [guid]::NewGuid()); [void](New-Item -ItemType Directory $w)
function Is($n, $ok, $x) { if ($ok) { "PASS $n" } else { $script:bad++; "FAIL $n $x" } }
try {
  $add = $ast.Find({ $args[0] -is [Management.Automation.Language.StringConstantExpressionAst] -and $args[0].Value -match 'class Stick' }, $true); Add-Type -TypeDefinition $add.Value
  $ast.FindAll({ $args[0] -is [Management.Automation.Language.FunctionDefinitionAst] }, $false) | ForEach-Object { . ([scriptblock]::Create($_.Extent.Text)) }
  $Image = "$w\selmora.img"; $r = New-Object Random 3; $b = New-Object byte[] (9MB + 512); $r.NextBytes($b); [IO.File]::WriteAllBytes($Image, $b)
  $script:letters = @{}
  function Get-Partition { param($DiskNumber) foreach ($l in $script:letters[$DiskNumber]) { [pscustomobject]@{ DriveLetter = [char]$l } } }
  function D($h) { $d = @{ Number = 7; BusType = 'USB'; IsBoot = $false; IsSystem = $false; IsReadOnly = $false; Size = 60GB; FriendlyName = 'Pretend'; UniqueId = 'u'; SerialNumber = 's' }; foreach ($k in $h.Keys) { $d[$k] = $h[$k] }; [pscustomobject]$d }
  $real = [string]$env:SystemDrive[0]
  Is 'a normal stick is allowed' (-not (Get-Refusal (D @{}))) (Get-Refusal (D @{}))
  foreach ($x in 'NVMe', 'SATA', 'RAID', 'SD', 'SCSI', 'File Backed Virtual', 'Unknown', '') { Is "refuses bus '$x'" (Get-Refusal (D @{ BusType = $x })) }
  Is 'refuses the start disk, even on USB' (Get-Refusal (D @{ IsBoot = $true })); Is 'refuses the system disk, even on USB' (Get-Refusal (D @{ IsSystem = $true }))
  $script:letters[7] = @($real); Is 'refuses a USB drive that holds Windows' (Get-Refusal (D @{})); $script:letters[7] = @()
  Is 'refuses a locked stick' (Get-Refusal (D @{ IsReadOnly = $true })); Is 'refuses a small stick' (Get-Refusal (D @{ Size = 512MB }))
  $k = Get-Key (D @{}); Is 'notices a swapped stick' (($k -cne (Get-Key (D @{ SerialNumber = 'other' }))) -and ($k -cne (Get-Key (D @{ Size = 61GB }))) -and ($k -ceq (Get-Key (D @{}))))
  # Writing, onto a "stick" full of old data whose size is not a round number.
  $to = "$w\stick"; $size = 20MB + 1536; $o = New-Object byte[] $size; for ($i = 0; $i -lt $size; $i += 512) { $o[$i] = 255 }; [IO.File]::WriteAllBytes($to, $o)
  [Stick]::Write($Image, $to, $size); Is 'what was written is the same' ([Stick]::Compare($Image, $to) -eq -1)
  $o = [IO.File]::ReadAllBytes($to); $end = 0; for ($i = $size - 1MB; $i -lt $size; $i += 512) { $end += $o[$i] }; Is 'old table at the end is gone, size unchanged' ($end -eq 0 -and $o.Length -eq $size)
  $o[5000000] = $o[5000000] -bxor 1; [IO.File]::WriteAllBytes($to, $o); Is 'one wrong bit is found' ([Stick]::Compare($Image, $to) -eq 5000000)
  $err = ''; try { [Stick]::Write($Image, $to, 9MB) } catch { $err = "$_" }; Is 'an image that is too big is refused' ($err -match 'does not fit') $err
  # Updating: a small system in a big room, onto an older stick whose own room is smaller. Everything outside that room must stay as it was.
  function Drive($file, $room, $fs, $seed, $name = 'selmora-data', $len = 24MB) {
    $x = New-Object byte[] $len; (New-Object Random $seed).NextBytes($x); [Array]::Clear($x, 512, 33 * 512); [Text.Encoding]::ASCII.GetBytes('EFI PART').CopyTo($x, 512); $x[512 + 72] = 2; $x[512 + 84] = 128
    $i = 0; foreach ($q in @('', 1MB, 1MB), @('USBKIT', 2MB, $room), @($name, (2MB + $room), 4MB)) {
      $at = 1024 + 128 * $i++; [BitConverter]::GetBytes([long]($q[1] / 512)).CopyTo($x, $at + 32); [BitConverter]::GetBytes([long](($q[1] + $q[2]) / 512 - 1)).CopyTo($x, $at + 40); [Text.Encoding]::Unicode.GetBytes($q[0]).CopyTo($x, $at + 56) }
    [BitConverter]::GetBytes([uint16]512).CopyTo($x, 2MB + 11); [BitConverter]::GetBytes([uint32]($fs / 512)).CopyTo($x, 2MB + 32); $x[2MB + 510] = 0x55; $x[2MB + 511] = 0xAA
    [IO.File]::WriteAllBytes($file, $x) }
  function Part($f, $from, $n) { $s = [IO.File]::OpenRead($f); try { $x = New-Object byte[] $n; $s.Position = $from; [void]$s.Read($x, 0, $n); [Convert]::ToBase64String([Security.Cryptography.SHA256]::Create().ComputeHash($x)) } finally { $s.Dispose() } }
  function Try-Update { try { [string][Stick]::Update("$w\new", "$w\old") } catch { "$_" } }
  $fs = 5MB + 512; Drive "$w\new" 9MB $fs 1; Drive "$w\old" 6MB 6MB 2
  $front = Part "$w\old" 0 2MB; $rest = Part "$w\old" (2MB + $fs) (22MB - $fs); $r = Try-Update
  Is 'an update writes the new system' ($r -eq '-1' -and (Part "$w\old" 2MB $fs) -eq (Part "$w\new" 2MB $fs)) $r
  Is 'an update leaves the drive table and your files alone' ($front -eq (Part "$w\old" 0 2MB) -and $rest -eq (Part "$w\old" (2MB + $fs) (22MB - $fs)) -and (Get-Item "$w\old").Length -eq 24MB)
  $s = [IO.File]::OpenWrite("$w\old"); $s.Position = 2MB; $s.Write((New-Object byte[] 3MB), 0, 3MB); $s.Dispose(); $r = Try-Update
  Is 'an update that stopped halfway can be done again' ($r -eq '-1' -and $rest -eq (Part "$w\old" (2MB + $fs) (22MB - $fs))) $r
  foreach ($c in @('a system that is too big', 'too big', 7MB, 6MB, 'selmora-data'), @('a stick of something else', 'not a Selmora', 5MB, 6MB, 'other')) {
    Drive "$w\new" 9MB $c[2] 1; Drive "$w\old" $c[3] 6MB 2 $c[4]; $all = Part "$w\old" 0 24MB; $r = Try-Update; Is "an update refuses $($c[0]), and changes nothing" ($r -match $c[1] -and $all -eq (Part "$w\old" 0 24MB)) $r }
  $script:parts = @(@(1MB, '21686148-6449-6e6f-744e-656564454649'), @(2MB, 'c12a7328-f81f-11d2-ba4b-00a0c93ec93b'), @(9MB, '0fc63daf-8483-4772-8e79-3d69d8477de4')) | ForEach-Object { [pscustomobject]@{ Offset = $_[0]; GptType = "{$($_[1])}" } }
  & { function Get-Partition { param($DiskNumber) $script:parts }; Is 'knows a Selmora stick' (Test-Selmora (D @{})); $script:parts = $script:parts[0..1]; Is 'does not take another stick for one' (-not (Test-Selmora (D @{}))) }
  $err = ''; [IO.File]::WriteAllText("$Image.sha256", 'nope'); try { Test-Image } catch { $err = "$_" }; Is 'a damaged system file is refused' ($err -match 'damaged') $err
  if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators')) { $Disk = 0; $err = ''; try { Write-Disk } catch { $err = "$_" }; Is 'nothing is written without permission' ($err -match 'administrator') $err }
  Remove-Item function:Get-Partition; $in = Get-Disk | Where-Object { $_.IsBoot }; $no = Get-Refusal $in; Is "refuses this PC's own disk ($($in.FriendlyName))" $no; "     because $no"
} finally { Remove-Item -LiteralPath $w -Recurse -Force }
"$bad failed"; exit $bad
