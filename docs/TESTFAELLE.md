# Testfallkatalog – MeinWetter

Alle Testfälle zu den Issues. **Quelle der Wahrheit ist das jeweilige Issue**; diese Datei wird bei Änderungen mitgepflegt.

Arten: *Unit* (Vitest, `src/core`), *E2E* (Playwright, mit gemockten APIs, sofern „Mock“), *Integration* (echte API), *Manuell* (Ergebnis im Arbeitsprotokoll festhalten), *CI*.

Status: ⬜ offen · ✅ bestanden · ❌ fehlgeschlagen

## MW-01 – Projekt-Setup, Tooling und CI ([#1](https://github.com/UweHenker/MeinWetter/issues/1))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-01.1 | Build | Frischer Clone → `npm ci` → `npm run build` | Exit-Code 0, `dist/index.html` existiert | ✅ 12.12.2026 |
| TC-01.2 | Unit | `npm test` | Beispieltest grün | ✅ 12.12.2026 |
| TC-01.3 | E2E | App öffnen | Titel „MeinWetter“ sichtbar | ✅ 12.12.2026 (Chromium + iPhone/WebKit in CI) |
| TC-01.4 | Statisch | Datei in `src/core` importiert `react` → `npm run lint` | Lint schlägt mit Architekturregel fehl | ✅ 12.12.2026 (automatisiert: tests/unit/architektur.test.ts) |
| TC-01.5 | CI | PR mit absichtlich fehlschlagendem Test | CI-Check rot | ✅ 12.12.2026 (Wegwerf-Branch, CI-Lauf 48969888611 rot) |

## MW-02 – Spike: Datenquellen für Vorhersage, Vorhersage von gestern und Ist-Wetter ([#2](https://github.com/UweHenker/MeinWetter/issues/2))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-02.1 | Integration | Previous Runs, Berlin, gestern, `temperature_2m_previous_day1` | 24 nicht-leere Stundenwerte | ✅ 12.12.2026 (live und Fixture, `npm run test:live`) |
| TC-02.2 | Integration | Bright Sky, Berlin, gestern | ≥ 24 Stundenwerte mit Quelle/Station | ✅ 12.12.2026 (25 Werte, Station Berlin-Friedrichshain/Spree) |
| TC-02.3 | Integration | Bright Sky, Wien | Dokumentiertes Verhalten (keine oder weit entfernte Station) | ✅ 12.12.2026 (SYNOP-Station Wien/Hohe Warte 4,7 km, lückenhaft; ADR 001) |
| TC-02.4 | Unit | Alle Fixtures gegen die Schemas parsen | Keine Validierungsfehler | ✅ 12.12.2026 (tests/unit/fixtures.test.ts) |
| TC-02.5 | Unit | Gleiche URL zweimal in 15 min, dann nach 16 min | 2 Requests insgesamt; gleichzeitige Anfragen ergeben 1 Request | ✅ 12.12.2026 |
| TC-02.6 | Unit | Zwei Anfragen gleichzeitig an denselben Host | Zweite startet ≥ 250 ms nach der ersten; andere Hosts unabhängig | ✅ 12.12.2026 |
| TC-02.7 | Unit | Antwort 429, 429, 200 | Erfolg nach 2 Wiederholungen mit wachsender Wartezeit; `Retry-After` wird beachtet | ✅ 12.12.2026 |
| TC-02.8 | Unit | 429 „Daily API request limit exceeded“ | Keine Wiederholung, `RateLimitError` (Zeitraum „tag“) mit deutscher Meldung | ✅ 12.12.2026 |
| TC-02.9 | Unit | Gewicht 15 Variablen × 14 Tage / × 28 Tage | 1,5 / 3,0 Aufrufe | ✅ 12.12.2026 |

## MW-03 – Standort: GPS, Ortssuche, manuelle Koordinaten und Favoriten ([#3](https://github.com/UweHenker/MeinWetter/issues/3))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-03.1 | E2E | Playwright-Geolocation 52.52/13.405, „Mein Standort“ | Anzeige „52,5200, 13,4050“, Standort aktiv | ✅ 12.12.2026 (Chromium lokal; iPhone/WebKit in CI) |
| TC-03.2 | E2E | Berechtigung verweigert | Meldung sichtbar, Suchfeld fokussiert | ✅ 12.12.2026 (Chromium lokal; iPhone/WebKit in CI) |
| TC-03.3 | E2E (Mock) | Suche „Münch“ | Treffer „München, Bayern, Deutschland“ | ✅ 12.12.2026 (Chromium lokal; iPhone/WebKit in CI) |
| TC-03.4 | Unit | Breite 90, -90, 90.0001; Länge 180, -180.0001; „abc“ | gültig, gültig, ungültig; gültig, ungültig; ungültig | ✅ 12.12.2026 (Unit + E2E) |
| TC-03.5 | E2E | Standort wählen, Seite neu laden | Gleicher Standort aktiv | ✅ 12.12.2026 (Chromium lokal; iPhone/WebKit in CI) |
| TC-03.6 | E2E | 11. Favorit hinzufügen | Hinweis auf Limit, Liste bleibt bei 10 | ✅ 12.12.2026 (Chromium lokal; iPhone/WebKit in CI) |
| TC-03.7 | Manuell | iPhone Safari, „Mein Standort“ | iOS-Berechtigungsdialog, Standort korrekt | ⬜ |

