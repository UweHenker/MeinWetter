import { addDays } from './dates';
import type { JsonClient } from './http';
import type { GeoLocation, SeriesSet } from './types';

/** Bright Sky: DWD-Messwerte (und internationale SYNOP-Stationen), Open Data, ohne Schlüssel. */
export const BRIGHT_SKY = 'https://api.brightsky.dev/weather';

export function buildBrightSkyUrl(loc: GeoLocation, date: string, timeZone: string): string {
  const p = new URLSearchParams({
    lat: loc.latitude.toFixed(4),
    lon: loc.longitude.toFixed(4),
    date,
    last_date: addDays(date, 1),
    tz: timeZone,
  });
  return `${BRIGHT_SKY}?${p}`;
}

export interface Station {
  id: number;
  name: string;
  /** Entfernung zum Standort in km. */
  distanceKm: number;
  heightM: number | null;
  dwdId: string | null;
  observationType: string;
}

export interface StationObservation {
  station: Station;
  series: SeriesSet;
  /** Anzahl Stunden des Tages mit Temperaturmessung. */
  hoursWithData: number;
}

interface BsRecord {
  timestamp: string;
  source_id: number;
  temperature: number | null;
  precipitation: number | null;
  wind_speed: number | null;
}
interface BsSource {
  id: number;
  station_name: string;
  distance: number;
  height?: number | null;
  dwd_station_id?: string | null;
  observation_type: string;
}

/** Beobachtungsarten, die echte Messungen sind (keine MOSMIX-Vorhersage). */
const MEASURED = new Set(['historical', 'current', 'synop', 'recent']);

/**
 * Wandelt die Bright-Sky-Antwort in Stundenreihen für `date` (Ortszeit) um.
 * Zeitstempel werden auf `YYYY-MM-DDTHH:mm` gekürzt; die Abfrage muss dazu mit `tz` des Orts erfolgen.
 * Einheiten (Standard „dwd“): °C, mm in der Vorstunde, km/h.
 */
export function parseBrightSky(json: unknown, date: string): StationObservation | null {
  const j = json as { weather?: BsRecord[]; sources?: BsSource[] } | null;
  const sources = (j?.sources ?? []).filter((s) => MEASURED.has(s.observation_type));
  const records = (j?.weather ?? []).filter(
    (r) => r.timestamp.startsWith(date) && sources.some((s) => s.id === r.source_id),
  );
  if (records.length === 0) return null;

  // Hauptstation = die Station, die die meisten Stunden liefert.
  const count = new Map<number, number>();
  for (const r of records) count.set(r.source_id, (count.get(r.source_id) ?? 0) + 1);
  const mainId = [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const src = sources.find((s) => s.id === mainId);
  if (!src) return null;

  const times = records.map((r) => r.timestamp.slice(0, 16));
  const val = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const series: SeriesSet = {
    temperature: { times, values: records.map((r) => val(r.temperature)) },
    precipitation: { times, values: records.map((r) => val(r.precipitation)) },
    wind: { times, values: records.map((r) => val(r.wind_speed)) },
  };
  return {
    station: {
      id: src.id,
      name: src.station_name,
      distanceKm: src.distance / 1000,
      heightM: val(src.height),
      dwdId: src.dwd_station_id ?? null,
      observationType: src.observation_type,
    },
    series,
    hoursWithData: series.temperature.values.filter((v) => v !== null).length,
  };
}

export async function fetchStationObservation(
  client: JsonClient,
  loc: GeoLocation,
  date: string,
  timeZone: string,
): Promise<StationObservation | null> {
  return parseBrightSky(await client.get(buildBrightSkyUrl(loc, date, timeZone)), date);
}
