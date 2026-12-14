/** Ein Ort, für den Wetter abgefragt wird. */
export interface GeoLocation {
  latitude: number;
  longitude: number;
  name?: string;
  region?: string;
  country?: string;
  elevation?: number;
  /** IANA-Zeitzone, falls bekannt (z. B. aus der Ortssuche). */
  timezone?: string;
}

/** Variablen, die im Rückblick verglichen werden. */
export type Variable = 'temperature' | 'precipitation' | 'wind';

export const VARIABLES: readonly Variable[] = ['temperature', 'precipitation', 'wind'];

/**
 * Stündliche Zeitreihe. `times` sind lokale Zeitstempel des Standorts im Format
 * `YYYY-MM-DDTHH:mm` (ohne Zeitzone). Fehlende Werte sind `null`, niemals 0.
 */
export interface HourlySeries {
  times: string[];
  values: (number | null)[];
}

export type SeriesSet = Record<Variable, HourlySeries>;

export const UNITS: Record<Variable, string> = {
  temperature: '°C',
  precipitation: 'mm',
  wind: 'km/h',
};

export const VARIABLE_LABELS: Record<Variable, string> = {
  temperature: 'Temperatur',
  precipitation: 'Niederschlag',
  wind: 'Wind',
};
