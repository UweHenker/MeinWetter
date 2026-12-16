import type { HttpClient } from '../http/client';
import { AntwortFormatError, ApiError } from '../http/fehler';
import { openMeteoAntwortSchema, openMeteoFehlerSchema, type OpenMeteoAntwort } from '../schemas';
import type { StundenWerte } from '../vergleich/tag';
import { lokaleZeitZuUtc, lokalesDatum } from '../vergleich/zeit';
import type { Koordinaten } from '../vorhersage/client';
import {
  EINHEITEN,
  GROESSEN,
  type Groesse,
  type Windrichtung,
  type ZeitreihenWert,
} from '../zeitreihe';

/**
 * Vorhersage von gestern (MW-07) über die Open-Meteo Previous Runs API.
 *
 * **Vorlauf N Tage** heißt: Für jede Zielstunde wird der Wert aus dem Modelllauf genommen,
 * der etwa N × 24 Stunden **vor dieser Stunde** gerechnet wurde (`<variable>_previous_dayN`).
 * Vorlauf 1 ist also „die Vorhersage von gestern“: Was hat das Modell einen Tag vorher für
 * diese Stunde gesagt? Vorlauf 2 und 3 zeigen, was zwei bzw. drei Tage vorher erwartet wurde.
 * Der Lauf ist je Zielstunde ein anderer; der Vorlauf bleibt dabei gleich.
 */
export const PREVIOUS_RUNS_URL = 'https://previous-runs-api.open-meteo.com/v1/forecast';

export const MIN_VORLAUF = 1;
export const MAX_VORLAUF = 3;
export const STANDARD_VORLAUF = 1;
/** Ältestes erlaubtes Datum: heute minus so viele Tage. */
export const MAX_TAGE_ZURUECK = 7;

/** Open-Meteo-Variable je Größe; dieselben Größen wie beim Ist-Wetter (ADR 001). */
export const OPEN_METEO_VARIABLE: Record<Groesse, string> = {
  temperatur: 'temperature_2m',
  niederschlag: 'precipitation',
  wind: 'wind_speed_10m',
  boe: 'wind_gusts_10m',
};

/** MW-28: Windrichtung in 10 m Höhe; nur zur Anzeige, keine Vergleichsgröße. */
export const OPEN_METEO_WINDRICHTUNG = 'wind_direction_10m';

/** Erklärung für die Oberfläche (UI-Hilfe). */
export const VORLAUF_ERKLAERUNG =
  'Vorlauf heißt: Wie lange vor der jeweiligen Stunde wurde die Vorhersage gerechnet? ' +
  'Bei 1 Tag Vorlauf siehst du für jede Stunde, was das Modell etwa 24 Stunden vorher ' +
  'vorhergesagt hat, also die Vorhersage von gestern. Bei 2 oder 3 Tagen entsprechend ' +
  '48 oder 72 Stunden vorher.';

export interface VergangeneVorhersageOptionen {
  /** Open-Meteo-Modell, z. B. `icon_d2`; ohne Angabe wählt Open-Meteo. */
  modell?: string;
  /** Zeitzone des Standorts für „heute“; ohne Angabe die des Geräts. */
  zeitzone?: string;
  /** Aktueller Zeitpunkt in ms (für Tests); Standard `Date.now()`. */
  jetzt?: number;
}

export interface VergangeneVorhersage {
  /** Gitterpunkt des Modells. */
  breite: number;
  laenge: number;
  hoehe: number | null;
  zeitzone: string;
  /** Zieltag `JJJJ-MM-TT` in Ortszeit. */
  datum: string;
  vorlaufTage: number;
  modell: string | null;
  /** Ein Eintrag je Stunde und Größe, sortiert nach Zeit, dann Größe. */
  werte: ZeitreihenWert[];
  /** MW-28: Windrichtung je Stunde; fehlt bei gespeicherten Vorhersagen (Snapshots). */
  richtungen?: Windrichtung[];
}

/** Anfrage ist ungültig (Datum oder Vorlauf); wird vor jedem Abruf geprüft. */
export class UngueltigeAnfrageError extends RangeError {
  override readonly name = 'UngueltigeAnfrageError';
}

const DATUM = /^\d{4}-\d{2}-\d{2}$/;

function tageZwischen(von: string, bis: string): number {
  const ms = (d: string) => {
    const [y, m, t] = d.split('-').map(Number) as [number, number, number];
    return Date.UTC(y, m - 1, t);
  };
  return Math.round((ms(bis) - ms(von)) / 86_400_000);
}

function istGueltigesDatum(d: string): boolean {
  if (!DATUM.test(d)) return false;
  const [y, m, t] = d.split('-').map(Number) as [number, number, number];
  const x = new Date(Date.UTC(y, m - 1, t));
  return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === t;
}

