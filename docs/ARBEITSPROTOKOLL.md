# Arbeitsprotokoll – MeinWetter

Neueste Einträge oben. Pro Arbeitssitzung ein Eintrag nach der Vorlage am Ende.

---

## 18.12.2026 – MW-38: Temperaturkurve der Vorhersage glätten

**Bearbeitet:** MW-38 (Issue nach Freigabe), Branch `claude/project-thread-80g32c` (auf `main`)

**Erledigt**
- Neues Modul `src/core/glaettung.ts`: monotone kubische Interpolation nach Steffen. Die Kurve geht durch jeden Stundenwert und schießt nie darüber hinaus, Höchst- und Tiefstwerte bleiben echt.
- Vorhersage-Diagramm zeichnet die Temperatur als glatte Kurve statt als Polygonzug; Lücken bei fehlenden Werten bleiben.
- Jetzt-Punkt (MW-26) nimmt die Temperatur von der geglätteten Kurve und liegt damit weiter auf der Linie.
- Rückblick-Diagramm unverändert.

**Testergebnisse**
- TC-38.1–38.4 ✅, Unit 266/266, E2E Chromium 50/50, Lint, Prettier, Typecheck ✅.

**Probleme / Offene Punkte**
- TC-38.5 manuell auf iPhone/Windows.

**Nächste Schritte**
- Nach Freigabe Issue anlegen, pushen, PR direkt gegen `main`.

---

## 16.12.2026 – MW-37: E2E-Test TC-34.2 unter WebKit stabilisieren

