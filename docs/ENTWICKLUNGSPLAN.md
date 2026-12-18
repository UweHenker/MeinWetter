# Entwicklungsplan – MeinWetter

Stand: 12.12.2026 · Lebendiges Dokument; Änderungen werden im [Arbeitsprotokoll](ARBEITSPROTOKOLL.md) vermerkt.

## 1. Ziel

MeinWetter ist eine WebApp (später eine iPhone-App), die
1. eine **Wettervorhersage** für den aktuellen GPS-Standort oder einen gesuchten Ort aus frei zugänglichen Wettermodellen zeigt und
2. als **Kernfunktion** das Wetter von gestern mit der **Vorhersage von gestern** vergleicht: stündliche Abweichung oder Tageszusammenfassung, damit sichtbar wird, wie stark die Vorhersage von der Realität abwich.

## 2. Datenquellen (in MW-02 bestätigt, siehe [ADR 001](adr/001-datenquellen.md))

| Zweck | Quelle | Warum |
|---|---|---|
| Aktuelle Vorhersage | Open-Meteo Forecast API | Frei, ohne Schlüssel, viele Modelle wählbar (ICON-D2, ICON-EU, ECMWF IFS, GFS, AROME …) |
| **Vorhersage von gestern** | Open-Meteo **Previous Runs API** (`*_previous_day1…7`) | Liefert, was frühere Modellläufe für einen Tag vorhergesagt haben. Wir müssen nichts selbst mitschreiben, und auch Tage vor der Installation sind verfügbar. |
| **Ist-Wetter (Realität)** | **DWD-Stationsmessungen über Bright Sky** (Deutschland) | Echte Messungen statt Modellwerte; der beste Maßstab für „Realität“ |
| Ist-Wetter, Fallback | Open-Meteo Historical Forecast API | Weltweit, aber eine Modellanalyse und keine Messung; wird in der UI so gekennzeichnet |
| Ortssuche | Open-Meteo Geocoding API | Frei, deutsche Ortsnamen |
| Eigene Snapshots (optional) | Lokal in IndexedDB | „Was mir die App gestern angezeigt hat“ |

Nicht geeignet für „gestern“: Open-Meteo Archive (ERA5), weil die Daten erst nach etwa 5 Tagen vorliegen.
Lizenzen: Open-Meteo frei für nicht-kommerzielle Nutzung (CC BY 4.0, Tageslimit beachten); DWD Open Data mit Quellenangabe.

## 3. Fachliche Festlegungen

- **Abweichung = Vorhersage − Ist.** Positiv heißt zu warm, zu nass oder zu windig vorhergesagt.
- **Vorlauf N Tage** = Modelllauf etwa N × 24 h vor der Zielstunde. Standard ist N = 1 („Vorhersage von gestern“). Seit MW-18 zeigt der Rückblick nur gestern und vorgestern, immer mit N = 1 (24 Stunden vorher); der Core unterstützt weiterhin N = 1 bis 3.
- Kennzahlen: **Bias**, **MAE**, **RMSE**, maximale Abweichung. Beim Niederschlag zusätzlich Treffer, Fehlalarm, verpasst und korrekt trocken (Schwelle 0,1 mm/h).
- Tagesgrenzen nach der **Ortszeit des Standorts**; Tage der Zeitumstellung haben 23 bzw. 25 Stunden.
- Fehlende Werte bleiben `null` und werden nie als 0 behandelt.

## 4. Architektur

```
src/core/   Framework-freies TypeScript: API-Clients, Normalisierung, Vergleichs-Engine
            → in der iPhone-App wiederverwendbar (Capacitor) bzw. Referenz für eine Swift-Portierung
src/ui/     React-Oberfläche (Vorhersage, Rückblick, Genauigkeit, Einstellungen)
tests/      Fixtures (echte API-Antworten), Unit-, E2E-Tests
docs/       Plan, Protokoll, Testfälle, ADRs
```

Technik: Vite, React, TypeScript (strict), Zod, Vitest, Playwright, PWA (vite-plugin-pwa), GitHub Actions.
iPhone: zuerst als **PWA** (M4, ohne App Store); als native App mit **Capacitor** (MW-15, [ADR 002](adr/002-iphone-app.md)): `ios/` enthält das Xcode-Projekt, `npm run ios:sync` und `npm run ios:open` bauen es auf dem Mac, der Workflow `iOS` baut es für den Simulator.
Die App hat kein eigenes Backend, und der Standort bleibt auf dem Gerät.

