# ADR 001 – Datenquellen

Status: **entschieden** (14.12.2026) · Issue: MW-02 (#2)

## Kontext

MeinWetter braucht drei Arten von Daten: (1) die aktuelle Vorhersage, (2) die *Vorhersage, die vor einem vergangenen Tag gemacht wurde*, und (3) das tatsächliche Wetter dieses Tages. Alle Quellen sollen frei zugänglich sein, ohne API-Schlüssel, und direkt aus dem Browser abrufbar sein (die App hat kein eigenes Backend).

## Entscheidung

| Zweck | Quelle | Endpunkt |
|---|---|---|
| Vorhersage | Open-Meteo Forecast API | `api.open-meteo.com/v1/forecast` |
| Vorhersage von damals | Open-Meteo **Previous Runs API** | `previous-runs-api.open-meteo.com/v1/forecast`, Variablen `<var>_previous_day1…3` |
| Ist-Wetter (bevorzugt) | **Bright Sky** – Messwerte des DWD und internationaler SYNOP-Stationen | `api.brightsky.dev/weather` |
| Ist-Wetter (Fallback) | Open-Meteo Historical Forecast API (Modellanalyse) | `historical-forecast-api.open-meteo.com/v1/forecast` |
| Ortssuche | Open-Meteo Geocoding API | `geocoding-api.open-meteo.com/v1/search` |

Regel für das Ist-Wetter (automatisch): Messstation, wenn ≤ 25 km entfernt und ≥ 20 Stunden mit Temperatur; sonst Modellanalyse mit sichtbarem Hinweis.

## Ergebnisse der Prüfung (echte Abrufe am 14.12.2026, Tag 13.12.2026)

**Previous Runs API**
- Berlin, Vorlauf 1–3 Tage: je 24 Stundenwerte für Temperatur, Niederschlag, Wind. Zeitstempel in Ortszeit bei `timezone=auto`.
- Modelle geprüft (Vorlauf 1 / 3): `best_match`, `icon_eu`, `ecmwf_ifs025`, `gfs_seamless`, `meteofrance_seamless` → 24/24 und 24/24. `icon_d2` → 24/24 und **0/24** (das Modell rechnet nur ca. 48 h voraus). Die App zeigt dafür einen Hinweis.

**Bright Sky**
- Berlin: Station *Berlin-Friedrichshain/Spree* (DWD 17473), 1,9 km entfernt, 35 m Höhe, 24/24 Stunden. Weitere Stationen in der Antwort: Berlin-Mitte (2,6 km), Tempelhof (5,8 km), Dahlem (10,2 km), Potsdam (27,9 km).
- Wien: Station *WIEN/HOHE WARTE* (SYNOP, `observation_type: current`), 4,5 km. Bright Sky deckt also auch Orte außerhalb Deutschlands ab, sofern eine SYNOP-Station in der Nähe ist.
- Die Abfrage `date=D&last_date=D+1` liefert 25 Einträge; der letzte (00:00 des Folgetags) gehört nicht zu D und wird verworfen.
- Quellen vom Typ `forecast` (MOSMIX) sind keine Messung und werden ignoriert.
- Einheiten (Standard `units=dwd`): °C, mm in der Vorstunde, Wind in km/h – identisch zu Open-Meteo, keine Umrechnung nötig.

**Historical Forecast API**: für gestern verfügbar (24/24 Stunden), daher als Fallback geeignet.

**Archive API (ERA5)**: laut Dokumentation erst mit ca. 5 Tagen Verzögerung – für „gestern“ ungeeignet, nicht verwendet.

## Vergleichbarkeit der Variablen

| Variable | Open-Meteo | Bright Sky | Bedeutung am Zeitstempel t |
|---|---|---|---|
| Temperatur | `temperature_2m` °C | `temperature` °C | Momentanwert in 2 m Höhe |
| Niederschlag | `precipitation` mm | `precipitation` mm | Summe der Stunde vor t |
| Wind | `wind_speed_10m` km/h | `wind_speed` km/h | Mittelwind in 10 m Höhe |

## Lizenzen und Limits

- Open-Meteo: frei für nicht-kommerzielle Nutzung, Attribution **CC BY 4.0**. Limits pro IP-Adresse (laut Antwort-Headern): Forecast 5 000 Aufrufe/Stunde, Previous Runs 600 Aufrufe/Minute.
- Bright Sky / DWD: Open Data, Quellenangabe „Deutscher Wetterdienst“.
- **Beobachtung:** In der Cloud-Entwicklungsumgebung teilen sich viele Nutzer dieselbe IP; dort traten HTTP 429 auf. Für die App ohne Bedeutung (jedes Gerät hat eigene IP), aber: automatisierte Tests laufen ausschließlich gegen Fixtures (`tests/fixtures/`), nicht gegen die echten APIs. Die App cached Antworten 15 Minuten.

## Benötigte Hosts (Cloud-Umgebung „meinwetter“)

`api.open-meteo.com`, `previous-runs-api.open-meteo.com`, `historical-forecast-api.open-meteo.com`, `archive-api.open-meteo.com`, `geocoding-api.open-meteo.com`, `api.brightsky.dev`

## Folgen

- Keine eigene Speicherung nötig, um „die Vorhersage von gestern“ zu bekommen; auch Tage vor der Installation sind auswertbar (bis 7 Tage zurück in der App).
- Ist-Wetter ist eine Punktmessung, das Modell gilt für eine Gitterzelle; das wird in der App erklärt.
