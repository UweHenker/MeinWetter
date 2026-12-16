import type { HttpClient } from '../http/client';
import { AntwortFormatError, ApiError } from '../http/fehler';
import {
  brightSkyAntwortSchema,
  openMeteoAntwortSchema,
  openMeteoFehlerSchema,
  type BrightSkyAntwort,
  type BrightSkyQuelle,
} from '../schemas';
import type { Wert } from '../vergleich/kennzahlen';
import { lokaleZeit, lokalesDatum, stundenProTag, tagesbeginn } from '../vergleich/zeit';
import type { Koordinaten } from '../vorhersage/client';
import {
  OPEN_METEO_VARIABLE,
  OPEN_METEO_WINDRICHTUNG,
  openMeteoRichtungen,
  openMeteoZeitreihe,
} from '../vorhersageVonGestern/client';
import {
  EINHEITEN,
  GROESSEN,
  type Groesse,
  type Windrichtung,
  type ZeitreihenWert,
} from '../zeitreihe';

/**
 * Ist-Wetter (MW-08): die „Realität“ für einen vergangenen Tag.
 *
 * Bevorzugt werden **Messungen** einer DWD-Station über Bright Sky. Ist keine DWD-Station
 * in der Nähe (≤ 25 km), sind die Messungen lückenhaft (weniger als 20 von 24 Stunden) oder
 * ist Bright Sky nicht erreichbar, dient die Open-Meteo Historical Forecast API als Fallback.
 * Das ist eine **Modellanalyse** und keine Messung; die Oberfläche kennzeichnet das.
 *
 * Beide Quellen liefern dieselbe normalisierte Zeitreihe wie die Vorhersage von gestern
 * (MW-07) in °C, mm und km/h.
 */
export const BRIGHT_SKY_URL = 'https://api.brightsky.dev/weather';
export const HISTORICAL_FORECAST_URL = 'https://historical-forecast-api.open-meteo.com/v1/forecast';

/** Höchste Entfernung der Station zum Standort in km. */
export const MAX_ENTFERNUNG_KM = 25;
/** So viele Stunden dürfen fehlen, damit die Station noch genutzt wird (20 von 24). */
export const MAX_FEHLSTUNDEN = 4;

export type IstQuelle = 'dwd' | 'modellanalyse';
export type QuellenWahl = 'automatisch' | IstQuelle;
export const QUELLEN_WAHL: readonly QuellenWahl[] = ['automatisch', 'dwd', 'modellanalyse'];

export const QUELLEN_TEXT: Record<QuellenWahl, string> = {
  automatisch: 'Automatisch',
  dwd: 'DWD-Messung',
  modellanalyse: 'Modellanalyse',
};

/** Warum die Modellanalyse statt der Station genutzt wurde. */
export type FallbackGrund =
  'gewaehlt' | 'keine-station' | 'entfernung' | 'unvollstaendig' | 'nicht-erreichbar';

export interface Station {
  name: string;
  /** DWD-Stationskennung, z. B. `17473`; bei ausländischen Stationen `null`. */
  dwdId: string | null;
  entfernungKm: number;
  hoeheM: number | null;
  /** Station − Standort in m; `null`, wenn eine der Höhen unbekannt ist. */
  hoehenunterschiedM: number | null;
}

export interface Vollstaendigkeit {
  /** Stunden mit Temperaturwert. */
  vorhanden: number;
  /** Erwartete Stunden: 23, 24, 25 oder bei heute die vergangenen Stunden. */
  erwartet: number;
}

export interface IstWetter {
  quelle: IstQuelle;
  /** Nur bei `quelle = 'dwd'`, sonst `null`. */
  station: Station | null;
  fallbackGrund: FallbackGrund | null;
  /** Hinweise für die Oberfläche, z. B. „Modellanalyse, keine Messung“. */
  hinweise: string[];
  vollstaendigkeit: Vollstaendigkeit;
  zeitzone: string;
  datum: string;
  /** Ein Eintrag je Stunde und Größe, sortiert nach Zeit, dann Größe. */
  werte: ZeitreihenWert[];
  /** MW-28: gemessene bzw. analysierte Windrichtung je Stunde. */
  richtungen?: Windrichtung[];
}

