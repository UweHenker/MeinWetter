# Arbeitsprotokoll – MeinWetter

Neueste Einträge oben. Pro Arbeitssitzung ein Eintrag nach der Vorlage am Ende.

---

## 14.12.2026 – Erste vollständige iPhone-Web-App (PWA)

**Bearbeitet:** MW-02 (#2), MW-03 (#3), MW-04 (#4), MW-05 (#5), MW-06 (#6, teilweise), MW-07 (#7), MW-08 (#8), MW-09 (#9), MW-10 (#10), MW-13 (#13, ohne Gerätetest), MW-14 (#14, vorbereitet). Branch `mw-02-datenquellen`.

Auf Wunsch („Web-App fürs iPhone“) wurden die Issues nicht einzeln, sondern in einem Zug umgesetzt.

**Erledigt**
- Cloud-Umgebung „meinwetter“ angelegt, in der die Hosts von Open-Meteo und Bright Sky freigegeben sind.
- Datenquellen geprüft und entschieden: `docs/adr/001-datenquellen.md`. Echte API-Antworten liegen als Fixtures in `tests/fixtures/`.
- `src/core`: Open-Meteo-Client (Vorhersage, Previous Runs, Historical Forecast, Geocoding), Bright-Sky-Client, Auswahl des Ist-Wetters (Station oder Modellanalyse), Vergleichs-Engine (Abweichung, Bias, MAE, RMSE, Maximum, Tageswerte, Niederschlag nass/trocken, Ampel, Klartext), Zeitzonen- und Sommerzeitlogik, HTTP-Client mit 15-Minuten-Cache.
- Oberfläche mit drei Tabs:
  - **Vorhersage**: aktuelles Wetter, 48 Stunden, Diagramm, 7 Tage.
  - **Rückblick**: Tag (gestern bis vor 7 Tagen), Vorlauf 1–3 Tage, Größe (Temperatur, Niederschlag, Wind), Bewertung mit Klartext, Diagramm (Vorhersage vs. Ist und Abweichungsbalken), Stundentabelle und Tageswerte, Datenquellen.
  - **Ort**: GPS, Ortssuche, Koordinaten, Favoriten (bis 10), Modellwahl, Wahl der Ist-Quelle.
- PWA: Manifest, App-Symbole (aus `public/icons/icon.svg`, `npm run icons`), Service Worker für den Offline-Start, letzte Vorhersage offline mit „Stand“. Safe Areas fürs iPhone.
- Hell- und Dunkelmodus, Darstellung ab 360 px geprüft (Screenshots).
- Deploy-Workflow für GitHub Pages (`.github/workflows/deploy.yml`). Er läuft erst, wenn Pages aktiviert und die Variable `PAGES_ENABLED=true` gesetzt ist.

**Entscheidungen**
- Ist-Wetter: Messstation über Bright Sky, wenn ≤ 25 km entfernt und ≥ 20 Stunden Daten vorliegen; sonst Modellanalyse mit Hinweis (ADR 001).
- Rückblick: gestern bis vor 7 Tagen. „Heute“ ist nicht wählbar, abweichend vom Issue-Text von MW-07, weil der Tag noch unvollständig ist.
- Routing über den URL-Hash (`#vorhersage`, `#rueckblick`, `#ort`), damit die App ohne Server-Konfiguration in jedem Unterordner läuft.
- Eigene SVG-Wettersymbole statt Icon-Bibliothek; keine externen Schriften (offline-fähig).
- Tests laufen nur gegen Fixtures, weil Open-Meteo die Anfragen pro IP begrenzt und die Cloud-IP geteilt ist.

**Testergebnisse**
- Unit: 63/63 grün, Zeilenabdeckung `src/core` 99,6 %.
- E2E (Chromium, lokal): 25/25 grün.
- E2E in der CI (Chromium + iPhone 15/WebKit): 49 grün, 1 übersprungen (Service-Worker-Offlinetest nur in Chromium).
- Der erste CI-Lauf fand zwei Probleme, die nur in WebKit auftreten:
  1. Auf der Ortsseite war die Seite 549 px statt 360 px breit, weil WebKit Auswahlfelder auf die Länge des längsten Optionstexts verbreitert. Behoben mit `grid-template-columns: minmax(0, 1fr)` und kürzeren Optionstexten.
  2. In WebKit kann Playwright Anfragen über den Service Worker nicht abfangen; die Tests liefen dadurch gegen die echten APIs. Behoben: Service Worker in den Tests blockiert, nur der Offline-Test erlaubt ihn.
- Abgedeckt: TC-02.1–02.4, TC-03.1–03.6, TC-04.1–04.6, TC-05.1–05.7, TC-06.1/06.2/06.5, TC-07.1–07.5, TC-08.1–08.5, TC-09.1–09.9, TC-10.1–10.7, TC-13.1/13.2. Details in `docs/TESTFAELLE.md`.
- Echte Daten Berlin, 13.12.2026, Vorhersage vom Vortag gegen Station Friedrichshain: mittlere Abweichung 0,6 °C, Tendenz +0,4 °C (zu warm), größte Abweichung +1,9 °C um 00:00.
- Alle 6 Modelle liefern Previous-Runs-Daten; ICON-D2 nur bis 2 Tage Vorlauf.

**Probleme / Offene Punkte**
- Hosting entschieden: Das Repo ist öffentlich, daher GitHub Pages (kostenlos) unter https://uwehenker.github.io/MeinWetter/. Die Variable `PAGES_ENABLED` entfällt. Einmalig muss in den Repo-Einstellungen die Pages-Quelle „GitHub Actions“ gewählt werden; das ist aus der Cloud-Umgebung nicht möglich.
- Manuelle Tests auf dem iPhone stehen aus (TC-03.7, TC-10.8, TC-13.4).
- Nicht umgesetzt aus MW-06: Einheiten °F und m/s (TC-06.3, TC-06.4).
- WebKit/iPhone-E2E läuft nur in der CI (TC-13.3). Lokal ist der Download von WebKit in der Cloud-Umgebung gesperrt.

**Nächste Schritte**
- Hosting festlegen und aktivieren, dann auf dem iPhone installieren und die manuellen Tests durchführen.
- Danach MW-11 (eigene Snapshots) und MW-12 (Statistik über 30 Tage, Modellvergleich).

---

## 12.12.2026 – MW-01: Projekt-Setup und CI

**Bearbeitet:** MW-01 (#1), Branch `mw-01-setup`

**Erledigt**
- Vite 8 + React 19 + TypeScript 6 (strict, `noUncheckedIndexedAccess`) eingerichtet.
- Struktur `src/core` (Fachlogik), `src/ui` (React), `tests/unit`, `tests/e2e`, `tests/fixtures`.
- Architekturregel per ESLint: `src/core` darf weder React noch `src/ui` importieren noch Browser-Globals (`window`, `document`, `localStorage`, `navigator`, `indexedDB` …) nutzen. Die Regel ist selbst automatisiert getestet.
- Vitest mit Abdeckungsschwelle für `src/core` (Zeilen 90 %), Testing Library für UI-Tests.
- Playwright 1.63 mit zwei Projekten: Chromium (Desktop) und iPhone 15 (WebKit).
- GitHub Actions `CI`: Formatierung → Lint → Typecheck → Unit-Tests mit Abdeckung → Build; danach E2E. Läuft bei jedem Push und PR.
- Erste Hilfsfunktion `formatNumber` (Dezimalkomma; fehlende Werte als „–“, nie 0) als Beispiel für `src/core`.
- README mit Schnellstart (5 Befehle).

**Entscheidungen**
- Vite 8 statt 7, weil das React-Plugin in der aktuellen Version Vite 8 voraussetzt.
- `@playwright/test` exakt auf 1.63.0 festgelegt (passend zur Browser-Installation der Cloud-Umgebung).
- Markdown-Dateien sind von Prettier ausgenommen, damit die Doku-Tabellen nicht umformatiert werden.

**Testergebnisse**
- TC-01.1 ✅ `npm ci` + `npm run build` nach Löschen von `node_modules`/`dist` → `dist/index.html` vorhanden
- TC-01.2 ✅ 8 Unit-Tests grün, Abdeckung `src/core` 100 %
- TC-01.3 ✅ E2E-Smoke lokal (Chromium) und in CI (Chromium + iPhone/WebKit) grün
- TC-01.4 ✅ automatisiert, 4 Prüfungen grün
- TC-01.5 ✅ Wegwerf-Branch `mw-01-ci-rottest` mit fehlschlagendem Test → CI-Lauf 48969888611 rot, E2E übersprungen
- CI-Lauf auf `mw-01-setup` (48969711010): beide Jobs grün

**Probleme / Offene Punkte**
- Der Wegwerf-Branch `mw-01-ci-rottest` konnte aus der Cloud-Umgebung nicht gelöscht werden (Proxy erlaubt kein Löschen von Branches) → bitte manuell auf GitHub löschen.
- WebKit ist in der Cloud-Umgebung nicht installiert; die iPhone-E2E-Tests laufen daher nur in der CI.
- Branch-Schutz für `main` (Merge nur mit grüner CI) muss in den GitHub-Einstellungen aktiviert werden.

**Nächste Schritte**
- MW-02 (Datenquellen-Spike): Dafür müssen die Hosts von Open-Meteo und Bright Sky in der Cloud-Umgebung freigegeben werden.

---

## 12.12.2026 – Projektstart, Entwicklungsplan

**Bearbeitet:** Planung (noch keine Issues umgesetzt)

**Erledigt**
- Repository verbunden (bisher nur README).
- Entwicklungsplan erstellt: `docs/ENTWICKLUNGSPLAN.md`.
- 6 Meilensteine (M0–M5) und 15 Issues (#1–#15) in GitHub angelegt, jedes mit Abnahmekriterien und Testfällen.
- Testfallkatalog `docs/TESTFAELLE.md` (81 Testfälle), Issue-Vorlage `.github/ISSUE_TEMPLATE/aufgabe.md`, `CLAUDE.md` mit Projektregeln.

**Entscheidungen**
- Vorhersage über die Open-Meteo Forecast API; die „Vorhersage von gestern“ kommt aus der Open-Meteo Previous Runs API.
- Als Ist-Wetter dienen bevorzugt DWD-Stationsmessungen (Bright Sky), mit Fallback auf die Open-Meteo Historical Forecast API (gekennzeichnet als Modellanalyse).
- Abweichung = Vorhersage − Ist.
- Technik: Vite + React + TypeScript, Logik framework-frei in `src/core`; iPhone zunächst als PWA.

**Testergebnisse**
- keine (noch kein Code)

**Probleme / Offene Punkte**
- Die Cloud-Entwicklungsumgebung blockiert derzeit `api.open-meteo.com`, `previous-runs-api.open-meteo.com`, `historical-forecast-api.open-meteo.com`, `geocoding-api.open-meteo.com` und `api.brightsky.dev`. Diese müssen für MW-02 und die Live-Tests freigegeben werden.
- Hosting und iPhone-Variante sind noch offen (MW-14, MW-15).

**Nächste Schritte**
- MW-01 (Setup und CI) und MW-02 (Datenquellen-Spike) parallel beginnen.

---

## Vorlage

```
## TT.MM.JJJJ – Kurztitel

**Bearbeitet:** MW-XX (#N), …

**Erledigt**
-

**Entscheidungen**
-

**Testergebnisse**
- TC-XX.Y ✅ / ❌ (Bemerkung)

**Probleme / Offene Punkte**
-

**Nächste Schritte**
-
```
