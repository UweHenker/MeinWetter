# ADR 001 – Datenquellen

**Status:** Entwurf (MW-02, #2). Die Abschnitte zu Verfügbarkeit, Variablen und Fixtures folgen, sobald echte Abrufe aus einer Umgebung mit Netzfreigabe möglich sind.

## Kontext

Für Vorhersage, „Vorhersage von gestern“ und Ist-Wetter sind Open-Meteo und Bright Sky (DWD) vorgesehen (siehe Entwicklungsplan, Abschnitt 2). In einer früheren Sitzung lieferte Open-Meteo HTTP 429, Bright Sky dagegen antwortete normal.

## Ursache des HTTP 429 bei Open-Meteo

Open-Meteo begrenzt die freie Nutzung **pro IP-Adresse**: 600 Aufrufe pro Minute, 5.000 pro Stunde, 10.000 pro Tag, 300.000 pro Monat ([Nutzungsbedingungen](https://open-meteo.com/en/terms)). Anfragen mit mehr als 10 Variablen oder mehr als 14 Tagen pro Ort zählen anteilig mehrfach ([Preise](https://open-meteo.com/en/pricing)).

Die Cloud-Entwicklungsumgebung verlässt das Internet über gemeinsam genutzte Ausgangs-IP-Adressen. Andere Nutzer derselben IP verbrauchen dasselbe Kontingent; das passt zum Befund, dass schon wenige eigene Anfragen mit 429 beantwortet wurden. Open-Meteo beschreibt genau dieses Problem für geteilte Server ([Diskussion #853](https://github.com/open-meteo/open-meteo/discussions/853)). Ist das Tageskontingent erschöpft, lautet der Grund „Daily API request limit exceeded. Please try again tomorrow.“

**Einschätzung:** Das 429 kommt sehr wahrscheinlich vom geteilten IP-Kontingent der Cloud-Umgebung und nicht von unserem Abrufmuster. In der fertigen App ruft jedes Gerät mit seiner eigenen IP ab, dort ist das Limit bei normaler Nutzung kein Problem. Belegt ist das erst, wenn der `reason`-Text des 429 aus der Cloud-Umgebung protokolliert wurde (offener Punkt).

## Entscheidung: Schutz im HTTP-Client (`src/core/http`)

- **Cache** 15 min je URL und Zusammenführen gleichzeitiger identischer Anfragen.
- **Drosselung pro Host:** Anfragen laufen nacheinander mit mindestens 250 ms Abstand (≤ 240/min, deutlich unter 600/min).
- **Backoff bei 429/5xx:** bis zu 3 Wiederholungen, 1 s · 2^n mit Jitter, höchstens 30 s; `Retry-After` hat Vorrang und bremst auch die folgenden Anfragen an denselben Host.
- **Kein Wiederholen**, wenn das Tages- oder Monatskontingent erschöpft ist; stattdessen `RateLimitError` mit deutscher Meldung.
- **Bündeln:** Clients sollen Variablen pro Anfrage bündeln und ≤ 10 Variablen bzw. ≤ 14 Tage anstreben (`openMeteoCallWeight`).
- Live-Tests (`test:live`) sollen selten und nicht parallel laufen.

## Offen

- Echte Abrufe Berlin/Wien (TC-02.1 bis TC-02.3), Fixtures, Variablen-Tabelle, Zod-Schemas (TC-02.4).
- `reason`-Text des 429 aus der Cloud-Umgebung festhalten.
