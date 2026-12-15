import type { HttpClient } from '../http/client';
import { AntwortFormatError, ApiError } from '../http/fehler';
import { openMeteoAntwortSchema, openMeteoFehlerSchema, type OpenMeteoAntwort } from '../schemas';
import type { Wert } from '../vergleich/kennzahlen';
import { lokaleZeitZuUtc } from '../vergleich/zeit';

/**
 * Open-Meteo-Client für die aktuelle Vorhersage (MW-04).
 * Cache (15 min), Drosselung und Wiederholungen übernimmt der gemeinsame HTTP-Client.
 */
export const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

export const STUNDEN_VARIABLEN = [
  'temperature_2m',
  'apparent_temperature',
  'precipitation',
  'precipitation_probability',
  'weather_code',
  'cloud_cover',
  'wind_speed_10m',
  'wind_gusts_10m',
  'wind_direction_10m',
  'relative_humidity_2m',
  'pressure_msl',
] as const;

export const TAGES_VARIABLEN = [
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_sum',
  'precipitation_probability_max',
  'weather_code',
  'sunrise',
  'sunset',
] as const;

export const STANDARD_TAGE = 7;
export const MAX_TAGE = 16;

export interface Koordinaten {
  breite: number;
  laenge: number;
}

export interface VorhersageOptionen {
  /** Anzahl Tage ab heute (Ortszeit), 1 bis 16. Standard 7. */
  tage?: number;
  /** Open-Meteo-Modell, z. B. `icon_d2`; ohne Angabe wählt Open-Meteo die beste Kombination. */
  modell?: string;
  /** MW-22: Höchstalter einer zwischengespeicherten Antwort in ms (automatische Aktualisierung). */
  maxAlterMs?: number;
}

/** Zeitpunkt in zwei Formen: UTC für Berechnungen, Ortszeit des Standorts für die Anzeige. */
export interface Zeitpunkt {
  /** UTC in Millisekunden. */
  zeit: number;
  /** Ortszeit des Standorts, `JJJJ-MM-TTTHH:MM` (nicht die Gerätezeit). */
  lokal: string;
}

/** Werte einer Stunde. Einheiten: °C, mm, %, km/h, °, hPa. Fehlende Werte sind `null`. */
export interface VorhersageStunde extends Zeitpunkt {
  temperatur: Wert;
  gefuehlt: Wert;
  /** Summe der vorangehenden Stunde. */
  niederschlag: Wert;
  niederschlagWahrscheinlichkeit: Wert;
  /** WMO-Wettercode. */
  wettercode: Wert;
  bewoelkung: Wert;
  wind: Wert;
  /** Maximum der vorangehenden Stunde. */
  boeen: Wert;
  windrichtung: Wert;
  feuchte: Wert;
  luftdruck: Wert;
}

export interface VorhersageTag {
  /** Kalenderdatum `JJJJ-MM-TT` in der Ortszeit des Standorts. */
  datum: string;
  tmax: Wert;
  tmin: Wert;
  niederschlagSumme: Wert;
  niederschlagWahrscheinlichkeit: Wert;
  wettercode: Wert;
  sonnenaufgang: Zeitpunkt | null;
  sonnenuntergang: Zeitpunkt | null;
}

export interface Vorhersage {
  /** Gitterpunkt des Modells (weicht leicht vom angefragten Ort ab). */
  breite: number;
  laenge: number;
  hoehe: number | null;
  /** IANA-Zeitzone des Standorts, z. B. `Europe/Berlin`. */
  zeitzone: string;
  zeitzoneKuerzel: string | null;
  stunden: VorhersageStunde[];
  tage: VorhersageTag[];
}

/** Baut die Anfrage-URL. Koordinaten werden auf 4 Stellen gerundet (≈ 11 m), damit der Cache greift. */
export function forecastUrl(ort: Koordinaten, optionen: VorhersageOptionen = {}): string {
  const tage = optionen.tage ?? STANDARD_TAGE;
  if (!Number.isInteger(tage) || tage < 1 || tage > MAX_TAGE) {
    throw new RangeError(`Die Vorhersage umfasst 1 bis ${MAX_TAGE} Tage (angefragt: ${tage}).`);
  }
  const q = new URLSearchParams({
    latitude: ort.breite.toFixed(4),
    longitude: ort.laenge.toFixed(4),
    hourly: STUNDEN_VARIABLEN.join(','),
    daily: TAGES_VARIABLEN.join(','),
    timezone: 'auto',
    forecast_days: String(tage),
  });
  if (optionen.modell) q.set('models', optionen.modell);
  return `${FORECAST_URL}?${q.toString()}`;
}

