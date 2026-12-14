import type { Fetcher } from './http';
import { JsonClient } from './http';
import { DEFAULT_MODEL } from './models';
import type { GeoLocation, HourlySeries, SeriesSet, Variable } from './types';

export const OPEN_METEO = {
  forecast: 'https://api.open-meteo.com/v1/forecast',
  previousRuns: 'https://previous-runs-api.open-meteo.com/v1/forecast',
  historical: 'https://historical-forecast-api.open-meteo.com/v1/forecast',
  geocoding: 'https://geocoding-api.open-meteo.com/v1/search',
};

/** Open-Meteo-Variablen für die Vergleichsvariablen. */
export const OM_VARIABLE: Record<Variable, string> = {
  temperature: 'temperature_2m',
  precipitation: 'precipitation',
  wind: 'wind_speed_10m',
};

const HOURLY = [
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
  'is_day',
];
const DAILY = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_sum',
  'precipitation_probability_max',
  'wind_speed_10m_max',
  'sunrise',
  'sunset',
];
const CURRENT = [
  'temperature_2m',
  'apparent_temperature',
  'precipitation',
  'weather_code',
  'wind_speed_10m',
  'wind_direction_10m',
  'relative_humidity_2m',
  'is_day',
];

function coord(v: number): string {
  return v.toFixed(4);
}

function withModel(params: URLSearchParams, model: string): URLSearchParams {
  if (model && model !== DEFAULT_MODEL) params.set('models', model);
  return params;
}

export function buildForecastUrl(
  loc: GeoLocation,
  opts: { model?: string; days?: number } = {},
): string {
  const days = Math.min(Math.max(opts.days ?? 7, 1), 16);
  const p = new URLSearchParams({
    latitude: coord(loc.latitude),
    longitude: coord(loc.longitude),
    hourly: HOURLY.join(','),
    daily: DAILY.join(','),
    current: CURRENT.join(','),
    timezone: 'auto',
    forecast_days: String(days),
  });
  return `${OPEN_METEO.forecast}?${withModel(p, opts.model ?? DEFAULT_MODEL)}`;
}

/** Vorlauf N Tage: Werte aus dem Modelllauf etwa N × 24 h vor der jeweiligen Stunde. */
export type LeadDays = 1 | 2 | 3;

export function buildPreviousRunsUrl(
  loc: GeoLocation,
  date: string,
  lead: LeadDays,
  model: string = DEFAULT_MODEL,
): string {
  const vars = Object.values(OM_VARIABLE).map((v) => `${v}_previous_day${lead}`);
  const p = new URLSearchParams({
    latitude: coord(loc.latitude),
    longitude: coord(loc.longitude),
    hourly: vars.join(','),
    start_date: date,
    end_date: date,
    timezone: 'auto',
  });
  return `${OPEN_METEO.previousRuns}?${withModel(p, model)}`;
}

export function buildHistoricalUrl(loc: GeoLocation, date: string): string {
  const p = new URLSearchParams({
    latitude: coord(loc.latitude),
    longitude: coord(loc.longitude),
    hourly: Object.values(OM_VARIABLE).join(','),
    start_date: date,
    end_date: date,
    timezone: 'auto',
  });
  return `${OPEN_METEO.historical}?${p}`;
}

export function buildGeocodingUrl(name: string): string {
  const p = new URLSearchParams({ name: name.trim(), count: '8', language: 'de', format: 'json' });
  return `${OPEN_METEO.geocoding}?${p}`;
}

// ---------- Antworten ----------

type Num = number | null;

interface OmBase {
  latitude: number;
  longitude: number;
  elevation?: number;
  timezone: string;
  utc_offset_seconds?: number;
}

interface OmForecastJson extends OmBase {
  current?: Record<string, Num | string>;
  hourly: Record<string, Num[] | string[]>;
  daily: Record<string, Num[] | string[]>;
}

export interface HourlyPoint {
  time: string;
  temperature: Num;
  apparentTemperature: Num;
  precipitation: Num;
  precipitationProbability: Num;
  weatherCode: Num;
  cloudCover: Num;
  windSpeed: Num;
  windGusts: Num;
  windDirection: Num;
  humidity: Num;
  isDay: boolean;
}

export interface DailyPoint {
  date: string;
  weatherCode: Num;
  tempMax: Num;
  tempMin: Num;
  precipitationSum: Num;
  precipitationProbability: Num;
  windMax: Num;
  sunrise: string | null;
  sunset: string | null;
}

export interface CurrentWeather {
  time: string;
  temperature: Num;
  apparentTemperature: Num;
  precipitation: Num;
  weatherCode: Num;
  windSpeed: Num;
  windDirection: Num;
  humidity: Num;
  isDay: boolean;
}

export interface Forecast {
  timezone: string;
  latitude: number;
  longitude: number;
  elevation: number | null;
  current: CurrentWeather | null;
  hourly: HourlyPoint[];
  daily: DailyPoint[];
}

function arr(obj: Record<string, unknown> | undefined, key: string): unknown[] {
  const v = obj?.[key];
  return Array.isArray(v) ? v : [];
}

