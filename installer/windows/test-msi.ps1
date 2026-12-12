<#
.SYNOPSIS
  Rauchtest für das MSI: installieren, starten, abrufen, beenden, deinstallieren.
  Benötigt Administratorrechte (in GitHub Actions auf windows-latest gegeben).

.EXAMPLE
  pwsh installer/windows/test-msi.ps1 -Msi installer/windows/out/MeinWetter-0.1.0-x64.msi
#>
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Msi)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$Msi = (Resolve-Path $Msi).Path
$Ziel = Join-Path $env:ProgramFiles 'MeinWetter'
$Exe = Join-Path $Ziel 'MeinWetter.exe'
$Url = 'http://localhost:47321/'
$Log = Join-Path $PSScriptRoot 'out'

function Assert([bool]$Bedingung, [string]$Text) {
  if (-not $Bedingung) { throw "FEHLER: $Text" }
  Write-Host "OK: $Text" -ForegroundColor Green
}

function Invoke-Msiexec([string[]]$Argumente) {
  $p = Start-Process msiexec.exe -ArgumentList $Argumente -Wait -PassThru
  return $p.ExitCode
}

# TC-16.5: Stille Installation
$code = Invoke-Msiexec @('/i', "`"$Msi`"", '/qn', '/l*v', "`"$Log\install.log`"")
Assert ($code -eq 0) "Installation (Exit-Code $code)"
Assert (Test-Path $Exe) "MeinWetter.exe unter $Ziel"
$Startmenue = Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs'
Assert (Test-Path (Join-Path $Startmenue 'MeinWetter.lnk')) 'Startmenü-Eintrag „MeinWetter“'
Assert (Test-Path (Join-Path $Startmenue 'MeinWetter beenden.lnk')) 'Startmenü-Eintrag „MeinWetter beenden“'
$arp = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*' |
  Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -eq 'MeinWetter' }
Assert ($null -ne $arp) 'Eintrag in „Apps & Features“'

# TC-16.6: Starten und App abrufen
Start-Process $Exe -ArgumentList '--no-browser'
$antwort = $null
for ($i = 0; $i -lt 20 -and -not $antwort; $i++) {
  Start-Sleep -Milliseconds 500
  try { $antwort = Invoke-WebRequest $Url -UseBasicParsing } catch { }
}
Assert ($null -ne $antwort -and $antwort.StatusCode -eq 200) "HTTP 200 von $Url"
Assert ($antwort.Content -match '<title>MeinWetter</title>') 'Startseite enthält Titel „MeinWetter“'
$route = Invoke-WebRequest ($Url + 'rueckblick') -UseBasicParsing
Assert ($route.StatusCode -eq 200) 'SPA-Route /rueckblick liefert 200'
$extern = Get-NetTCPConnection -LocalPort 47321 -State Listen
Assert (@($extern | Where-Object LocalAddress -ne '127.0.0.1').Count -eq 0) 'Port 47321 nur auf 127.0.0.1'

# TC-16.7: Zweiter Start erkennt laufende Instanz
$p = Start-Process $Exe -ArgumentList '--no-browser' -PassThru -Wait
Assert ($p.ExitCode -eq 0) 'Zweiter Start beendet sich sofort mit Exit-Code 0'

# TC-16.8: Deinstallation (läuft der Starter noch, wird er vorher beendet)
$code = Invoke-Msiexec @('/x', "`"$Msi`"", '/qn', '/l*v', "`"$Log\uninstall.log`"")
Assert ($code -eq 0) "Deinstallation (Exit-Code $code)"
Start-Sleep -Seconds 1
Assert (-not (Test-Path $Exe)) 'MeinWetter.exe entfernt'
Assert (-not (Test-Path (Join-Path $Startmenue 'MeinWetter.lnk'))) 'Startmenü-Eintrag entfernt'
$laeuft = $true
try { Invoke-WebRequest $Url -UseBasicParsing -TimeoutSec 2 | Out-Null } catch { $laeuft = $false }
Assert (-not $laeuft) 'Starter nach Deinstallation beendet'

Write-Host 'Rauchtest bestanden.' -ForegroundColor Green