## MW-04 – Open-Meteo-Client für die Vorhersage ([#4](https://github.com/UweHenker/MeinWetter/issues/4))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-04.1 | Unit | Fixture Berlin, 7 Tage | 168 Stundenwerte, 7 Tageswerte, Typen korrekt | ✅ 12.12.2026 |
| TC-04.2 | Unit | URL-Aufbau prüfen | Query enthält alle Variablen, `timezone=auto` | ✅ 12.12.2026 |
| TC-04.3 | Unit | HTTP 400 mit `{"error":true,"reason":"Latitude must be in range"}` | `ApiError` mit diesem Grund | ✅ 12.12.2026 |
| TC-04.4 | Unit | `fetch` wirft TypeError | `NetworkError` | ✅ 12.12.2026 |
| TC-04.5 | Unit (Fake-Timer) | 2 Aufrufe in 15 min, dritter nach 16 min | 2 `fetch`-Aufrufe insgesamt | ✅ 12.12.2026 |
| TC-04.6 | Unit | Standort Tokio, Gerät in `Europe/Berlin` | Erste Stunde = 00:00 Ortszeit Tokio | ✅ 12.12.2026 |

## MW-05 – Vorhersage-Ansicht (aktuell, stündlich, 7 Tage) ([#5](https://github.com/UweHenker/MeinWetter/issues/5))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-05.1 | E2E (Mock) | Fixture laden | 48 Stundenkacheln, 7 Tageszeilen | ✅ 12.12.2026 (E2E Chromium; iPhone/WebKit in CI) |
| TC-05.2 | Unit | WMO-Code 61; Code 999 | „Leichter Regen“; „Unbekannt“ | ✅ 12.12.2026 |
| TC-05.3 | E2E | Viewport 360×740 | `scrollWidth` ≤ 360 | ✅ 12.12.2026 (E2E Chromium; iPhone/WebKit in CI) |
| TC-05.4 | E2E (Mock) | API antwortet nach 3 s | Ladeindikator sichtbar | ✅ 12.12.2026 (E2E Chromium; iPhone/WebKit in CI) |
| TC-05.5 | E2E (Mock) | API-Fehler, dann Klick auf „Erneut versuchen“ | Meldung, danach Daten sichtbar | ✅ 12.12.2026 (E2E und Unit) |
| TC-05.6 | E2E | DOM prüfen | Attribution und Modellname vorhanden | ✅ 12.12.2026 (E2E und Unit) |
| TC-05.7 | Unit | 12.5 formatieren | „12,5“ | ✅ 12.12.2026 |
| TC-05.8 | E2E (Mock) | axe-Prüfung (WCAG 2 A/AA) der Vorhersage-Ansicht, helles und dunkles Farbschema | Keine Verstöße | ✅ 12.12.2026 |

## MW-06 – Wettermodell-Auswahl und Einheiten ([#6](https://github.com/UweHenker/MeinWetter/issues/6))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-06.1 | Unit | Modell ICON-D2 | URL enthält `models=icon_d2` | ✅ 13.12.2026 (Unit und E2E) |
| TC-06.2 | Unit/E2E | ICON-D2-Fixture (echt, Berlin 13.12.2026) mit `null` ab Stunde 48 | Hinweis „Keine Daten für dieses Modell“, keine 0-Werte | ✅ 13.12.2026 (Unit; E2E Chromium, iPhone/WebKit in CI) |
| TC-06.3 | Unit | °C→°F: 0, 20, -40 | 32, 68, -40 | ✅ 13.12.2026 |
| TC-06.4 | Unit | km/h→m/s: 36 | 10 | ✅ 13.12.2026 |
| TC-06.5 | E2E | Einstellungen ändern, neu laden | Einstellungen erhalten | ✅ 13.12.2026 (E2E Chromium, iPhone/WebKit in CI; Unit) |
| TC-06.6 | Unit | ICON-D2 für Tokio (außerhalb des Gebiets) | Hinweis statt Werten, keine Anfrage; meldet die API „No data is available for this location“, derselbe Hinweis | ✅ 13.12.2026 |

## MW-07 – Vorhersage von gestern abrufen (Previous Runs API) ([#7](https://github.com/UweHenker/MeinWetter/issues/7))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-07.1 | Unit | D = 2026-12-11, N = 1 | URL: `start_date=2026-12-11&end_date=2026-12-11`, `temperature_2m_previous_day1` | ✅ 13.12.2026 |
| TC-07.2 | Unit | N = 2 | Variable `…_previous_day2` | ✅ 13.12.2026 (Unit und E2E mit N = 3) |
| TC-07.3 | Unit | Fixture | 24 Werte korrekt gemappt (Zeit, Wert, Einheit) | ✅ 13.12.2026 (Berlin 11.12. N = 1, Wien 12.12. N = 2) |
| TC-07.4 | Unit | Fixture mit `null` in Stunde 5 | Wert bleibt `null` | ✅ 13.12.2026 (auch Anzeige „–“ und Tageszusammenfassung „fehlend“) |
| TC-07.5 | Unit | Datum morgen; Datum heute − 8 Tage | Validierungsfehler, kein `fetch` | ✅ 13.12.2026 |
| TC-07.6 | Unit | Datum heute, 10:14 Uhr Ortszeit | Nur Stunden 00:00 bis 10:00 | ✅ 13.12.2026 |
| TC-07.7 | Unit/E2E | Ansicht „Vorhersage von gestern“: Berlin, gestern, Vorlauf 1; Hilfe „Was bedeutet Vorlauf?“; 360 px | 24 Zeilen, Erklärung sichtbar, kein horizontaler Überlauf | ✅ 13.12.2026 (Unit; E2E Chromium, iPhone/WebKit in CI) |

