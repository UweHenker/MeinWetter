import { imModellgebiet, MODELLE } from '../einstellungen/modelle';
import type { HttpClient } from '../http/client';
import { AntwortFormatError, ApiError } from '../http/fehler';
import {
  brightSkyUrl,
  HISTORICAL_FORECAST_URL,
  MAX_ENTFERNUNG_KM,
  MAX_FEHLSTUNDEN,
  parseBrightSky,
  type IstQuelle,
  type QuellenWahl,
} from '../istWetter/client';
import { openMeteoAntwortSchema, openMeteoFehlerSchema } from '../schemas';
import type { SchluesselWertSpeicher } from '../standort/speicher';
import { lokaleZeitZuUtc, lokalesDatum, stundenProTag } from '../vergleich/zeit';
import type { Koordinaten } from '../vorhersage/client';
import { PREVIOUS_RUNS_URL } from '../vorhersageVonGestern/client';

/**
 * Genauigkeit über 7 bzw. 30 Tage und Modellvergleich (MW-12).
 *
 * Gebündelt: Ein Request an die Previous Runs API holt alle Modelle und Tage (Vorlauf 1),
 * ein Request an Bright Sky alle Messungen, höchstens ein weiterer die Modellanalyse für Tage
 * ohne brauchbare Messung. Ergebnisse je Tag und Modell werden zwischengespeichert, weil sich
 * vergangene Tage nicht mehr ändern; beim nächsten Öffnen werden nur fehlende Tage geladen.
 */
export const ZEITRAEUME = [7, 30] as const;
export type Zeitraum = (typeof ZEITRAEUME)[number];
export const SCHLUESSEL_GENAUIGKEIT = 'meinwetter.genauigkeit.v1';
/** Schwelle für „Regen“ in mm/h (wie MW-09). */
const REGEN_MM = 0.1;
const STUNDE_MS = 3_600_000;

/** Summen eines Tages und Modells; daraus lassen sich MAE, Bias und RMSE beliebig bündeln. */
export interface TagesStatistik {
  datum: string;
  /** Stunden mit Vorhersage und Ist-Temperatur. */
  n: number;
  summe: number;
  summeBetrag: number;
  summeQuadrat: number;
  regenN: number;
  regenRichtig: number;
  istQuelle: IstQuelle;
}

export interface ModellErgebnis {
  modell: string;
  /** Tage mit Daten. */
  tage: number;
  /** Stunden mit Daten. */
  n: number;
  mae: number | null;
  bias: number | null;
  rmse: number | null;
  anteilRichtig: number | null;
  /** Je Tag (alt → neu); fehlende Tage mit `null`. */
  verlauf: Array<{ datum: string; mae: number | null; bias: number | null }>;
}

export interface GenauigkeitsErgebnis {
  tage: string[];
  /** Nach Temperatur-MAE sortiert; Modelle ohne Daten am Ende. */
  rangliste: ModellErgebnis[];
  /** Tage ohne Ist-Daten (ausgelassen). */
  ohneIst: string[];
  /** Tage, an denen die Modellanalyse statt Messungen genutzt wurde. */
  mitModellanalyse: string[];
  /** Tatsächlich ausgeführte Abrufe (für Anzeige und Tests). */
  abrufe: number;
}

// ---------------------------------------------------------------------------
// Tage und Modelle

/** Die letzten `anzahl` vollständigen Tage vor heute (Ortszeit), alt → neu. */
export function letzteTage(heute: string, anzahl: number): string[] {
  const [y, m, d] = heute.split('-').map(Number) as [number, number, number];
  return Array.from({ length: anzahl }, (_, i) =>
    new Date(Date.UTC(y, m - 1, d - anzahl + i)).toISOString().slice(0, 10),
  );
}