**PWA (MW-13):** `vite-plugin-pwa` erzeugt Manifest und Service Worker (App-Shell offline). Die letzte Vorhersage speichert die App selbst und zeigt sie offline mit „Stand“. Seiten: `/` (Vorhersage) und `/rueckblick` (MW-10), clientseitig geroutet; Hosting-Server und Starter liefern für unbekannte Pfade `index.html`.

**Windows-Installation (MW-16):** `installer/windows/` enthält einen kleinen Starter in Go (`MeinWetter.exe`), der den Vite-Build einbettet, ihn nur unter `http://localhost:47321` bereitstellt und den Standardbrowser öffnet. localhost ist ein sicherer Kontext, daher funktionieren GPS und später der Service Worker. Das MSI wird mit dem WiX Toolset 6 gebaut und installiert nach `C:\Program Files\MeinWetter` (pro Rechner, x64) mit Startmenü-Einträgen. Weitere Komponenten (Node.js, .NET, Dienste, Firewall-Regeln) sind auf dem Zielrechner nicht nötig. Der GitHub-Workflow `MSI` baut und testet das Paket auf `windows-latest` und stellt es als Artefakt bereit.

**macOS-Installation (MW-17):** `installer/macos/` baut aus demselben Starter ein Universal-Binary (Apple Silicon und Intel, ab macOS 11) und daraus `MeinWetter.app` (ad-hoc signiert, ohne Dock-Symbol) in einem DMG mit Verknüpfung zu „Programme“. Unter macOS löst sich der Server als Hintergrundprozess ab und der Starter beendet sich sofort, damit ein erneuter Doppelklick wieder den Browser öffnet; beendet wird der Server über die Aktivitätsanzeige oder `--stop`. Ohne Apple-Entwicklerkonto gibt es keine Notarisierung; der erste Start wird einmalig unter „Datenschutz & Sicherheit“ freigegeben. Der GitHub-Workflow `DMG` baut und testet das Paket auf `macos-latest` und stellt es als Artefakt bereit.

## 5. Meilensteine und Issues