## MW-08 – Ist-Wetter: DWD-Messwerte (Bright Sky) mit Fallback auf Modellanalyse ([#8](https://github.com/UweHenker/MeinWetter/issues/8))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-08.1 | Unit (Fixture) | Berlin | DWD-Station gewählt, Name und Entfernung gesetzt | ✅ 13.12.2026 (Unit und E2E: Berlin-Friedrichshain/Spree, 1,9 km, Höhenunterschied) |
| TC-08.2 | Unit | Station 40 km entfernt | Fallback Modellanalyse und Hinweis | ✅ 13.12.2026 |
| TC-08.3 | Unit | Bright Sky nicht erreichbar (HTTP 503) | Fallback und Hinweis „Messdaten nicht verfügbar“ | ✅ 13.12.2026 (Unit und E2E) |
| TC-08.4 | Unit | Nur 20 von 24 Stunden | Kennzeichnung „unvollständig (20/24)“ | ✅ 13.12.2026 |
| TC-08.5 | Unit | Manuelle Quelle „Modellanalyse“ in Berlin | Modellanalyse verwendet | ✅ 13.12.2026 (kein Bright-Sky-Abruf) |
| TC-08.6 | Unit | Wind-Umrechnung m/s → km/h: 10 | 36 | ✅ 13.12.2026 |

## MW-09 – Vergleichs-Engine: stündliche Abweichung, Kennzahlen, Tageszusammenfassung ([#9](https://github.com/UweHenker/MeinWetter/issues/9))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-09.1 | Unit | V = [10, 12, 14], I = [11, 12, 12] | Abw. [-1, 0, 2]; Bias 0,333; MAE 1,000; RMSE 1,291; Max 2 in Stunde 3 | ✅ 12.12.2026 |
| TC-09.2 | Unit | Identische Reihen | Alle Kennzahlen 0, Ampel grün | ✅ 12.12.2026 |
| TC-09.3 | Unit | I[1] = null | n = 2, fehlend = 1, keine NaN | ✅ 12.12.2026 |
| TC-09.4 | Unit | Niederschlag V = [0, 0.5, 2, 0], I = [0, 0, 1.5, 0.3] | Treffer 1, Fehlalarm 1, verpasst 1, korrekt trocken 1, Anteil richtig 50 % | ✅ 12.12.2026 |
| TC-09.5 | Unit | Tagessumme Niederschlag V = 2,5 mm, I = 1,8 mm | Differenz +0,7 mm | ✅ 12.12.2026 |
| TC-09.6 | Unit | 29.03.2026 und 25.10.2026, Europe/Berlin | 23 bzw. 25 Stunden im Tag | ✅ 12.12.2026 |
| TC-09.7 | Unit | Leere Reihen | Ergebnis „keine Daten“, keine Exception | ✅ 12.12.2026 |
| TC-09.8 | Property | Zufällige Reihen (fast-check) | \|Bias\| ≤ MAE ≤ RMSE immer | ✅ 12.12.2026 (fast-check, 500 Läufe) |
| TC-09.9 | Unit | Temperatur-MAE 0,9 / 1,8 / 3,0 | grün / gelb / rot | ✅ 12.12.2026 |

## MW-10 – Rückblick-Ansicht: Vorhersage von gestern vs. Realität ([#10](https://github.com/UweHenker/MeinWetter/issues/10))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-10.1 | E2E (Mock) | Daten wie TC-09.1 | Karte: MAE „1,0 °C“, Bias „+0,3 °C“ | ✅ 13.12.2026 (E2E Chromium) |
| TC-10.2 | E2E | Umschalter „Tageszusammenfassung“ | Tabelle mit Tmax, Tmin, Niederschlagssumme; kein neuer Request | ✅ 13.12.2026 (E2E, kein neuer Request) |
| TC-10.3 | E2E | Datum auf vorgestern | Requests mit neuem Datum, Anzeige aktualisiert | ✅ 13.12.2026 (E2E, auch Vorlauf 2) |
| TC-10.4 | Unit | Bias +1,2 / -0,8 / +0,1 | „zu warm“ / „zu kalt“ / „ziemlich genau“ | ✅ 13.12.2026 (Unit) |
| TC-10.5 | E2E (Mock) | Ist-Daten 20/24 | Hinweis „unvollständig“ | ✅ 13.12.2026 (E2E) |
| TC-10.6 | E2E | Viewport 360 px | Seite ohne horizontales Scrollen | ✅ 13.12.2026 (E2E, stündlich und Tagesansicht) |
| TC-10.7 | E2E | Direktaufruf `/rueckblick` | Ansicht lädt | ✅ 13.12.2026 (E2E) |
| TC-10.8 | Manuell | Echter Standort, Werte stichprobenartig mit DWD-Daten bzw. Wetterstation vergleichen | Werte plausibel, im Protokoll dokumentiert | ⬜ |

## MW-11 – Eigene Vorhersage-Snapshots lokal speichern ([#11](https://github.com/UweHenker/MeinWetter/issues/11))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-11.1 | Unit (fake-indexeddb) | 2 Abrufe innerhalb von 10 min | 1 Snapshot | ✅ 13.12.2026 (Unit, Map und fake-indexeddb) |
| TC-11.2 | Unit | Snapshot 31 Tage alt, App-Start | Gelöscht | ✅ 13.12.2026 (Unit, Map und fake-indexeddb) |
| TC-11.3 | E2E | Rückblick für einen Tag mit bzw. ohne Snapshot | Quelle sichtbar bzw. ausgeblendet | ✅ 13.12.2026 (E2E Chromium) |
| TC-11.4 | Unit | CSV-Export von 2 Snapshots × 48 h | Kopfzeile + 96 Datenzeilen | ✅ 13.12.2026 (Unit 97 Zeilen; E2E-Download) |

