import { loadObservation, type Observation, type ObservationMode } from './beobachtung';
import { hoursInDay } from './dates';
import type { JsonClient } from './http';
import type { LeadDays, OpenMeteo } from './openmeteo';
import type { GeoLocation, SeriesSet } from './types';

export interface ReviewData {
  date: string;
  lead: LeadDays;
  model: string;
  timezone: string;
  hoursExpected: number;
  forecast: SeriesSet;
  observation: Observation;
}

/** Lädt Vorhersage von damals und Ist-Wetter für einen vergangenen Tag. */
export async function loadReview(
  deps: { client: JsonClient; openMeteo: OpenMeteo },
  loc: GeoLocation,
  date: string,
  lead: LeadDays,
  model: string,
  mode: ObservationMode,
): Promise<ReviewData> {
  const past = await deps.openMeteo.pastForecast(loc, date, lead, model);
  const hoursExpected = hoursInDay(date, past.timezone);
  const observation = await loadObservation(deps, loc, date, past.timezone, hoursExpected, mode);
  return {
    date,
    lead,
    model,
    timezone: past.timezone,
    hoursExpected,
    forecast: past.series,
    observation,
  };
}
