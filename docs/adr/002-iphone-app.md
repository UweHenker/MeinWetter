# ADR 002 – iPhone-App: PWA, Capacitor oder SwiftUI

Status: **entschieden am 13.12.2026 – Capacitor** (Vorschlag aus MW-15; kann bei Bedarf neu bewertet werden)
Ticket: MW-15 (#15)

## Kontext

MeinWetter läuft als WebApp (React, Vite) mit framework-freier Logik in `src/core` und ist seit MW-13 als PWA auf dem iPhone installierbar. Für eine „echte“ iPhone-App gibt es drei Wege. Entwickelt wird in der Cloud (Linux) und auf einem MacBook Pro; ein Apple-Entwicklerkonto gibt es noch nicht.

## Optionen

| Kriterium | PWA (Stand MW-13) | **Capacitor** | SwiftUI (nativ) |
|---|---|---|---|
| Aufwand bis zur ersten App | keiner | gering: Xcode-Projekt um den bestehenden Build | hoch: Oberfläche und Logik neu |
| Wiederverwendung | 100 % | ~100 % (`src/core` und `src/ui` unverändert) | Logik muss nach Swift portiert werden, TC-09.x doppelt pflegen |
| Widgets (Home-Bildschirm) | nein | ja, als kleine native WidgetKit-Erweiterung | ja |
| Hintergrundaktualisierung | nein | ja (Background Runner bzw. native Aufgabe) | ja |
| Mitteilungen („Vorhersage lag gestern 3 °C daneben“) | Web Push ab iOS 16.4, eingeschränkt | lokale Mitteilungen per Plugin | ja |
| Offline, Standort | ja | ja (WebView + Standort-Plugin) | ja |
| Kosten | 0 € | 0 € (Simulator, eigenes iPhone 7 Tage); App Store 99 USD/Jahr | wie Capacitor |
| Wartung | eine Codebasis | eine Codebasis + dünne native Hülle | zwei Codebasen |
| Werkzeuge | Browser | Xcode nur zum Bauen; Entwicklung weiter im Browser und in der Cloud | Xcode für alles |

## Entscheidung

**Capacitor.** Es nutzt den vorhandenen Code vollständig, die Vergleichswerte sind damit per Konstruktion identisch mit der Web-Version (dieselben Tests TC-09.x laufen in Vitest), und Widgets, Hintergrundabrufe und Mitteilungen bleiben später möglich. SwiftUI würde die Kernlogik verdoppeln, ohne für den jetzigen Funktionsumfang einen Vorteil zu bringen. Die PWA bleibt parallel bestehen.

## Folgen

- `capacitor.config.ts` (App-ID `de.henker.meinwetter`) und das Xcode-Projekt `ios/` liegen im Repository; `ios/App/App/public` wird aus `dist/` erzeugt und nicht eingecheckt.
- Standortabfrage: `NSLocationWhenInUseUsageDescription` ist gesetzt; der WebView nutzt `navigator.geolocation`. Falls iOS doppelt fragt, wird später `@capacitor/geolocation` eingebunden.
- Die Capacitor-CLI 9 braucht Node.js ≥ 24 (nur für `cap sync`/`cap open`, nicht für die Web-App).
- Ohne Apple-Entwicklerkonto läuft die App im Simulator und mit kostenlosem Konto 7 Tage auf dem eigenen iPhone; für TestFlight/App Store ist das Developer Program nötig.

## Prototyp bauen (auf dem Mac)

Voraussetzungen: Xcode (aktuell), Node.js ≥ 24.

```bash
npm ci
npm run ios:sync      # baut die Web-App und kopiert sie ins Xcode-Projekt
npm run ios:open      # öffnet ios/App/App.xcodeproj in Xcode
```

In Xcode ein Ziel wählen (Simulator „iPhone 15“ oder das eigene iPhone; bei eigenem iPhone unter „Signing & Capabilities“ das persönliche Team auswählen) und ▶ starten. Prüfen: Standort erlauben → Vorhersage → Rückblick (TC-15.1), Flugmodus → letzte Vorhersage mit Offline-Hinweis (TC-15.3).