function geraeteZeitzone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * Prüft Datum und Vorlauf. Erlaubt sind heute (Ortszeit) bis {@link MAX_TAGE_ZURUECK} Tage
 * zurück und ein Vorlauf von 1 bis 3 Tagen. Wirft {@link UngueltigeAnfrageError}.
 */
export function pruefeAnfrage(datum: string, vorlaufTage: number, heute: string): void {
  if (!Number.isInteger(vorlaufTage) || vorlaufTage < MIN_VORLAUF || vorlaufTage > MAX_VORLAUF) {
    throw new UngueltigeAnfrageError(
      `Der Vorlauf muss ${MIN_VORLAUF} bis ${MAX_VORLAUF} Tage betragen (angefragt: ${vorlaufTage}).`,
    );
  }
  if (!istGueltigesDatum(datum)) {
    throw new UngueltigeAnfrageError(`Ungültiges Datum: ${datum} (erwartet JJJJ-MM-TT).`);
  }
  const abstand = tageZwischen(datum, heute);
  if (abstand < 0) {
    throw new UngueltigeAnfrageError(
      `Der ${datum} liegt in der Zukunft; eine Vorhersage von gestern gibt es nur für vergangene Tage.`,
    );
  }
  if (abstand > MAX_TAGE_ZURUECK) {
    throw new UngueltigeAnfrageError(
      `Der ${datum} liegt mehr als ${MAX_TAGE_ZURUECK} Tage zurück.`,
    );
  }
}

/** Erlaubte Tage, neuester zuerst: heute, gestern, … heute − 7 (Ortszeit). */
export function erlaubteTage(heute: string): string[] {
  const [y, m, d] = heute.split('-').map(Number) as [number, number, number];
  return Array.from({ length: MAX_TAGE_ZURUECK + 1 }, (_, i) =>
    new Date(Date.UTC(y, m - 1, d - i)).toISOString().slice(0, 10),
  );
}

/** Variablennamen mit Vorlauf-Suffix, z. B. `temperature_2m_previous_day1`. */
export function variablenMitVorlauf(vorlaufTage: number): string[] {
  return [...GROESSEN.map((g) => OPEN_METEO_VARIABLE[g]), OPEN_METEO_WINDRICHTUNG].map(
    (v) => `${v}_previous_day${vorlaufTage}`,
  );
}

/** Baut die URL; Datum und Vorlauf müssen vorher geprüft sein. Ein Tag, 5 Variablen. */
export function pastForecastUrl(
  ort: Koordinaten,
  datum: string,
  vorlaufTage: number,
  modell?: string,
): string {
  const q = new URLSearchParams({
    latitude: ort.breite.toFixed(4),
    longitude: ort.laenge.toFixed(4),
    hourly: variablenMitVorlauf(vorlaufTage).join(','),
    timezone: 'auto',
    start_date: datum,
    end_date: datum,
  });
  if (modell) q.set('models', modell);
  return `${PREVIOUS_RUNS_URL}?${q.toString()}`;
}

/**
 * Ruft ab, was das Modell mit `vorlaufTage` Vorlauf für `datum` vorhergesagt hat.
 * Ungültige Anfragen werden ohne Netzwerkzugriff abgelehnt. Für heute werden nur Stunden
 * bis zur letzten vollen Stunde geliefert.
 */
export async function fetchPastForecast(
  http: HttpClient,
  ort: Koordinaten,
  datum: string,
  vorlaufTage: number = STANDARD_VORLAUF,
  optionen: VergangeneVorhersageOptionen = {},
): Promise<VergangeneVorhersage> {
  const jetzt = optionen.jetzt ?? Date.now();
  const heute = lokalesDatum(jetzt, optionen.zeitzone ?? geraeteZeitzone());
  pruefeAnfrage(datum, vorlaufTage, heute);
  const url = pastForecastUrl(ort, datum, vorlaufTage, optionen.modell);
  return parsePastForecast(await http.getJson(url), {
    datum,
    vorlaufTage,
    modell: optionen.modell ?? null,
    jetzt,
    url,
  });
}

export interface ParseOptionen {
  datum: string;
  vorlaufTage: number;
  modell?: string | null;
  /** Stunden nach dem letzten vollen Stundenschlag vor `jetzt` werden weggelassen. */
  jetzt?: number;
  url?: string;
}

const STUNDE_MS = 3_600_000;