export interface IstWetterOptionen {
  /** Manuelle Wahl der Quelle; Standard `automatisch`. */
  wahl?: QuellenWahl;
  /** Zeitzone des Standorts; ohne Angabe die des Geräts. */
  zeitzone?: string;
  /** Höhe des Standorts in m (z. B. aus der Modellantwort) für den Höhenunterschied. */
  hoeheOrt?: number | null;
  /** Aktueller Zeitpunkt in ms (für Tests); Standard `Date.now()`. */
  jetzt?: number;
}

/** Gemeinsame Schnittstelle beider Quellen. */
export interface ObservationSource {
  readonly art: IstQuelle;
  abrufen(
    http: HttpClient,
    ort: Koordinaten,
    datum: string,
    o: Required<Pick<IstWetterOptionen, 'zeitzone' | 'jetzt'>> & IstWetterOptionen,
  ): Promise<IstWetter>;
}

const STUNDE_MS = 3_600_000;

/** m/s → km/h. Fehlende Werte bleiben `null`. */
export function msZuKmh(v: Wert): Wert {
  return v === null ? null : v * 3.6;
}

/** Unvollständigkeit als Text, z. B. „unvollständig (20/24)“; `null`, wenn vollständig. */
export function unvollstaendigText(v: Vollstaendigkeit): string | null {
  return v.vorhanden < v.erwartet ? `unvollständig (${v.vorhanden}/${v.erwartet})` : null;
}

function geraeteZeitzone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Erwartete Stunden des Tages; bei heute nur bis zur letzten vollen Stunde. */
export function erwarteteStunden(datum: string, zeitzone: string, jetzt: number): number {
  const beginn = tagesbeginn(datum, zeitzone);
  const gesamt = stundenProTag(datum, zeitzone);
  const grenze = Math.floor(jetzt / STUNDE_MS) * STUNDE_MS;
  const bisJetzt = Math.floor((grenze - beginn) / STUNDE_MS) + 1;
  return Math.max(0, Math.min(gesamt, bisJetzt));
}

function zaehleStunden(werte: readonly ZeitreihenWert[]): number {
  return werte.filter((w) => w.variable === 'temperatur' && w.wert !== null).length;
}