## MW-12 – Genauigkeitsstatistik über 7/30 Tage und Modellvergleich ([#12](https://github.com/UweHenker/MeinWetter/issues/12))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-12.1 | Unit | Fixture 7 Tage: Modell A MAE 0,9; B 1,4; C 1,1 | Rangliste A, C, B | ✅ 13.12.2026 (Unit) |
| TC-12.2 | Unit (fetch-Spy) | 30 Tage × 3 Modelle | ≤ 3 Requests | ✅ 13.12.2026 (Unit: 2 Requests; E2E: 2 Requests für 30 Tage × 6 Modelle) |
| TC-12.3 | Unit | Zweiter Abruf am Folgetag | Nur 1 neuer Tag geladen | ✅ 13.12.2026 (Unit; E2E: zweites Öffnen ohne Request) |
| TC-12.4 | Unit | Ein Tag ohne Ist-Daten | n = 29, Hinweis | ✅ 13.12.2026 (Unit) |

## MW-13 – PWA: Installation auf dem iPhone-Home-Bildschirm und Offline-Betrieb ([#13](https://github.com/UweHenker/MeinWetter/issues/13))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-13.1 | E2E | Manifest und Icons abrufen | HTTP 200, Pflichtfelder vorhanden | ✅ 13.12.2026 (E2E) |
| TC-13.2 | E2E | Einmal laden, dann `setOffline(true)` und neu laden | App lädt, letzte Vorhersage und „Stand“ sichtbar | ✅ 13.12.2026 (E2E Chromium; in Playwright-WebKit gibt es keinen Service Worker) |
| TC-13.3 | E2E (WebKit, iPhone-Profil) | Startseite und Rückblick | Kein Layout-Überlauf | ⬜ läuft in der CI (iPhone/WebKit: Smoke 360 px und TC-10.6) |
| TC-13.4 | Manuell | iPhone: installieren, starten, GPS erlauben, Vorhersage und Rückblick | Alles funktioniert; Ergebnis im Arbeitsprotokoll | ⬜ |

## MW-14 – Deployment, Info-Seite und Datenschutzhinweis ([#14](https://github.com/UweHenker/MeinWetter/issues/14))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-14.1 | CI | Merge nach `main` | Deployment-Job grün, URL liefert 200 | ⬜ Workflow „Deploy“ vorhanden; läuft, sobald die Cloudflare-Secrets gesetzt sind |
| TC-14.2 | CI | Merge mit fehlschlagendem Test | Kein Deployment | ✅ 13.12.2026 (Bedingung im Workflow: nur nach erfolgreicher CI eines Pushs auf main) |
| TC-14.3 | Smoke | `curl <URL>/rueckblick` | 200 | ⬜ Rauchtest im Workflow (/, /rueckblick, /genauigkeit, /info) |
| TC-14.4 | E2E | Info-Seite gegen Produktion | Commit-Hash = `GITHUB_SHA`, Attribution vorhanden | ✅ 13.12.2026 lokal (E2E gegen version.json); Produktion im Workflow-Rauchtest |

## MW-15 – iPhone-App: Architekturentscheidung (Capacitor vs. SwiftUI) und Prototyp ([#15](https://github.com/UweHenker/MeinWetter/issues/15))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-15.1 | Manuell/UI-Test | Start im Simulator → Standortfreigabe → Vorhersage | Daten sichtbar | ⬜ Simulator-Build und Start im Workflow „iOS“; Ablauf Standort → Vorhersage → Rückblick manuell auf dem Mac |
| TC-15.2 | Unit (XCTest bzw. Vitest) | Fixture aus TC-09.1 | Identische Kennzahlen wie Web | ✅ 13.12.2026 (Capacitor nutzt denselben Code; TC-09.1 läuft in Vitest) |
| TC-15.3 | Manuell | Flugmodus | Letzte Daten und Offline-Hinweis | ⬜ manuell (Flugmodus) |

## MW-16 – Windows-Installationspaket (MSI) ([#18](https://github.com/UweHenker/MeinWetter/issues/18))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-16.1 | Unit (Go) | Starter: `/`, `/rueckblick`, `/assets/…js`, `/fehlt.js` abrufen | 200 mit index.html, 200 mit index.html, 200 mit `immutable`-Cache, 404 | ✅ 12.12.2026 (lokal, Linux) |
| TC-16.2 | Unit (Go) | Anfrage mit Host `evil.example:47321`, `localhost:1234`, `127.0.0.1:47321` | 421, 421, 200 | ✅ 12.12.2026 (lokal, Linux) |
| TC-16.3 | Unit (Go) | `/__meinwetter/stop` per GET, per POST ohne Header, per POST mit `X-MeinWetter: stop` | 403, 403, 204 und Server stoppt | ✅ 12.12.2026 (lokal, Linux) |
| TC-16.4 | Unit (Go) | Zweite Instanz auf belegtem Port, `--stop` | Laufende Instanz erkannt, Stopp bestätigt | ✅ 12.12.2026 (lokal, Linux) |
| TC-16.5 | CI (Windows) | `msiexec /i … /qn` | Exit-Code 0, `MeinWetter.exe` in Program Files, 2 Startmenü-Einträge, Eintrag in „Apps & Features“ | ✅ 12.12.2026 (CI-Lauf 48972534375, windows-latest) |
| TC-16.6 | CI (Windows) | Starter mit `--no-browser` starten, `http://localhost:47321/` und `/rueckblick` abrufen | HTTP 200, Titel „MeinWetter“; Port lauscht nur auf 127.0.0.1 | ✅ 12.12.2026 (CI-Lauf 48972534375, windows-latest) |
| TC-16.7 | CI (Windows) | Starter ein zweites Mal starten | Beendet sich sofort mit Exit-Code 0 | ✅ 12.12.2026 (CI-Lauf 48972534375, windows-latest) |
| TC-16.8 | CI (Windows) | `msiexec /x … /qn` bei laufendem Starter | Exit-Code 0, Dateien und Startmenü-Einträge entfernt, Starter beendet | ✅ 12.12.2026 (CI-Lauf 48972534375, windows-latest) |
| TC-16.9 | Manuell | MSI per Doppelklick installieren, „MeinWetter jetzt starten“ angehakt lassen | Deutsche Dialoge, Browser öffnet `http://localhost:47321/`, GPS-Abfrage des Browsers erscheint | ✅ 12.12.2026 (manuell, Windows-Rechner des Nutzers) |
| TC-16.10 | Manuell | Neueres MSI bei laufendem Starter installieren | Upgrade ohne Neustart-Aufforderung, Favoriten bleiben erhalten | ⬜ (erst mit einer zweiten Version prüfbar) |

