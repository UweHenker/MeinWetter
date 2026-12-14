# MeinWetter

Wettervorhersage und Rückblick: Wie gut war die Vorhersage von gestern?

Web-App (PWA) fürs iPhone und den Browser:
- **Vorhersage** für den GPS-Standort oder einen gesuchten Ort (Open-Meteo, Modell wählbar)
- **Rückblick**: Vorhersage von gestern (oder bis 7 Tage zurück, Vorlauf 1–3 Tage) gegen das tatsächliche Wetter, stündlich oder als Tageswerte, mit Abweichung, Tendenz und Bewertung
- Ist-Wetter aus Messungen von DWD- bzw. SYNOP-Stationen (Bright Sky), sonst Modellanalyse
- Installierbar auf dem Home-Bildschirm, startet auch offline

<p>
  <img src="docs/screenshots/iphone-vorhersage.png" width="260" alt="Vorhersage-Ansicht auf dem iPhone">
  <img src="docs/screenshots/iphone-rueckblick.png" width="260" alt="Rückblick: Vorhersage von gestern gegen Messwerte">
</p>

### Auf dem iPhone installieren
1. Die veröffentlichte Adresse in **Safari** öffnen.
2. Teilen-Symbol → **Zum Home-Bildschirm**.
3. App starten und „Meinen Standort verwenden“ antippen, dann die Standortfreigabe erlauben.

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
| `npm run icons` | App-Symbole aus `public/icons/icon.svg` erzeugen |

## Veröffentlichen

`.github/workflows/deploy.yml` veröffentlicht nach jedem grünen CI-Lauf auf `main` nach GitHub Pages, sobald
(1) unter *Settings → Pages* die Quelle „GitHub Actions“ gewählt und (2) unter *Settings → Secrets and variables → Actions → Variables* `PAGES_ENABLED` = `true` gesetzt ist.
Bei privaten Repos setzt GitHub Pages einen kostenpflichtigen Plan voraus. Der Build (`dist/`) ist statisch und läuft auch auf Cloudflare Pages oder Netlify.

## Aufbau

```
src/core/    Fachlogik ohne React/DOM (API-Clients, Vergleichs-Engine) – später für die iPhone-App
src/ui/      React-Oberfläche
tests/unit/  projektweite Unit-Tests (z. B. Architekturregeln)
tests/e2e/   Playwright-Tests
tests/fixtures/  aufgezeichnete API-Antworten
```

Unit-Tests liegen neben dem Code (`*.test.ts`). Die CI (`.github/workflows/ci.yml`) läuft bei jedem Push und Pull Request.

## Datenquellen
- Vorhersage, Vorhersage von damals, Modellanalyse, Ortssuche: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0)
- Messwerte: Deutscher Wetterdienst bzw. SYNOP über [Bright Sky](https://brightsky.dev/)
- Entscheidung und Details: [ADR 001](docs/adr/001-datenquellen.md)

## Dokumentation
- [Entwicklungsplan](docs/ENTWICKLUNGSPLAN.md)
- [Arbeitsprotokoll](docs/ARBEITSPROTOKOLL.md)
- [Testfälle](docs/TESTFAELLE.md)
