# Spielt die App auf den Server: prüft, zählt die Cache-Version hoch, lädt hoch.
#   powershell -File tools\deploy.ps1            (normal)
#   powershell -File tools\deploy.ps1 -NurPruefen (nur prüfen, nichts hochladen)
param([switch]$NurPruefen)
$ErrorActionPreference = 'Stop'
$Repo   = Split-Path $PSScriptRoot -Parent
$Server = 'root@195.201.28.91'
$Ziel   = '/var/www/inventar'
$GitBin = 'C:\Program Files\Git\usr\bin'
$Scp = if (Test-Path "$GitBin\scp.exe") { "$GitBin\scp.exe" } else { 'scp' }
Set-Location $Repo

function Schritt($t) { Write-Host "== $t" -ForegroundColor Cyan }
function Pruefe($name, [scriptblock]$cmd) {
  & $cmd | Out-Host
  if ($LASTEXITCODE -ne 0) { throw "$name ist fehlgeschlagen." }
}

Schritt 'Syntax prüfen'
foreach ($f in Get-ChildItem docs\*.js) { Pruefe $f.Name { node --check $f.FullName } }
foreach ($f in Get-ChildItem server\*.php) { Pruefe $f.Name { php -l $f.FullName } }

Schritt 'Alexa-Testsätze'
Pruefe 'tools\test_alexa.php' { php tools\test_alexa.php }

Schritt 'Alexa-Sprachmodell gegen Katalog prüfen'
node tools\alexa_slots.js --pruefen | Out-Host
if ($LASTEXITCODE -ne 0) { Write-Host 'Warnung: Sprachmodell ist nicht auf dem Stand des Katalogs (siehe oben).' -ForegroundColor Yellow }

if ($NurPruefen) { Write-Host 'Alles in Ordnung (nichts hochgeladen).' -ForegroundColor Green; exit 0 }

# Cache-Version nur hochzählen, wenn sich etwas in docs\ geändert hat (gegenüber dem letzten Commit)
$geaendert = git status --porcelain -- docs | Where-Object { $_ -notmatch 'sw\.js$' }
$sw = Get-Content docs\sw.js -Raw -Encoding UTF8
if ($geaendert -and $sw -match "kartons-v(\d+)") {
  $neu = [int]$Matches[1] + 1
  [IO.File]::WriteAllText("$Repo\docs\sw.js", ($sw -replace "kartons-v\d+", "kartons-v$neu"))
  Write-Host "Cache-Version: kartons-v$neu"
}

Schritt 'Hochladen'
$dateien = @(Get-ChildItem docs -File | Where-Object { $_.Name -notmatch '^(config\.js)$' } | ForEach-Object FullName) +
           @(Get-ChildItem server\*.php | Where-Object { $_.Name -notmatch 'config' } | ForEach-Object FullName)
& $Scp -q -o BatchMode=yes @dateien "${Server}:$Ziel/"
if ($LASTEXITCODE -ne 0) { throw 'Hochladen fehlgeschlagen.' }
Write-Host "Fertig: $($dateien.Count) Dateien auf $Server" -ForegroundColor Green
Write-Host 'Nicht vergessen: git commit + git push.'
