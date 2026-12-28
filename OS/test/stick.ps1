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
  $err = ''; [IO.File]::WriteAllText("$Image.sha256", 'nope'); try { Test-Image } catch { $err = "$_" }; Is 'a damaged system file is refused' ($err -match 'damaged') $err
  if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators')) { $Disk = 0; $err = ''; try { Write-Disk } catch { $err = "$_" }; Is 'nothing is written without permission' ($err -match 'administrator') $err }
  Remove-Item function:Get-Partition; $in = Get-Disk | Where-Object { $_.IsBoot }; $no = Get-Refusal $in; Is "refuses this PC's own disk ($($in.FriendlyName))" $no; "     because $no"
} finally { Remove-Item -LiteralPath $w -Recurse -Force }
"$bad failed"; exit $bad
