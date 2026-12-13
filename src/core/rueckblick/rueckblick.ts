import {
  EINHEIT_TEXT,
  temperaturIn,
  WIND_STELLEN,
  windIn,
  type Einstellungen,
} from '../einstellungen';
import { formatNumber } from '../format';
import {
  ampel,
  metrics,
  TEMPERATUR_AMPEL,
  type AmpelFarbe,
  type AmpelSchwellen,
  type Kennzahlen,
  type Wert,
} from '../vergleich/kennzahlen';
import type { StundenWerte, VergleichsStunde } from '../vergleich/tag';
import type { Groesse, ZeitreihenWert } from '../zeitreihe';

/**
 * Rückblick (MW-10): Vorhersage von gestern und Ist-Wetter zusammenführen, Kennzahlen
 * bewerten und als Klartext beschreiben. Abweichung = Vorhersage − Ist.
 */

export interface RueckblickStunde extends VergleichsStunde {
  lokal: string;
}

const LEER: StundenWerte = { temperatur: null, niederschlag: null, wind: null, boe: null };

/**
 * Verbindet beide Zeitreihen über den UTC-Zeitpunkt. Die Stunden der Vorhersage geben den
 * Tag vor; Ist-Stunden ohne Vorhersage kommen ebenfalls hinzu. Fehlendes bleibt `null`.
 */
export function vergleichsStunden(
  vorhersage: readonly ZeitreihenWert[],
  ist: readonly ZeitreihenWert[],
): RueckblickStunde[] {
  const stunden = new Map<number, RueckblickStunde>();
  const eintrag = (w: ZeitreihenWert) => {
    let s = stunden.get(w.zeit);
    if (!s) {
      s = { zeit: w.zeit, lokal: w.lokal, vorhersage: { ...LEER }, ist: { ...LEER } };
      stunden.set(w.zeit, s);
    }
    return s;
  };
  for (const w of vorhersage) eintrag(w).vorhersage[w.variable] = w.wert;
  for (const w of ist) eintrag(w).ist[w.variable] = w.wert;
  return [...stunden.values()].sort((a, b) => a.zeit - b.zeit);
}

/** Kennzahlen einer Größe über alle Stunden. */
export function kennzahlenFuer(stunden: readonly VergleichsStunde[], g: Groesse): Kennzahlen {
  return metrics(
    stunden.map((s) => s.vorhersage[g]),
    stunden.map((s) => s.ist[g]),
  );
}

/** Ampelschwellen für den MAE je Größe (in °C, mm/h bzw. km/h). */
export const AMPEL_SCHWELLEN: Record<Groesse, AmpelSchwellen> = {
  temperatur: TEMPERATUR_AMPEL,
  niederschlag: { gruenBis: 0.2, gelbBis: 0.5 },
  wind: { gruenBis: 5, gelbBis: 10 },
  boe: { gruenBis: 8, gelbBis: 15 },
};

export function ampelFuer(k: Kennzahlen, g: Groesse): AmpelFarbe {
  return ampel(k.status === 'ok' ? k.mae : null, AMPEL_SCHWELLEN[g]);
}

export const AMPEL_TEXT: Record<AmpelFarbe, string> = {
  gruen: 'gut',
  gelb: 'mittel',
  rot: 'schlecht',
  'keine-daten': 'keine Daten',
};

/** Unter diesem Betrag des Bias gilt die Vorhersage als „ziemlich genau“. */
export const GENAU_SCHWELLE: Record<Groesse, number> = {
  temperatur: 0.3,
  niederschlag: 0.05,
  wind: 1,
  boe: 2,
};

export const GROESSEN_NAME: Record<Groesse, string> = {
  temperatur: 'Temperatur',
  niederschlag: 'Niederschlag',
  wind: 'Wind',
  boe: 'Böen',
};

const RICHTUNG: Record<Groesse, [zuHoch: string, zuNiedrig: string]> = {
  temperatur: ['zu warm', 'zu kalt'],
  niederschlag: ['zu nass', 'zu trocken'],
  wind: ['zu windig', 'zu schwach'],
  boe: ['zu böig', 'zu schwach'],
};