## MW-17 – macOS-Installationspaket (DMG) ([#30](https://github.com/UweHenker/MeinWetter/issues/30))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-17.1 | Unit (Go) | Starter mit `--hintergrund --no-browser` auf freiem Port starten | Programm endet mit Exit-Code 0, Server antwortet danach weiter | ✅ 13.12.2026 (lokal, Linux) |
| TC-17.2 | Unit (Go) | Zweiter Start mit `--hintergrund`, danach `--stop` | Exit-Code 0, derselbe Server antwortet; nach `--stop` ist der Port frei | ✅ 13.12.2026 (lokal, Linux) |
| TC-17.3 | Unit (Go) | `--hintergrund` auf einem Port, den ein fremdes Programm belegt | Exit-Code 1, Meldung „Port … ist durch ein anderes Programm belegt“ | ✅ 13.12.2026 (lokal, Linux) |
| TC-17.4 | CI (macOS) | DMG einhängen, Inhalt prüfen, `lipo -archs`, `codesign --verify --deep --strict`, `plutil -lint` | App, Verknüpfung „Programme“, „Bitte lesen.txt“; `x86_64 arm64`; Signatur gültig; Mindestversion 11.0 | ✅ 13.12.2026 (CI-Lauf 49118838404, macos-latest) |
| TC-17.5 | CI (macOS) | App per `open` starten, `/` und `/rueckblick` abrufen, `lsof` | HTTP 200, Titel „MeinWetter“, nur 127.0.0.1; Starter beendet, Server läuft | ✅ 13.12.2026 (CI-Lauf 49118838404, macos-latest) |
| TC-17.6 | CI (macOS) | App ein zweites Mal starten (direkt und per `open`) | Derselbe Server-Prozess, kein zweiter | ✅ 13.12.2026 (CI-Lauf 49118838404, macos-latest) |
| TC-17.7 | CI (macOS) | `MeinWetter --stop` | Port 47321 frei | ✅ 13.12.2026 (CI-Lauf 49118838404, macos-latest) |
| TC-17.8 | Manuell | DMG auf dem MacBook Pro öffnen, App nach „Programme“ ziehen, Gatekeeper-Freigabe, starten | Browser öffnet `http://localhost:47321/`, GPS-Abfrage des Browsers erscheint | ⬜ |
| TC-17.9 | Manuell | Neueres DMG installieren („Ersetzen“) bei laufendem Server, danach `--stop` und Neustart | Favoriten und Einstellungen bleiben erhalten | ⬜ (erst mit einer zweiten Version prüfbar) |

## MW-18 – Vorhersage ohne gefühlte Temperatur, Rückblick auf 2 Tage mit 24-h-Vorhersage vs. Ist ([#40](https://github.com/UweHenker/MeinWetter/issues/40))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-18.1 | Unit/E2E | Vorhersage-Ansicht laden | Kein Text „gefühlt“ | ✅ 13.12.2026 (Unit) |
| TC-18.2 | Unit/E2E | Rückblick öffnen | Tagesauswahl: Gestern, Vorgestern; keine Vorlauf-Auswahl | ✅ 13.12.2026 (Unit und E2E) |
| TC-18.3 | E2E | Vorgestern wählen | Anfrage mit `start_date` = vorgestern und `temperature_2m_previous_day1` | ✅ 13.12.2026 (Unit und E2E) |
| TC-18.4 | Unit | Stundentabelle | Spalten Zeit, Vorhersage (24 h vorher), Ist (gemessen), Abweichung | ✅ 13.12.2026 |

## MW-20 – Stundenkacheln synchron zur 48-Stunden-Grafik ([#45](https://github.com/UweHenker/MeinWetter/issues/45))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-20.1 | Unit | Fixture Berlin, Vorhersage-Ansicht rendern | SVG-Breite = Kachelanzahl × 62; Balken genau bei den Kacheln mit Regen, Balkenmitte = Spaltenmitte | ✅ 14.12.2026 |
| TC-20.2 | E2E | Balken- und Kachelpositionen messen, Scrollbereich um 900 px scrollen, erneut messen | Abstand der Mitten < 1 px; Kachel unter jedem Balken zeigt Niederschlag > 0,0 mm | ✅ 14.12.2026 (E2E Chromium; iPhone/WebKit in CI) |
| TC-20.3 | Manuell | iPhone, Stundenleiste wischen | Grafik und Kacheln scrollen gemeinsam, Regenbalken über den Regenkacheln | ⬜ |

