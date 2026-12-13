# MeinWetter für macOS (DMG)

## Was installiert wird

| Komponente | Ort | Zweck |
|---|---|---|
| `MeinWetter.app` | `/Programme` (`/Applications`) | Starter mit eingebetteter Web-App (Universal: Apple Silicon und Intel); stellt sie unter `http://localhost:47321` bereit und öffnet den Standardbrowser |

Das DMG enthält außerdem eine Verknüpfung „Programme“ zum Hineinziehen und `Bitte lesen.txt` (Installation, Gatekeeper-Freigabe, Datenquellen, Datenschutz).
Keine weiteren Laufzeiten, kein LaunchAgent, keine Anmeldeobjekte. Der Server lauscht nur auf `127.0.0.1`.
Log: `~/Library/Caches/MeinWetter/starter.log`.

## Ablauf beim Start

Der Starter ist derselbe Go-Code wie unter Windows (`installer/windows/launcher`). Unter macOS gilt `--hintergrund` als Standard:

1. Läuft schon ein MeinWetter-Server auf dem Port, wird nur der Browser geöffnet.
2. Sonst startet der Starter sich selbst mit `--dienst` als abgelösten Prozess (eigene Sitzung), wartet bis zu 15 s auf `/__meinwetter/status`, öffnet den Browser und beendet sich.

Warum: Ein App-Bundle, dessen Prozess weiterläuft, gilt für macOS als geöffnet; ein erneuter Doppelklick würde nichts tun, weil der Go-Starter keine Cocoa-Ereignisse verarbeitet. `LSUIElement` verhindert ein Dock-Symbol.

Beenden: Aktivitätsanzeige → „MeinWetter“ → Beenden, oder `/Applications/MeinWetter.app/Contents/MacOS/MeinWetter --stop`.

## Standards

- Universal-Binary (arm64 + x86_64), Mindestversion macOS 11 (Vorgabe von Go 1.24).
- Port 47321 wie unter Windows; abweichend über `--port` (Umgebungsvariablen erreichen per Finder gestartete Apps nicht).
- Ad-hoc signiert (`codesign --sign -`), nicht notarisiert. Bundle-ID `io.github.uwehenker.meinwetter`.

## Bauen

Unter macOS mit Xcode Command Line Tools, Node.js ≥ 20 und Go ≥ 1.24:

```bash
installer/macos/build.sh                          # Version aus package.json
installer/macos/build.sh --version 0.2.0 --skip-npm-ci
installer/macos/test-dmg.sh installer/macos/out/MeinWetter-0.1.0-universal.dmg   # Rauchtest
```

Das Skript baut die Web-App, kopiert `dist/` nach `installer/windows/launcher/web/`, baut den Starter für beide Architekturen, fügt sie mit `lipo` zusammen, stellt `MeinWetter.app` zusammen, signiert ad-hoc und erzeugt mit `hdiutil` das DMG.
In GitHub Actions übernimmt das der Workflow `.github/workflows/dmg.yml` (Artefakt `MeinWetter-DMG`).

Starter-Tests (auch unter Linux): `cd installer/windows/launcher && go test ./...`

## Bekannte Einschränkungen

- Nicht notarisiert: macOS blockiert den ersten Start. Freigabe unter macOS 15 und neuer über Systemeinstellungen → Datenschutz & Sicherheit → „Dennoch öffnen“, unter macOS 11–14 per ctrl-Klick → „Öffnen“. Alternativ im Terminal: `xattr -dr com.apple.quarantine /Applications/MeinWetter.app`.
- Das Icon ist ein Platzhalter (aus `installer/windows/MeinWetter.ico`, 512 und 1024 px hochskaliert).
- Ein Wechsel des Ports führt dazu, dass im Browser gespeicherte Favoriten und Einstellungen nicht mehr sichtbar sind.
- Unter Rosetta läuft im Rauchtest nur der Starter als x86_64; der abgelöste Server startet in der nativen Architektur.
