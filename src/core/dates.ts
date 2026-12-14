/** Datumsfunktionen auf Basis von Datums-Strings `YYYY-MM-DD` (ohne Gerätezeitzone). */

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Heutiges Datum in einer IANA-Zeitzone, z. B. `todayIn('Europe/Berlin')`. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Aktuelle lokale Zeit in einer Zeitzone als `YYYY-MM-DDTHH:mm`. */
export function nowIn(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** Abstand in Minuten zwischen Ortszeit und UTC zu einem Zeitpunkt. */
function offsetMinutes(instant: number, timeZone: string): number {
  const local = nowIn(timeZone, new Date(instant));
  const [d, t] = local.split('T') as [string, string];
  const [y, m, day] = d.split('-').map(Number) as [number, number, number];
  const [h, min] = t.split(':').map(Number) as [number, number];
  const asUtc = Date.UTC(y, m - 1, day, h, min);
  return Math.round((asUtc - Math.floor(instant / 60000) * 60000) / 60000);
}

/** UTC-Zeitpunkt von 00:00 Ortszeit an einem Datum. */
function localMidnight(date: string, timeZone: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d);
  let instant = guess - offsetMinutes(guess, timeZone) * 60000;
  instant = guess - offsetMinutes(instant, timeZone) * 60000;
  return instant;
}

/** Anzahl Stunden eines Kalendertags (23 bzw. 25 an Tagen der Zeitumstellung). */
export function hoursInDay(date: string, timeZone: string): number {
  return Math.round(
    (localMidnight(addDays(date, 1), timeZone) - localMidnight(date, timeZone)) / 3_600_000,
  );
}

const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const WEEKDAYS_LONG = [
  'Sonntag',
  'Montag',
  'Dienstag',
  'Mittwoch',
  'Donnerstag',
  'Freitag',
  'Samstag',
];

function weekdayIndex(date: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** „13.12.“ */
export function shortDate(date: string): string {
  const [, m, d] = date.split('-');
  return `${d}.${m}.`;
}

/** „Heute“, „Morgen“, „Gestern“, „Vorgestern“ oder „Mo 15.12.“ */
export function relativeDayLabel(date: string, today: string, long = false): string {
  if (date === today) return 'Heute';
  if (date === addDays(today, 1)) return 'Morgen';
  if (date === addDays(today, -1)) return 'Gestern';
  if (date === addDays(today, -2)) return 'Vorgestern';
  const i = weekdayIndex(date);
  return `${long ? WEEKDAYS_LONG[i] : WEEKDAYS[i]} ${shortDate(date)}`;
}

export function weekdayShort(date: string): string {
  return WEEKDAYS[weekdayIndex(date)] ?? '';
}

/** Uhrzeit „14:00“ aus `YYYY-MM-DDTHH:mm`. */
export function timeOf(localIso: string): string {
  return localIso.slice(11, 16);
}

export const MAX_REVIEW_DAYS = 7;

/** Erlaubt sind gestern bis vor 7 Tagen. */
export function validateReviewDate(
  date: string,
  today: string,
): { ok: true } | { ok: false; error: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: 'Ungültiges Datum.' };
  if (date >= today)
    return { ok: false, error: 'Der Rückblick ist nur für vergangene Tage möglich.' };
  if (date < addDays(today, -MAX_REVIEW_DAYS))
    return { ok: false, error: `Der Rückblick reicht höchstens ${MAX_REVIEW_DAYS} Tage zurück.` };
  return { ok: true };
}
