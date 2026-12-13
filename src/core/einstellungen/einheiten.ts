import type { Wert } from '../vergleich/kennzahlen';

/**
 * Einheiten-Umrechnung für die Anzeige (MW-06). Intern und im Cache bleiben alle
 * Werte in °C, km/h und mm, damit Vergleiche nicht von der Anzeige abhängen.
 */
export type TemperaturEinheit = 'C' | 'F';
export type WindEinheit = 'kmh' | 'ms';

export const TEMPERATUR_EINHEITEN: readonly TemperaturEinheit[] = ['C', 'F'];
export const WIND_EINHEITEN: readonly WindEinheit[] = ['kmh', 'ms'];

export const EINHEIT_TEXT = {
  C: '°C',
  F: '°F',
  kmh: 'km/h',
  ms: 'm/s',
} as const satisfies Record<TemperaturEinheit | WindEinheit, string>;

/** Nachkommastellen für die Windanzeige. */
export const WIND_STELLEN: Record<WindEinheit, number> = { kmh: 0, ms: 1 };

/** °C → °F. Fehlende Werte bleiben `null`. */
export function celsiusZuFahrenheit(c: Wert): Wert {
  return c === null ? null : (c * 9) / 5 + 32;
}

/** km/h → m/s. Fehlende Werte bleiben `null`. */
export function kmhZuMs(v: Wert): Wert {
  return v === null ? null : v / 3.6;
}

/** Temperatur (°C) in der gewählten Einheit. */
export function temperaturIn(c: Wert, e: TemperaturEinheit): Wert {
  return e === 'F' ? celsiusZuFahrenheit(c) : c;
}

/** Windgeschwindigkeit (km/h) in der gewählten Einheit. */
export function windIn(kmh: Wert, e: WindEinheit): Wert {
  return e === 'ms' ? kmhZuMs(kmh) : kmh;
}