function plusTage(datum: string, n: number): string {
  const [y, m, d] = datum.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Modelle für den Vergleich: alle, deren Gebiet den Ort abdeckt. */
export function vergleichsModelle(ort: Koordinaten): string[] {
  return MODELLE.filter((m) => imModellgebiet(m.id, ort)).map((m) => m.id);
}

// ---------------------------------------------------------------------------
// Statistik

export function leereStatistik(datum: string, istQuelle: IstQuelle): TagesStatistik {
  return {
    datum,
    n: 0,
    summe: 0,
    summeBetrag: 0,
    summeQuadrat: 0,
    regenN: 0,
    regenRichtig: 0,
    istQuelle,
  };
}

export interface StundenPaar {
  temperaturV: number | null;
  temperaturI: number | null;
  niederschlagV: number | null;
  niederschlagI: number | null;
}

export function addiere(s: TagesStatistik, p: StundenPaar): void {
  if (p.temperaturV !== null && p.temperaturI !== null) {
    const d = p.temperaturV - p.temperaturI;
    s.n++;
    s.summe += d;
    s.summeBetrag += Math.abs(d);
    s.summeQuadrat += d * d;
  }
  if (p.niederschlagV !== null && p.niederschlagI !== null) {
    s.regenN++;
    if (p.niederschlagV >= REGEN_MM === p.niederschlagI >= REGEN_MM) s.regenRichtig++;
  }
}

/** Fasst Tagesstatistiken je Modell zusammen und sortiert nach Temperatur-MAE. */
export function rangliste(
  tage: readonly string[],
  stat: Readonly<Record<string, Readonly<Record<string, TagesStatistik>>>>,
): ModellErgebnis[] {
  const ergebnisse = Object.entries(stat).map(([modell, jeTag]): ModellErgebnis => {
    let n = 0;
    let summe = 0;
    let betrag = 0;
    let quadrat = 0;
    let regenN = 0;
    let regenRichtig = 0;
    let tageMitDaten = 0;
    const verlauf = tage.map((datum) => {
      const s = jeTag[datum];
      if (!s || s.n === 0) return { datum, mae: null, bias: null };
      tageMitDaten++;
      n += s.n;
      summe += s.summe;
      betrag += s.summeBetrag;
      quadrat += s.summeQuadrat;
      regenN += s.regenN;
      regenRichtig += s.regenRichtig;
      return { datum, mae: s.summeBetrag / s.n, bias: s.summe / s.n };
    });
    return {
      modell,
      tage: tageMitDaten,
      n,
      mae: n ? betrag / n : null,
      bias: n ? summe / n : null,
      rmse: n ? Math.sqrt(quadrat / n) : null,
      anteilRichtig: regenN ? regenRichtig / regenN : null,
      verlauf,
    };
  });
  return ergebnisse.sort((a, b) => {
    if (a.mae === null) return b.mae === null ? 0 : 1;
    if (b.mae === null) return -1;
    return a.mae - b.mae;
  });
}

// ---------------------------------------------------------------------------
// Abrufe

export function previousRunsBereichUrl(
  ort: Koordinaten,
  modelle: readonly string[],
  von: string,
  bis: string,
): string {
  const q = new URLSearchParams({
    latitude: ort.breite.toFixed(4),
    longitude: ort.laenge.toFixed(4),
    hourly: 'temperature_2m_previous_day1,precipitation_previous_day1',
    models: modelle.join(','),
    timezone: 'auto',
    start_date: von,
    end_date: bis,
  });
  return `${PREVIOUS_RUNS_URL}?${q.toString()}`;
}

export function modellAnalyseBereichUrl(ort: Koordinaten, von: string, bis: string): string {
  const q = new URLSearchParams({
    latitude: ort.breite.toFixed(4),
    longitude: ort.laenge.toFixed(4),
    hourly: 'temperature_2m,precipitation',
    timezone: 'auto',
    start_date: von,
    end_date: bis,
  });
  return `${HISTORICAL_FORECAST_URL}?${q.toString()}`;
}

type Reihen = Map<number, { t: number | null; n: number | null }>;

interface VorhersageBereich {
  zeitzone: string;
  /** Je Modell: UTC-Stunde → Werte. */
  modelle: Map<string, Reihen>;
}

function zahl(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function pruefeOpenMeteo(antwort: unknown, url: string) {
  const fehler = openMeteoFehlerSchema.safeParse(antwort);
  if (fehler.success) throw new ApiError(url, 200, fehler.data.reason);
  const g = openMeteoAntwortSchema.safeParse(antwort);
  if (!g.success) throw new AntwortFormatError(url, g.error.issues[0]?.message ?? 'Format');
  return g.data;
}

/**
 * Previous-Runs-Antwort mit mehreren Modellen: Open-Meteo hängt den Modellnamen an die
 * Variable an (`temperature_2m_previous_day1_icon_d2`); bei nur einem Modell fehlt der Zusatz.
 */
export function parseVorhersageBereich(
  antwort: unknown,
  modelle: readonly string[],
  url = PREVIOUS_RUNS_URL,
): VorhersageBereich {
  const a = pruefeOpenMeteo(antwort, url);
  const h = a.hourly;
  const ergebnis: VorhersageBereich = { zeitzone: a.timezone, modelle: new Map() };
  if (!h || h.time.length === 0) return ergebnis;
  const start = lokaleZeitZuUtc(h.time[0]!, a.timezone);
  for (const m of modelle) {
    const spalte = (name: string) =>
      h[`${name}_${m}`] ?? (modelle.length === 1 ? h[name] : undefined);
    const t = spalte('temperature_2m_previous_day1');
    const n = spalte('precipitation_previous_day1');
    if (!t && !n) continue;
    const reihen: Reihen = new Map();
    h.time.forEach((_, i) =>
      reihen.set(start + i * STUNDE_MS, { t: zahl(t?.[i]), n: zahl(n?.[i]) }),
    );
    ergebnis.modelle.set(m, reihen);
  }
  return ergebnis;
}

export interface GenauigkeitsOptionen {
  zeitraum: Zeitraum;
  /** Quelle des Ist-Wetters (MW-08). */
  wahl?: QuellenWahl;
  /** Zeitzone des Standorts; ohne Angabe die des Geräts. */
  zeitzone?: string;
  jetzt?: number;
  /** Cache für Tageswerte (localStorage); ohne Angabe wird nichts gespeichert. */
  speicher?: SchluesselWertSpeicher;
  /** Modelle; Standard: alle Modelle, die den Ort abdecken. */
  modelle?: readonly string[];
}

type Cache = Record<string, Record<string, Record<string, TagesStatistik>>>;

function ladeCache(sp: SchluesselWertSpeicher | undefined): Cache {
  if (!sp) return {};
  try {
    const roh = sp.getItem(SCHLUESSEL_GENAUIGKEIT);
    const x = roh === null ? null : (JSON.parse(roh) as unknown);
    return typeof x === 'object' && x !== null ? (x as Cache) : {};
  } catch {
    return {};
  }
}

function speichereCache(sp: SchluesselWertSpeicher | undefined, c: Cache): void {
  if (!sp) return;
  try {
    sp.setItem(SCHLUESSEL_GENAUIGKEIT, JSON.stringify(c));
  } catch {
    // Cache ist optional.
  }
}

/** Ist-Werte je UTC-Stunde, mit Quelle je Tag. */
interface IstBereich {
  werte: Map<number, { t: number | null; n: number | null }>;
  quelleJeTag: Map<string, IstQuelle>;
}

async function ladeIst(
  http: HttpClient,
  ort: Koordinaten,
  tage: readonly string[],
  zeitzone: string,
  wahl: QuellenWahl,
  zaehle: () => void,
): Promise<IstBereich> {
  const ergebnis: IstBereich = { werte: new Map(), quelleJeTag: new Map() };
  const von = tage[0]!;
  const bis = tage.at(-1)!;
  let offen = [...tage];

  if (wahl !== 'modellanalyse') {
    try {
      zaehle();
      const url = `${brightSkyUrl(ort, von, zeitzone)}&last_date=${plusTage(bis, 1)}`;
      const b = parseBrightSky(await http.getJson(url), '', zeitzone, undefined, url, true);
      const q = b.quelle;
      const stationOk =
        q !== null &&
        q.dwd_station_id !== null &&
        (wahl === 'dwd' || q.distance / 1000 <= MAX_ENTFERNUNG_KM);
      if (stationOk) {
        const jeTag = new Map<string, number>();
        const temp = new Map<number, { t: number | null; n: number | null }>();
        for (const w of b.werte) {
          const e = temp.get(w.zeit) ?? { t: null, n: null };
          if (w.variable === 'temperatur') e.t = w.wert;
          if (w.variable === 'niederschlag') e.n = w.wert;
          temp.set(w.zeit, e);
        }
        for (const [zeit, e] of temp) {
          if (e.t === null) continue;
          const d = lokalesDatum(zeit, zeitzone);
          jeTag.set(d, (jeTag.get(d) ?? 0) + 1);
        }
        offen = [];
        for (const d of tage) {
          const vorhanden = jeTag.get(d) ?? 0;
          if (
            vorhanden >= stundenProTag(d, zeitzone) - MAX_FEHLSTUNDEN ||
            (wahl === 'dwd' && vorhanden > 0)
          ) {
            ergebnis.quelleJeTag.set(d, 'dwd');
          } else {
            offen.push(d);
          }
        }
        for (const [zeit, e] of temp) {
          if (ergebnis.quelleJeTag.get(lokalesDatum(zeit, zeitzone)) === 'dwd') {
            ergebnis.werte.set(zeit, e);
          }
        }
      }
    } catch {
      // Bright Sky nicht erreichbar oder keine Station: Modellanalyse für alle Tage.
    }
  }

  if (offen.length > 0 && wahl !== 'dwd') {
    zaehle();
    const url = modellAnalyseBereichUrl(ort, offen[0]!, offen.at(-1)!);
    const a = pruefeOpenMeteo(await http.getJson(url), url);
    const h = a.hourly;
    if (h && h.time.length > 0) {
      const start = lokaleZeitZuUtc(h.time[0]!, a.timezone);
      const offenSet = new Set(offen);
      h.time.forEach((lokal, i) => {
        const d = lokal.slice(0, 10);
        if (!offenSet.has(d)) return;
        const t = zahl(h.temperature_2m?.[i]);
        const n = zahl(h.precipitation?.[i]);
        if (t === null && n === null) return;
        ergebnis.werte.set(start + i * STUNDE_MS, { t, n });
        ergebnis.quelleJeTag.set(d, 'modellanalyse');
      });
    }
  }
  return ergebnis;
}

/**
 * Genauigkeit der letzten 7 oder 30 Tage für alle Modelle am Ort. Tage aus dem Cache werden
 * nicht neu geladen; Tage ohne Ist-Daten werden ausgelassen und in `ohneIst` gemeldet.
 */
export async function ladeGenauigkeit(
  http: HttpClient,
  ort: Koordinaten,
  o: GenauigkeitsOptionen,
): Promise<GenauigkeitsErgebnis> {
  const zeitzone = o.zeitzone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const jetzt = o.jetzt ?? Date.now();
  const wahl = o.wahl ?? 'automatisch';
  const modelle = o.modelle ?? vergleichsModelle(ort);
  const tage = letzteTage(lokalesDatum(jetzt, zeitzone), o.zeitraum);
  const cache = ladeCache(o.speicher);
  const cacheKey = `${ort.breite.toFixed(4)},${ort.laenge.toFixed(4)}|${wahl}`;
  const ortCache = (cache[cacheKey] ??= {});
  let abrufe = 0;
  const zaehle = () => void abrufe++;

  const fehlend = tage.filter((d) => modelle.some((m) => !ortCache[m]?.[d]));
  if (fehlend.length > 0) {
    const von = fehlend[0]!;
    const bis = fehlend.at(-1)!;
    const bereich = tage.filter((d) => d >= von && d <= bis);
    zaehle();
    const vUrl = previousRunsBereichUrl(ort, modelle, von, bis);
    const v = parseVorhersageBereich(await http.getJson(vUrl), modelle, vUrl);
    const ist = await ladeIst(http, ort, bereich, v.zeitzone, wahl, zaehle);

    for (const m of modelle) {
      const reihen = v.modelle.get(m);
      const jeTag = (ortCache[m] ??= {});
      const neu = new Map<string, TagesStatistik>();
      for (const [zeit, w] of reihen ?? []) {
        const d = lokalesDatum(zeit, v.zeitzone);
        const quelle = ist.quelleJeTag.get(d);
        if (!quelle || d < von || d > bis) continue;
        const iw = ist.werte.get(zeit);
        let s = neu.get(d);
        if (!s) {
          s = leereStatistik(d, quelle);
          neu.set(d, s);
        }
        addiere(s, {
          temperaturV: w.t,
          temperaturI: iw?.t ?? null,
          niederschlagV: w.n,
          niederschlagI: iw?.n ?? null,
        });
      }
      // Nur Tage mit Daten zwischenspeichern; Tage ohne Ist-Daten werden später erneut versucht.
      for (const [d, s] of neu) if (s.n > 0) jeTag[d] = s;
    }
    // Ältere Einträge als 40 Tage entfernen.
    const grenze = plusTage(tage.at(-1)!, -40);
    for (const jeTag of Object.values(ortCache)) {
      for (const d of Object.keys(jeTag)) if (d < grenze) delete jeTag[d];
    }
    speichereCache(o.speicher, cache);
  }

  const stat: Record<string, Record<string, TagesStatistik>> = {};
  for (const m of modelle) stat[m] = ortCache[m] ?? {};
  const ohneIst = tage.filter((d) => modelle.every((m) => !stat[m]![d]));
  const mitModellanalyse = tage.filter((d) =>
    modelle.some((m) => stat[m]![d]?.istQuelle === 'modellanalyse'),
  );
  return { tage, rangliste: rangliste(tage, stat), ohneIst, mitModellanalyse, abrufe };
}
