// Lädt echte API-Antworten als Test-Fixtures nach tests/fixtures/ (MW-02).
//
//   npm run fixtures:abrufen               # „gestern“ in Europe/Berlin
//   npm run fixtures:abrufen -- 2026-12-11 # bestimmter Tag
//
// Am besten auf dem eigenen Rechner ausführen: Die Cloud-Umgebung teilt ihre Ausgangs-IP
// mit anderen Nutzern, und Open-Meteo antwortet dort oft mit 429 (Tageskontingent, ADR 001).
// Zwischen zwei Abrufen liegen 1,5 s; Fehlerantworten werden gemeldet und nicht gespeichert.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ziel = join(dirname(fileURLToPath(import.meta.url)), '..', 'tests', 'fixtures');

function gestern() {
  const heute = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());
  const d = new Date(`${heute}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

const tag = process.argv[2] ?? gestern();
if (!/^\d{4}-\d{2}-\d{2}$/.test(tag)) {
  console.error(`Ungültiges Datum: ${tag} (erwartet JJJJ-MM-TT)`);
  process.exit(2);
}

const orte = {
  berlin: { lat: 52.52, lon: 13.405, tz: 'Europe/Berlin' },
  wien: { lat: 48.2082, lon: 16.3738, tz: 'Europe/Vienna' },
  tokio: { lat: 35.6895, lon: 139.6917, tz: 'Asia/Tokyo' },
};

const STUNDE =
  'temperature_2m,apparent_temperature,precipitation,precipitation_probability,weather_code,' +
  'cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m,relative_humidity_2m,pressure_msl';
const TAG =
  'temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,' +
  'weather_code,sunrise,sunset';
const VERGLEICH = 'temperature_2m,precipitation,wind_speed_10m,wind_gusts_10m';
const VORLAUF = [
  'temperature_2m_previous_day1',
  'temperature_2m_previous_day2',
  'precipitation_previous_day1',
  'wind_speed_10m_previous_day1',
  'wind_gusts_10m_previous_day1',
].join(',');

const om = (host, ort, query) =>
  `https://${host}/v1/forecast?latitude=${ort.lat}&longitude=${ort.lon}&${query}&timezone=auto`;
const bs = (ort) =>
  `https://api.brightsky.dev/weather?lat=${ort.lat}&lon=${ort.lon}&date=${tag}&tz=${ort.tz}`;
const zeitraum = `start_date=${tag}&end_date=${tag}`;

const abrufe = [
  ...['berlin', 'tokio'].map((o) => [
    `open-meteo/forecast-${o}-7d.json`,
    om('api.open-meteo.com', orte[o], `hourly=${STUNDE}&daily=${TAG}&forecast_days=7`),
  ]),
  // MW-06: ICON-D2 reicht nur etwa 48 h; danach liefert Open-Meteo `null`.
  [
    'open-meteo/forecast-berlin-icon-d2-7d.json',
    om(
      'api.open-meteo.com',
      orte.berlin,
      `hourly=${STUNDE}&daily=${TAG}&forecast_days=7&models=icon_d2`,
    ),
  ],
  // MW-06: Tokio liegt außerhalb des ICON-D2-Gebiets; Open-Meteo antwortet mit HTTP 400.
  [
    'open-meteo/fehler-icon-d2-ausserhalb-tokio.json',
    om('api.open-meteo.com', orte.tokio, `hourly=${STUNDE}&forecast_days=1&models=icon_d2`),
  ],
  ...['berlin', 'wien'].flatMap((o) => [
    [
      `open-meteo/previous-runs-${o}-${tag}.json`,
      om(
        'previous-runs-api.open-meteo.com',
        orte[o],
        `hourly=temperature_2m,${VORLAUF}&${zeitraum}`,
      ),
    ],
    [
      `open-meteo/historical-forecast-${o}-${tag}.json`,
      om('historical-forecast-api.open-meteo.com', orte[o], `hourly=${VERGLEICH}&${zeitraum}`),
    ],
    [`brightsky/weather-${o}-${tag}.json`, bs(orte[o])],
  ]),
];

let fehler = 0;
for (const [datei, url] of abrufe) {
  const antwort = await fetch(url);
  const text = await antwort.text();
  if (!antwort.ok) {
    fehler++;
    console.error(`✗ ${datei}: HTTP ${antwort.status} ${text.slice(0, 200)}`);
  } else {
    await mkdir(dirname(join(ziel, datei)), { recursive: true });
    await writeFile(join(ziel, datei), text);
    console.log(`✓ ${datei}`);
  }
  await new Promise((r) => setTimeout(r, 1500));
}
process.exit(fehler ? 1 : 0);