function zahl(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function formatKm(km: number): string {
  return km.toLocaleString('de-DE', { maximumFractionDigits: 1 });
}

// ---------------------------------------------------------------------------
// DWD-Station über Bright Sky

export function brightSkyUrl(ort: Koordinaten, datum: string, zeitzone: string): string {
  const q = new URLSearchParams({
    lat: ort.breite.toFixed(4),
    lon: ort.laenge.toFixed(4),
    date: datum,
    tz: zeitzone,
  });
  return `${BRIGHT_SKY_URL}?${q.toString()}`;
}

/** Bright-Sky-Feld je Größe (Einheiten bei `units=dwd`: °C, mm, km/h). */
const BRIGHT_SKY_FELD = {
  temperatur: 'temperature',
  niederschlag: 'precipitation',
  wind: 'wind_speed',
  boe: 'wind_gust_speed',
} as const satisfies Record<Groesse, string>;

export interface BrightSkyErgebnis {
  /** Hauptstation: die Quelle der meisten Temperaturwerte. */
  quelle: BrightSkyQuelle | null;
  werte: ZeitreihenWert[];
  /** MW-28: Windrichtung je Stunde. */
  richtungen: Windrichtung[];
}

/** Prüft eine Bright-Sky-Antwort und übersetzt die Werte des Tages in die Zeitreihe. */
export function parseBrightSky(
  antwort: unknown,
  datum: string,
  zeitzone: string,
  jetzt?: number,
  url = BRIGHT_SKY_URL,
  /** Alle Tage der Antwort übernehmen (Bereichsabfrage, MW-12). */
  alleTage = false,
): BrightSkyErgebnis {
  const geprueft = brightSkyAntwortSchema.safeParse(antwort);
  if (!geprueft.success) {
    const details = geprueft.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join('.') || '(Wurzel)'}: ${i.message}`)
      .join('; ');
    throw new AntwortFormatError(url, details);
  }
  return uebersetzeBrightSky(geprueft.data, datum, zeitzone, jetzt, alleTage);
}

function uebersetzeBrightSky(
  a: BrightSkyAntwort,
  datum: string,
  zeitzone: string,
  jetzt?: number,
  alleTage = false,
): BrightSkyErgebnis {
  const grenze = jetzt === undefined ? Infinity : Math.floor(jetzt / STUNDE_MS) * STUNDE_MS;
  const zaehler = new Map<number, number>();
  const stunden = new Map<number, ZeitreihenWert[]>();
  const richtungen = new Map<number, Windrichtung>();
  for (const w of a.weather) {
    const zeit = Date.parse(w.timestamp);
    if (zeit > grenze || stunden.has(zeit)) continue;
    if (!alleTage && lokalesDatum(zeit, zeitzone) !== datum) continue;
    if (w.temperature !== null) zaehler.set(w.source_id, (zaehler.get(w.source_id) ?? 0) + 1);
    const lokal = lokaleZeit(zeit, zeitzone);
    richtungen.set(zeit, { zeit, grad: zahl(w.wind_direction) });
    stunden.set(
      zeit,
      GROESSEN.map((g) => ({
        zeit,
        lokal,
        variable: g,
        wert: zahl(w[BRIGHT_SKY_FELD[g]]),
        einheit: EINHEITEN[g],
      })),
    );
  }
  let hauptId: number | null = null;
  for (const [id, n] of zaehler) {
    if (hauptId === null || n > zaehler.get(hauptId)!) hauptId = id;
  }
  const quelle =
    (hauptId === null ? undefined : a.sources.find((s) => s.id === hauptId)) ??
    // Ohne Temperaturwerte: die nächstgelegene Quelle nennen.
    [...a.sources].sort((x, y) => x.distance - y.distance)[0] ??
    null;
  const werte = [...stunden.entries()].sort(([x], [y]) => x - y).flatMap(([, w]) => w);
  return {
    quelle,
    werte,
    richtungen: [...richtungen.values()].sort((x, y) => x.zeit - y.zeit),
  };
}

function station(q: BrightSkyQuelle, hoeheOrt: number | null | undefined): Station {
  const hoeheM = q.height ?? null;
  return {
    name: q.station_name,
    dwdId: q.dwd_station_id,
    entfernungKm: q.distance / 1000,
    hoeheM,
    hoehenunterschiedM:
      hoeheM !== null && hoeheOrt !== null && hoeheOrt !== undefined
        ? Math.round(hoeheM - hoeheOrt)
        : null,
  };
}

/** Grund, warum eine Station nicht genutzt werden kann, oder `null`, wenn sie passt. */
type StationsPruefung =
  | { ok: true }
  | { ok: false; grund: Exclude<FallbackGrund, 'gewaehlt' | 'nicht-erreichbar'>; text: string };

export class DwdStationSource implements ObservationSource {
  readonly art = 'dwd' as const;

  /** Lädt die Messungen; wirft bei Netz- oder API-Fehlern (auch 404 ohne Station). */
  async laden(
    http: HttpClient,
    ort: Koordinaten,
    datum: string,
    zeitzone: string,
    jetzt: number,
  ): Promise<BrightSkyErgebnis> {
    const url = brightSkyUrl(ort, datum, zeitzone);
    return parseBrightSky(await http.getJson(url), datum, zeitzone, jetzt, url);
  }

  pruefe(e: BrightSkyErgebnis, v: Vollstaendigkeit): StationsPruefung {
    const q = e.quelle;
    if (!q || q.dwd_station_id === null) {
      return { ok: false, grund: 'keine-station', text: 'Keine DWD-Station in der Nähe.' };
    }
    const km = q.distance / 1000;
    if (km > MAX_ENTFERNUNG_KM) {
      return {
        ok: false,
        grund: 'entfernung',
        text: `Die nächste DWD-Station (${q.station_name}) ist ${formatKm(km)} km entfernt, mehr als ${MAX_ENTFERNUNG_KM} km.`,
      };
    }
    if (v.vorhanden < v.erwartet - MAX_FEHLSTUNDEN || v.vorhanden === 0) {
      return {
        ok: false,
        grund: 'unvollstaendig',
        text: `Die Messwerte der Station ${q.station_name} sind zu lückenhaft (${v.vorhanden}/${v.erwartet} Stunden).`,
      };
    }
    return { ok: true };
  }

  async abrufen(
    http: HttpClient,
    ort: Koordinaten,
    datum: string,
    o: Required<Pick<IstWetterOptionen, 'zeitzone' | 'jetzt'>> & IstWetterOptionen,
  ): Promise<IstWetter> {
    const e = await this.laden(http, ort, datum, o.zeitzone, o.jetzt);
    if (!e.quelle) throw new Error('Bright Sky hat keine Station geliefert.');
    return this.ergebnis(e, datum, o);
  }

  ergebnis(
    e: BrightSkyErgebnis,
    datum: string,
    o: Required<Pick<IstWetterOptionen, 'zeitzone' | 'jetzt'>> & IstWetterOptionen,
    hinweise: string[] = [],
  ): IstWetter {
    const vollstaendigkeit = {
      vorhanden: zaehleStunden(e.werte),
      erwartet: erwarteteStunden(datum, o.zeitzone, o.jetzt),
    };
    const unvollstaendig = unvollstaendigText(vollstaendigkeit);
    return {
      quelle: 'dwd',
      station: e.quelle ? station(e.quelle, o.hoeheOrt) : null,
      fallbackGrund: null,
      hinweise: unvollstaendig ? [...hinweise, `Messwerte ${unvollstaendig}.`] : hinweise,
      vollstaendigkeit,
      zeitzone: o.zeitzone,
      datum,
      werte: e.werte,
      richtungen: e.richtungen,
    };
  }
}

// ---------------------------------------------------------------------------
// Modellanalyse über die Open-Meteo Historical Forecast API

export function modellAnalyseUrl(ort: Koordinaten, datum: string): string {
  const q = new URLSearchParams({
    latitude: ort.breite.toFixed(4),
    longitude: ort.laenge.toFixed(4),
    hourly: [...GROESSEN.map((g) => OPEN_METEO_VARIABLE[g]), OPEN_METEO_WINDRICHTUNG].join(','),
    timezone: 'auto',
    start_date: datum,
    end_date: datum,
  });
  return `${HISTORICAL_FORECAST_URL}?${q.toString()}`;
}

export const MODELLANALYSE_HINWEIS =
  'Modellanalyse: berechnete Werte von Open-Meteo, keine Messung an einer Station.';

/** Prüft eine Historical-Forecast-Antwort und übersetzt sie in die Zeitreihe des Tages. */
export function parseModellAnalyse(
  antwort: unknown,
  datum: string,
  jetzt?: number,
  url = HISTORICAL_FORECAST_URL,
): {
  zeitzone: string;
  hoehe: number | null;
  werte: ZeitreihenWert[];
  richtungen: Windrichtung[];
} {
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
  const a = geprueft.data;
  return {
    zeitzone: a.timezone,
    hoehe: a.elevation ?? null,
    werte: openMeteoZeitreihe(a, datum, OPEN_METEO_VARIABLE, jetzt),
    richtungen: openMeteoRichtungen(a, datum, OPEN_METEO_WINDRICHTUNG, jetzt),
  };
}

export class ModelAnalysisSource implements ObservationSource {
  readonly art = 'modellanalyse' as const;

  async abrufen(
    http: HttpClient,
    ort: Koordinaten,
    datum: string,
    o: Required<Pick<IstWetterOptionen, 'zeitzone' | 'jetzt'>> & IstWetterOptionen,
    grund: FallbackGrund = 'gewaehlt',
    vorab: string[] = [],
  ): Promise<IstWetter> {
    const url = modellAnalyseUrl(ort, datum);
    const m = parseModellAnalyse(await http.getJson(url), datum, o.jetzt, url);
    const vollstaendigkeit = {
      vorhanden: zaehleStunden(m.werte),
      erwartet: erwarteteStunden(datum, m.zeitzone, o.jetzt),
    };
    const unvollstaendig = unvollstaendigText(vollstaendigkeit);
    const hinweise = [...vorab, MODELLANALYSE_HINWEIS];
    if (unvollstaendig) hinweise.push(`Modellanalyse ${unvollstaendig}.`);
    return {
      quelle: 'modellanalyse',
      station: null,
      fallbackGrund: grund,
      hinweise,
      vollstaendigkeit,
      zeitzone: m.zeitzone,
      datum,
      werte: m.werte,
      richtungen: m.richtungen,
    };
  }
}

// ---------------------------------------------------------------------------
// Auswahlregel

export const MESSDATEN_NICHT_VERFUEGBAR =
  'Messdaten nicht verfügbar (Bright Sky nicht erreichbar).';

/**
 * Ist-Wetter für `datum` (Ortszeit). Automatisch: DWD-Station, wenn sie höchstens
 * {@link MAX_ENTFERNUNG_KM} km entfernt ist und höchstens {@link MAX_FEHLSTUNDEN} Stunden
 * fehlen; sonst Modellanalyse mit Hinweis. Bei manueller Wahl „DWD“ wird die Station auch
 * dann genutzt, wenn sie weiter entfernt oder lückenhaft ist (mit Hinweis); nur ohne Station
 * oder ohne Verbindung fällt sie auf die Modellanalyse zurück.
 */
export async function fetchObservations(
  http: HttpClient,
  ort: Koordinaten,
  datum: string,
  optionen: IstWetterOptionen = {},
): Promise<IstWetter> {
  const o = {
    ...optionen,
    zeitzone: optionen.zeitzone ?? geraeteZeitzone(),
    jetzt: optionen.jetzt ?? Date.now(),
  };
  const wahl = o.wahl ?? 'automatisch';
  const analyse = new ModelAnalysisSource();
  if (wahl === 'modellanalyse') return analyse.abrufen(http, ort, datum, o, 'gewaehlt');

  const dwd = new DwdStationSource();
  let e: BrightSkyErgebnis;
  try {
    e = await dwd.laden(http, ort, datum, o.zeitzone, o.jetzt);
  } catch (fehler) {
    if (fehler instanceof ApiError && fehler.status === 404) {
      return analyse.abrufen(http, ort, datum, o, 'keine-station', [
        'Keine DWD-Station in der Nähe.',
      ]);
    }
    return analyse.abrufen(http, ort, datum, o, 'nicht-erreichbar', [MESSDATEN_NICHT_VERFUEGBAR]);
  }
  const vollstaendigkeit = {
    vorhanden: zaehleStunden(e.werte),
    erwartet: erwarteteStunden(datum, o.zeitzone, o.jetzt),
  };
  const p = dwd.pruefe(e, vollstaendigkeit);
  if (p.ok) return dwd.ergebnis(e, datum, o);
  if (wahl === 'dwd' && p.grund !== 'keine-station' && vollstaendigkeit.vorhanden > 0) {
    return dwd.ergebnis(e, datum, o, [p.text]);
  }
  return analyse.abrufen(http, ort, datum, o, p.grund, [p.text]);
}

/** Kurztext der Quelle für die Oberfläche. */
export function quellenText(i: IstWetter): string {
  if (i.quelle === 'dwd' && i.station) {
    const s = i.station;
    const teile = [`${formatKm(s.entfernungKm)} km entfernt`];
    if (s.hoehenunterschiedM !== null) {
      const d = s.hoehenunterschiedM;
      teile.push(`${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d)} m Höhenunterschied`);
    }
    return `DWD-Station ${s.name} (${teile.join(', ')})`;
  }
  return 'Modellanalyse (Open-Meteo), keine Messung';
}

/** Quellenangabe laut Lizenz. */
export function attribution(i: IstWetter): string {
  return i.quelle === 'dwd'
    ? 'Messwerte: Deutscher Wetterdienst, über Bright Sky'
    : 'Modellanalyse: Open-Meteo (CC BY 4.0)';
}

/** Setzt den Höhenunterschied nachträglich, z. B. mit der Höhe aus der Modellantwort. */
export function mitOrtshoehe(i: IstWetter, hoeheOrt: number | null): IstWetter {
  if (!i.station || i.station.hoeheM === null || hoeheOrt === null) return i;
  return {
    ...i,
    station: { ...i.station, hoehenunterschiedM: Math.round(i.station.hoeheM - hoeheOrt) },
  };
}
