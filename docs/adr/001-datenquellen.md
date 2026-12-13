# ADR 001 – Datenquellen

**Status:** Angenommen (MW-02, #2), 12.12.2026. Grundlage sind echte Abrufe für Berlin und Wien (Tag 11.12.2026), abgelegt unter `tests/fixtures/`.

## Kontext

MeinWetter braucht drei Datenarten: die aktuelle **Vorhersage**, die **Vorhersage von gestern** für denselben Zeitraum und das **Ist-Wetter**. Vorgabe: frei zugänglich, ohne Schlüssel, ohne eigenes Backend.

## Entscheidung je Zweck

| Zweck | Quelle | Begründung | Abdeckung | Zeitliche Verfügbarkeit |
|---|---|---|---|---|
| Vorhersage | Open-Meteo Forecast API `api.open-meteo.com/v1/forecast` | Viele Modelle (`models=`), alle MW-04-Variablen, Zeitstempel in Ortszeit (`timezone=auto`) | Weltweit | Bis 16 Tage voraus, stündlich aktualisiert |
| Vorhersage von gestern | Open-Meteo Previous Runs API `previous-runs-api.open-meteo.com/v1/forecast`, Variablen `<name>_previous_dayN` (N = 1…7) | Liefert den Wert, den der Lauf von vor N Tagen vorhergesagt hat; wir müssen nichts selbst speichern | Weltweit | Für gestern sofort vollständig: Am 12.12. lieferte `temperature_2m_previous_day1` für den 11.12. alle 24 Stunden, für Berlin und Wien ohne `null` |
| Ist-Wetter, Deutschland | Bright Sky `api.brightsky.dev/weather` (DWD-Stationen) | Echte Messungen; der beste Maßstab für „Realität“ | Deutschland (DWD-Stationen); `max_dist` Standard 50 km | Gestern am Folgetag vollständig: Berlin hatte am 12.12. 25 Werte für den 11.12. (`observation_type = historical`, `last_record` 12.12. 00:00) |
| Ist-Wetter, Fallback und Ausland | Open-Meteo Historical Forecast API `historical-forecast-api.open-meteo.com/v1/forecast` | Weltweit, lückenlos; aber Modellanalyse und keine Messung, wird in der UI so gekennzeichnet | Weltweit | Gestern am 12.12. für Berlin und Wien vollständig (24 Werte, keine `null`) |
| Nicht genutzt | Open-Meteo Archive (ERA5) | Daten erst nach etwa 5 Tagen verfügbar, für „gestern“ ungeeignet | – | – |

### Verhalten außerhalb Deutschlands (Wien, TC-02.3)

Bright Sky liefert für Wien Werte der Station **WIEN/HOHE WARTE** (WMO 11035, 4,7 km entfernt) mit `observation_type = current` und ohne DWD-Kennung, also SYNOP-Meldungen. Diese sind lückenhaft: am 11.12. fehlten Niederschlag in 8 von 25 Stunden, Böen in 9, Bewölkung in 8. Daher gilt: Außerhalb Deutschlands bzw. wenn Werte fehlen oder die Station über 25 km entfernt ist, nutzt MW-08 die Historical Forecast API als Fallback und kennzeichnet das.

## Vergleichbare Variablen

| Größe | Open-Meteo (Forecast, Previous Runs, Historical) | Bright Sky | Einheit | Bezugszeitraum (Wert zum Zeitstempel T) |
|---|---|---|---|---|
| Temperatur 2 m | `temperature_2m` | `temperature` | °C | Momentanwert zu T |
| Niederschlag | `precipitation` | `precipitation` | mm | **Summe der Vorstunde** (T − 1 h bis T), beide Quellen |
| Wind 10 m | `wind_speed_10m` | `wind_speed` | km/h | Open-Meteo: Momentanwert zu T; Bright Sky: **Mittel der Vorstunde** |
| Böen 10 m | `wind_gusts_10m` | `wind_gust_speed` | km/h | **Maximum der Vorstunde**, beide Quellen |
| Relative Feuchte 2 m | `relative_humidity_2m` | `relative_humidity` | % | Momentanwert zu T |
| Luftdruck (Meeresniveau) | `pressure_msl` | `pressure_msl` | hPa | Momentanwert zu T |
| Bewölkung | `cloud_cover` | `cloud_cover` | % | Momentanwert zu T (Bright Sky: nicht an allen Stationen) |

Einheiten von Bright Sky gelten für `units=dwd` (Standard). Der Unterschied beim Wind (Moment vs. Stundenmittel) ist klein, wird aber in der UI-Erklärung von MW-10 erwähnt. Die Engine aus MW-09 vergleicht Temperatur, Niederschlag, Wind und Böen.

Hinweise zu den Antworten:
- Open-Meteo liefert bei `timezone=auto` lokale Zeitstempel ohne Offset (`2026-12-11T00:00`) plus `timezone` und `utc_offset_seconds`. Die Werte sind lückenlose UTC-Stunden; der Client rechnet daher von der ersten Stunde in Stundenschritten (siehe MW-04).
- Bright Sky liefert Zeitstempel mit Offset. `last_date` ist **inklusiv**; ohne `last_date` (Standard `date + 1 Tag`) kommen 25 Werte, der letzte gehört zum Folgetag.
- Bright Sky füllt Lücken der nächsten Station aus Nachbarstationen auf (`fallback_source_ids`). Die Station je Wert steht in `source_id`.

Schemas: `src/core/schemas` (Zod). Alle Fixtures werden in `tests/unit/fixtures.test.ts` dagegen geprüft (TC-02.4).

## Lizenz und Attribution

- **Open-Meteo:** frei für nicht-kommerzielle Nutzung, Daten unter CC BY 4.0. In der App: „Wetterdaten von Open-Meteo.com (CC BY 4.0)“ mit Link. Kommerzielle Nutzung bräuchte einen API-Schlüssel (kostenpflichtig).
- **Bright Sky / DWD:** Bright Sky ist frei für alle Zwecke; es gelten die Nutzungsbedingungen des DWD (Quellenangabe „Deutscher Wetterdienst“, ggf. mit Hinweis auf Veränderungen). In der App: „Messwerte: Deutscher Wetterdienst, über Bright Sky“.
- Die Attribution kommt auf die Info-Seite (MW-14) und in die Rückblick-Ansicht (MW-10).

## Limits

Open-Meteo begrenzt die freie Nutzung **pro IP-Adresse**: 600 Aufrufe pro Minute, 5.000 pro Stunde, 10.000 pro Tag, 300.000 pro Monat. Anfragen mit mehr als 10 Variablen oder mehr als 14 Tagen pro Ort zählen anteilig mehrfach. Bright Sky nennt kein festes Limit; wir behandeln es genauso schonend.

### Ursache des HTTP 429 in der Cloud-Umgebung (geprüft)

Am 12.12.2026 antwortete `api.open-meteo.com` schon auf die **erste** eigene Anfrage des Tages mit HTTP 429:

```
X-RateLimit-Limit: 10000.0
X-RateLimit-Remaining: 0.0
X-RateLimit-Window: 86400
Retry-After: 29097
{"error":true,"reason":"Daily API request limit exceeded. Please try again tomorrow."}
```

Das Tageskontingent von 10.000 Aufrufen war also verbraucht, bevor wir eine Anfrage gestellt hatten. Gleichzeitig antworteten andere Open-Meteo-Hosts teils normal (`X-RateLimit-Limit: 600.0`, `Remaining: 599.0`) und teils ebenfalls mit 429. Das passt nur zu **geteilten, wechselnden Ausgangs-IP-Adressen** der Cloud-Umgebung, deren Kontingent andere Nutzer verbrauchen. Die Vermutung aus Teil 1 ist damit bestätigt. Das Kontingent wird um 00:00 UTC zurückgesetzt (`X-RateLimit-Reset`).

Folgen:
- In der fertigen App ruft jedes Gerät mit eigener IP ab; dort ist das Limit kein Problem.
- In der Cloud-Umgebung sind Open-Meteo-Abrufe nicht verlässlich. Unit-Tests nutzen deshalb nur Fixtures; Live-Tests (`npm run test:live`) und `npm run fixtures:abrufen` laufen selten und am besten vom eigenen Rechner.

## Entscheidung: Schutz im HTTP-Client (`src/core/http`)

- **Cache** 15 min je URL und Zusammenführen gleichzeitiger identischer Anfragen.
- **Drosselung pro Host:** Anfragen laufen nacheinander mit mindestens 250 ms Abstand (≤ 240/min, deutlich unter 600/min).
- **Backoff bei 429/5xx:** bis zu 3 Wiederholungen, 1 s · 2^n mit Jitter, höchstens 30 s; `Retry-After` hat Vorrang und bremst auch die folgenden Anfragen an denselben Host.
- **Kein Wiederholen**, wenn das Tages- oder Monatskontingent erschöpft ist; stattdessen `RateLimitError` mit deutscher Meldung.
- **Bündeln:** Clients bündeln Variablen pro Anfrage und streben ≤ 10 Variablen bzw. ≤ 14 Tage an (`openMeteoCallWeight`). Die MW-04-Anfrage (11 Stunden- + 7 Tagesvariablen, 7 Tage) zählt 1,8 Aufrufe.

## Benötigte Hosts (Cloud-Entwicklungsumgebung)

`api.open-meteo.com`, `previous-runs-api.open-meteo.com`, `historical-forecast-api.open-meteo.com`, `geocoding-api.open-meteo.com`, `api.brightsky.dev`; optional `archive-api.open-meteo.com`. Alle sind in der Umgebung „meinwetter“ freigegeben. Die Dokuseiten `open-meteo.com` und `brightsky.dev` sind nicht freigegeben; die Bright-Sky-Feldbeschreibungen stammen aus `api.brightsky.dev/openapi.json`.

## Offen

- `forecast-berlin-7d.json` gegen eine Antwort von `api.open-meteo.com` tauschen, sobald das Kontingent es zulässt (Struktur identisch).
- Previous Runs API mit `models=`: Am 13.12.2026 lieferte `models=icon_d2` für Berlin, 12.12., alle vier Vergleichsvariablen mit `_previous_day1` vollständig (MW-07). Die übrigen Modelle der Liste sind noch ungeprüft; weitere Abrufe scheiterten am geteilten Tageskontingent (HTTP 429).
