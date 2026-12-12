/**
 * Vergleichs-Engine (MW-09): Wie stark wich die Vorhersage von der Realität ab?
 *
 * Abweichung = Vorhersage − Ist. Positiv heißt: zu hoch vorhergesagt.
 * Fehlende Werte sind `null` und werden ausgelassen und als „fehlend“ gezählt, nie als 0.
 */

export type Wert = number | null;
export type Reihe = readonly Wert[];

function vorhanden(v: Wert | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Stündliche Abweichung Vorhersage − Ist; `null`, wenn einer der beiden Werte fehlt. */
export function hourlyDeviation(vorhersage: Reihe, ist: Reihe): Wert[] {
  const n = Math.max(vorhersage.length, ist.length);
  const out: Wert[] = [];
  for (let i = 0; i < n; i++) {
    const v = vorhersage[i];
    const w = ist[i];
    out.push(vorhanden(v) && vorhanden(w) ? v - w : null);
  }
  return out;
}

export type Kennzahlen =
  | {
      status: 'ok';
      /** Anzahl der Stunden mit Vorhersage und Ist. */
      n: number;
      /** Stunden, in denen Vorhersage oder Ist fehlt. */
      fehlend: number;
      bias: number;
      mae: number;
      rmse: number;
      /** Größte Abweichung nach Betrag, mit Vorzeichen. */
      maxAbweichung: number;
      /** Index (0-basiert) der Stunde mit der größten Abweichung; bei Gleichstand die erste. */
      maxIndex: number;
    }
  | { status: 'keine-daten'; n: 0; fehlend: number };

/** Bias, MAE, RMSE und maximale Abweichung über alle Stunden mit vollständigen Daten. */
export function metrics(vorhersage: Reihe, ist: Reihe): Kennzahlen {
  const abw = hourlyDeviation(vorhersage, ist);
  let n = 0;
  let summe = 0;
  let summeBetrag = 0;
  let summeQuadrat = 0;
  let maxAbweichung = 0;
  let maxIndex = -1;
  abw.forEach((d, i) => {
    if (d === null) return;
    n++;
    summe += d;
    summeBetrag += Math.abs(d);
    summeQuadrat += d * d;
    if (maxIndex < 0 || Math.abs(d) > Math.abs(maxAbweichung)) {
      maxAbweichung = d;
      maxIndex = i;
    }
  });
  const fehlend = abw.length - n;
  if (n === 0) return { status: 'keine-daten', n: 0, fehlend };
  return {
    status: 'ok',
    n,
    fehlend,
    bias: summe / n,
    mae: summeBetrag / n,
    rmse: Math.sqrt(summeQuadrat / n),
    maxAbweichung,
    maxIndex,
  };
}

export interface NiederschlagKategorien {
  /** Regen vorhergesagt und gefallen. */
  treffer: number;
  /** Regen vorhergesagt, aber trocken geblieben. */
  fehlalarm: number;
  /** Kein Regen vorhergesagt, aber gefallen. */
  verpasst: number;
  /** Trocken vorhergesagt und trocken geblieben. */
  korrektTrocken: number;
  n: number;
  fehlend: number;
  /** Anteil richtiger Stunden (0…1); `null` ohne Daten. */
  anteilRichtig: number | null;
}

/** Kategorischer Niederschlagsvergleich; „Regen“ ab `schwelleMm` (Standard 0,1 mm/h). */
export function niederschlagKategorien(
  vorhersage: Reihe,
  ist: Reihe,
  schwelleMm = 0.1,
): NiederschlagKategorien {
  const k = { treffer: 0, fehlalarm: 0, verpasst: 0, korrektTrocken: 0 };
  const laenge = Math.max(vorhersage.length, ist.length);
  let fehlend = 0;
  for (let i = 0; i < laenge; i++) {
    const v = vorhersage[i];
    const w = ist[i];
    if (!vorhanden(v) || !vorhanden(w)) {
      fehlend++;
      continue;
    }
    const regenV = v >= schwelleMm;
    const regenI = w >= schwelleMm;
    if (regenV && regenI) k.treffer++;
    else if (regenV) k.fehlalarm++;
    else if (regenI) k.verpasst++;
    else k.korrektTrocken++;
  }
  const n = laenge - fehlend;
  return {
    ...k,
    n,
    fehlend,
    anteilRichtig: n === 0 ? null : (k.treffer + k.korrektTrocken) / n,
  };
}

export type AmpelFarbe = 'gruen' | 'gelb' | 'rot' | 'keine-daten';

export interface AmpelSchwellen {
  /** MAE unter diesem Wert: grün. */
  gruenBis: number;
  /** MAE bis einschließlich diesem Wert: gelb, darüber rot. */
  gelbBis: number;
}

/** Standard für Temperatur in K: < 1 grün, 1–2,5 gelb, > 2,5 rot. */
export const TEMPERATUR_AMPEL: AmpelSchwellen = { gruenBis: 1, gelbBis: 2.5 };

export function ampel(
  mae: number | null,
  schwellen: AmpelSchwellen = TEMPERATUR_AMPEL,
): AmpelFarbe {
  if (!vorhanden(mae)) return 'keine-daten';
  if (mae < schwellen.gruenBis) return 'gruen';
  if (mae <= schwellen.gelbBis) return 'gelb';
  return 'rot';
}
