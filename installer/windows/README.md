# MeinWetter für Windows (MSI)

## Was installiert wird

| Komponente | Ort | Zweck |
|---|---|---|
| `MeinWetter.exe` | `C:\Program Files\MeinWetter` | Starter mit eingebetteter Web-App; stellt sie unter `http://localhost:47321` bereit und öffnet den Standardbrowser |
| `Hinweise.rtf` | `C:\Program Files\MeinWetter` | Datenquellen, Datenschutz |
| Startmenü „MeinWetter“ | Startmenü (alle Benutzer) | App starten |
| Startmenü „MeinWetter beenden“ | Startmenü (alle Benutzer) | Lokalen Server beenden (`MeinWetter.exe --stop`) |

Keine weiteren Laufzeiten, kein Windows-Dienst, keine Firewall-Regel. Der Server lauscht nur auf `127.0.0.1` und ist aus dem Netzwerk nicht erreichbar.
Log: `%LOCALAPPDATA%\MeinWetter\starter.log`.

## Standards

- Installation pro Rechner (Administratorrechte), x64, Pfad im Dialog änderbar.
- Port 47321; abweichend über die Umgebungsvariable `MEINWETTER_PORT` oder `--port`. Ein fester Port ist wichtig, weil der Browser Favoriten und Einstellungen pro Adresse speichert.
- Neuere Versionen ersetzen ältere (Major-Upgrade). Ein laufender Starter wird vor Upgrade und Deinstallation beendet.

## Bauen

Unter Windows mit Node.js ≥ 20, Go ≥ 1.24 und .NET SDK ≥ 8:

```powershell
pwsh installer/windows/build.ps1                  # Version aus scripts/version.mjs (z. B. 0.3.71)
pwsh installer/windows/build.ps1 -Version 0.2.0   # eigene Version
pwsh installer/windows/test-msi.ps1 -Msi installer/windows/out/MeinWetter-0.1.0-x64.msi   # Rauchtest (Admin)
```

Das Skript baut die Web-App, kopiert `dist/` nach `launcher/web/`, baut `MeinWetter.exe` und danach mit WiX 6.0.2 das MSI.
In GitHub Actions übernimmt das der Workflow `.github/workflows/msi.yml`.

Starter-Tests (auch unter Linux/macOS): `cd installer/windows/launcher && go test ./...`
Der Starter wird auch für macOS genutzt (siehe `installer/macos/README.md`). Das Log wird seitdem fortgeschrieben und erst ab 1 MiB geleert.

## Installation ohne Dialog

```powershell
msiexec /i MeinWetter-0.1.0-x64.msi /qn                                   # Standardpfad
msiexec /i MeinWetter-0.1.0-x64.msi /qn INSTALLFOLDER="D:\Apps\MeinWetter"
msiexec /x MeinWetter-0.1.0-x64.msi /qn                                   # Deinstallation
```

## Bekannte Einschränkungen

- Das MSI ist nicht signiert. SmartScreen warnt beim ersten Öffnen („Weitere Informationen“ → „Trotzdem ausführen“).
- Ein Wechsel des Ports führt dazu, dass im Browser gespeicherte Favoriten und Einstellungen nicht mehr sichtbar sind.
