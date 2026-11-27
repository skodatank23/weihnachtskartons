# Holt eine vollständige Sicherung der Inventar-Daten (Kartons, Vorrat, Fotos, Konten) vom Server auf diesen PC.
# Läuft wöchentlich als geplante Aufgabe "Inventar-Sicherung". Behält die letzten 8 Sicherungen.
$ErrorActionPreference = 'Continue'
$Ziel     = 'E:\Inventar-Sicherung'
$Server   = 'root@195.201.28.91'
$Behalten = 8
# ssh/scp aus Git für Windows (dort ist der Server-Schlüssel eingerichtet), sonst Windows-OpenSSH
$GitBin = 'C:\Program Files\Git\usr\bin'
$Ssh = if (Test-Path "$GitBin\ssh.exe") { "$GitBin\ssh.exe" } else { 'ssh' }
$Scp = if (Test-Path "$GitBin\scp.exe") { "$GitBin\scp.exe" } else { 'scp' }

New-Item -ItemType Directory -Force -Path $Ziel | Out-Null
$Datei = Join-Path $Ziel ("inventar_{0}.tar.gz" -f (Get-Date -Format 'yyyy-MM-dd_HHmm'))
$Log   = Join-Path $Ziel 'sicherung.log'

function Fehler($text) {
  if (Test-Path $Datei) { Remove-Item $Datei -Force }
  Add-Content $Log ("{0}  FEHLER  {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm'), $text)
  exit 1
}

# Auf dem Server packen, dann mit scp holen (PowerShell 5.1 würde Binärdaten bei ">" beschädigen)
$Tmp = '/tmp/inventar-sicherung.tar.gz'
& $Ssh -o BatchMode=yes -o ConnectTimeout=20 $Server "tar czf $Tmp -C /var/www inventar-data inventar-config.php && chmod 600 $Tmp"
if ($LASTEXITCODE -ne 0) { Fehler "Packen auf dem Server fehlgeschlagen (Code $LASTEXITCODE)" }
& $Scp -q -o BatchMode=yes "${Server}:$Tmp" $Datei
$scpCode = $LASTEXITCODE
& $Ssh -o BatchMode=yes $Server "rm -f $Tmp"
if ($scpCode -ne 0) { Fehler "Herunterladen fehlgeschlagen (Code $scpCode)" }

$Groesse = (Get-Item $Datei).Length
if ($Groesse -lt 10KB) { Fehler "Sicherung zu klein ($Groesse Bytes)" }
Get-ChildItem $Ziel -Filter 'inventar_*.tar.gz' | Sort-Object Name -Descending | Select-Object -Skip $Behalten | Remove-Item -Force
Add-Content $Log ("{0}  OK  {1}  {2:N1} MB" -f (Get-Date -Format 'yyyy-MM-dd HH:mm'), (Split-Path $Datei -Leaf), ($Groesse / 1MB))