**Bearbeitet:** MW-37 (#80, Folge aus MW-34), Branch `claude/mw-37-tagesband-test` (auf `main`)

**Erledigt**
- CI auf `main` war nach MW-34/MW-36 rot: TC-34.2 schlug nur im Projekt iPhone/WebKit fehl (Bandbreite 384 px statt > 982 px).
- Ursache: Das Rückblick-Diagramm startet mit 480 px und übernimmt die echte Breite per ResizeObserver; WebKit meldet sie gelegentlich erst nach dem ersten Zeichnen, der Test hat zu früh gemessen. Die App selbst korrigiert sich sofort.
- Test wartet jetzt per `expect.poll`, bis Band und Diagramm zusammenpassen.

**Testergebnisse**
- TC-37.1 Chromium ✅ (rueckblick.spec 9/9), Prettier ✅; WebKit läuft nur in der CI.

**Probleme / Offene Punkte**
- MSI-Build war trotz roter E2E grün (0.3.94).

**Nächste Schritte**
- Nach Freigabe Issue anlegen, pushen, PR direkt gegen `main`.

---

## 16.12.2026 – MW-36: Rückblick – Spaltenüberschrift an gewählten Vorlauf anpassen

**Bearbeitet:** MW-36 (#75, von Uwe freigegeben), Branch `claude/mw-36-vorlauf-spalte` (auf `main`)

**Erledigt**
- Spaltenüberschrift der Stundentabelle nennt denselben Vorlauf wie die Beschriftung (24/48/72 h); bei gespeicherter Vorhersage nur „Vorhersage“.
- `StundenTabelle` für Tests exportiert, weil die Oberfläche seit MW-18 nur 24 h bzw. 0 anbietet.
- Ticket um MW-Nummer und Testfälle ergänzt.

**Testergebnisse**
- TC-36.1 ✅, Unit 263/263, E2E Chromium 49/49, Lint, Prettier, Typecheck ✅.

**Probleme / Offene Punkte**
- TC-36.2 manuell unter Windows.

**Nächste Schritte**
- Nach Freigabe pushen, PR direkt gegen `main`, danach MSI.

---

## 16.12.2026 – MW-35: Rückblick – Windrichtung nicht als Böenrichtung anzeigen

**Bearbeitet:** MW-35 (#74, Nachkorrektur zu MW-28, von Uwe freigegeben), Branch `claude/mw-35-boeenrichtung` (auf `main`)

**Erledigt**
- Stundentabelle im Rückblick zeigt Pfeil und Himmelsrichtung nur noch bei „Wind“. Bei „Böen“ stehen nur die Werte, weil sich die stündliche Windrichtung nicht auf die maximale Böe der vorangehenden Stunde bezieht.
- Ticket um MW-Nummer und Testfälle ergänzt.

**Testergebnisse**
- TC-35.1, TC-35.2 ✅, Unit 262/262, E2E Chromium 49/49, Lint, Prettier, Typecheck ✅.

**Probleme / Offene Punkte**
- TC-35.3 manuell unter Windows.

**Nächste Schritte**
- Nach Freigabe pushen, PR direkt gegen `main`; danach MW-36 (#75).

---

## 16.12.2026 – MW-34: Wochentag im Rückblick

**Bearbeitet:** MW-34 (#76, neu angelegt nach Uwes Wunsch), Branch `claude/mw-34-rueckblick-wochentag` (auf `main`)

**Erledigt**
- Rückblick-Diagramm: Tagesband mit dem Wochentag zwischen Werte- und Abweichungsdiagramm, auf der Zeitachse zwischen den Y-Achsen; gleiche Darstellung und Hilfsfunktionen wie in der Vorhersage (MW-33).

**Testergebnisse**
- TC-34.1 ✅, TC-34.2 ✅, Unit 262/262, E2E Chromium 49/49, Lint, Prettier, Typecheck ✅.

**Probleme / Offene Punkte**
- TC-34.3 manuell unter Windows.

**Nächste Schritte**
- Nach Freigabe pushen, PR direkt gegen `main`, danach MSI.

---

## 16.12.2026 – MW-33: Wochentag unter den Stundenkacheln

**Bearbeitet:** MW-33 (#72, neu angelegt nach Uwes Wunsch mit Screenshot), Branch `claude/mw-33-tagesband` (auf `main`)

**Erledigt**
- Core: `wochentag()` (lang/kurz) und `tagesAbschnitte()` (zusammenhängende Stunden je Ortsdatum).
- Tagesband unter den Kacheln im selben Scrollbereich: je Tag ein Abschnitt genau unter seinen Kacheln, abwechselnd getönt, Wochentag ohne Datum. Der Name bleibt beim Scrollen am linken Rand sichtbar (`position: sticky`); bei einer einzelnen Kachel die Kurzform.
- Fehler behoben: Die Tageswechsel-Linie der Grafik erschien nur, wenn eine Spalte genau 00:00 war (fehlte z. B. bei 3 h ab 11:00). Jetzt zählt der Datumswechsel.

**Entscheidungen**
- Nur Wochentag, kein „Heute/Morgen“ und kein Datum, wie gewünscht.

**Testergebnisse**
- TC-33.1 bis TC-33.4 ✅, Unit 261/261, E2E Chromium 48/48, Lint, Prettier, Typecheck ✅.

**Probleme / Offene Punkte**
- TC-33.5 manuell unter Windows.

**Nächste Schritte**
- Nach Freigabe pushen, PR direkt gegen `main`, danach MSI.

---

## 16.12.2026 – MW-32: Genauigkeit und Info mit derselben Panelbreite

**Bearbeitet:** MW-32 (#70, neu angelegt nach Uwes Wunsch), Branch `claude/mw-32-panelbreite` (auf `main`)

**Erledigt**
- `.card.genauigkeit` und `.card.info` haben dieselbe Höchstbreite wie der Rückblick (69,75rem = Vorhersage-Panel bei 16 Spalten).

**Testergebnisse**
- TC-32.1 ✅, Unit 258/258, E2E Chromium 47/47, Lint, Prettier, Typecheck ✅.

**Probleme / Offene Punkte**
- TC-32.2 manuell unter Windows.

**Nächste Schritte**
- Nach Freigabe pushen, PR direkt gegen `main`, danach MSI.

---

## 16.12.2026 – MW-31: Vorhersage- und Rückblick-Panel schmaler

**Bearbeitet:** MW-31 (#68, neu angelegt nach Uwes Wunsch mit Screenshot), Branch `claude/project-thread-7s78eq` (auf `main`)

**Erledigt**
- `.card.vorhersage` ist, sobald die Grafik da ist, nur so breit wie die Spalte aus Grafik und Tagesliste (`width: fit-content`, höchstens 100 %). Die übrigen Inhalte haben `contain: inline-size` und brechen innerhalb um.
- Ohne Grafik (Laden, Fehler, Hinweise) greift die Regel nicht (`:has(> .vorhersage-spalte)`), das Panel bleibt voll breit.
- Rückblick (Uwes Ergänzung): Panel höchstens 69,75rem breit, genau wie das Vorhersage-Panel im 3-Stunden-Raster; das Diagramm nutzt die Breite. Die Stundentabelle läuft nicht mehr über die ganze Breite, die Spalten rücken zusammen.

**Entscheidungen**
- Rechter Rand = Innenabstand des Panels hinter der rechten Y-Achse; die linke Kante bleibt unverändert.
- Rückblick mit fester Höchstbreite statt dynamisch, weil die Seiten getrennt sind; der Wert entspricht dem Vorhersage-Panel bei 16 Spalten.

**Testergebnisse**
- TC-31.1 bis TC-31.3 ✅, Unit 258/258, E2E Chromium 46/46, Lint, Prettier, Typecheck ✅.

**Probleme / Offene Punkte**
- TC-31.4 manuell unter Windows.

**Nächste Schritte**
- Nach Freigabe pushen, PR direkt gegen `main`, danach MSI.

---

## 16.12.2026 – MW-28: Windrichtung und -stärke in Vorhersage und Rückblick

**Bearbeitet:** MW-28 (#66, neu angelegt nach Uwes Wunsch), auf MW-30 aufgesetzt

**Erledigt**
- Vorhersage: neue Komponente `WindAnzeige` in jeder Stundenkachel (Pfeil in Zugrichtung, Stärke in der gewählten Einheit, Himmelsrichtung); Legende erklärt Einheit und Pfeil. Kacheln haben `min-width: 0`, damit Inhalt die Spalten nie verschiebt.
- Rückblick: `Windrichtung` (Core) und `richtungen` an Vorhersage von gestern und Ist-Wetter. Previous Runs fragt `wind_direction_10m_previous_dayN` mit ab, die Modellanalyse `wind_direction_10m`, Bright Sky liefert `wind_direction` schon.
- Rückblick-Tabelle zeigt bei Wind und Böen die Richtung hinter Vorhersage- und Ist-Wert.

**Entscheidungen**
- Richtung ist keine Vergleichsgröße (keine Abweichung), deshalb getrennt von der Zeitreihe.
- Ratenlimits: keine zusätzlichen Abrufe; Open-Meteo-Anfragen haben 5 statt 4 Variablen und bleiben bei Gewicht 1 (TC-28.5).
- Gespeicherte Vorhersagen (Snapshots) enthalten keine Richtung; dort bleibt die Spalte ohne Pfeil.

**Testergebnisse**
- TC-28.1 bis TC-28.6 ✅, Unit 258/258, E2E Chromium 43/43, Lint, Prettier, Typecheck ✅.

**Probleme / Offene Punkte**
- TC-28.7 manuell unter Windows.
- PR 62 und 64 (MW-29, MW-30) waren gestapelt und landeten in ihren Basis-Branches; PR 65 bringt sie nach `main`. Künftig PRs nur direkt gegen `main`.

**Nächste Schritte**
- Nach dem Merge von PR 65 auf `main` aufsetzen, pushen (nach Freigabe), PR öffnen, MSI.

---

## 16.12.2026 – MW-30: Nachts Mond statt Sonne in den Stundenkacheln

**Bearbeitet:** MW-30 (#63, neu angelegt nach Uwes Fehlermeldung mit Screenshot), lokal auf MW-29 aufgesetzt

**Erledigt**
- `istNacht()` (Core): Stunde vor Sonnenaufgang oder ab Sonnenuntergang ihres Tages, Vergleich in Ortszeit.
- `wetterbild(code, nacht)`: nachts 🌙 für klar/überwiegend klar, ☁️ für teils bewölkt, 🌧️ statt 🌦️ bei Niesel/Regen/Schauern. Texte bleiben gleich.
- Stundenkacheln und Jetzt-Anzeige nutzen die Nachtsymbole; die Tagesliste bleibt bei Tagsymbolen.

**Entscheidungen**
- Tag/Nacht aus den Sonnenzeiten der Tagesvorhersage statt aus Open-Meteos `is_day`: keine zusätzliche Variable, keine Änderung an der Anfrage, funktioniert auch mit gespeicherten Offline-Daten. Ratenlimits unverändert.
- Kein Mond-hinter-Wolke-Emoji verfügbar, deshalb ☁️ für „teilweise bewölkt“ nachts.

**Testergebnisse**
- TC-30.1 bis TC-30.4 ✅, Unit 252/252, E2E Chromium 43/43, Lint, Prettier, Typecheck ✅.

**Probleme / Offene Punkte**
- TC-30.5 manuell unter Windows am Abend.

**Nächste Schritte**
- Nach Freigabe pushen, PR auf MW-29 aufbauend; nach dem Merge MSI aus `main`.

---

## 16.12.2026 – MW-29: Tagesliste rechtsbündig an der rechten Y-Achse

**Bearbeitet:** MW-29 (#61, neu angelegt nach Uwes Wunsch mit Screenshot), lokal auf MW-27 aufgesetzt

**Erledigt**
- Grafik, Legende und Tagesliste stehen in einer gemeinsamen Spalte `.vorhersage-spalte` (`width: fit-content`, höchstens 100 %). Ihre Breite bestimmt allein der Grafikrahmen mit beiden Achsen; die übrigen Kinder haben `contain: inline-size` und füllen die Spalte.
- Dadurch enden Temperaturen und „mm · %“ der Tageszeilen an der rechten Kante der Niederschlagsachse statt am Fensterrand. Bei schmalem Fenster scrollt die Grafik wie bisher, die Liste endet am Grafikrahmen.

**Entscheidungen**
- Bezug ist die rechte Kante der Achsenspalte (Kante der Grafik mit Achse), nicht die einzelnen Beschriftungen, deren Breite mit dem Wert schwankt.
- MW-29 vor MW-28 (Wind) umgesetzt, weil es klein ist; MW-28 liegt lokal in Arbeit.

**Testergebnisse**
- TC-29.1 ✅, TC-29.2 ✅, Unit 248/248, E2E Chromium 43/43, Lint, Prettier, Typecheck ✅.

**Probleme / Offene Punkte**
- TC-29.3 manuell unter Windows.

**Nächste Schritte**
- Nach dem Merge von MW-27 pushen, PR öffnen, danach MSI aus `main`.

---

## 16.12.2026 – MW-27: Y-Achsen im Rückblick-Diagramm

**Bearbeitet:** MW-27 (#59, neu angelegt nach Uwes Wunsch), Branch `claude/project-thread-7s78eq`

**Erledigt**
- Werte-Diagramm: Y-Achse links und rechts mit Einheit und schöner Teilung (`achsenTeilung`), Hilfslinien.
- Abweichungs-Diagramm: Y-Achse links und rechts „± Einheit“, symmetrisch um 0, Werte mit Vorzeichen; „+ zu hoch“/„− zu niedrig“ bleiben als dezenter Hinweis.
- Diagramm wird in der gemessenen Breite gezeichnet (ResizeObserver), damit die Schrift bei allen Fensterbreiten 11 px bleibt (vorher skalierte sie mit, im Querformat sehr groß).

**Entscheidungen**
- „Zwei Y-Achsen wie bei der Vorhersage“ umgesetzt als Achse links und rechts an beiden Diagrammen; die Abweichung hat eine eigene Achse, weil sie eine andere Skala hat als die Werte.

**Testergebnisse**
- TC-27.1 ✅, Unit 248/248, E2E Chromium 41/41, Lint, Prettier, Typecheck ✅.

**Probleme / Offene Punkte**
- TC-27.2 manuell unter Windows.

**Nächste Schritte**
- Review und Merge durch Uwe, danach MSI aus `main`.

---

## 16.12.2026 – MW-26: Jetzt-Markierung auf der Temperaturkurve

**Bearbeitet:** MW-26 (#57, neu angelegt nach Uwes Wunsch), Branch `claude/project-thread-7s78eq`

**Erledigt**
- `jetztPunkt()` in `Diagramm.tsx`: x-Position zwischen erster und zweiter Spalte nach der Uhrzeit, Temperatur linear interpoliert; funktioniert im 1-, 2- und 3-Stunden-Raster.
- Punkt (orange, weißer Rand) mit gestrichelter senkrechter Linie und Beschriftung „Jetzt x,x °C“. Er wandert mit der automatischen Aktualisierung alle 5 Minuten.

**Entscheidungen**
- Die Temperatur am Punkt ist zwischen zwei Modellstunden interpoliert (wie die Linie selbst); ohne Wert in der ersten Spalte kein Punkt.

**Testergebnisse**
- TC-26.1 bis TC-26.3 ✅, Unit 247/247, E2E Chromium 41/41, Lint, Prettier, Typecheck ✅.

**Probleme / Offene Punkte**
- TC-26.4 manuell unter Windows.

**Nächste Schritte**
- Review und Merge durch Uwe, danach MSI aus `main`.

---

## 15.12.2026 – MW-25: Rechte Y-Achse direkt an der Grafik

**Bearbeitet:** MW-25 (#55, neu angelegt nach Uwes Rückmeldung zu 0.3.72), Branch `claude/project-thread-7s78eq`

**Erledigt**
- Ursache: Der Scrollbereich zwischen den Achsen wuchs auf die volle Breite (`flex: 1 1 auto`). Bei wenigen Spalten (Raster 3 h, breites Fenster) stand die rechte Achse deshalb weit neben der Grafik. Jetzt `flex: 0 1 auto`: nicht wachsen, bei Platzmangel schrumpfen und scrollen.
- Überschrift „· alle 3 Stunden“ statt „· alle 3 stunden“.

**Testergebnisse**
- TC-25.1 und TC-25.2 ✅, Unit 245/245, E2E Chromium 40/40, Lint, Prettier, Typecheck ✅.

**Probleme / Offene Punkte**
- TC-25.3 manuell unter Windows.

**Nächste Schritte**
- Review und Merge durch Uwe, danach MSI aus `main`.

---

## 15.12.2026 – MW-24: Zeitraster der x-Achse

**Bearbeitet:** MW-24 (#53, neu angelegt nach Uwes Wunsch), Branch `claude/project-thread-7s78eq`

**Erledigt**
- Einstellung „Zeitraster“ (Stündlich, Alle 2 Stunden, Alle 3 Stunden), gespeichert mit den übrigen Einstellungen, Standard stündlich.
- `imRaster()` in `src/core/vorhersage/ansicht.ts`; Grafik, Achsen und Kacheln nutzen dieselbe Auswahl, die Jetzt-Anzeige bleibt bei der aktuellen Stunde. Überschrift nennt das Raster.

**Entscheidungen**
- Nebenbei: Die CI auf `main` nach dem Merge von MW-23 war rot. Der Property-Test der Achsenteilung fand einen Rundungsfehler am oberen Rand (max = 5,000000001). Behoben mit kleinerer Toleranz und Regressionstest (eigener Commit).
- Gezeigt werden die Werte der jeweiligen Stunde (wie in Wetter-Apps üblich), nicht Mittel oder Summen über 2 bzw. 3 Stunden. So bleiben Kachel „mm“ und Achse „mm/h“ gleich bedeutend.

**Testergebnisse**
- TC-24.1 bis TC-24.4 ✅, Unit 245/245, E2E Chromium 38/38, Lint, Prettier, Typecheck ✅.

**Probleme / Offene Punkte**
- TC-24.5 manuell unter Windows.

**Nächste Schritte**
- Review und Merge durch Uwe, danach MSI aus `main`.

---

## 15.12.2026 – MW-23: Y-Achsen für Temperatur und Niederschlag

**Bearbeitet:** MW-23 (#51, neu angelegt nach Uwes Test von 0.3.67), Branch `claude/project-thread-7s78eq`

**Erledigt**
- Rückmeldung zu 0.3.67 (MW-21/MW-22): Querformat, Version und Aktualisierung passen; es fehlten beschriftete Y-Achsen.
- `src/core/achse.ts`: schöne Achsenteilung (1, 2, 2,5, 5 × 10^n), Property-Test mit fast-check.
- Grafik: feste Achse links (Temperatur, °C/°F) und rechts (Niederschlag, mm/h ab 0) neben dem Scrollbereich; Hilfslinien auf Höhe der Temperatur-Teilstriche; Balken nutzen die volle Höhe der rechten Achse. Min/Max-Beschriftung an der Linie entfällt (Achse ersetzt sie). Legende nennt Einheit und Achse.

**Testergebnisse**
- TC-23.1 bis TC-23.3 ✅, Unit 242/242, E2E Chromium 37/37 (TC-05.3, TC-20.2, TC-21.5 weiter grün), Lint, Prettier, Typecheck ✅.

**Probleme / Offene Punkte**
- TC-23.4 manuell unter Windows.

**Nächste Schritte**
- Review und Merge durch Uwe, danach MSI aus `main`.

---

## 15.12.2026 – MW-22: Automatische Aktualisierung alle 5 Minuten

**Bearbeitet:** MW-22 (#48, neu angelegt nach Uwes Wunsch), Branch `claude/project-thread-7s78eq-mw-22` (baut auf MW-21 auf)

**Erledigt**
- Vorhersage-Ansicht lädt alle 5 Minuten neu, nur bei sichtbarer Seite; nach Rückkehr in den Vordergrund sofort, wenn ≥ 5 min vergangen. Kein Ladeindikator, bei Fehlern bleiben die Daten stehen.
- HTTP-Client: neue Option `maxAlterMs` je Anfrage, damit der 15-min-Cache die Aktualisierung nicht blockiert. Die automatische Aktualisierung verlangt eine Antwort jünger als 1 min.
- Anzeige „Aktualisiert HH:MM Uhr · automatisch alle 5 Minuten“ (Ortszeit des Standorts).

**Entscheidungen**
- Nur die Vorhersage wird automatisch aktualisiert, nicht Rückblick und Genauigkeit (Messwerte ändern sich stündlich, Bright Sky schonen). Höchstens 12 Abrufe pro Stunde und Fenster, weit unter dem Open-Meteo-Limit.

**Testergebnisse**
- TC-22.1 bis TC-22.4 ✅, Unit 237/237, E2E Chromium 37/37, Lint, Prettier, Typecheck ✅.

**Probleme / Offene Punkte**
- TC-22.5 manuell unter Windows.

**Nächste Schritte**
- Nach MW-21 mergen, dann MSI aus `main`.

---

## 15.12.2026 – MW-21: Versionsanzeige, Querformat, Version 0.3

**Bearbeitet:** MW-21 (#47, neu angelegt nach Uwes Wunsch mit Screenshots der Windows-App), Branch `claude/project-thread-7s78eq`

**Erledigt**
- Uwes Screenshots zeigen noch das Layout vor MW-20. Wahrscheinliche Ursache: Der Service Worker lieferte die alte, zwischengespeicherte App aus, oder es lief noch das alte MSI. Jetzt lädt die Seite nach einem Service-Worker-Update einmal selbst neu, und die Version steht sichtbar unter der Überschrift.
- `scripts/version.mjs`: Major.Minor aus `package.json` (jetzt 0.3.0), dritte Stelle = Anzahl der Commits. Genutzt von Vite (App, `version.json`), `installer/windows/build.ps1` und `installer/macos/build.sh`. Alle Workflows checken mit `fetch-depth: 0` aus.
- Querformat ab 64rem Breite: App bis 112rem breit, Standort und Einstellungen links (22rem), Ansicht rechts. Schmale Ansicht unverändert. Manifest `orientation: any`.
- Grafik und Kacheln im Querformat zusätzlich per E2E auf gleiche x-Achse geprüft.

**Entscheidungen**
- Commit-Anzahl statt Build-Nummer der CI: gleich für alle Workflows und lokal reproduzierbar, steigt monoton (MSI-Upgrade funktioniert).

**Testergebnisse**
- TC-21.1 bis TC-21.5 ✅, Unit 233/233, E2E Chromium 37/37, Lint, Prettier und Typecheck ✅. WebKit/iPhone läuft in der CI.

**Probleme / Offene Punkte**
- TC-21.6 manuell unter Windows.

**Nächste Schritte**
- Review und Merge durch Uwe, danach MSI aus `main`.

---

## 14.12.2026 – MW-20: Stundenkacheln synchron zur Grafik

**Bearbeitet:** MW-20 (#45, neu angelegt nach Uwes Meldung mit Screenshot), Branch `claude/project-thread-7s78eq`

**Erledigt**
- Ursache gefunden: kein Zeitzonenfehler. Grafik und Kacheln zeigen dieselben 48 Stunden (Ortszeit), aber die Grafik war auf die Kartenbreite gestaucht (ca. 22 px je Stunde), die Kacheln ca. 62 px breit und separat scrollbar. Stunde 06:00 der Grafik stand deshalb über der Kachel 00:00.
- Grafik und Kacheln liegen jetzt in einem gemeinsamen Scrollbereich mit gleicher Spaltenbreite (`SPALTE` = 62 px, CSS-Variable `--spalte`).
- Grafik: Tageswechsel als gestrichelte Linie, Höchst- und Tiefstwert an der Linie beschriftet (statt fester Achse links), Uhrzeiten kommen aus den Kacheln. Legende unter dem Scrollbereich.

**Testergebnisse**
- TC-20.1 ✅ (Unit), TC-20.2 ✅ (E2E Chromium), alle Unit-Tests 231/231, E2E Chromium 34/34, Lint und Prettier ✅. WebKit/iPhone läuft in der CI.

**Probleme / Offene Punkte**
- TC-20.3 manuell auf dem iPhone.

**Nächste Schritte**
- Review und Merge durch Uwe.

---

## 13.12.2026 – Version 0.2.0 und Installationspakete

**Bearbeitet:** Release 0.2.0 nach MW-08, MW-10 bis MW-15 und MW-18, Branch `claude/project-thread-15d48h-release-0.2.0`

**Erledigt**
- Version in `package.json` auf 0.2.0 angehoben (MSI-Produktversion, DMG-Bundle-Version, Info-Seite). Das höhere MSI ersetzt eine installierte 0.1.0 automatisch.
- README um Funktionsübersicht, DMG und iPhone-App ergänzt.
- DMG (Universal) und MSI aus `main` über die Workflows „DMG“ und „MSI“ gebaut.

**Testergebnisse**
- Siehe Workflows „CI“, „MSI“ und „DMG“ auf `main`.

**Probleme / Offene Punkte**
- Manuelle Tests: TC-10.8, TC-13.4, TC-15.1, TC-15.3, TC-16.x/TC-17.8 auf echten Geräten.
- Cloudflare-Secrets für das Deployment (MW-14).

**Nächste Schritte**
- Installation auf Windows und MacBook prüfen.
## 13.12.2026 – MW-18: Ohne gefühlte Temperatur, Rückblick auf 2 Tage

**Bearbeitet:** MW-18 (#40, neu angelegt nach Uwes Wunsch), Branch `claude/project-thread-15d48h-mw-18`

**Erledigt**
- Vorhersage: „gefühlt …“ in der Jetzt-Anzeige entfernt.
- Rückblick: Tagesauswahl nur noch „Gestern“ und „Vorgestern“; Vorlauf fest 24 Stunden (Auswahl entfernt); Spalten „Vorhersage (24 h vorher)“, „Ist (gemessen)“, „Abweichung“; kurze Erklärung statt der Vorlauf-Hilfe.

**Entscheidungen**
- Der Core (`fetchPastForecast`) unterstützt weiter Vorlauf 1–3 und 7 Tage zurück; die Einschränkung liegt nur in der Oberfläche.

**Testergebnisse**
- TC-18.1 bis TC-18.4 ✅ (Unit, E2E Chromium 33/33)

**Probleme / Offene Punkte**
- keine

**Nächste Schritte**
- Version 0.2.0, DMG und MSI bauen.

---

## 13.12.2026 – MW-15: iPhone-App mit Capacitor (ADR und Prototyp)

**Bearbeitet:** MW-15 (#15), Branch `claude/project-thread-15d48h-mw-15`

**Erledigt**
- ADR 002: PWA, Capacitor und SwiftUI nach Aufwand, Wiederverwendung, Widgets, Hintergrund, Mitteilungen, Kosten und Wartung verglichen; entschieden für Capacitor.
- Capacitor 9.2 eingerichtet (`capacitor.config.ts`, App-ID `de.henker.meinwetter`), Xcode-Projekt `ios/` mit Swift Package Manager erzeugt, Standort-Begründung in `Info.plist`, Region Deutsch, App-Symbol 1024 px aus dem MeinWetter-Symbol.
- Skripte `npm run ios:sync` und `npm run ios:open`; Workflow `iOS` baut die App auf `macos-latest` für den Simulator, startet sie und lädt einen Screenshot hoch.

**Entscheidungen**
- Capacitor statt SwiftUI: eine Codebasis, identische Vergleichswerte per Konstruktion, native Erweiterungen (Widget, Mitteilungen) bleiben möglich.
- Der Workflow `iOS` läuft nur bei Änderungen an `ios/` bzw. der Capacitor-Konfiguration und manuell (macOS-Minuten).

**Testergebnisse**
- TC-15.2 ✅ (derselbe Code; Vitest TC-09.1)
- TC-15.1 ⬜ (Simulator-Build im Workflow, Ablauf manuell), TC-15.3 ⬜ (manuell)
- Lint, Typecheck, Formatierung, Unit-Tests grün

**Probleme / Offene Punkte**
- Die Capacitor-CLI braucht Node.js ≥ 24; in der Cloud per `npx -p node@24` ausgeführt.
- Auf dem eigenen iPhone ohne Developer Program nur 7 Tage gültige Signatur.

**Nächste Schritte**
- Auf dem MacBook: `npm run ios:sync`, `npm run ios:open`, im Simulator und auf dem iPhone testen.

---

## 13.12.2026 – MW-14: Info-Seite und Deployment (Cloudflare Pages)

**Bearbeitet:** MW-14 (#14), Branch `claude/project-thread-15d48h-mw-14`

**Erledigt**
- Hosting entschieden: Cloudflare Pages (Entscheidung von Uwe am 13.12.2026).
- Workflow `Deploy`: läuft nur nach erfolgreicher CI eines Pushs auf `main` (oder manuell), baut mit `VITE_COMMIT`, legt das Pages-Projekt bei Bedarf an, veröffentlicht mit `wrangler pages deploy` und prüft danach `version.json` (Commit = `GITHUB_SHA`) sowie `/`, `/rueckblick`, `/genauigkeit`, `/info` und das Manifest auf HTTP 200. Ohne Secrets wird mit Hinweis übersprungen.
- `public/_headers` für Cloudflare: Service Worker und `index.html` ohne Cache, Assets unveränderlich, `nosniff`, `Permissions-Policy` (nur Standort).
- Build schreibt `version.json` (Version aus `package.json`, Commit); die neue Seite „Info“ (`/info`) zeigt Version, Commit, Datenquellen mit Lizenzen (Open-Meteo CC BY 4.0, DWD über Bright Sky) und den Datenschutzhinweis.

**Entscheidungen**
- SPA-Fallback: Cloudflare Pages liefert ohne `404.html` automatisch `index.html` für Deep-Links; keine `_redirects` nötig.

**Testergebnisse**
- TC-14.2 ✅ (Workflow-Bedingung), TC-14.4 ✅ lokal (E2E); TC-14.1 und TC-14.3 ⬜ bis die Secrets gesetzt sind
- Unit-Tests 229/229; E2E Chromium 33/33

**Probleme / Offene Punkte**
- Uwe muss bei Cloudflare ein Konto anlegen und die Secrets `CLOUDFLARE_API_TOKEN` und `CLOUDFLARE_ACCOUNT_ID` im Repository hinterlegen; danach „Deploy“ einmal manuell starten.

**Nächste Schritte**
- MW-13 TC-13.4 auf dem iPhone über die neue HTTPS-Adresse; MW-15.

---

## 13.12.2026 – MW-12: Genauigkeitsstatistik und Modellvergleich

**Bearbeitet:** MW-12 (#12), Branch `claude/project-thread-15d48h-mw-12`

**Erledigt**
- `src/core/genauigkeit`: `ladeGenauigkeit(http, ort, { zeitraum: 7 | 30, wahl, speicher })`. Ein Request an die Previous Runs API für alle Modelle im Gebiet und alle fehlenden Tage (`models=a,b,c`, Vorlauf 1, Temperatur und Niederschlag), ein Request an Bright Sky für den ganzen Zeitraum (`date` bis `last_date`), höchstens ein weiterer an die Historical Forecast API für Tage ohne brauchbare Messung.
- Tagesstatistik je Modell (n, Summe, Betrags- und Quadratsumme, Regen richtig) wird in `localStorage` zwischengespeichert; beim nächsten Öffnen werden nur fehlende Tage geladen. Tage ohne Ist-Daten werden nicht gespeichert, ausgelassen und angezeigt.
- Neue Seite „Genauigkeit“ (`/genauigkeit`): Zeitraum 7/30 Tage, Rangliste nach Temperatur-MAE mit Bias, „Regen richtig“ und n (Tage/Stunden), Hinweise zu ausgelassenen Tagen und Modellanalyse, Verlauf des Tages-MAE für ein wählbares Modell.
- `parseBrightSky` kann alle Tage einer Bereichsabfrage übernehmen; Live-Tests für MW-08 und MW-12 ergänzt.

**Entscheidungen**
- Verglichen werden alle sechs Modelle der Einstellungen, soweit sie den Ort abdecken (Berlin: 6, weltweit mindestens 3).
- Spaltennamen bei mehreren Modellen: `<variable>_<modell>` (Open-Meteo-Konvention). In der Cloud war die API am 13.12. wegen des Tageskontingents gesperrt (HTTP 429); der Live-Test `MW-12 ladeGenauigkeit` prüft das gegen die echte API.

**Testergebnisse**
- TC-12.1 bis TC-12.4 ✅ (Unit; E2E Chromium mit synthetischen Daten: 30 Tage × 6 Modelle mit 2 Requests, zweites Öffnen ohne Request)
- Unit-Tests 228/228; Abdeckung `src/core` über den Schwellen; E2E Chromium 32/32 inklusive axe
- Live-Test MW-12 ⬜ (Open-Meteo-Kontingent in der Cloud erschöpft)

**Probleme / Offene Punkte**
- Live-Bestätigung des Modell-Zusatzes in der Previous Runs API steht aus (`npm run test:live` vom eigenen Rechner).

**Nächste Schritte**
- MW-14 (Cloudflare Pages, Info-Seite), MW-15 (ADR iPhone-App).

---

## 13.12.2026 – MW-11: Eigene Vorhersage-Snapshots

**Bearbeitet:** MW-11 (#11), Branch `claude/project-thread-15d48h-mw-11`

**Erledigt**
- `src/core/snapshots`: Snapshot = die nächsten 48 Stunden (Temperatur, Niederschlag, Wind, Böen) einer angezeigten Vorhersage mit Abrufzeitpunkt, Ort und Modell. Speichern höchstens einmal pro Stunde je Ort und Modell; Bereinigung nach 30 Tagen; Export als CSV (Kopfzeile, eine Zeile je Stunde, fehlende Werte leer) und JSON. Speicher-Schnittstelle `SnapshotSpeicher` (DOM-frei), Implementierung mit IndexedDB in `src/ui/snapshotDb.ts`.
- Die Vorhersage-Ansicht speichert nach jedem erfolgreichen Abruf automatisch einen Snapshot; die App bereinigt beim Start.
- Rückblick: Auswahl „Vorhersage“ mit „Modelllauf mit Vorlauf“ und „Meine gespeicherte Vorhersage vom TT.MM., HH:MM Uhr (Modell)“. Die Auswahl erscheint nur, wenn für den Tag ein Snapshot existiert, der vor Ende des Tages abgerufen wurde.
- Neue Karte „Meine gespeicherten Vorhersagen“ mit Anzahl und Export-Knöpfen.

**Entscheidungen**
- Drosselung über den Abstand zum letzten Snapshot (60 min) statt über volle Stunden, damit zwei Abrufe um 14:59 und 15:01 nicht zwei Snapshots ergeben.
- Ohne IndexedDB (z. B. gesperrt) nutzt die App einen flüchtigen Speicher; Fehler beim Speichern werden ignoriert.

**Testergebnisse**
- TC-11.1 bis TC-11.4 ✅ (Unit mit Map und fake-indexeddb, E2E Chromium)
- Unit-Tests 218/218 grün; Lint, Typecheck, Formatierung grün; E2E Chromium 30/30

**Probleme / Offene Punkte**
- keine

**Nächste Schritte**
- MW-12: Genauigkeitsstatistik über 7/30 Tage.

---

## 13.12.2026 – MW-13: PWA (Home-Bildschirm und Offline)

**Bearbeitet:** MW-13 (#13), Branch `claude/project-thread-15d48h-mw-13`

**Erledigt**
- `vite-plugin-pwa` 2.0 (generateSW): Web-App-Manifest (Name, `display: standalone`, Themenfarbe, Icons 192/512 und maskierbar 512), Service Worker mit App-Shell im Precache und `navigateFallback` für `/rueckblick`.
- Icons als SVG nachgebaut (Sonne und Wolke wie beim MSI/DMG) und als PNG gerendert, `apple-touch-icon` 180 px; `index.html` mit `theme-color`, `apple-mobile-web-app-*` und `viewport-fit=cover` (Safe Areas waren bereits per `env(safe-area-inset-*)` berücksichtigt).
- Offline: Nach jedem erfolgreichen Abruf wird die Vorhersage samt Zeitpunkt lokal gespeichert (`src/core/vorhersage/offline.ts`). Ohne Netz zeigt die Vorhersage-Ansicht diese mit „Offline“-Hinweis und „Stand: TT.MM., HH:MM Uhr“.
- Windows/macOS-Starter: `.webmanifest` wird als `application/manifest+json` ausgeliefert (wegen `nosniff`), Go-Test ergänzt.

**Entscheidungen**
- Die Vorhersage cacht die App selbst (localStorage) statt der Service Worker: So weiß die Oberfläche, dass die Daten alt sind, und kann „Stand“ anzeigen.
- Statusleiste `default`: Inhalte liegen nie unter Statusleiste oder Dynamic Island.

**Testergebnisse**
- TC-13.1 ✅, TC-13.2 ✅ (E2E Chromium), TC-13.3 läuft in der CI (WebKit), TC-13.4 ⬜ (manuell auf dem iPhone, braucht die HTTPS-Adresse aus MW-14)
- Unit-Tests grün; Lint, Typecheck, Formatierung grün; E2E Chromium 28/28; `go test` grün

**Probleme / Offene Punkte**
- Lighthouse-Prüfung erst gegen die gehostete Version (MW-14).

**Nächste Schritte**
- MW-11 (Snapshots), MW-12 (Genauigkeit), MW-14 (Cloudflare Pages).

---

## 13.12.2026 – MW-10: Rückblick-Ansicht

**Bearbeitet:** MW-10 (#10), Branch `claude/project-thread-15d48h-mw-10`

**Erledigt**
- Navigation „Vorhersage“ / „Rückblick“ mit eigenem Mini-Router (History-API, `src/ui/router.ts`); `/rueckblick` funktioniert auch als Direktaufruf.
- `src/core/rueckblick`: `vergleichsStunden()` verbindet Vorhersage von gestern und Ist-Wetter je UTC-Stunde; Kennzahlen je Größe, Ampelschwellen je Größe, Bewertung („zu warm“, „zu kalt“, „ziemlich genau“) und Klartext; Umrechnung von Werten und Differenzen in °F bzw. m/s (Differenzen ohne 32-°F-Versatz); Abweichung immer mit Vorzeichen („+0,3“, „−1,2“, „±0,0“).
- Ansicht „Rückblick“ (ersetzt die Karte „Vorhersage von gestern“): Tag, Vorlauf, Größe; Umschalter „Stündlich“ / „Tageszusammenfassung“ ohne neuen Abruf; Kennzahlenkarte mit Ampel, Klartext, MAE, Bias, größter Abweichung (mit Uhrzeit), Anzahl Stunden und bei Niederschlag „Regen richtig“; Diagramm mit Linien (Niederschlag: Balken) und Abweichungsbalken mit „+ zu hoch“ / „− zu niedrig“ an der Achse; Stundentabelle Zeit | Vorhersage | Ist | Abweichung; Tagestabelle mit Tmax, Tmin, Tmittel, Niederschlagssumme, Wind- und Böenmaximum; Ist-Quelle mit Hinweisen.
- Das Ist-Wetter wird nach der Vorhersage geladen, damit Zeitzone und Höhe des Ortes aus der Modellantwort stammen.

**Entscheidungen**
- Ampel: Temperatur < 1 / ≤ 2,5 K (MW-09), Niederschlag 0,2 / 0,5 mm/h, Wind 5 / 10 km/h, Böen 8 / 15 km/h (MAE).
- „Ziemlich genau“ bei |Bias| unter 0,3 K (Temperatur), 0,05 mm/h, 1 km/h (Wind) bzw. 2 km/h (Böen).

**Testergebnisse**
- TC-10.1 bis TC-10.7 ✅ (Unit und E2E Chromium); TC-10.8 ⬜ (manuell mit echtem Standort)
- Unit-Tests grün; Lint, Typecheck, Formatierung grün; E2E Chromium 26/26 grün inklusive axe (hell/dunkel) für Rückblick stündlich und Tagesansicht
- Screenshot im iPhone-15-Format geprüft

**Probleme / Offene Punkte**
- TC-10.8 (Plausibilität gegen echte Messwerte) nur manuell möglich.

**Nächste Schritte**
- MW-13 (PWA), danach MW-11 und MW-12.

---

## 13.12.2026 – MW-08: Ist-Wetter (DWD-Messwerte mit Fallback)

**Bearbeitet:** MW-08 (#8), Branch `claude/project-thread-15d48h-mw-08`

**Erledigt**
- `src/core/istWetter`: Schnittstelle `ObservationSource` mit `DwdStationSource` (Bright Sky `/weather`) und `ModelAnalysisSource` (Open-Meteo Historical Forecast API). `fetchObservations(http, ort, datum, { wahl, zeitzone, hoeheOrt })` wendet die Auswahlregel an.
- Auswahlregel: DWD-Station, wenn sie eine DWD-Kennung hat, höchstens 25 km entfernt ist und höchstens 4 Stunden fehlen (20 von 24); sonst Modellanalyse mit Hinweis. Bei HTTP-Fehlern oder fehlender Verbindung: „Messdaten nicht verfügbar“; bei 404 „Keine DWD-Station in der Nähe“.
- Manuelle Wahl „Automatisch / DWD-Messung / Modellanalyse“ in den Einstellungen (`istQuelle`, gespeichert). „DWD-Messung“ nutzt die Station auch bei > 25 km oder Lücken, mit Hinweis.
- Beide Quellen liefern dieselbe normalisierte Zeitreihe wie MW-07 (`ZeitreihenWert`, °C, mm, km/h); die Open-Meteo-Übersetzung ist dafür als `openMeteoZeitreihe()` herausgelöst. `msZuKmh()` für Quellen in m/s.
- Unvollständige Tage: `vollstaendigkeit { vorhanden, erwartet }` und Text „unvollständig (20/24)“; heute zählen nur die vergangenen Stunden, Zeitumstellungstage 23/25 Stunden.
- Karte „Vorhersage von gestern“ zeigt darunter die Ist-Quelle: Station, Entfernung (km), Höhenunterschied zum Gitterpunkt (m), Hinweise und Quellenangabe (DWD über Bright Sky bzw. Open-Meteo).
- E2E: Bright Sky und Historical Forecast API werden in allen Specs gemockt.

**Entscheidungen**
- Ausländische SYNOP-Stationen (z. B. Wien/Hohe Warte, ohne DWD-Kennung) gelten nicht als DWD-Station; dort wird die Modellanalyse genutzt (ADR 001).
- Eine Stunde gilt als vorhanden, wenn ein Temperaturwert vorliegt. Hauptstation ist die Quelle der meisten Temperaturwerte (Bright Sky füllt Lücken aus Nachbarstationen).
- Der Höhenunterschied bezieht sich auf die Höhe des Modell-Gitterpunkts aus der Previous-Runs-Antwort, weil der Standort selbst keine Höhe hat.

**Testergebnisse**
- TC-08.1 bis TC-08.6 ✅ (Unit; TC-08.1 und TC-08.3 zusätzlich E2E)
- 196 Unit-Tests grün; Abdeckung `src/core` 98 % Zeilen; Lint, Typecheck, Formatierung grün
- E2E lokal in Chromium 22/22 grün; iPhone/WebKit in der CI

**Probleme / Offene Punkte**
- Ist Bright Sky nicht erreichbar, dauert der Fallback wegen der Wiederholungen bis zu 7 s.

**Nächste Schritte**
- MW-10: Rückblick-Ansicht mit Vergleich Vorhersage vs. Ist.

---

## 13.12.2026 – MW-17: macOS-Installationspaket (DMG)

**Bearbeitet:** MW-17 (#30), Branch `claude/project-thread-0btfkl`

**Erledigt**
- Issue MW-17 (#30) mit Abnahmekriterien und Testfällen TC-17.1 bis TC-17.9 angelegt.
- Starter (Go, aus MW-16) erweitert: `--hintergrund` startet den Server als abgelösten Prozess (`--dienst`, eigene Sitzung), wartet auf ihn, öffnet den Browser und beendet sich. Unter macOS ist das der Standard. Fehlerdialoge unter macOS per `osascript`; der abgelöste Server zeigt keine Dialoge.
- Log wird fortgeschrieben (Starter, Server und `--stop` schreiben in dieselbe Datei) und erst ab 1 MiB geleert.
- `installer/macos/`: `build.sh` (Universal-Binary per `lipo`, `MeinWetter.app`, ad-hoc-Signatur, DMG per `hdiutil`), `test-dmg.sh` (Rauchtest), `Info.plist`, `MeinWetter.icns` (aus dem Windows-Icon), `Bitte lesen.txt`, README.
- Workflow `DMG` auf `macos-latest` mit Artefakt `MeinWetter-DMG`. Der Workflow `MSI` reagiert bei PRs nur noch auf `installer/windows/**`.

**Entscheidungen**
- DMG statt PKG: Die App ist ein einzelnes Bundle ohne Systemkomponenten, Ziehen nach „Programme“ genügt und Deinstallation ist der Papierkorb.
- Server abgelöst statt im App-Prozess: Ein weiterlaufender Bundle-Prozess gilt für macOS als geöffnet, ein zweiter Doppelklick würde ohne Cocoa-Ereignisschleife ins Leere gehen. `LSUIElement` verhindert ein Dock-Symbol ohne Funktion.
- Keine Notarisierung (bräuchte ein kostenpflichtiges Apple-Entwicklerkonto). Ad-hoc-Signatur, damit der Code auf Apple Silicon läuft; Freigabe einmalig über „Datenschutz & Sicherheit“, beschrieben in `Bitte lesen.txt`.
- Der Starter bleibt unter `installer/windows/launcher`, um MSI-Build und Go-Modulpfad nicht zu ändern.

**Testergebnisse**
- TC-17.1 bis TC-17.3 ✅ (lokal, Linux; `go test` inklusive TC-16.1 bis TC-16.4)
- Cross-Build darwin/arm64 und darwin/amd64 sowie windows/amd64 lokal erfolgreich; `shellcheck` ohne Befund; Formatierung grün
- TC-17.1 bis TC-17.3 auch unter macOS ✅ und TC-17.4 bis TC-17.7 ✅ (Workflow `DMG`, Lauf 49118838404 auf macos-latest; DMG 6 MB, x86_64 zusätzlich unter Rosetta gestartet)
- TC-17.8, TC-17.9 ⬜ (manuell auf dem MacBook Pro)

**Probleme / Offene Punkte**
- macOS-Werkzeuge (`lipo`, `codesign`, `hdiutil`) stehen in der Cloud-Umgebung nicht zur Verfügung; Build und Rauchtest laufen nur im Workflow.
- Erster Lauf des Workflows `DMG` nach dem Merge rot (Lauf 49116690005): Die Go-Tests liefen unter macOS nicht. Ursachen: Dort liegt das Log unter `$HOME/Library/Caches` statt `$XDG_CACHE_HOME`, und bei belegtem Port blieb der Starter im Fehlerdialog hängen, weil niemand „OK“ klickt. Korrektur im Folge-PR: Testpfad je Betriebssystem, `MEINWETTER_OHNE_DIALOG=1` für Tests, Fehlermeldungen zusätzlich auf stderr.

**Nächste Schritte**
- Workflow `DMG` grün, danach manueller Test auf dem MacBook Pro (TC-17.8).

---

## 13.12.2026 – MW-07: Vorhersage von gestern

**Bearbeitet:** MW-07 (#7), Branch `claude/project-thread-yoohm5`

**Erledigt**
- `src/core/vorhersageVonGestern`: `fetchPastForecast(http, ort, datum, vorlaufTage, { modell, zeitzone })` über die Open-Meteo Previous Runs API. Ein Tag pro Anfrage (`start_date = end_date`), vier Variablen mit `_previous_dayN` (Temperatur, Niederschlag, Wind, Böen), optional `models=`.
- Prüfung vor dem Abruf: Vorlauf 1 bis 3 Tage, Datum von heute bis heute − 7 (Ortszeit); ungültige Kalenderdaten, Zukunft und ältere Tage werden ohne Netzwerkzugriff mit `UngueltigeAnfrageError` abgelehnt. Für heute nur Stunden bis zur letzten vollen Stunde.
- Normalisierte Zeitreihe `ZeitreihenWert { zeit (UTC), lokal (Ortszeit), variable, wert | null, einheit }` in `src/core/zeitreihe.ts`, damit das Ist-Wetter (MW-08) dieselbe Struktur nutzt. `alsStunden()` fasst sie je Stunde für die Vergleichs-Engine (MW-09) zusammen.
- Neue Karte „Vorhersage von gestern“: Auswahl Tag (Heute bis 7 Tage zurück, Standard Gestern) und Vorlauf (1–3 Tage), Hilfe „Was bedeutet Vorlauf?“, Kurzfassung (Temperaturspanne, Niederschlagssumme, stärkste Böe) und Stundentabelle in den gewählten Einheiten. Fehlende Werte erscheinen als „–“.
- Neue echte Fixture `previous-runs-wien-2026-12-12-tag2.json`; Live-Test für `fetchPastForecast` mit ICON-D2.
- E2E: Die Previous Runs API wird in allen Specs gemockt; neue Spec `gestern.spec.ts`.

**Entscheidungen**
- Vorlauf N = Wert aus dem Lauf etwa N × 24 h vor der jeweiligen Zielstunde; die Erklärung steht im Code (`VORLAUF_ERKLAERUNG`) und in der UI.
- „Heute“ wird in der Zeitzone des Standorts bestimmt, falls bekannt; die Ansicht nutzt vorerst die Gerätezeitzone, weil die Zeitzone des Ortes erst mit der Antwort kommt. Abweichungen gibt es nur nahe Mitternacht bei Orten in anderen Zeitzonen.
- Die Previous Runs API liefert mit `models=icon_d2` vollständige Werte (am 13.12. geprüft, ADR 001 ergänzt).

**Testergebnisse**
- TC-07.1 bis TC-07.5 ✅; neu TC-07.6 (heute bis zur letzten vollen Stunde) ✅ und TC-07.7 (Ansicht) ✅
- 167 Unit-Tests grün; Lint, Typecheck, Formatierung und Build grün
- E2E lokal in Chromium 20/20 grün (inklusive axe hell und dunkel mit der neuen Karte); iPhone/WebKit läuft in der CI
- Screenshot im iPhone-15-Format geprüft: kein horizontaler Überlauf

**Probleme / Offene Punkte**
- Weitere Fixture-Abrufe (ICON-D2 mit Vorlauf 1–3, „heute“) scheiterten am geteilten Tageskontingent (HTTP 429); TC-07.4 nutzt deshalb die Berlin-Fixture mit gezielt gesetztem `null`.

**Nächste Schritte**
- MW-08 Ist-Wetter (Bright Sky mit Fallback), danach MW-10 Rückblick-Ansicht.

---

## 13.12.2026 – MW-06: Wettermodell-Auswahl und Einheiten

**Bearbeitet:** MW-06 (#6), Branch `claude/project-thread-0teh9i`

**Erledigt**
- `src/core/einstellungen`: Modellkonfiguration (Bezeichner, Name, Auflösung, Region, Gebiet, Reichweite) mit der Startliste Automatisch (`best_match`), DWD ICON-D2 (`icon_d2`), DWD ICON-EU (`icon_eu`), ECMWF IFS (`ecmwf_ifs025`), NOAA GFS (`gfs_seamless`), Météo-France AROME (`meteofrance_arome_france`); Umrechnung °C/°F und km/h / m/s; Einstellungen in `localStorage` (`meinwetter.einstellungen`), ungültige Felder fallen auf den Standard zurück.
- Neue Karte „Einstellungen“ (Wettermodell, Temperatur, Wind; Kurzinfo zum Modell). Die Vorhersage nutzt Modell und Einheiten; das Modell steht in der Quellenangabe.
- Modellreichweite: Stunden und Tage ohne Daten am Ende werden weggelassen, stattdessen erscheint „Keine Daten für dieses Modell ab …“. Bei kurzer Reichweite werden weniger Tage abgefragt (ICON-D2 und AROME 3, ICON-EU 6).
- Modellgebiet: Liegt der Ort außerhalb (z. B. ICON-D2 in Tokio), erscheint ein Hinweis ohne Anfrage. Meldet Open-Meteo trotzdem „No data is available for this location“ (HTTP 400), erscheint derselbe Hinweis statt einer Fehlermeldung.
- Neue echte Fixtures: `forecast-berlin-icon-d2-7d.json` und `fehler-icon-d2-ausserhalb-tokio.json` (auch in `npm run fixtures:abrufen`).

**Entscheidungen**
- Bezeichner am 13.12.2026 direkt gegen `api.open-meteo.com` geprüft (die Doku-Seite ist aus der Cloud nicht erreichbar); alle sechs liefern für Berlin HTTP 200. Gemessene Reichweite: ICON-D2 und AROME etwa 46 h ab Mitternacht, ICON-EU 115 h, ECMWF IFS und GFS 15–16 Tage.
- ECMWF als `ecmwf_ifs025` (0,25°), GFS als `gfs_seamless` und AROME als `meteofrance_arome_france` (2,5 km, mehr Variablen als die HD-Variante). Für die spätere Vorhersage von gestern (MW-07) ist zu prüfen, welche davon die Previous Runs API liefert.
- Umrechnung nur in der Anzeige; Abruf, Cache und spätere Vergleiche bleiben in °C, km/h und mm. Niederschlag wird immer in mm angezeigt.
- Die Modellgebiete sind Rechtecke als Näherung. Wo sie zu großzügig sind, greift der API-Hinweis.

**Testergebnisse**
- TC-06.1 bis TC-06.5 ✅; neu TC-06.6 (außerhalb des Gebiets) ✅
- 141 Unit-Tests grün; Abdeckung `src/core` 99,8 % Zeilen; Lint, Typecheck, Formatierung und Build grün
- E2E lokal in Chromium 18/18 grün (inklusive axe hell und dunkel); iPhone/WebKit läuft in der CI, lokal ist WebKit nicht installiert
- Screenshot im iPhone-15-Format geprüft: kein horizontaler Überlauf

**Probleme / Offene Punkte**
- `api.open-meteo.com` war heute aus der Cloud erreichbar; die bestehende Fixture `forecast-berlin-7d.json` (aus der Previous Runs API) wurde trotzdem nicht ersetzt, damit MW-05-Tests unverändert bleiben.

**Nächste Schritte**
- MW-07 Vorhersage von gestern (Previous Runs API).

---

## 12.12.2026 – MW-05: Vorhersage-Ansicht

**Bearbeitet:** MW-05 (#5), Branch `claude/project-thread-0kkmx8-mw-05`

**Erledigt**
- Vorhersage-Ansicht unter dem Standort: Kopfbereich „Jetzt“ (Temperatur, gefühlt, Symbol und Text, Wind mit Richtung und Böen, Niederschlag), Diagramm für Temperatur und Niederschlag über 48 Stunden, Stundenleiste mit 48 Kacheln, 7-Tage-Liste (Tmax, Tmin, Summe, Wahrscheinlichkeit, Symbol).
- `src/core/wettercode.ts`: WMO-Code → deutscher Text und Symbol; `src/core/vorhersage/ansicht.ts`: aktuelle Stunde, Tagesnamen und Uhrzeiten in Ortszeit, Himmelsrichtung, Modellname.
- Zustände Laden, Fehler mit „Erneut versuchen“ und leere Daten; Quellenangabe „Wetterdaten: Open-Meteo.com (CC BY 4.0)“ mit Modell.
- Fehler im Layout behoben: Breite Inhalte im Grid haben die Seite verbreitert (`minmax(0, 1fr)`); das dunkle Farbschema wurde von der hellen Kartenfarbe überschrieben (betraf auch den Standortbereich).

**Entscheidungen**
- Die aktuelle Stunde ist die letzte Stunde, die nicht nach „jetzt“ beginnt; „jetzt“ wird beim Eintreffen der Daten festgehalten.
- Symbole als Emoji, damit keine Grafiken nötig sind; für Screenreader tragen sie den Text als `aria-label`.
- Ohne Modellwahl steht „Open-Meteo Best Match (automatische Modellwahl)“; die Auswahl folgt in MW-06.
- E2E-Tests mocken die Vorhersage immer, auch in den Standort-Tests, und fixieren die Uhr auf den Fixture-Tag.

**Testergebnisse**
- TC-05.1 bis TC-05.7 ✅; neu TC-05.8 (axe, hell und dunkel) ✅
- E2E lokal in Chromium 16/16 grün; iPhone/WebKit läuft in der CI
- Lighthouse Accessibility 100 (lokal, Startzustand ohne Standort; der Zustand mit Daten ist über axe abgedeckt, das dieselben Regeln nutzt)
- 118 Unit-Tests grün; Lint, Typecheck, Formatierung und Build grün

**Probleme / Offene Punkte**
- Lighthouse mit geladenen Daten braucht gemockte APIs; bei Bedarf in MW-14 im Deployment messen.

**Nächste Schritte**
- MW-06 Modellwahl und Einheiten.

---

## 12.12.2026 – MW-04: Open-Meteo-Client für die Vorhersage

**Bearbeitet:** MW-04 (#4), Branch `claude/project-thread-0kkmx8-mw-04` (baut auf MW-02 Teil 2 auf)

**Erledigt**
- `src/core/vorhersage`: `forecastUrl`, `fetchForecast`, `parseForecast` mit den 11 Stunden- und 7 Tagesvariablen, `timezone=auto`, `forecast_days` 1 bis 16 (Standard 7), optional `models`.
- Antwort wird per Zod-Schema geprüft und in ein internes Modell übersetzt: jede Stunde mit UTC-Zeitpunkt und Ortszeit des Standorts, Tage mit lokalem Datum, Sonnenauf- und -untergang. Fehlende Werte bleiben `null`.
- Neuer Fehlertyp `AntwortFormatError` (deutsche Meldung) für Antworten, die nicht zum Schema passen; `{"error": true}` ergibt `ApiError`.
- `lokaleZeitZuUtc` in `src/core/vergleich/zeit.ts` (doppelte Stunde: frühere Deutung, Sommerzeit-Lücke: nach vorn).

**Entscheidungen**
- UTC-Zeitpunkte werden von der ersten Stunde in Stundenschritten berechnet, weil Open-Meteo lückenlose UTC-Stunden in Ortszeit beschriftet; so bleiben 23- und 25-Stunden-Tage eindeutig.
- Koordinaten werden in der URL auf 4 Nachkommastellen gerundet (etwa 11 m), damit der 15-Minuten-Cache bei minimal anderen GPS-Werten greift.
- Cache, Drosselung und Wiederholungen kommen aus dem gemeinsamen HTTP-Client (MW-02 Teil 1).

**Testergebnisse**
- TC-04.1 bis TC-04.6 ✅ (TC-04.6 mit synthetischer Tokio-Antwort, weil `api.open-meteo.com` gesperrt war)
- Abdeckung `src/core/vorhersage/client.ts`: 100 % Zeilen, 94 % Zweige
- 106 Unit-Tests grün; Lint, Typecheck, Formatierung und Build grün

**Probleme / Offene Punkte**
- Tokio-Fixture als echte Antwort nachziehen (`npm run fixtures:abrufen` lädt sie mit).

**Nächste Schritte**
- MW-05 Vorhersage-Ansicht auf Basis von `fetchForecast`.

---

## 12.12.2026 – MW-02 (Teil 2): Echte Abrufe, Fixtures, Schemas, ADR

**Bearbeitet:** MW-02 (#2), Branch `claude/project-thread-0kkmx8`

**Erledigt**
- Echte Abrufe für Berlin und Wien (Tag 11.12.2026) bei Previous Runs API, Historical Forecast API und Bright Sky; Vorhersage Berlin 7 Tage im Forecast-Format. Alle Antworten als Fixtures unter `tests/fixtures/` mit Herkunftstabelle.
- Zod-Schemas für Open-Meteo (Antwort und Fehler, gleiche Array-Längen) und Bright Sky (`weather`, `sources`) in `src/core/schemas`.
- ADR 001 fertig: Entscheidung je Zweck, Abdeckung, Verfügbarkeit von „gestern“, Variablen-Tabelle mit Einheiten und Bezugszeitraum, Lizenz/Attribution, Limits, Hosts.
- Live-Tests `npm run test:live` (TC-02.1 bis TC-02.3) und Skript `npm run fixtures:abrufen`.
- 429-Vermutung geprüft und bestätigt: erste eigene Anfrage an `api.open-meteo.com` bekam 429 mit `X-RateLimit-Remaining: 0.0` von 10.000/Tag; andere Open-Meteo-Hosts antworteten teils normal. Ursache sind geteilte, wechselnde Ausgangs-IPs.

**Entscheidungen**
- Ist-Wetter: Bright Sky in Deutschland, sonst und bei Lücken die Historical Forecast API (als Modellanalyse gekennzeichnet).
- Fixtures bleiben rohes JSON; Unit-Tests rufen nie echte APIs auf.
- Die Vorhersage-Fixture stammt vom Host der Previous Runs API (gleiches Format, neuester Lauf), weil `api.open-meteo.com` gesperrt war.

**Testergebnisse**
- TC-02.1 ✅ live und Fixture (24 Werte, keine `null`)
- TC-02.2 ✅ live (25 Werte, Station Berlin-Friedrichshain/Spree)
- TC-02.3 ✅ live (Wien: SYNOP-Station Hohe Warte, 4,7 km, Lücken bei Niederschlag und Böen)
- TC-02.4 ✅ alle 8 Fixtures valide
- Unit-Tests, Lint, Typecheck, Formatierung und Build grün

**Probleme / Offene Punkte**
- `api.open-meteo.com` war den ganzen Tag gesperrt (Tageskontingent der geteilten IP). Die Vorhersage-Fixture später gegen eine Antwort dieses Hosts tauschen.
- Modellabdeckung der Previous Runs API prüft MW-07.

**Nächste Schritte**
- MW-04 Open-Meteo-Client auf Basis der Fixtures.

---

## 12.12.2026 – MW-03: Standort

**Bearbeitet:** MW-03 (#3), Branch `mw-03-standort`

**Erledigt**
- `src/core/standort`: Koordinatenprüfung (Dezimalpunkt und -komma, Bereichsgrenzen), Anzeige mit 4 Nachkommastellen, Ortssuche über die Open-Meteo Geocoding API (`language=de`, über den gemeinsamen HTTP-Client mit Cache und Drosselung), GPS-Abfrage mit 10 s Timeout und deutschen Fehlermeldungen, letzter Standort und bis zu 10 Favoriten im lokalen Speicher.
- Browser-APIs (`localStorage`, `navigator.geolocation`, `fetch`) werden nur in `src/ui/dienste.ts` angebunden und in den Kern hineingereicht.
- Oberfläche „Standort“: Mein Standort, Ortssuche mit Treffern (Ort, Region, Land), Koordinateneingabe, Favoriten mit Limit-Hinweis, Datenschutzhinweis.

**Entscheidungen**
- Die Suche startet ab 2 Zeichen, 300 ms nach der letzten Eingabe; veraltete Antworten werden verworfen.
- Ist `localStorage` gesperrt (z. B. privater Modus), arbeitet die App mit einem flüchtigen Speicher weiter.
- TC-03.2 stellt die Verweigerung im E2E-Test per Init-Skript nach, damit das Ergebnis nicht vom Berechtigungsverhalten des Browsers abhängt.

**Testergebnisse**
- TC-03.4 ✅ Unit und E2E
- TC-03.1, TC-03.2, TC-03.3, TC-03.5, TC-03.6 ✅ E2E lokal in Chromium (9/9); iPhone/WebKit läuft in der CI
- 77 Unit-Tests grün; Lint, Typecheck, Formatierung und Build grün
- TC-03.7 ⬜ manuell auf dem iPhone, braucht HTTPS-Deployment (MW-14)

**Probleme / Offene Punkte**
- Die echte Geocoding-API ist in dieser Sitzung gesperrt; die Ortssuche ist nur mit gemockten Antworten getestet.

**Nächste Schritte**
- MW-02 Teil 2 und MW-04 in einer Sitzung mit Netzfreigabe.

---

## 12.12.2026 – MW-16: Testergebnisse nachgetragen

**Bearbeitet:** MW-16 (#18)

**Erledigt**
- Ergebnisse des Workflows `MSI` (Lauf 48972534375) und des manuellen Installationstests eingetragen.

**Testergebnisse**
- TC-16.5 bis TC-16.8 ✅ im Workflow `MSI` auf `windows-latest`: Installation, Startmenü, Apps & Features, HTTP 200 auf localhost, nur 127.0.0.1, zweiter Start, Deinstallation.
- TC-16.9 ✅ manuell: Der Nutzer hat das MSI per Doppelklick auf seinem Windows-Rechner installiert; die Installation hat funktioniert.
- TC-16.10 ⬜ Upgrade bei laufendem Starter; erst mit der nächsten Version (z. B. 0.2.0) prüfbar.

**Nächste Schritte**
- TC-16.10 beim ersten Versionssprung prüfen.

---

## 12.12.2026 – MW-02 (Teil 1): HTTP 429 bei Open-Meteo, Ratenbegrenzung

**Bearbeitet:** MW-02 (#2), Branch `mw-02-ratenbegrenzung`

**Erledigt**
- Ursache des HTTP 429 recherchiert: Open-Meteo begrenzt pro IP (600/min, 5.000/h, 10.000/Tag); die Cloud-Umgebung nutzt geteilte Ausgangs-IPs. Festgehalten im ADR-Entwurf `docs/adr/001-datenquellen.md`.
- Gemeinsamer HTTP-Client `src/core/http`: Cache 15 min, Zusammenführen gleichzeitiger Anfragen, Drosselung pro Host (250 ms), Backoff mit Jitter bei 429/5xx, `Retry-After`, kein Wiederholen bei erschöpftem Tageskontingent, typisierte Fehler (`NetworkError`, `ApiError`, `RateLimitError`) mit deutschen Meldungen.
- Neue Testfälle TC-02.5 bis TC-02.9.

**Entscheidungen**
- Alle Abhängigkeiten (fetch, Uhr, sleep, Zufall) werden injiziert, damit `src/core` ohne Browser-APIs bleibt und die Tests ohne echte Wartezeiten laufen.

**Testergebnisse**
- TC-02.5 bis TC-02.9 ✅ (22 Unit-Tests im Client, insgesamt 30 grün; Abdeckung `src/core/http` 99 %)
- Lint und Typecheck grün
- TC-02.1 bis TC-02.4 ⬜ nicht ausführbar: Diese Sitzung lief in der Default-Umgebung, deren Proxy alle Wetter-Hosts mit 403 sperrt.

**Probleme / Offene Punkte**
- Echte Abrufe, Fixtures, Variablen-Tabelle und Schemas fehlen noch; dafür eine Sitzung in der Umgebung „meinwetter“ starten (dort sind die Hosts freigegeben).

**Nächste Schritte**
- MW-02 Teil 2 mit Netzzugang; parallel MW-09 (Vergleichs-Engine) mit Testdaten.

---

## 12.12.2026 – MW-09: Vergleichs-Engine

**Bearbeitet:** MW-09 (#9), Branch `mw-09-vergleich`

**Erledigt**
- `src/core/vergleich`: `hourlyDeviation`, `metrics` (Bias, MAE, RMSE, größte Abweichung mit Stunde, n, fehlend), `niederschlagKategorien` (Treffer, Fehlalarm, verpasst, korrekt trocken, Anteil richtig; Schwelle 0,1 mm/h konfigurierbar), `ampel` (Temperatur < 1 K grün, bis 2,5 K gelb, darüber rot; Schwellen konfigurierbar) und `dailySummary` (Tmax, Tmin, Tagesmittel, Niederschlagssumme, max. Wind und Böe, jeweils Vorhersage, Ist, Differenz, fehlende Stunden).
- Tagesgrenzen nach der Ortszeit des Standorts über `Intl` (`lokalesDatum`, `tagesbeginn`, `stundenProTag`), ohne DOM-APIs.
- `fast-check` als Entwicklungsabhängigkeit für den Property-Test.

**Entscheidungen**
- Tageswerte werden nur über Stunden gebildet, in denen Vorhersage **und** Ist vorliegen, damit beide Seiten über dieselben Stunden aggregiert werden. Die Zahl der fehlenden Stunden wird je Größe ausgewiesen.
- Bei gleich großen Abweichungen gilt die erste Stunde als Maximum.
- Die Engine arbeitet mit einem eigenen, quellenunabhängigen Format (`VergleichsStunde`); die Abbildung der API-Antworten folgt in MW-07/MW-08.

**Testergebnisse**
- TC-09.1 bis TC-09.9 ✅ (16 Tests in `src/core/vergleich`, Abdeckung 100 %)
- Lint, Typecheck, Formatierung und Build grün

**Probleme / Offene Punkte**
- Noch nicht mit echten API-Daten geprüft (wartet auf MW-02 Teil 2 mit Netzzugang).

**Nächste Schritte**
- MW-10 (Rückblick-Ansicht) bzw. MW-07/MW-08, sobald MW-02 abgeschlossen ist.

---

## 12.12.2026 – MW-16: Windows-Installationspaket (MSI)

**Bearbeitet:** MW-16 (#18), Branch `claude/project-thread-yyur8v`

**Erledigt**
- Starter `installer/windows/launcher` (Go, ohne Fremdabhängigkeiten): bettet den Vite-Build ein, lauscht nur auf `127.0.0.1:47321`, öffnet den Standardbrowser, erkennt eine laufende Instanz und lässt sich mit `--stop` beenden. Schutz vor DNS-Rebinding (Host-Prüfung) und vor fremdem Stopp (eigener Header).
- WiX-Definition `installer/windows/MeinWetter.wxs` (WiX 6.0.2): Installation pro Rechner nach `C:\Program Files\MeinWetter`, Startmenü „MeinWetter“ und „MeinWetter beenden“, deutsche Dialoge mit Hinweistext (Datenquellen, Datenschutz), „MeinWetter jetzt starten“ am Ende, Major-Upgrade, Starter wird vor Deinstallation/Upgrade beendet.
- Build-Skript `installer/windows/build.ps1` und Rauchtest `installer/windows/test-msi.ps1`.
- Workflow `.github/workflows/msi.yml` auf `windows-latest`: baut das MSI, installiert, startet, ruft ab, deinstalliert und lädt `MeinWetter-<Version>-x64.msi` als Artefakt hoch.

**Entscheidungen**
- Fester Port 47321 statt zufälligem Port, weil Browser Favoriten und Einstellungen je Origin speichern.
- Go-Starter statt mitgeliefertem Node.js: eine Datei mit etwa 7 MB, keine Laufzeit auf dem Zielrechner nötig.
- Kein Windows-Dienst und keine Firewall-Regel; der Starter läuft im Benutzerkontext, solange er nicht beendet wird.
- WiX 6.0.2 fest eingestellt; WiX 7 verlangt die Zustimmung zur OSMF-EULA.
- Der MSI-Workflow läuft nur für `main`, Tags `v*`, Änderungen unter `installer/` und manuell, weil Windows-Minuten im privaten Repo doppelt zählen.
- Platzhalter-Icon `installer/windows/MeinWetter.ico` (Sonne mit Wolke).

**Testergebnisse**
- TC-16.1 bis TC-16.4 ✅ lokal (Linux, `go test`); zusätzlich Starter manuell unter Linux gestartet: Seite lädt in Chromium, `isSecureContext` = true, fremder Host → 421, zweiter Start Exit-Code 0, `--stop` beendet.
- Cross-Build `MeinWetter.exe` (windows/amd64) lokal erfolgreich.
- Format, Lint, Typecheck, Unit-Tests (8) grün.
- TC-16.5 bis TC-16.8 ⬜ laufen im Workflow `MSI` (kein Windows lokal verfügbar).
- TC-16.9, TC-16.10 ⬜ manuell auf einem Windows-Rechner.

**Probleme / Offene Punkte**
- `main` war nach dem Merge von #19 (Wegwerf-Branch `mw-01-ci-rottest`) rot. Der absichtlich fehlschlagende Test `src/core/rot.test.ts` wurde in diesem PR auf Wunsch wieder entfernt.
- Das MSI ist nicht signiert; Windows SmartScreen zeigt beim ersten Start eine Warnung („Weitere Informationen“ → „Trotzdem ausführen“).

**Nächste Schritte**
- Workflow-Lauf prüfen, MSI-Artefakt manuell testen (TC-16.9, TC-16.10).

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