| Issue | Titel | Meilenstein |
|---|---|---|
| [MW-01 (#1)](https://github.com/UweHenker/MeinWetter/issues/1) | Projekt-Setup, Tooling und CI | M0 – Grundlagen |
| [MW-02 (#2)](https://github.com/UweHenker/MeinWetter/issues/2) | Spike: Datenquellen für Vorhersage, Vorhersage von gestern und Ist-Wetter | M0 – Grundlagen |
| [MW-03 (#3)](https://github.com/UweHenker/MeinWetter/issues/3) | Standort: GPS, Ortssuche, manuelle Koordinaten und Favoriten | M1 – Vorhersage (MVP) |
| [MW-04 (#4)](https://github.com/UweHenker/MeinWetter/issues/4) | Open-Meteo-Client für die Vorhersage | M1 – Vorhersage (MVP) |
| [MW-05 (#5)](https://github.com/UweHenker/MeinWetter/issues/5) | Vorhersage-Ansicht (aktuell, stündlich, 7 Tage) | M1 – Vorhersage (MVP) |
| [MW-06 (#6)](https://github.com/UweHenker/MeinWetter/issues/6) | Wettermodell-Auswahl und Einheiten | M1 – Vorhersage (MVP) |
| [MW-07 (#7)](https://github.com/UweHenker/MeinWetter/issues/7) | Vorhersage von gestern abrufen (Previous Runs API) | M2 – Rückblick (Kernfunktion) |
| [MW-08 (#8)](https://github.com/UweHenker/MeinWetter/issues/8) | Ist-Wetter: DWD-Messwerte (Bright Sky) mit Fallback auf Modellanalyse | M2 – Rückblick (Kernfunktion) |
| [MW-09 (#9)](https://github.com/UweHenker/MeinWetter/issues/9) | Vergleichs-Engine: stündliche Abweichung, Kennzahlen, Tageszusammenfassung | M2 – Rückblick (Kernfunktion) |
| [MW-10 (#10)](https://github.com/UweHenker/MeinWetter/issues/10) | Rückblick-Ansicht: Vorhersage von gestern vs. Realität | M2 – Rückblick (Kernfunktion) |
| [MW-11 (#11)](https://github.com/UweHenker/MeinWetter/issues/11) | Eigene Vorhersage-Snapshots lokal speichern | M3 – Auswertung über Zeit |
| [MW-12 (#12)](https://github.com/UweHenker/MeinWetter/issues/12) | Genauigkeitsstatistik über 7/30 Tage und Modellvergleich | M3 – Auswertung über Zeit |
| [MW-13 (#13)](https://github.com/UweHenker/MeinWetter/issues/13) | PWA: Installation auf dem iPhone-Home-Bildschirm und Offline-Betrieb | M4 – iPhone & Betrieb |
| [MW-14 (#14)](https://github.com/UweHenker/MeinWetter/issues/14) | Deployment, Info-Seite und Datenschutzhinweis | M4 – iPhone & Betrieb |
| [MW-15 (#15)](https://github.com/UweHenker/MeinWetter/issues/15) | iPhone-App: Architekturentscheidung (Capacitor vs. SwiftUI) und Prototyp | M5 – Native iPhone-App |
| [MW-16 (#18)](https://github.com/UweHenker/MeinWetter/issues/18) | Windows-Installationspaket (MSI) | M4 – iPhone & Betrieb |
| [MW-17 (#30)](https://github.com/UweHenker/MeinWetter/issues/30) | macOS-Installationspaket (DMG) | M4 – iPhone & Betrieb |
| [MW-18 (#40)](https://github.com/UweHenker/MeinWetter/issues/40) | Vorhersage ohne gefühlte Temperatur, Rückblick auf 2 Tage mit 24-h-Vorhersage vs. Ist | M2 – Rückblick (Kernfunktion) |
| [MW-20 (#45)](https://github.com/UweHenker/MeinWetter/issues/45) | Stundenkacheln synchron zur 48-Stunden-Grafik | M1 – Vorhersage (MVP) |
| [MW-21 (#47)](https://github.com/UweHenker/MeinWetter/issues/47) | Versionsanzeige mit automatischer Zählung, Querformat und Version 0.3 | M4 – iPhone & Betrieb |
| [MW-22 (#48)](https://github.com/UweHenker/MeinWetter/issues/48) | Vorhersage alle 5 Minuten automatisch aktualisieren | M1 – Vorhersage (MVP) |
| [MW-23 (#51)](https://github.com/UweHenker/MeinWetter/issues/51) | Beschriftete Y-Achsen für Temperatur und Niederschlag | M1 – Vorhersage (MVP) |
| [MW-24 (#53)](https://github.com/UweHenker/MeinWetter/issues/53) | Zeitraster der x-Achse einstellbar (1, 2, 3 Stunden) | M1 – Vorhersage (MVP) |
| [MW-25 (#55)](https://github.com/UweHenker/MeinWetter/issues/55) | Rechte Y-Achse direkt an der Grafik | M1 – Vorhersage (MVP) |
| [MW-26 (#57)](https://github.com/UweHenker/MeinWetter/issues/57) | Jetzt-Markierung auf der Temperaturkurve | M1 – Vorhersage (MVP) |
| [MW-27 (#59)](https://github.com/UweHenker/MeinWetter/issues/59) | Y-Achsen im Rückblick-Diagramm | M2 – Rückblick (Kernfunktion) |
| [MW-28 (#66)](https://github.com/UweHenker/MeinWetter/issues/66) | Windrichtung und -stärke in Vorhersage und Rückblick | M1 – Vorhersage (MVP) |
| [MW-29 (#61)](https://github.com/UweHenker/MeinWetter/issues/61) | Tagesliste rechtsbündig an der rechten Y-Achse | M1 – Vorhersage (MVP) |
| [MW-30 (#63)](https://github.com/UweHenker/MeinWetter/issues/63) | Nachts Mond statt Sonne in den Stundenkacheln | M1 – Vorhersage (MVP) |
| [MW-31 (#68)](https://github.com/UweHenker/MeinWetter/issues/68) | Vorhersage- und Rückblick-Panel schmaler, Tabelle kompakter | M1 – Vorhersage (MVP) |
| [MW-32 (#70)](https://github.com/UweHenker/MeinWetter/issues/70) | Genauigkeit und Info mit derselben Panelbreite | M1 – Vorhersage (MVP) |
| [MW-33 (#72)](https://github.com/UweHenker/MeinWetter/issues/72) | Wochentag unter den Stundenkacheln | M1 – Vorhersage (MVP) |
| [MW-34 (#76)](https://github.com/UweHenker/MeinWetter/issues/76) | Wochentag im Rückblick | M2 – Rückblick (Kernfunktion) |
| [MW-35 (#74)](https://github.com/UweHenker/MeinWetter/issues/74) | Rückblick: Windrichtung nicht als Böenrichtung anzeigen | M2 – Rückblick (Kernfunktion) |
| [MW-36 (#75)](https://github.com/UweHenker/MeinWetter/issues/75) | Rückblick: Spaltenüberschrift an gewählten Vorlauf anpassen | M2 – Rückblick (Kernfunktion) |
| [MW-37 (#80)](https://github.com/UweHenker/MeinWetter/issues/80) | E2E-Test TC-34.2 unter WebKit stabilisieren (Breite per ResizeObserver) | M2 – Rückblick (Kernfunktion) |
| [MW-38 (#82)](https://github.com/UweHenker/MeinWetter/issues/82) | Temperaturkurve der Vorhersage glätten | M1 – Vorhersage (MVP) |

Reihenfolge: M0 → M1 → **M2 (Kernfunktion)** → M4 (PWA, damit die App früh auf dem iPhone läuft) → M3 → M5.
MW-09 (Vergleichs-Engine) kann direkt nach MW-02 mit Fixtures beginnen.

## 6. Arbeitsweise

- **Jedes Issue** enthält *Ziel*, *Aufgaben*, **Abnahmekriterien**, **Testfälle** (ID `TC-<Issue>.<n>`) und *Abhängigkeiten*. Vorlage: `.github/ISSUE_TEMPLATE/aufgabe.md`.
- Testfälle werden zusätzlich in [TESTFAELLE.md](TESTFAELLE.md) geführt, inklusive Status.
- Ein Branch pro Issue (`mw-XX-kurzname`), ein PR mit „Closes #N“, und Merge nur bei grüner CI.
- Jede Arbeitssitzung bekommt einen Eintrag im [Arbeitsprotokoll](ARBEITSPROTOKOLL.md).
- **Versionsnummer** (seit MW-21): Major.Minor stehen in `package.json` und werden von Hand erhöht; die dritte Stelle ist die Anzahl der Commits und zählt automatisch hoch (`scripts/version.mjs`). Dieselbe Nummer steht unter „MeinWetter“, auf der Info-Seite, in `version.json` und im MSI/DMG.

### Definition of Done
1. Alle Abnahmekriterien des Issues sind abgehakt.
2. Alle Testfälle des Issues sind automatisiert und grün, oder bei manuellen Tests im Protokoll dokumentiert.
3. Lint, Typecheck und Build sind grün; die Abdeckung in `src/core` liegt bei ≥ 90 %.
4. Doku, TESTFAELLE.md und Arbeitsprotokoll sind aktualisiert.

## 7. Teststrategie

| Ebene | Werkzeug | Inhalt |
|---|---|---|
| Unit | Vitest (+ fast-check) | `src/core`: Clients mit Fixtures, Normalisierung, Vergleichs-Engine |
| E2E | Playwright (Chromium + WebKit/iPhone) | UI-Abläufe mit gemockten APIs, Viewport 360 px, offline |
| Integration | Vitest, separat (`npm run test:live`) | Echte API-Aufrufe; nicht in jeder CI, sondern manuell. Fixtures neu laden mit `npm run fixtures:abrufen`, am besten vom eigenen Rechner (geteiltes Open-Meteo-Kontingent in der Cloud, ADR 001) |
| Manuell | Checkliste | iPhone-Installation, GPS, Plausibilität gegen echte Messwerte |

## 8. Risiken

| Risiko | Gegenmaßnahme |
|---|---|
| Die Previous Runs API deckt nicht alle Modelle oder Variablen ab | MW-02 prüft das; als Fallback dienen eigene Snapshots (MW-11) |
| Eine DWD-Station ist weit entfernt oder liegt höher bzw. tiefer als der Ort | Entfernung und Höhe anzeigen; Fallback Modellanalyse; Schwelle 25 km |
| Ein Modellwert steht für eine Gitterzelle, die Messung für einen Punkt | Im UI erklären; Vergleich mehrerer Modelle (MW-12) |
| API-Limits und Änderungen bei Open-Meteo | Cache, gebündelte Abfragen, Schema-Validierung, Live-Tests |
| Eigenheiten von iOS bei PWAs (Speicher, Hintergrund) | Früh auf echtem Gerät testen (MW-13); native Option in MW-15 |

**Hosting (MW-14, am 13.12.2026 entschieden):** Cloudflare Pages (kostenlos, HTTPS, SPA-Fallback ohne Konfiguration). Der Workflow `Deploy` startet nach grüner CI auf `main`, baut mit dem Commit-Hash, veröffentlicht per `wrangler pages deploy` und prüft `https://meinwetter.pages.dev` (`version.json`, Deep-Links). Benötigt die Secrets `CLOUDFLARE_API_TOKEN` und `CLOUDFLARE_ACCOUNT_ID`.

## 9. Offene Entscheidungen

