import { fetchStationObservation, type Station } from './brightsky';
import type { JsonClient } from './http';
import type { OpenMeteo } from './openmeteo';
import type { GeoLocation, SeriesSet } from './types';

export type ObservationMode = 'auto' | 'station' | 'analyse';

export const MAX_STATION_DISTANCE_KM = 25;
export const MIN_STATION_HOURS = 20;

export interface Observation {
  kind: 'station' | 'analyse';
  series: SeriesSet;
  station: Station | null;
  /** Hinweis für die Anzeige, z. B. warum auf die Modellanalyse ausgewichen wurde. */
  notice: string | null;
  hoursWithData: number;
  hoursExpected: number;
}

function countHours(series: SeriesSet): number {
  return series.temperature.values.filter((v) => v !== null).length;
}

/**
 * Bestimmt das Ist-Wetter eines Tages.
 * - `auto`: nächste Messstation (Bright Sky), wenn ≤ 25 km entfernt und ≥ 20 Stunden Daten;
 *   sonst Open-Meteo-Modellanalyse (Historical Forecast API) mit Hinweis.
 * - `station`: immer Messstation (Fehler, wenn keine verfügbar).
 * - `analyse`: immer Modellanalyse.
 */
export async function loadObservation(
  deps: { client: JsonClient; openMeteo: OpenMeteo },
  loc: GeoLocation,
  date: string,
  timeZone: string,
  hoursExpected: number,
  mode: ObservationMode = 'auto',
): Promise<Observation> {
  let notice: string | null = null;
  let stationError: unknown = null;

  if (mode !== 'analyse') {
    try {
      const obs = await fetchStationObservation(deps.client, loc, date, timeZone);
      if (!obs) {
        notice = 'Keine Messstation mit Daten für diesen Tag gefunden.';
      } else if (mode === 'station') {
        return { kind: 'station', ...obs, notice: null, hoursExpected };
      } else if (obs.station.distanceKm > MAX_STATION_DISTANCE_KM) {
        notice = `Nächste Messstation (${obs.station.name}) ist ${Math.round(obs.station.distanceKm)} km entfernt.`;
      } else if (obs.hoursWithData < MIN_STATION_HOURS) {
        notice = `Messstation ${obs.station.name} hat nur ${obs.hoursWithData} von ${hoursExpected} Stunden.`;
      } else {
        return { kind: 'station', ...obs, notice: null, hoursExpected };
      }
    } catch (e) {
      stationError = e;
      notice = 'Messdaten sind gerade nicht verfügbar.';
    }
    if (mode === 'station') {
      throw stationError ?? new Error(notice ?? 'Keine Messstation verfügbar.');
    }
  }

  const analysis = await deps.openMeteo.analysis(loc, date);
  return {
    kind: 'analyse',
    series: analysis.series,
    station: null,
    notice: notice ? `${notice} Verwendet wird die Modellanalyse von Open-Meteo.` : null,
    hoursWithData: countHours(analysis.series),
    hoursExpected,
  };
}