## MW-21 – Versionsanzeige mit automatischer Zählung, Querformat und Version 0.3 ([#47](https://github.com/UweHenker/MeinWetter/issues/47))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-21.1 | Unit | `versionAus('0.3.0', 71)`, `versionAus('0.3.0', null)`, `versionAus('0.3', 5)` | „0.3.71“, „0.3.0“, Fehler | ✅ 15.12.2026 |
| TC-21.2 | Unit | `appVersion()` im vollständigen Clone | dritte Stelle = `git rev-list --count HEAD` | ✅ 15.12.2026 |
| TC-21.3 | E2E | Startseite laden | „Version …“ unter der Überschrift, gleich wie `version.json` | ✅ 15.12.2026 (E2E Chromium; iPhone/WebKit in CI) |
| TC-21.4 | E2E | Viewport 1600 × 900 | Standort links neben der Vorhersage, oben bündig, Vorhersage > 1000 px breit, kein Überlauf | ✅ 15.12.2026 (E2E Chromium) |
| TC-21.5 | E2E | Viewport 1600 × 900, Kachel- und Spaltenmitten messen | Abweichung < 1 px | ✅ 15.12.2026 (E2E Chromium) |
| TC-21.6 | Manuell | Altes MSI installiert, neues MSI installieren, MeinWetter öffnen | Neue Versionsnummer unter „MeinWetter“, neues Layout | ⬜ |

## MW-22 – Vorhersage alle 5 Minuten automatisch aktualisieren ([#48](https://github.com/UweHenker/MeinWetter/issues/48))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-22.1 | Unit | Ansicht laden, Uhr 4:59 min, dann 5:00 min vorstellen | 1 Abruf, dann 2; kein Ladeindikator; „Aktualisiert 15:35 Uhr“ | ✅ 15.12.2026 |
| TC-22.2 | Unit | Seite verdeckt, 15 min vorstellen, dann wieder sichtbar | Kein Abruf im Hintergrund, beim Zurückkehren sofort einer | ✅ 15.12.2026 |
| TC-22.3 | Unit | Aktualisierung antwortet mit HTTP 400 | Keine Fehlermeldung, 48 Kacheln bleiben | ✅ 15.12.2026 |
| TC-22.4 | Unit | `getJson` mit `maxAlterMs: 60000` nach 30 s und nach 5,5 min | Erst Cache, dann neuer Abruf | ✅ 15.12.2026 |
| TC-22.5 | Manuell | Windows-App 15 min offen lassen | „Aktualisiert“ springt alle 5 Minuten weiter | ⬜ |

## MW-23 – Beschriftete Y-Achsen für Temperatur und Niederschlag ([#51](https://github.com/UweHenker/MeinWetter/issues/51))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-23.1 | Unit | `achsenTeilung(2.6, 8.8)` | 2, 4, 6, 8, 10 | ✅ 15.12.2026 |
| TC-23.2 | Unit | `achsenTeilung(0, 1)`, `achsenTeilung(0, 2)` | 0 … 1 in 0,25; 0 … 2 in 0,5 | ✅ 15.12.2026 |
| TC-23.3 | Unit | Vorhersage-Ansicht mit Fixture | Achse links „°C“, rechts „mm/h“ ab 0; Balkenhöhe passt zur rechten Achse; Hilfslinien auf Höhe der Temperatur-Teilstriche | ✅ 15.12.2026 |
| TC-23.4 | Manuell | Windows-App, Stundenleiste scrollen | Achsen bleiben stehen, Werte ablesbar | ⬜ |

## MW-24 – Zeitraster der x-Achse einstellbar ([#53](https://github.com/UweHenker/MeinWetter/issues/53))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-24.1 | Unit | `imRaster(0…47, 1/2/3)`, ungültiges n | 48/24/16 Einträge ab dem ersten; ungültig = stündlich | ✅ 15.12.2026 |
| TC-24.2 | Unit | Zeitraster auf 2 setzen, App neu rendern; `raster: 4` gespeichert | `raster: 2` gespeichert und wieder ausgewählt; 4 → Standard | ✅ 15.12.2026 |
| TC-24.3 | Unit | Vorhersage-Ansicht mit `raster: 3` | 16 Kacheln ab 15:00 im 3-h-Abstand, SVG 16 × 62 px, Balken nur bei Regen, Jetzt 15:00 | ✅ 15.12.2026 |
| TC-24.4 | E2E | „Alle 3 Stunden“ wählen, messen, neu laden | 16 Kacheln, Abweichung < 1 px, Einstellung bleibt | ✅ 15.12.2026 (E2E Chromium) |
| TC-24.5 | Manuell | Windows-App, Raster umschalten | Grafik und Kacheln wechseln gemeinsam | ⬜ |

## MW-25 – Rechte Y-Achse direkt an der Grafik ([#55](https://github.com/UweHenker/MeinWetter/issues/55))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-25.1 | E2E | 1600 × 900, Zeitraster 3 h | Achsen bündig an der Grafik (< 1 px), Überschrift „· alle 3 Stunden“ | ✅ 15.12.2026 (E2E Chromium) |
| TC-25.2 | E2E | 800 × 900, stündlich | Scrollbereich scrollt, rechte Achse innerhalb des Rahmens | ✅ 15.12.2026 (E2E Chromium) |
| TC-25.3 | Manuell | Windows-App, Raster 1/2/3 | Rechte Achse immer direkt an der Grafik | ⬜ |

## MW-26 – Jetzt-Markierung auf der Temperaturkurve ([#57](https://github.com/UweHenker/MeinWetter/issues/57))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-26.1 | Unit | Fixture, Uhr 15:30 | Punkt bei Spaltenmitte 0 + ½ Spalte, auf der Linie, Text „Jetzt x,x °C“ | ✅ 16.12.2026 |
| TC-26.2 | Unit | `jetztPunkt` mit Raster 3 h, vor/nach den Spalten, fehlenden Werten | ⅓ Spalte, Begrenzung 0/1, `null` ohne erste Temperatur | ✅ 16.12.2026 |
| TC-26.3 | E2E | 1600 × 900, Uhr 15:30 | Punktmitte < 1 px neben der Mitte zwischen Kachel 15:00 und 16:00 | ✅ 16.12.2026 (E2E Chromium) |
| TC-26.4 | Manuell | Windows-App offen lassen | Punkt wandert alle 5 Minuten weiter | ⬜ |

