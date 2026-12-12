import { z } from 'zod';

/**
 * Schemas für Antworten der Open-Meteo-APIs (MW-02).
 *
 * Forecast-, Previous-Runs- und Historical-Forecast-API liefern dasselbe Format:
 * Kopfdaten zum Gitterpunkt und spaltenweise Zeitreihen (`hourly`, `daily`), deren Arrays
 * alle so lang sind wie `time`. Fehlende Werte kommen als `null` und bleiben `null`.
 * Zeitstempel sind bei `timezone=auto` lokale Zeiten ohne Offset (`2026-12-11T00:00`).
 */

const lokaleZeit = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/, 'Zeit im Format JJJJ-MM-TT[THH:MM]');

/** Stündliche Zeitreihe: `time` plus beliebig viele Zahlenreihen (auch `*_previous_dayN`). */
export const openMeteoStundenSchema = z
  .object({ time: z.array(lokaleZeit) })
  .catchall(z.array(z.number().nullable()));

/** Tägliche Zeitreihe: Zahlen oder lokale Zeitpunkte (`sunrise`, `sunset`). */
export const openMeteoTageSchema = z
  .object({ time: z.array(lokaleZeit) })
  .catchall(z.array(z.union([z.number(), lokaleZeit]).nullable()));

function gleichLang(
  reihe: Record<string, unknown[]> | undefined,
  ctx: z.RefinementCtx,
  feld: string,
) {
  if (!reihe) return;
  const n = reihe.time?.length ?? 0;
  for (const [name, werte] of Object.entries(reihe)) {
    if (werte.length !== n) {
      ctx.addIssue({
        code: 'custom',
        path: [feld, name],
        message: `${name} hat ${werte.length} statt ${n} Werte`,
      });
    }
  }
}

export const openMeteoAntwortSchema = z
  .object({
    latitude: z.number(),
    longitude: z.number(),
    elevation: z.number().nullable().optional(),
    generationtime_ms: z.number().optional(),
    utc_offset_seconds: z.number().int(),
    timezone: z.string().min(1),
    timezone_abbreviation: z.string().optional(),
    hourly_units: z.record(z.string(), z.string()).optional(),
    hourly: openMeteoStundenSchema.optional(),
    daily_units: z.record(z.string(), z.string()).optional(),
    daily: openMeteoTageSchema.optional(),
  })
  .superRefine((a, ctx) => {
    gleichLang(a.hourly as Record<string, unknown[]> | undefined, ctx, 'hourly');
    gleichLang(a.daily as Record<string, unknown[]> | undefined, ctx, 'daily');
  });

export type OpenMeteoAntwort = z.infer<typeof openMeteoAntwortSchema>;

/** Fehlerantwort, z. B. bei HTTP 400 oder 429: `{"error": true, "reason": "…"}`. */
export const openMeteoFehlerSchema = z.object({
  error: z.literal(true),
  reason: z.string(),
});

export type OpenMeteoFehler = z.infer<typeof openMeteoFehlerSchema>;
