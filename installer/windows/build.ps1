<#
.SYNOPSIS
  Baut das MSI-Installationspaket für MeinWetter.

.DESCRIPTION
  1. Web-App bauen (npm ci, npm run build → dist/)
  2. dist/ in den Starter einbetten und MeinWetter.exe bauen (Go, windows/amd64)
  3. MSI mit dem WiX Toolset bauen → installer/windows/out/MeinWetter-<Version>-x64.msi

  Voraussetzungen: Node.js ≥ 20, Go ≥ 1.24, .NET SDK ≥ 8 (für das WiX-Tool).
  Das WiX-Tool und seine Erweiterungen werden bei Bedarf automatisch installiert.

.EXAMPLE
  pwsh installer/windows/build.ps1
  pwsh installer/windows/build.ps1 -Version 0.2.0 -SkipNpmCi
#>
[CmdletBinding()]
param(
  # Produktversion; Standard: scripts/version.mjs (Major.Minor aus package.json, dritte Stelle = Commits)
  [string]$Version,
  # npm ci überspringen (node_modules ist bereits aktuell)
  [switch]$SkipNpmCi
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$WixVersion = '6.0.2'
$Hier = $PSScriptRoot
$Wurzel = Resolve-Path (Join-Path $Hier '../..')
$Starter = Join-Path $Hier 'launcher'
$Web = Join-Path $Starter 'web'
$Ausgabe = Join-Path $Hier 'out'

function Invoke-Schritt([string]$Titel, [scriptblock]$Befehl) {
  Write-Host "==> $Titel" -ForegroundColor Cyan
  & $Befehl
  if ($LASTEXITCODE -ne 0) { throw "Fehlgeschlagen: $Titel (Exit-Code $LASTEXITCODE)" }
}

if (-not $Version) {
  # MW-21: Major.Minor aus package.json, dritte Stelle = Anzahl der Commits
  $Version = (& node (Join-Path $Wurzel 'scripts/version.mjs')).Trim()
}
if ($Version -notmatch '^\d+\.\d+\.\d+$') {
  throw "Ungültige Version '$Version' (erwartet: Major.Minor.Patch, z. B. 0.1.0)"
}
Write-Host "MeinWetter $Version" -ForegroundColor Green

# 1. Web-App
Push-Location $Wurzel
try {
  if (-not $SkipNpmCi) { Invoke-Schritt 'npm ci' { npm ci } }
  Invoke-Schritt 'Web-App bauen' { npm run build }
} finally { Pop-Location }

# 2. Starter mit eingebetteter Web-App
Get-ChildItem $Web -Force | Where-Object Name -ne '.gitkeep' | Remove-Item -Recurse -Force
Copy-Item (Join-Path $Wurzel 'dist/*') $Web -Recurse -Force
New-Item -ItemType Directory -Force $Ausgabe | Out-Null
$StarterExe = Join-Path $Ausgabe 'MeinWetter.exe'

Push-Location $Starter
try {
  Invoke-Schritt 'Starter testen' { go test ./... }
  $env:GOOS = 'windows'; $env:GOARCH = 'amd64'; $env:CGO_ENABLED = '0'
  Invoke-Schritt 'Starter bauen' {
    go build -trimpath -ldflags "-H=windowsgui -s -w" -o $StarterExe .
  }
} finally {
  Remove-Item Env:GOOS, Env:GOARCH, Env:CGO_ENABLED -ErrorAction SilentlyContinue
  Pop-Location
}

# 3. MSI
$wix = Get-Command wix -ErrorAction SilentlyContinue
if (-not $wix -or -not ((& wix --version) -like "$WixVersion*")) {
  Invoke-Schritt "WiX $WixVersion installieren" {
    dotnet tool update --global wix --version $WixVersion
  }
  $env:PATH = "$env:PATH;$HOME\.dotnet\tools"
}
Invoke-Schritt 'WiX-Erweiterungen' {
  wix extension add --global "WixToolset.UI.wixext/$WixVersion" "WixToolset.Util.wixext/$WixVersion"
}

$Msi = Join-Path $Ausgabe "MeinWetter-$Version-x64.msi"
Push-Location $Hier
try {
  Invoke-Schritt 'MSI bauen' {
    wix build MeinWetter.wxs `
      -arch x64 `
      -culture de-DE `
      -ext WixToolset.UI.wixext `
      -ext WixToolset.Util.wixext `
      -d "Version=$Version" `
      -d "StarterExe=$StarterExe" `
      -o $Msi
  }
} finally { Pop-Location }

Write-Host "Fertig: $Msi" -ForegroundColor Green
