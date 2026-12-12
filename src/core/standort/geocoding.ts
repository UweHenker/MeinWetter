import type { HttpClient } from '../http/client';
import type { Standort } from './standort';

/** Ortssuche über die Open-Meteo Geocoding API (deutsche Ortsnamen). */
export const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';

/** Unterhalb dieser Länge wird nicht gesucht (die API liefert dann ohnehin nichts Sinnvolles). */
export const MIN_SUCHLAENGE = 2;

export function geocodingUrl(suchbegriff: string, anzahl = 10): string {
  const q = new URLSearchParams({
    name: suchbegriff.trim(),
    count: String(anzahl),
    language: 'de',
    format: 'json',
  });
  return `${GEOCODING_URL}?${q.toString()}`;
}

interface RohTreffer {
  name?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  admin1?: unknown;
  country?: unknown;
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);

/** Wandelt eine Geocoding-Antwort in Standorte um; unvollständige Treffer werden verworfen. */
export function parseGeocoding(antwort: unknown): Standort[] {
  if (typeof antwort !== 'object' || antwort === null) return [];
  const results = (antwort as { results?: unknown }).results;
  if (!Array.isArray(results)) return [];
  const orte: Standort[] = [];
  for (const r of results as RohTreffer[]) {
    const name = text(r?.name);
    if (!name || typeof r.latitude !== 'number' || typeof r.longitude !== 'number') continue;
    orte.push({
      name,
      region: text(r.admin1),
      land: text(r.country),
      breite: r.latitude,
      laenge: r.longitude,
      quelle: 'suche',
    });
  }
  return orte;
}

/** Sucht Orte; zu kurze Suchbegriffe lösen keinen Request aus. */
export async function sucheOrte(http: HttpClient, suchbegriff: string): Promise<Standort[]> {
  if (suchbegriff.trim().length < MIN_SUCHLAENGE) return [];
  return parseGeocoding(await http.getJson(geocodingUrl(suchbegriff)));
}