/** Ruft die Vorhersage ab, prüft sie und übersetzt sie in das interne Modell. */
export async function fetchForecast(
  http: HttpClient,
  ort: Koordinaten,
  optionen: VorhersageOptionen = {},
): Promise<Vorhersage> {
  const url = forecastUrl(ort, optionen);
  const anfrage = optionen.maxAlterMs === undefined ? {} : { maxAlterMs: optionen.maxAlterMs };
  return parseForecast(await http.getJson(url, anfrage), url);
}

/** Prüft eine Forecast-Antwort und übersetzt sie. Wirft `ApiError` bzw. `AntwortFormatError`. */
export function parseForecast(antwort: unknown, url = FORECAST_URL): Vorhersage {
  const fehler = openMeteoFehlerSchema.safeParse(antwort);
  if (fehler.success) throw new ApiError(url, 200, fehler.data.reason);

  const geprueft = openMeteoAntwortSchema.safeParse(antwort);
  if (!geprueft.success) {
    const details = geprueft.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join('.') || '(Wurzel)'}: ${i.message}`)
      .join('; ');
    throw new AntwortFormatError(url, details);
  }
  return uebersetze(geprueft.data, url);
}

function uebersetze(a: OpenMeteoAntwort, url: string): Vorhersage {
  const tz = a.timezone;
  try {
    return {
      breite: a.latitude,
      laenge: a.longitude,
      hoehe: a.elevation ?? null,
      zeitzone: tz,
      zeitzoneKuerzel: a.timezone_abbreviation ?? null,
      stunden: stunden(a, tz),
      tage: tage(a, tz),
    };
  } catch (cause) {
    // z. B. unbekannte Zeitzone oder ungültige Zeitangabe
    throw new AntwortFormatError(url, String(cause));
  }
}

const STUNDE_MS = 3_600_000;

function stunden(a: OpenMeteoAntwort, tz: string): VorhersageStunde[] {
  const h = a.hourly;
  if (!h || h.time.length === 0) return [];
  const w = (name: (typeof STUNDEN_VARIABLEN)[number], i: number): Wert => zahl(h[name]?.[i]);
  // Open-Meteo liefert lückenlose UTC-Stunden, nur in Ortszeit beschriftet. Deshalb von der
  // ersten Stunde aus in Stundenschritten rechnen; so bleiben Tage der Zeitumstellung eindeutig.
  const start = lokaleZeitZuUtc(h.time[0]!, tz);
  return h.time.map((lokal, i) => ({
    zeit: start + i * STUNDE_MS,
    lokal,
    temperatur: w('temperature_2m', i),
    gefuehlt: w('apparent_temperature', i),
    niederschlag: w('precipitation', i),
    niederschlagWahrscheinlichkeit: w('precipitation_probability', i),
    wettercode: w('weather_code', i),
    bewoelkung: w('cloud_cover', i),
    wind: w('wind_speed_10m', i),
    boeen: w('wind_gusts_10m', i),
    windrichtung: w('wind_direction_10m', i),
    feuchte: w('relative_humidity_2m', i),
    luftdruck: w('pressure_msl', i),
  }));
}

function tage(a: OpenMeteoAntwort, tz: string): VorhersageTag[] {
  const d = a.daily;
  if (!d) return [];
  const wert = (name: (typeof TAGES_VARIABLEN)[number], i: number): Wert => zahl(d[name]?.[i]);
  const zeitpunkt = (name: string, i: number): Zeitpunkt | null => {
    const v = d[name]?.[i];
    return typeof v === 'string' ? { zeit: lokaleZeitZuUtc(v, tz), lokal: v } : null;
  };
  return d.time.map((datum, i) => ({
    datum,
    tmax: wert('temperature_2m_max', i),
    tmin: wert('temperature_2m_min', i),
    niederschlagSumme: wert('precipitation_sum', i),
    niederschlagWahrscheinlichkeit: wert('precipitation_probability_max', i),
    wettercode: wert('weather_code', i),
    sonnenaufgang: zeitpunkt('sunrise', i),
    sonnenuntergang: zeitpunkt('sunset', i),
  }));
}

/** Fehlende oder nicht-numerische Werte bleiben `null`, nie 0. */
function zahl(v: unknown): Wert {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}
