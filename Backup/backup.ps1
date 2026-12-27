# Backs up this Windows PC to a USB drive. Double-click "Back up this PC.bat" to start it.
# restic does the copying: everything is encrypted, and only new or changed files are copied after the first time.
# Your files on this PC are only read. Selmora opens the same backup, see OS/system/usr/lib/usbkit/helper.
# Without questions:  backup.ps1 -Do backup|check|restore -To E:\ [-Find word]   (password in RESTIC_PASSWORD)
# Keep this file plain ASCII: Windows PowerShell reads it wrongly otherwise.
param([ValidateSet('', 'backup', 'check', 'restore')][string]$Do = '', [string]$To = '', [string]$Find = '',
  [string]$Out = '', [string]$List = "$PSScriptRoot\my-folders.txt")
$ErrorActionPreference = 'Stop'
$oldEnc = [Console]::OutputEncoding; [Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
$version = '0.20.0'; $sha = 'bba9061c3dce081701ab353ec8cb73a78be73b71a538aad560f2d1067602b7fe'   # of the zip, from restic's own SHA256SUMS
$restic = "$PSScriptRoot\restic.exe"

function Size($n) { if ($n -ge 1GB) { '{0:n1} GB' -f ($n / 1GB) } elseif ($n -ge 1MB) { '{0:n0} MB' -f ($n / 1MB) } else { '{0:n0} KB' -f ($n / 1KB) } }

function Get-Tool {
  if (Test-Path -LiteralPath $restic) { return }
  Write-Host "Getting restic $version from github.com/restic (14 MB, only once)..."
  $zip = Join-Path $env:TEMP ("restic-" + [guid]::NewGuid() + '.zip'); $dir = "$zip.d"
  try {
    [Net.ServicePointManager]::SecurityProtocol = 'Tls12'
    (New-Object Net.WebClient).DownloadFile("https://github.com/restic/restic/releases/download/v$version/restic_${version}_windows_amd64.zip", $zip)
    if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $sha) { throw 'The download is damaged or not the real one, so it was not used. Try again.' }
    Expand-Archive -LiteralPath $zip -DestinationPath $dir
    Copy-Item -LiteralPath "$dir\restic_${version}_windows_amd64.exe" -Destination $restic
  } finally { Remove-Item -LiteralPath $zip, $dir -Recurse -Force -ErrorAction SilentlyContinue }
}

# Only drives plugged in by USB, never the disk Windows is on and never the Selmora stick itself.
function Get-Drives {
  foreach ($d in Get-Disk | Where-Object { $_.BusType -eq 'USB' -and -not $_.IsBoot -and -not $_.IsSystem }) {
    $parts = @($d | Get-Partition -ErrorAction SilentlyContinue)
    if ($parts | Get-Volume -ErrorAction SilentlyContinue | Where-Object { $_.FileSystemLabel -eq 'USBKIT' }) { continue }
    foreach ($p in $parts | Where-Object { [int]$_.DriveLetter }) {
      $v = $p | Get-Volume
      [pscustomobject]@{ Root = "$($p.DriveLetter):\"; Name = $v.FileSystemLabel; Disk = $d.FriendlyName; Free = $v.SizeRemaining; Size = $v.Size; Has = (Test-Path "$($p.DriveLetter):\Selmora backup\repo\config") }
    }
  }
}

function Select-Drive {
  while ($true) {
    $all = @(Get-Drives)
    if (-not $all) { [void](Read-Host 'Plug in the USB drive for your backup, then press Enter'); continue }
    Write-Host "`nWhich drive?"
    for ($i = 0; $i -lt $all.Count; $i++) { $x = $all[$i]; Write-Host ("  {0}  {1} {2} ({3}), {4} free of {5}{6}" -f ($i + 1), $x.Root, $x.Name, $x.Disk, (Size $x.Free), (Size $x.Size), $(if ($x.Has) { ' - has your backup' })) }
    $n = Read-Host 'Number'
    if ($n -match '^\d{1,3}$' -and [int]$n -ge 1 -and [int]$n -le $all.Count) { return $all[[int]$n - 1].Root }
  }
}

function Read-Secret($ask) {
  $p = [Runtime.InteropServices.Marshal]::SecureStringToBSTR((Read-Host $ask -AsSecureString))
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }
}