function num(v: unknown): Num {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function str(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function assertBase(json: unknown): asserts json is OmBase {
  if (!json || typeof json !== 'object' || typeof (json as OmBase).timezone !== 'string') {
    throw new Error('Unerwartete Antwort von Open-Meteo (Zeitzone fehlt).');
  }
}

export function parseForecast(json: unknown): Forecast {
  assertBase(json);
  const j = json as OmForecastJson;
  const h = j.hourly as Record<string, unknown>;
  const d = j.daily as Record<string, unknown>;
  const times = arr(h, 'time');
  const hourly: HourlyPoint[] = times.map((t, i) => ({
    time: String(t),
    temperature: num(arr(h, 'temperature_2m')[i]),
    apparentTemperature: num(arr(h, 'apparent_temperature')[i]),
    precipitation: num(arr(h, 'precipitation')[i]),
    precipitationProbability: num(arr(h, 'precipitation_probability')[i]),
    weatherCode: num(arr(h, 'weather_code')[i]),
    cloudCover: num(arr(h, 'cloud_cover')[i]),
    windSpeed: num(arr(h, 'wind_speed_10m')[i]),
    windGusts: num(arr(h, 'wind_gusts_10m')[i]),
    windDirection: num(arr(h, 'wind_direction_10m')[i]),
    humidity: num(arr(h, 'relative_humidity_2m')[i]),
    isDay: arr(h, 'is_day')[i] !== 0,
  }));
  const daily: DailyPoint[] = arr(d, 'time').map((t, i) => ({
    date: String(t),
    weatherCode: num(arr(d, 'weather_code')[i]),
    tempMax: num(arr(d, 'temperature_2m_max')[i]),
    tempMin: num(arr(d, 'temperature_2m_min')[i]),
    precipitationSum: num(arr(d, 'precipitation_sum')[i]),
    precipitationProbability: num(arr(d, 'precipitation_probability_max')[i]),
    windMax: num(arr(d, 'wind_speed_10m_max')[i]),
    sunrise: str(arr(d, 'sunrise')[i]),
    sunset: str(arr(d, 'sunset')[i]),
  }));
  const c = j.current;
  const current: CurrentWeather | null = c
    ? {
        time: String(c.time ?? ''),
        temperature: num(c.temperature_2m),
        apparentTemperature: num(c.apparent_temperature),
        precipitation: num(c.precipitation),
        weatherCode: num(c.weather_code),
        windSpeed: num(c.wind_speed_10m),
        windDirection: num(c.wind_direction_10m),
        humidity: num(c.relative_humidity_2m),
        isDay: c.is_day !== 0,
      }
    : null;
  return {
    timezone: j.timezone,
    latitude: j.latitude,
    longitude: j.longitude,
    elevation: num(j.elevation),
    current,
    hourly,
    daily,
  };
}

export interface HourlyResult {
  timezone: string;
  elevation: number | null;
  series: SeriesSet;
}

function seriesFrom(h: Record<string, unknown>, key: string): HourlySeries {
  return {
    times: arr(h, 'time').map(String),
    values: arr(h, key).map(num),
  };
}

function hourlyResult(json: unknown, suffix: string): HourlyResult {
  assertBase(json);
  const j = json as OmBase & { hourly?: Record<string, unknown> };
  const h = j.hourly ?? {};
  const s = (v: Variable) => seriesFrom(h, `${OM_VARIABLE[v]}${suffix}`);
  return {
    timezone: j.timezone,
    elevation: num(j.elevation),
    series: { temperature: s('temperature'), precipitation: s('precipitation'), wind: s('wind') },
  };
}

/** Antwort der Previous Runs API → Vorhersage mit Vorlauf `lead`. */
export function parsePreviousRuns(json: unknown, lead: LeadDays): HourlyResult {
  return hourlyResult(json, `_previous_day${lead}`);
}

/** Antwort der Historical Forecast API → modellbasierte Analyse („Ist-Wetter“ ohne Messung). */
export function parseHistorical(json: unknown): HourlyResult {
  return hourlyResult(json, '');
}

export function parseGeocoding(json: unknown): GeoLocation[] {
  const results = (json as { results?: unknown[] } | null)?.results;
  if (!Array.isArray(results)) return [];
  return results.flatMap((r) => {
    if (!r || typeof r !== 'object') return [];
    const o = r as Record<string, unknown>;
    if (typeof o.latitude !== 'number' || typeof o.longitude !== 'number') return [];
    return [
      {
        latitude: o.latitude,
        longitude: o.longitude,
        name: str(o.name) ?? undefined,
        region: str(o.admin1) ?? undefined,
        country: str(o.country) ?? undefined,
        elevation: num(o.elevation) ?? undefined,
        timezone: str(o.timezone) ?? undefined,
      },
    ];
  });
}

/** Zugriff auf alle Open-Meteo-Dienste mit gemeinsamem Cache. */
export class OpenMeteo {
  readonly client: JsonClient;
  constructor(clientOrFetcher: JsonClient | Fetcher) {
    this.client =
      clientOrFetcher instanceof JsonClient ? clientOrFetcher : new JsonClient(clientOrFetcher);
  }

  async forecast(loc: GeoLocation, opts: { model?: string; days?: number } = {}) {
    return parseForecast(await this.client.get(buildForecastUrl(loc, opts)));
  }

  async pastForecast(loc: GeoLocation, date: string, lead: LeadDays, model?: string) {
    return parsePreviousRuns(
      await this.client.get(buildPreviousRunsUrl(loc, date, lead, model)),
      lead,
    );
  }

  async analysis(loc: GeoLocation, date: string) {
    return parseHistorical(await this.client.get(buildHistoricalUrl(loc, date)));
  }

  async search(name: string) {
    if (name.trim().length < 2) return [];
    return parseGeocoding(await this.client.get(buildGeocodingUrl(name)));
  }
}
