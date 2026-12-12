/**
 * Typisierte Fehler für alle Wetter-APIs. Die Meldungen sind deutsch und für die UI gedacht.
 */

export class NetworkError extends Error {
  override readonly name = 'NetworkError';
  constructor(
    readonly url: string,
    readonly cause?: unknown,
  ) {
    super('Keine Verbindung zum Wetterdienst. Bitte Internetverbindung prüfen.');
  }
}

export class ApiError extends Error {
  override readonly name = 'ApiError';
  constructor(
    readonly url: string,
    readonly status: number,
    readonly reason: string | null,
  ) {
    super(
      reason
        ? `Der Wetterdienst meldet einen Fehler (${status}): ${reason}`
        : `Der Wetterdienst meldet einen Fehler (HTTP ${status}).`,
    );
  }
}

/** Die Antwort kam an, passt aber nicht zum erwarteten Format (Schema-Prüfung fehlgeschlagen). */
export class AntwortFormatError extends Error {
  override readonly name = 'AntwortFormatError';
  constructor(
    readonly url: string,
    readonly details: string,
  ) {
    super('Der Wetterdienst hat unerwartete Daten geliefert. Bitte später erneut versuchen.');
  }
}

/** `minute`/`stunde`: kurzfristig, ein späterer Versuch hilft. `tag`/`monat`: Kontingent erschöpft. */
export type RateLimitScope = 'minute' | 'stunde' | 'tag' | 'monat' | 'unbekannt';

export class RateLimitError extends Error {
  override readonly name = 'RateLimitError';
  constructor(
    readonly url: string,
    readonly scope: RateLimitScope,
    readonly retryAfterMs: number | null,
    readonly reason: string | null,
  ) {
    super(
      scope === 'tag' || scope === 'monat'
        ? 'Das freie Abrufkontingent des Wetterdienstes ist für heute aufgebraucht. Bitte später erneut versuchen.'
        : 'Der Wetterdienst ist gerade überlastet (zu viele Anfragen). Bitte in einer Minute erneut versuchen.',
    );
  }
}

/** Ordnet den `reason`-Text von Open-Meteo einem Limit-Zeitraum zu. */
export function rateLimitScope(reason: string | null): RateLimitScope {
  if (!reason) return 'unbekannt';
  const r = reason.toLowerCase();
  if (r.includes('minutely')) return 'minute';
  if (r.includes('hourly')) return 'stunde';
  if (r.includes('daily') || r.includes('tomorrow')) return 'tag';
  if (r.includes('monthly')) return 'monat';
  if (r.includes('concurrent')) return 'minute';
  return 'unbekannt';
}