## MW-27 – Y-Achsen im Rückblick-Diagramm ([#59](https://github.com/UweHenker/MeinWetter/issues/59))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-27.1 | Unit | Rückblick „Gestern“, Temperatur | Achsen links/rechts mit „°C“ bzw. „± °C“; Wertachse umfasst alle Tabellenwerte; Abweichungsachse symmetrisch mit 0 und Vorzeichen | ✅ 16.12.2026 |
| TC-27.2 | Manuell | Windows-App, Rückblick, Größen Temperatur/Wind/Niederschlag | Achsen passend zur Einheit, gut lesbar | ⬜ |

## MW-28 – Windrichtung und -stärke in Vorhersage und Rückblick ([#66](https://github.com/UweHenker/MeinWetter/issues/66))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-28.1 | Unit | Fixture Berlin, Vorhersage | 48 Kacheln mit Wind; 15:00: „Wind 17 km/h aus W“, Pfeil rotate(265deg); Legende erklärt Pfeil | ✅ 16.12.2026 |
| TC-28.2 | Unit | Rückblick gestern, Größe Wind und Böen | Richtung „aus SW“ (Vorhersage 225°) und „aus N“ (Ist 340°); bei Temperatur keine Richtung; nur ein Abruf (seit MW-35: bei Böen keine Richtung) | ✅ 16.12.2026 |
| TC-28.3 | Unit | Bright Sky normalisieren | 24 Richtungen, 340° bzw. `null` bei fehlendem Wert | ✅ 16.12.2026 |
| TC-28.4 | Unit | Modellanalyse mit/ohne `wind_direction_10m` | Richtung übernommen; ohne Variable `null` | ✅ 16.12.2026 |
| TC-28.5 | Unit | Previous-Runs-URL | 5 Variablen, Abrufgewicht 1 | ✅ 16.12.2026 |
| TC-28.6 | Unit | Previous Runs parsen | Richtung je Stunde mit gleicher Zeit wie die Werte | ✅ 16.12.2026 |
| TC-28.7 | Manuell | Windows-App, Vorhersage und Rückblick (Wind) | Pfeile und Richtungen plausibel, gut lesbar | ⬜ |

## MW-29 – Tagesliste rechtsbündig an der rechten Y-Achse ([#61](https://github.com/UweHenker/MeinWetter/issues/61))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-29.1 | E2E | 1600 × 900, Raster 3 h | Tageszeilen, `.temps` und `.nass` enden ±1 px an der rechten Achse; deutlich vor dem Rand des Inhaltsbereichs | ✅ 16.12.2026 |
| TC-29.2 | E2E | 800 × 900, stündlich (Grafik scrollt) | Tagesliste endet ±1 px am rechten Rand des Grafikrahmens, innerhalb des Fensters | ✅ 16.12.2026 |
| TC-29.3 | Manuell | Windows-App, Raster 1/2/3 h, Fenster breit und schmal | Tageswerte stehen rechtsbündig unter der rechten Y-Achse | ⬜ |

## MW-30 – Nachts Mond statt Sonne in den Stundenkacheln ([#63](https://github.com/UweHenker/MeinWetter/issues/63))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-30.1 | Unit | `istNacht` mit Aufgang 08:07, Untergang 15:52 | 00:00, 08:00, 16:00, 23:00 Nacht; 09:00, 15:00 Tag | ✅ 16.12.2026 |
| TC-30.2 | Unit | `istNacht` ohne passenden Tag bzw. ohne Sonnenzeiten | `false` (Tagsymbol) | ✅ 16.12.2026 |
| TC-30.3 | Unit | `wetterbild(code, true)` für alle Codes mit Sonne | 🌙/☁️/🌧️, Text unverändert; ohne `nacht` Tagsymbol | ✅ 16.12.2026 |
| TC-30.4 | Unit | Fixture Berlin, Kacheln 15:00, 19:00, 21:00, 23:00 | 15:00 🌦️ (Tag), 19:00 ☁️, 21:00 und 23:00 🌙 | ✅ 16.12.2026 |
| TC-30.5 | Manuell | Windows-App am Abend bzw. nachts | Kacheln nach Sonnenuntergang ohne Sonne | ⬜ |

## MW-31 – Vorhersage- und Rückblick-Panel schmaler ([#68](https://github.com/UweHenker/MeinWetter/issues/68))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-31.1 | E2E | 1920 × 1000, Raster 3 h | Panel endet 0–20 px rechts der rechten Achse, deutlich vor dem Rand des Inhaltsbereichs | ✅ 16.12.2026 |
| TC-31.2 | E2E | 1100 × 900, stündlich | Panel endet am Rand des Inhaltsbereichs, kein Seitenüberlauf | ✅ 16.12.2026 |
| TC-31.3 | E2E | 1920 × 1000: Vorhersage (3 h), dann Rückblick | Rückblick-Panel gleich breit und bündig mit dem Vorhersage-Panel; Stundentabelle schmaler als die halbe Panelbreite | ✅ 16.12.2026 |
| TC-31.4 | Manuell | Windows-App, Raster 1/2/3 h, Fenster breit und schmal, Vorhersage und Rückblick | Panels schließen rechts mit dem Inhalt ab, Tabelle gut lesbar | ⬜ |

