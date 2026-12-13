# Fixtures – echte API-Antworten

Abgerufen am 12.12.2026 aus der Cloud-Entwicklungsumgebung (MW-02). Die Dateien sind unverändert (rohes JSON, von Prettier ausgenommen). Neu laden: `npm run fixtures:abrufen [-- JJJJ-MM-TT]`, am besten vom eigenen Rechner (siehe ADR 001).

| Datei | Quelle | Anfrage |
|---|---|---|
| `open-meteo/forecast-berlin-7d.json` | `previous-runs-api.open-meteo.com/v1/forecast` ¹ | Berlin 52,52/13,405, 11 Stunden- und 7 Tagesvariablen aus MW-04, `forecast_days=7`, `timezone=auto` |
| `open-meteo/previous-runs-berlin-2026-12-11.json` | Previous Runs API | Berlin, 11.12.2026, `temperature_2m`, `_previous_day1/2`, Niederschlag, Wind, Böen |
| `open-meteo/previous-runs-wien-2026-12-11.json` | Previous Runs API | Wien 48,2082/16,3738, wie Berlin |
| `open-meteo/previous-runs-wien-2026-12-12-tag2.json` | Previous Runs API (13.12.2026) | Wien, 12.12.2026, Vorlauf 2: Temperatur, Niederschlag, Wind, Böen `_previous_day2` (MW-07) |
| `open-meteo/historical-forecast-berlin-2026-12-11.json` | Historical Forecast API | Berlin, 11.12.2026, Temperatur, Niederschlag, Wind, Böen |
| `open-meteo/historical-forecast-wien-2026-12-11.json` | Historical Forecast API | Wien, wie Berlin |
| `open-meteo/forecast-berlin-icon-d2-7d.json` | `api.open-meteo.com/v1/forecast` (13.12.2026) | Berlin, Variablen wie oben, `models=icon_d2`, `forecast_days=7`; Werte nur bis 14.12. 22:00, danach `null` (MW-06) |
| `open-meteo/fehler-icon-d2-ausserhalb-tokio.json` | `api.open-meteo.com` (13.12.2026) | Tokio mit `models=icon_d2`: HTTP 400 „No data is available for this location“ (MW-06) |
| `open-meteo/fehler-429-tageslimit.json` | `api.open-meteo.com` | Echte Antwort bei erschöpftem Tageskontingent (HTTP 429) |
| `brightsky/weather-berlin-2026-12-11.json` | Bright Sky `/weather` | Berlin, 11.12.2026, `tz=Europe/Berlin` (25 Werte inkl. 00:00 des Folgetags) |
| `brightsky/weather-wien-2026-12-11.json` | Bright Sky `/weather` | Wien, 11.12.2026, `tz=Europe/Vienna` |

¹ `api.open-meteo.com` war am 12.12.2026 wegen des geteilten Tageskontingents gesperrt (HTTP 429). Die Previous Runs API hat dieselbe Antwortstruktur; ohne `_previous_dayN`-Suffix liefert sie den neuesten Modelllauf, also die aktuelle Vorhersage. Beim nächsten erfolgreichen `npm run fixtures:abrufen` wird die Datei durch eine Antwort von `api.open-meteo.com` ersetzt.
