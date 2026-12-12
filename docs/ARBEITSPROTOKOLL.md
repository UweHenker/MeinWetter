# Arbeitsprotokoll – MeinWetter

Neueste Einträge oben. Pro Arbeitssitzung ein Eintrag nach der Vorlage am Ende.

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