## MW-32 – Genauigkeit und Info mit derselben Panelbreite ([#70](https://github.com/UweHenker/MeinWetter/issues/70))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-32.1 | E2E | 1920 × 1000, /genauigkeit und /info | beide Panels 1116 px (±1) breit | ✅ 16.12.2026 |
| TC-32.2 | Manuell | Windows-App, alle vier Seiten nacheinander | Panels gleich breit, nichts abgeschnitten | ⬜ |

## MW-33 – Wochentag unter den Stundenkacheln ([#72](https://github.com/UweHenker/MeinWetter/issues/72))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-33.1 | Unit | `wochentag('2026-12-16')`, kurz für 20.12. | „Mittwoch“, „So.“ | ✅ 16.12.2026 |
| TC-33.2 | Unit | `tagesAbschnitte` mit 3-h-Stunden 17:00 … 02:00 … | Abschnitte je Datum mit Start und Anzahl, auch ohne 00:00 | ✅ 16.12.2026 |
| TC-33.3 | Unit | Fixture Berlin, stündlich | Samstag (9), Sonntag (24), Montag (15); Breite = Anzahl × Spalte − 4 px | ✅ 16.12.2026 |
| TC-33.4 | E2E | 1600 × 900, Raster 3 h | Abschnitte ±1 px unter den Kacheln ihres Tages | ✅ 16.12.2026 |
| TC-33.5 | Manuell | Windows-App, Raster 1/2/3 h, scrollen | Wochentag immer erkennbar, Tageswechsel klar | ⬜ |

## MW-34 – Wochentag im Rückblick ([#76](https://github.com/UweHenker/MeinWetter/issues/76))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-34.1 | Unit | Rückblick gestern (Fr. 11.12.2026) | ein Abschnitt „Freitag“ mit 24 Stunden, zwischen Werte- und Abweichungsdiagramm | ✅ 16.12.2026 |
| TC-34.2 | E2E | 1600 × 1000, /rueckblick | Band „Freitag“ innerhalb der Zeitachse, nahezu volle Breite | ✅ 16.12.2026 |
| TC-34.3 | Manuell | Windows-App, Rückblick, verschiedene Tage | Wochentag passt zum gewählten Tag | ⬜ |

## MW-35 – Rückblick: Windrichtung nicht als Böenrichtung anzeigen ([#74](https://github.com/UweHenker/MeinWetter/issues/74))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-35.1 | Unit | Rückblick gestern, Größe Wind, dann Böen (Vorhersage 225°, Ist 340°) | Wind: „aus SW“/„aus N“ mit Pfeil; Böen: Werte ohne Pfeil, Himmelsrichtung und Richtungstext; nur ein Abruf | ✅ 16.12.2026 |
| TC-35.2 | Unit | Wind ohne Richtungswert (Fixture ohne `wind_direction_10m_previous_day1`) | Vorhersagewert ohne Pfeil (Test „Einheiten °F und m/s“) | ✅ 16.12.2026 |
| TC-35.3 | Manuell | Windows-App, Rückblick, Wind und Böen | Richtung nur bei Wind | ⬜ |

## MW-36 – Rückblick: Spaltenüberschrift an gewählten Vorlauf anpassen ([#75](https://github.com/UweHenker/MeinWetter/issues/75))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-36.1 | Unit | `StundenTabelle` mit Vorlauf 1, 2, 3 und 0 | Beschriftung und Spaltenüberschrift: 24/48/72 h; bei 0 „meine gespeicherte Vorhersage“ und Überschrift „Vorhersage“ ohne Stundenangabe | ✅ 16.12.2026 |
| TC-36.2 | Manuell | Windows-App, Rückblick mit Modell und mit gespeicherter Vorhersage | Überschrift passt zur gewählten Quelle | ⬜ |

## MW-37 – E2E-Test TC-34.2 unter WebKit stabilisieren ([#80](https://github.com/UweHenker/MeinWetter/issues/80))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-37.1 | E2E | TC-34.2 in Chromium und iPhone/WebKit (CI) | Test wartet, bis das Tagesband die gemessene Diagrammbreite hat, und ist in beiden Projekten grün | ✅ Chromium 16.12.2026, WebKit in CI offen |

## MW-38 – Temperaturkurve der Vorhersage glätten ([#82](https://github.com/UweHenker/MeinWetter/issues/82))

| ID | Art | Schritte / Eingabe | Erwartetes Ergebnis | Status |
|---|---|---|---|---|
| TC-38.1 | Unit | `glatterPfad`/`glatterWert` mit 6 Punkten | Kurve geht durch jeden Stundenwert, Pfad besteht nur aus Bézier-Stücken (`C`), keine Strecken | ✅ 18.12.2026 |
| TC-38.2 | Unit | Reihe mit Spitzen, Plateaus und Tiefpunkten | Kurve bleibt zwischen zwei Stunden immer zwischen deren Werten (kein Überschießen), Hoch-/Tiefpunkte und Plateaus waagerecht | ✅ 18.12.2026 |
| TC-38.3 | Unit | Gerade, zwei Punkte, leer, ein Punkt, x außerhalb | Gerade bleibt Gerade, zwei Punkte = Strecke, Randfälle ohne Fehler | ✅ 18.12.2026 |
| TC-38.4 | E2E | Vorhersage mit Fixture, 1600 px | Temperaturlinie als glatte Kurve, Jetzt-Punkt sichtbar; TC-26.1 prüft, dass er auf der Kurve liegt | ✅ Chromium 18.12.2026 |
| TC-38.5 | Manuell | Vorhersage auf iPhone und Windows ansehen | Linie ohne Knicke, Lücken bei fehlenden Werten bleiben | ⬜ |
