import type { Wert } from './kennzahlen';
import { lokalesDatum, stundenProTag } from './zeit';

/** Die in allen Quellen vergleichbaren Größen einer Stunde (Einheiten: °C, mm, km/h). */
export interface StundenWerte {
  temperatur: Wert;
  niederschlag: Wert;
  wind: Wert;
  boe: Wert;
}

export interface VergleichsStunde {
  /** Beginn der Stunde als UTC-Zeitpunkt in Millisekunden. */
  zeit: number;
  vorhersage: StundenWerte;
  ist: StundenWerte;
}

export interface Gegenueberstellung {
  vorhersage: Wert;
  ist: Wert;
  /** Vorhersage − Ist; `null`, wenn eine Seite fehlt. */
  differenz: Wert;
  /** Stunden, die für diese Größe nicht verglichen werden konnten. */
  fehlend: number;
}

export interface TagesZusammenfassung {
  /** Lokales Datum `JJJJ-MM-TT` in der Zeitzone des Standorts. */
  datum: string;
  /** Länge des lokalen Tages: 23, 24 oder 25 Stunden. */
  stundenImTag: number;
  /** Anzahl der übergebenen Stunden dieses Tages. */
  stundenMitDaten: number;
  tmax: Gegenueberstellung;
  tmin: Gegenueberstellung;
  tmittel: Gegenueberstellung;
  niederschlagSumme: Gegenueberstellung;
  windMax: Gegenueberstellung;
  boeMax: Gegenueberstellung;
}

type Aggregat = (werte: number[]) => number;
const max: Aggregat = (w) => Math.max(...w);
const min: Aggregat = (w) => Math.min(...w);
const summe: Aggregat = (w) => w.reduce((a, b) => a + b, 0);
const mittel: Aggregat = (w) => summe(w) / w.length;

/**
 * Vergleicht eine Größe über einen Tag. Es zählen nur Stunden, in denen Vorhersage
 * **und** Ist vorliegen, damit beide Seiten über dieselben Stunden aggregiert werden.
 * Ein fehlender Wert wird nie als 0 gezählt.
 */
function vergleiche(
  stunden: readonly VergleichsStunde[],
  groesse: keyof StundenWerte,
  aggregat: Aggregat,
  erwarteteStunden: number,
): Gegenueberstellung {
  const v: number[] = [];
  const i: number[] = [];
  for (const s of stunden) {
    const a = s.vorhersage[groesse];
    const b = s.ist[groesse];
    if (a !== null && b !== null && Number.isFinite(a) && Number.isFinite(b)) {
      v.push(a);
      i.push(b);
    }
  }
  const fehlend = Math.max(0, erwarteteStunden - v.length);
  if (v.length === 0) return { vorhersage: null, ist: null, differenz: null, fehlend };
  const av = aggregat(v);
  const ai = aggregat(i);
  return { vorhersage: av, ist: ai, differenz: av - ai, fehlend };
}

/**
 * Tageszusammenfassung je lokalem Kalendertag des Standorts.
 * Liefert ein leeres Array, wenn keine Stunden übergeben werden.
 */
export function dailySummary(
  stunden: readonly VergleichsStunde[],
  timeZone: string,
): TagesZusammenfassung[] {
  const tage = new Map<string, VergleichsStunde[]>();
  for (const s of [...stunden].sort((a, b) => a.zeit - b.zeit)) {
    const datum = lokalesDatum(s.zeit, timeZone);
    const liste = tage.get(datum);
    if (liste) liste.push(s);
    else tage.set(datum, [s]);
  }
  return [...tage].map(([datum, liste]) => {
    const stundenImTag = stundenProTag(datum, timeZone);
    return {
      datum,
      stundenImTag,
      stundenMitDaten: liste.length,
      tmax: vergleiche(liste, 'temperatur', max, stundenImTag),
      tmin: vergleiche(liste, 'temperatur', min, stundenImTag),
      tmittel: vergleiche(liste, 'temperatur', mittel, stundenImTag),
      niederschlagSumme: vergleiche(liste, 'niederschlag', summe, stundenImTag),
      windMax: vergleiche(liste, 'wind', max, stundenImTag),
      boeMax: vergleiche(liste, 'boe', max, stundenImTag),
    };
  });
}
