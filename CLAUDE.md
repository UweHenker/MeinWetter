# MeinWetter – Projektregeln

Wetter-WebApp (später iPhone): Vorhersage per GPS und Vergleich „Vorhersage von gestern vs. Realität“.
Plan: `docs/ENTWICKLUNGSPLAN.md` · Protokoll: `docs/ARBEITSPROTOKOLL.md` · Tests: `docs/TESTFAELLE.md`

## Regeln
- Sprache der Doku, Issues und UI: Deutsch.
- **Jedes neue Issue** enthält die Abschnitte Ziel, Aufgaben, **Abnahmekriterien** (prüfbar) und **Testfälle** (Tabelle, IDs `TC-<Issue>.<n>`), siehe `.github/ISSUE_TEMPLATE/aufgabe.md`. Neue Testfälle zusätzlich in `docs/TESTFAELLE.md` eintragen.
- **Jede Arbeitssitzung** bekommt einen Eintrag oben in `docs/ARBEITSPROTOKOLL.md` (Vorlage am Ende der Datei), inklusive Testergebnissen.
- Bei Änderungen an der Planung `docs/ENTWICKLUNGSPLAN.md` anpassen.
- `src/core` bleibt frei von React und DOM-APIs.
- Abweichung = Vorhersage − Ist. Fehlende Werte bleiben `null`, nie 0.
- Definition of Done: siehe Plan, Abschnitt 6.