/** Prüft eine Previous-Runs-Antwort und übersetzt sie in die normalisierte Zeitreihe. */
export function parsePastForecast(antwort: unknown, o: ParseOptionen): VergangeneVorhersage {
  const url = o.url ?? PREVIOUS_RUNS_URL;
  const fehler = openMeteoFehlerSchema.safeParse(antwort);
  if (fehler.success) throw new ApiError(url, 200, fehler.data.reason);

  const geprueft = openMeteoAntwortSchema.safeParse(antwort);
  if (!geprueft.success) {
    const details = geprueft.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join('.') || '(Wurzel)'}: ${i.message}`)
      .join('; ');
    throw new AntwortFormatError(url, details);
  }
  try {
    return uebersetze(geprueft.data, o);
  } catch (cause) {
    throw new AntwortFormatError(url, String(cause));
  }
}

function uebersetze(a: OpenMeteoAntwort, o: ParseOptionen): VergangeneVorhersage {
  const namen = Object.fromEntries(
    GROESSEN.map((g) => [g, `${OPEN_METEO_VARIABLE[g]}_previous_day${o.vorlaufTage}`]),
  ) as Record<Groesse, string>;
  return {
    breite: a.latitude,
    laenge: a.longitude,
    hoehe: a.elevation ?? null,
    zeitzone: a.timezone,
    datum: o.datum,
    vorlaufTage: o.vorlaufTage,
    modell: o.modell ?? null,
    werte: openMeteoZeitreihe(a, o.datum, namen, o.jetzt),
    richtungen: openMeteoRichtungen(
      a,
      o.datum,
      `${OPEN_METEO_WINDRICHTUNG}_previous_day${o.vorlaufTage}`,
      o.jetzt,
    ),
  };
}

/**
 * Übersetzt die stündlichen Reihen einer geprüften Open-Meteo-Antwort in die normalisierte
 * Zeitreihe eines Tages. `namen` ordnet jeder Größe die Open-Meteo-Variable zu. Stunden nach
 * der letzten vollen Stunde vor `jetzt` und Stunden anderer Tage werden weggelassen.
 * Gemeinsam genutzt von Previous Runs (MW-07) und Historical Forecast (MW-08).
 */
export function openMeteoZeitreihe(
  a: OpenMeteoAntwort,
  datum: string,
  namen: Record<Groesse, string>,
  jetzt?: number,
): ZeitreihenWert[] {
  const tz = a.timezone;
  const werte: ZeitreihenWert[] = [];
  const h = a.hourly;
  if (!h || h.time.length === 0) return werte;
  // Lückenlose UTC-Stunden, in Ortszeit beschriftet (wie in MW-04).
  const start = lokaleZeitZuUtc(h.time[0]!, tz);
  const grenze = jetzt === undefined ? Infinity : Math.floor(jetzt / STUNDE_MS) * STUNDE_MS;
  h.time.forEach((lokal, i) => {
    const zeit = start + i * STUNDE_MS;
    if (zeit > grenze || lokal.slice(0, 10) !== datum) return;
    for (const g of GROESSEN) {
      const name = namen[g];
      werte.push({
        zeit,
        lokal,
        variable: g,
        wert: zahl(h[name]?.[i]),
        einheit: a.hourly_units?.[name] ?? EINHEITEN[g],
      });
    }
  });
  return werte;
}

/**
 * MW-28: Windrichtung je Stunde aus derselben Antwort, mit denselben Regeln wie
 * {@link openMeteoZeitreihe} (nur Stunden des Tages, nicht nach `jetzt`).
 */
export function openMeteoRichtungen(
  a: OpenMeteoAntwort,
  datum: string,
  name: string,
  jetzt?: number,
): Windrichtung[] {
  const h = a.hourly;
  if (!h || h.time.length === 0) return [];
  const start = lokaleZeitZuUtc(h.time[0]!, a.timezone);
  const grenze = jetzt === undefined ? Infinity : Math.floor(jetzt / STUNDE_MS) * STUNDE_MS;
  const r: Windrichtung[] = [];
  h.time.forEach((lokal, i) => {
    const zeit = start + i * STUNDE_MS;
    if (zeit > grenze || lokal.slice(0, 10) !== datum) return;
    r.push({ zeit, grad: zahl(h[name]?.[i]) });
  });
  return r;
}

/** Fasst die Zeitreihe je Stunde zusammen, z. B. für die Vergleichs-Engine (MW-09). */
export function alsStunden(
  werte: readonly ZeitreihenWert[],
): Array<{ zeit: number; lokal: string } & StundenWerte> {
  const stunden = new Map<number, { zeit: number; lokal: string } & StundenWerte>();
  for (const w of werte) {
    let s = stunden.get(w.zeit);
    if (!s) {
      s = {
        zeit: w.zeit,
        lokal: w.lokal,
        temperatur: null,
        niederschlag: null,
        wind: null,
        boe: null,
      };
      stunden.set(w.zeit, s);
    }
    s[w.variable] = w.wert;
  }
  return [...stunden.values()].sort((a, b) => a.zeit - b.zeit);
}

/** Fehlende oder nicht-numerische Werte bleiben `null`, nie 0. */
function zahl(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}
