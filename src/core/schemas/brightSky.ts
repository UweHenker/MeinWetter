import { z } from 'zod';

/**
 * Schemas für `GET https://api.brightsky.dev/weather` (MW-02).
 *
 * Einheiten bei `units=dwd` (Standard): °C, mm, km/h, hPa, %, Minuten, m.
 * Messwerte zum Zeitpunkt: Temperatur, Taupunkt, Luftdruck, Feuchte, Bewölkung, Sicht.
 * Über die **vorangehende Stunde**: Niederschlag (Summe), Sonnenschein (Summe),
 * Wind (Mittel), Böe (Maximum). Fehlende Werte sind `null`.
 */

const zahl = z.number().nullable();

export const brightSkyWetterSchema = z.object({
  timestamp: z.iso.datetime({ offset: true }),
  source_id: z.number().int(),
  precipitation: zahl,
  pressure_msl: zahl,
  sunshine: zahl,
  temperature: zahl,
  wind_direction: zahl,
  wind_speed: zahl,
  cloud_cover: zahl,
  dew_point: zahl,
  relative_humidity: zahl,
  visibility: zahl,
  wind_gust_direction: zahl,
  wind_gust_speed: zahl,
  condition: z.string().nullable(),
  precipitation_probability: zahl.optional(),
  precipitation_probability_6h: zahl.optional(),
  solar: zahl.optional(),
  icon: z.string().nullable().optional(),
  /** Pro Größe die Quelle, aus der fehlende Werte der Hauptstation aufgefüllt wurden. */
  fallback_source_ids: z.record(z.string(), z.number().int()).optional(),
});

/**
 * Herkunft der Werte. `historical`: geprüfte DWD-Stundenwerte (nur Deutschland),
 * `current`/`synop`: aktuelle Meldungen, auch ausländischer WMO-Stationen, `forecast`: MOSMIX.
 */
export const brightSkyQuelleSchema = z.object({
  id: z.number().int(),
  dwd_station_id: z.string().nullable(),
  wmo_station_id: z.string().nullable(),
  observation_type: z.enum(['historical', 'current', 'synop', 'forecast']),
  lat: z.number(),
  lon: z.number(),
  height: z.number().nullable(),
  station_name: z.string(),
  first_record: z.iso.datetime({ offset: true }),
  last_record: z.iso.datetime({ offset: true }),
  /** Entfernung zum angefragten Ort in Metern. */
  distance: z.number(),
});

export const brightSkyAntwortSchema = z.object({
  weather: z.array(brightSkyWetterSchema),
  sources: z.array(brightSkyQuelleSchema),
});

export type BrightSkyWetter = z.infer<typeof brightSkyWetterSchema>;
export type BrightSkyQuelle = z.infer<typeof brightSkyQuelleSchema>;
export type BrightSkyAntwort = z.infer<typeof brightSkyAntwortSchema>;
