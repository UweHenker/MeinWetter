# MeinWetter

Wettervorhersage und Rückblick: Wie gut war die Vorhersage von gestern?

## Schnellstart

Voraussetzung: Node.js ≥ 20.

```bash
npm ci                                   # Abhängigkeiten installieren
npm run dev                              # Entwicklungsserver (http://localhost:5173)
npm test                                 # Unit-Tests (Vitest)
npx playwright install chromium webkit   # einmalig: Browser für E2E-Tests
npm run e2e                              # E2E-Tests (Playwright)
```

## Weitere Befehle

| Befehl | Zweck |
|---|---|
| `npm run build` | Produktions-Build nach `dist/` |
| `npm run preview` | Build lokal ansehen |
| `npm run lint` | ESLint, inkl. Architekturregel für `src/core` |
| `npm run typecheck` | TypeScript-Prüfung |
| `npm run coverage` | Unit-Tests mit Abdeckungsbericht (`coverage/`) |
| `npm run format` | Code mit Prettier formatieren |
| `npm run e2e -- --project=chromium` | E2E nur in Chromium |

## Aufbau

```
src/core/    Fachlogik ohne React/DOM (API-Clients, Vergleichs-Engine) – später für die iPhone-App
src/ui/      React-Oberfläche
tests/unit/  projektweite Unit-Tests (z. B. Architekturregeln)
tests/e2e/   Playwright-Tests
tests/fixtures/  aufgezeichnete API-Antworten
```

Unit-Tests liegen neben dem Code (`*.test.ts`). Die CI (`.github/workflows/ci.yml`) läuft bei jedem Push und Pull Request.

## Windows-Installationspaket (MSI)

Das MSI installiert MeinWetter als eigenständige Windows-Anwendung (ohne Node.js). Es wird vom Workflow **MSI** gebaut und als Artefakt `MeinWetter-MSI` bereitgestellt (Actions → MSI → letzter Lauf). Lokal unter Windows:

```powershell
pwsh installer/windows/build.ps1        # → installer/windows/out/MeinWetter-<Version>-x64.msi
```

Voraussetzungen: Node.js ≥ 20, Go ≥ 1.24, .NET SDK ≥ 8. Details: [installer/windows/README.md](installer/windows/README.md).

## Dokumentation
- [Entwicklungsplan](docs/ENTWICKLUNGSPLAN.md)
- [Arbeitsprotokoll](docs/ARBEITSPROTOKOLL.md)
- [Testfälle](docs/TESTFAELLE.md)