# The folders to copy: one per line, yours to change.
function Get-Folders {
  if (-not (Test-Path -LiteralPath $List)) {
    $down = (New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path
    $known = @('Desktop', 'MyDocuments', 'MyPictures', 'MyVideos', 'MyMusic' | ForEach-Object { [Environment]::GetFolderPath($_) }) + $down
    $text = @('# The folders your backup copies, one per line. Add or remove any you like.', '# A line that starts with "skip:" leaves something out everywhere, like:  skip: node_modules', '') +
      @($known | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique)
    if ($env:OneDrive) { $text += '', '# Take the # away to copy OneDrive too. Files that are only online are never copied.', "# $env:OneDrive" }
    [IO.File]::WriteAllLines($List, $text)
  }
  $lines = @([IO.File]::ReadAllLines($List) | ForEach-Object { $_.Trim() } | Where-Object { $_ -and $_[0] -ne '#' })
  [pscustomobject]@{ Take = @($lines | Where-Object { $_ -notmatch '^skip:' }); Skip = @($lines | Where-Object { $_ -match '^skip:' } | ForEach-Object { $_.Substring(5).Trim() } | Where-Object { $_ }) }
}

# Opens the backup on the drive, or makes a new one there.
function Open-Backup($root, [bool]$make) {
  $script:repo = Join-Path $root 'Selmora backup\repo'; $env:RESTIC_REPOSITORY = $script:repo
  $there = Test-Path -LiteralPath "$script:repo\config"
  if (-not $there -and -not $make) { throw "There is no Selmora backup on $root" }
  if (-not $env:RESTIC_PASSWORD) {
    if (-not $there) {
      Write-Host "`nMake a password for this backup. Without it nobody can open the backup, and that includes you:"
      Write-Host 'it cannot be recovered. Write it down and keep it somewhere safe.'
      while ($true) {
        $a = Read-Secret 'New password (8 or more characters)'
        if ($a.Length -lt 8) { Write-Host 'That is too short.'; continue }
        if ($a -cne (Read-Secret 'Same password again')) { Write-Host 'The two are different. Once more.'; continue }
        $env:RESTIC_PASSWORD = $a; break
      }
    } else { $env:RESTIC_PASSWORD = Read-Secret 'Backup password' }
  }
  if (-not $there) { & $restic init --quiet --repository-version 2; if ($LASTEXITCODE) { throw 'The backup could not be made on that drive.' }; return }
  while ($true) {
    & $restic cat config --quiet --no-lock | Out-Null; $r = $LASTEXITCODE
    if (-not $r) { break }
    if ($r -ne 12 -or $Do) { throw 'The backup did not open. Check the password and the drive.' }
    Write-Host 'That password is not right.'; $env:RESTIC_PASSWORD = Read-Secret 'Backup password'
  }
  & $restic unlock --quiet   # only clears locks left by a run that was cut off
}

# Reads ten files out of the backup and compares them with the ones on this PC. Nothing is written.
function Test-Ten {
  $files = @(& $restic ls latest --json --no-lock | ForEach-Object {
      if ($_ -like '*"type":"file"*') { $f = $_ | ConvertFrom-Json; if ($f.size -gt 0 -and $f.size -lt 200MB) { $f } } })
  if ($LASTEXITCODE) { throw 'The list of files in the backup could not be read.' }
  $good = 0; $bad = @()
  foreach ($f in $files | Get-Random -Count ([Math]::Min(60, [Math]::Max(1, $files.Count)))) {
    if ($good + $bad.Count -ge 10) { break }
    $here = $f.path.Substring(1, 1) + ':' + $f.path.Substring(2).Replace('/', '\'); $i = Get-Item -LiteralPath $here -Force -ErrorAction SilentlyContinue
    # A file you changed since the backup would differ, and that is no fault.
    if (-not $i -or $i.Length -ne $f.size -or [Math]::Abs(($i.LastWriteTimeUtc - ([datetimeoffset]$f.mtime).UtcDateTime).TotalSeconds) -ge 1) { continue }
    $s = New-Object Diagnostics.ProcessStartInfo $restic, ('dump --quiet --no-lock latest "' + $f.path + '"')
    $s.UseShellExecute = $false; $s.RedirectStandardOutput = $true
    $p = [Diagnostics.Process]::Start($s); $h = [Security.Cryptography.SHA256]::Create()
    $sum = [BitConverter]::ToString($h.ComputeHash($p.StandardOutput.BaseStream)).Replace('-', ''); $p.WaitForExit()
    if ($p.ExitCode -eq 0 -and $sum -eq (Get-FileHash -LiteralPath $here -Algorithm SHA256).Hash) { $good++ } else { $bad += $here }
  }
  if ($bad) { throw "These files did not come back the same: $($bad -join ', ')" }
  Write-Host "Compared $good files from the backup with this PC: all the same."
}

function Test-Backup([bool]$all) {
  Write-Host $(if ($all) { "`nReading the whole backup again to check it..." } else { "`nChecking the backup, and reading a tenth of it again..." })
  & $restic check --quiet $(if ($all) { '--read-data' } else { '--read-data-subset=10%' })
  if ($LASTEXITCODE) { throw 'The check found a fault in the backup. Do not rely on it. The lines above say what is wrong.' }
  Test-Ten
}

function Start-Backup($root) {
  $f = Get-Folders
  $gone = @($f.Take | Where-Object { -not (Test-Path -LiteralPath $_ -PathType Container) }); $take = @($f.Take | Where-Object { Test-Path -LiteralPath $_ -PathType Container })
  if (-not $take) { throw "No folder to copy. Look in $List" }
  Write-Host "`nThis copies:"; $take | ForEach-Object { Write-Host "  $_" }; $gone | ForEach-Object { Write-Host "  NOT FOUND: $_" -ForegroundColor Yellow }
  if (-not $Do) { Write-Host "To change the list, open $List"; if ((Read-Host 'Start? (y/n)') -notmatch '^y') { return } }
  $first = -not (Test-Path -LiteralPath (Join-Path $root 'Selmora backup\repo\config'))
  Open-Backup $root $true
  $skip = @($f.Skip | ForEach-Object { '--iexclude'; $_ })
  # A list in a file: names with a space or a letter from another alphabet stay whole.
  $from = Join-Path $env:TEMP ('selmora-from-' + [guid]::NewGuid()); [IO.File]::WriteAllLines($from, $take)
  try { & $restic backup --files-from-verbatim $from --exclude-cloud-files --tag selmora @skip; $r = $LASTEXITCODE } finally { Remove-Item -LiteralPath $from }
  if ($r -ne 0 -and $r -ne 3) { throw 'The backup did not finish. Your older backups are still there. The lines above say why.' }
  Test-Backup $first
  # The program goes along, so the drive can be opened on a PC that has none of this.
  if ($PSScriptRoot -ne (Join-Path $root 'Selmora backup')) { foreach ($n in 'restic.exe', 'backup.ps1', 'Back up this PC.bat') { Copy-Item -LiteralPath "$PSScriptRoot\$n" -Destination (Join-Path $root 'Selmora backup') -Force } }
  if ($r -eq 3) { Write-Host "`nMost files are saved, but the ones named above could not be read. Close the programs that use them and run this again." -ForegroundColor Yellow }
  elseif ($gone) { Write-Host "`nSaved, except the folders marked NOT FOUND." -ForegroundColor Yellow }
  else { Write-Host "`nDone. Your files are saved and checked." -ForegroundColor Green }
  Write-Host 'Files that are only online in OneDrive are not in it. Remove the drive safely before you unplug it.'
  if ($r -or $gone) { $script:code = 3 }   # not a return value: catching the output would hide restic's progress
}

function Restore-Files($root) {
  Open-Backup $root $false
  if (-not $Do) { & $restic snapshots --compact --no-lock | Out-Host; $script:Find = Read-Host 'Part of the name to bring back, from the newest backup (empty for everything)' }
  $to = if ($Out) { $Out } else { Join-Path ([Environment]::GetFolderPath('Desktop')) ('Restored files ' + (Get-Date -Format 'yyyy-MM-dd HH.mm.ss')) }
  if (Test-Path -LiteralPath $to) { throw "$to is already there. Nothing was changed." }   # never write over a file
  $a = @(if ($Find) { '--iinclude', ('*' + $Find.Replace('[', '[[]') + '*') })
  $snap = @((& $restic snapshots latest --json --no-lock) -join '' | ConvertFrom-Json | ForEach-Object { $_ })[-1]
  if ($LASTEXITCODE -or -not $snap) { throw 'There is nothing in this backup yet.' }
  foreach ($p in $snap.paths) {
    $n = Split-Path $p -Leaf; $into = Join-Path $to $n; for ($i = 2; Test-Path -LiteralPath $into; $i++) { $into = Join-Path $to "$n $i" }
    & $restic restore ($snap.id + ':/' + $p.Substring(0, 1) + $p.Substring(2).Replace('\', '/')) --no-lock --verify --target $into @a
    if ($LASTEXITCODE) { throw 'Not everything came back. The lines above say why.' }
  }
  # The backup also holds who may open each file. On a new PC that would lock you out, so they get the folder's own rules.
  if (Test-Path -LiteralPath $to) { icacls $to /reset /T /C /Q | Out-Null }
  if (-not (Get-ChildItem -LiteralPath $to -Recurse -File -Force -ErrorAction SilentlyContinue | Select-Object -First 1)) { throw 'Nothing in the backup has that name.' }
  Write-Host "`nThe files are in: $to" -ForegroundColor Green
}

$given = [bool]$env:RESTIC_PASSWORD; $code = 0
try {
  Get-Tool
  if (-not $Do) {
    Write-Host "Selmora backup`n`n  1  Back up this PC`n  2  Bring files back`n  3  Check the whole backup"
    $n = Read-Host 'Number'; $pick = @{ '1' = 'backup'; '2' = 'restore'; '3' = 'check' }[$n]; if (-not $pick) { return }
  } else { $pick = $Do; if (-not $To -or -not $given) { throw 'This needs -To and RESTIC_PASSWORD.' } }
  $root = if ($To) { $To } else { Select-Drive }
  switch ($pick) {
    'backup' { Start-Backup $root }
    'restore' { Restore-Files $root }
    'check' { Open-Backup $root $false; Test-Backup $true; Write-Host "`nThe whole backup is good." -ForegroundColor Green }
  }
} catch { Write-Host "`n$($_.Exception.Message)" -ForegroundColor Red; $code = 1 }
finally { if (-not $given) { $env:RESTIC_PASSWORD = $null }; $env:RESTIC_REPOSITORY = $null; [Console]::OutputEncoding = $oldEnc }
exit $code