export type Bewertung = 'zu-hoch' | 'zu-niedrig' | 'genau';

export function bewertung(bias: number, g: Groesse): Bewertung {
  if (Math.abs(bias) < GENAU_SCHWELLE[g]) return 'genau';
  return bias > 0 ? 'zu-hoch' : 'zu-niedrig';
}

/** Kurzwort der Bewertung, z. B. „zu warm“, „zu kalt“, „ziemlich genau“. */
export function bewertungsWort(bias: number, g: Groesse): string {
  const b = bewertung(bias, g);
  if (b === 'genau') return 'ziemlich genau';
  return RICHTUNG[g][b === 'zu-hoch' ? 0 : 1];
}

// ---------------------------------------------------------------------------
// Einheiten für die Anzeige

/** Einheitentext je Größe in den gewählten Einstellungen. */
export function einheitText(g: Groesse, e: Pick<Einstellungen, 'temperatur' | 'wind'>): string {
  if (g === 'temperatur') return EINHEIT_TEXT[e.temperatur];
  if (g === 'niederschlag') return 'mm';
  return EINHEIT_TEXT[e.wind];
}

/** Nachkommastellen je Größe. */
export function stellen(g: Groesse, e: Pick<Einstellungen, 'wind'>): number {
  return g === 'temperatur' || g === 'niederschlag' ? 1 : WIND_STELLEN[e.wind];
}

/** Messwert in der Anzeigeeinheit. */
export function wertIn(g: Groesse, v: Wert, e: Pick<Einstellungen, 'temperatur' | 'wind'>): Wert {
  if (g === 'temperatur') return temperaturIn(v, e.temperatur);
  if (g === 'niederschlag') return v;
  return windIn(v, e.wind);
}

/** Differenz in der Anzeigeeinheit (bei °F ohne den Versatz von 32). */
export function differenzIn(
  g: Groesse,
  d: Wert,
  e: Pick<Einstellungen, 'temperatur' | 'wind'>,
): Wert {
  if (d === null) return null;
  if (g === 'temperatur') return e.temperatur === 'F' ? (d * 9) / 5 : d;
  if (g === 'niederschlag') return d;
  return windIn(d, e.wind);
}

/** Abweichung mit Vorzeichen: „+0,3“, „−1,2“, „±0,0“; fehlend „–“. */
export function formatAbweichung(d: Wert, nachkomma = 1): string {
  if (d === null || Number.isNaN(d)) return '–';
  const text = formatNumber(Math.abs(d), nachkomma);
  if (text === formatNumber(0, nachkomma)) return `±${text}`;
  return `${d > 0 ? '+' : '−'}${text}`;
}

/**
 * Ein Satz im Klartext, z. B. „Gestern wurde es im Mittel 1,2 °C zu warm vorhergesagt.“
 * `tag` ist „Gestern“, „Heute“ oder „Am 10.12.“.
 */
export function klartext(
  k: Kennzahlen,
  g: Groesse,
  tag: string,
  e: Pick<Einstellungen, 'temperatur' | 'wind'>,
): string {
  if (k.status !== 'ok') return `${tag}: Kein Vergleich möglich, es fehlen Daten.`;
  const einheit = einheitText(g, e);
  const n = stellen(g, e);
  const betrag = formatNumber(Math.abs(differenzIn(g, k.bias, e)!), n);
  const proStunde = g === 'niederschlag' ? ' pro Stunde' : '';
  if (bewertung(k.bias, g) === 'genau') {
    return `${tag} war die Vorhersage für ${GROESSEN_NAME[g]} im Mittel ziemlich genau (${formatAbweichung(differenzIn(g, k.bias, e), n)} ${einheit}${proStunde}).`;
  }
  return `${tag} wurde es im Mittel ${betrag} ${einheit}${proStunde} ${bewertungsWort(k.bias, g)} vorhergesagt.`;
}
