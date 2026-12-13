/**
 * Zeitzonen-Hilfen für Tagesgrenzen in der Ortszeit des Standorts (nicht der Gerätezeit).
 * Nutzt nur `Intl`, keine DOM-APIs.
 */

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatterCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatterCache.set(timeZone, f);
  }
  return f;
}

function teile(zeitMs: number, timeZone: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of formatter(timeZone).formatToParts(new Date(zeitMs))) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return out;
}

/** Kalenderdatum `JJJJ-MM-TT` eines Zeitpunkts in der angegebenen Zeitzone. */
export function lokalesDatum(zeitMs: number, timeZone: string): string {
  const t = teile(zeitMs, timeZone);
  return `${t.year}-${pad(t.month)}-${pad(t.day)}`;
}

/** Lokale Zeit `JJJJ-MM-TTTHH:MM` eines Zeitpunkts in der angegebenen Zeitzone. */
export function lokaleZeit(zeitMs: number, timeZone: string): string {
  const t = teile(zeitMs, timeZone);
  return `${t.year}-${pad(t.month)}-${pad(t.day)}T${pad(t.hour)}:${pad(t.minute)}`;
}

/** Abstand Ortszeit − UTC in Millisekunden zum Zeitpunkt `zeitMs`. */
export function utcOffsetMs(zeitMs: number, timeZone: string): number {
  const t = teile(zeitMs, timeZone);
  const alsUtc = Date.UTC(t.year!, t.month! - 1, t.day!, t.hour!, t.minute!, t.second!);
  return alsUtc - Math.floor(zeitMs / 1000) * 1000;
}

/** UTC-Zeitpunkt von 00:00 Ortszeit am Datum `JJJJ-MM-TT`. */
export function tagesbeginn(datum: string, timeZone: string): number {
  const [y, m, d] = datum.split('-').map(Number) as [number, number, number];
  const naiv = Date.UTC(y, m - 1, d);
  let t = naiv - utcOffsetMs(naiv, timeZone);
  // Zweiter Schritt, falls zwischen Schätzung und Ergebnis ein Offset-Wechsel liegt.
  t = naiv - utcOffsetMs(t, timeZone);
  return t;
}

/** Anzahl der Stunden eines lokalen Kalendertags (23, 24 oder 25 bei Zeitumstellung). */
export function stundenProTag(datum: string, timeZone: string): number {
  const [y, m, d] = datum.split('-').map(Number) as [number, number, number];
  const folgetag = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return Math.round((tagesbeginn(folgetag, timeZone) - tagesbeginn(datum, timeZone)) / 3_600_000);
}

function pad(n: number | undefined): string {
  return String(n).padStart(2, '0');
}

/**
 * UTC-Zeitpunkt einer lokalen Zeit `JJJJ-MM-TTTHH:MM` in der angegebenen Zeitzone.
 * In der doppelten Stunde bei Umstellung auf Winterzeit gilt die frühere (Sommerzeit-)Variante;
 * eine in der Sommerzeit-Lücke nicht existierende Zeit wird um den Sprung nach vorn verschoben.
 */
export function lokaleZeitZuUtc(lokal: string, timeZone: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(lokal);
  if (!m) throw new RangeError(`Ungültige lokale Zeit: ${lokal}`);
  const [, y, mo, d, h = '0', mi = '0'] = m;
  const naiv = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi));
  // Deutungen mit dem Offset vor bzw. nach einer möglichen Umstellung am selben Tag.
  const vorher = naiv - utcOffsetMs(naiv - 14 * 3_600_000, timeZone);
  const nachher = naiv - utcOffsetMs(naiv + 14 * 3_600_000, timeZone);
  for (const t of [Math.min(vorher, nachher), Math.max(vorher, nachher)]) {
    if (t + utcOffsetMs(t, timeZone) === naiv) return t;
  }
  // Sommerzeit-Lücke: mit dem alten Offset gerechnet landet die Zeit hinter dem Sprung.
  return vorher;
}
