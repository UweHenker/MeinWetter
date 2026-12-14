import { formatNumber } from './format';
import type { HourlySeries, SeriesSet, Variable } from './types';
import { UNITS } from './types';

/**
 * Vergleichs-Engine. Vorzeichen: Abweichung = Vorhersage − Ist.
 * Positiv heißt zu hoch vorhergesagt (zu warm, zu nass, zu windig).
 */

export interface HourDeviation {
  time: string;
  forecast: number | null;
  observed: number | null;
  deviation: number | null;
}

/** Paart Vorhersage und Ist über den Zeitstempel. Reihenfolge folgt der Vorhersage. */
export function hourlyDeviation(forecast: HourlySeries, observed: HourlySeries): HourDeviation[] {
  const obs = new Map<string, number | null>();
  observed.times.forEach((t, i) => obs.set(t, observed.values[i] ?? null));
  return forecast.times.map((time, i) => {
    const f = forecast.values[i] ?? null;
    const o = obs.get(time) ?? null;
    return { time, forecast: f, observed: o, deviation: f !== null && o !== null ? f - o : null };
  });
}

export interface Metrics {
  /** Anzahl Stunden mit Vorhersage und Ist. */
  n: number;
  /** Stunden, in denen ein Wert fehlt. */
  missing: number;
  bias: number;
  mae: number;
  rmse: number;
  maxAbs: { value: number; time: string };
}

/** Kennzahlen; `null`, wenn keine einzige Stunde vergleichbar ist. */
export function metrics(devs: HourDeviation[]): Metrics | null {
  const valid = devs.filter(
    (d): d is HourDeviation & { deviation: number } => d.deviation !== null,
  );
  if (valid.length === 0) return null;
  const n = valid.length;
  let sum = 0;
  let sumAbs = 0;
  let sumSq = 0;
  let max = valid[0] as HourDeviation & { deviation: number };
  for (const d of valid) {
    sum += d.deviation;
    sumAbs += Math.abs(d.deviation);
    sumSq += d.deviation ** 2;
    if (Math.abs(d.deviation) > Math.abs(max.deviation)) max = d;
  }
  return {
    n,
    missing: devs.length - n,
    bias: sum / n,
    mae: sumAbs / n,
    rmse: Math.sqrt(sumSq / n),
    maxAbs: { value: max.deviation, time: max.time },
  };
}

export type Aggregate = 'max' | 'min' | 'mean' | 'sum';

export function aggregate(values: number[], how: Aggregate): number | null {
  if (values.length === 0) return null;
  switch (how) {
    case 'max':
      return Math.max(...values);
    case 'min':
      return Math.min(...values);
    case 'sum':
      return values.reduce((a, b) => a + b, 0);
    case 'mean':
      return values.reduce((a, b) => a + b, 0) / values.length;
  }
}

export interface SummaryRow {
  key: string;
  label: string;
  variable: Variable;
  forecast: number | null;
  observed: number | null;
  diff: number | null;
  /** Anzahl der gepaarten Stunden, aus denen der Wert stammt. */
  n: number;
}

const SUMMARY: { key: string; label: string; variable: Variable; how: Aggregate }[] = [
  { key: 'tmax', label: 'Höchsttemperatur', variable: 'temperature', how: 'max' },
  { key: 'tmin', label: 'Tiefsttemperatur', variable: 'temperature', how: 'min' },
  { key: 'tmean', label: 'Tagesmittel', variable: 'temperature', how: 'mean' },
  { key: 'psum', label: 'Niederschlag', variable: 'precipitation', how: 'sum' },
  { key: 'wmax', label: 'Max. Wind', variable: 'wind', how: 'max' },
  { key: 'wmean', label: 'Mittlerer Wind', variable: 'wind', how: 'mean' },
];

/**
 * Tageszusammenfassung. Es zählen nur Stunden, in denen Vorhersage und Ist vorliegen,
 * damit beide Seiten über denselben Zeitraum gebildet werden.
 */
export function dailySummary(forecast: SeriesSet, observed: SeriesSet): SummaryRow[] {
  return SUMMARY.map(({ key, label, variable, how }) => {
    const paired = hourlyDeviation(forecast[variable], observed[variable]).filter(
      (d) => d.deviation !== null,
    );
    const f = aggregate(
      paired.map((d) => d.forecast as number),
      how,
    );
    const o = aggregate(
      paired.map((d) => d.observed as number),
      how,
    );
    return {
      key,
      label,
      variable,
      forecast: f,
      observed: o,
      diff: f !== null && o !== null ? f - o : null,
      n: paired.length,
    };
  });
}

export interface PrecipitationCategories {
  hits: number;
  falseAlarms: number;
  misses: number;
  correctNegatives: number;
  n: number;
  /** Anteil richtig vorhergesagter Stunden (nass/trocken), 0–1. */
  accuracy: number | null;
}

/** Niederschlag ja/nein je Stunde (Standard-Schwelle 0,1 mm). */
export function precipitationCategories(
  devs: HourDeviation[],
  threshold = 0.1,
): PrecipitationCategories {
  const c = { hits: 0, falseAlarms: 0, misses: 0, correctNegatives: 0, n: 0 };
  for (const d of devs) {
    if (d.forecast === null || d.observed === null) continue;
    const f = d.forecast >= threshold;
    const o = d.observed >= threshold;
    c.n++;
    if (f && o) c.hits++;
    else if (f && !o) c.falseAlarms++;
    else if (!f && o) c.misses++;
    else c.correctNegatives++;
  }
  return { ...c, accuracy: c.n ? (c.hits + c.correctNegatives) / c.n : null };
}

export type Rating = 'gut' | 'mittel' | 'schlecht';

/** MAE-Schwellen [gut bis, mittel bis] je Variable. */
export const RATING_THRESHOLDS: Record<Variable, [number, number]> = {
  temperature: [1, 2.5],
  precipitation: [0.2, 0.5],
  wind: [5, 10],
};

export function rate(variable: Variable, mae: number): Rating {
  const [good, ok] = RATING_THRESHOLDS[variable];
  if (mae < good) return 'gut';
  if (mae <= ok) return 'mittel';
  return 'schlecht';
}

const BIAS_NEUTRAL: Record<Variable, number> = { temperature: 0.2, precipitation: 0.05, wind: 1 };
const TOO_HIGH: Record<Variable, string> = {
  temperature: 'zu warm',
  precipitation: 'zu nass',
  wind: 'zu windig',
};
const TOO_LOW: Record<Variable, string> = {
  temperature: 'zu kalt',
  precipitation: 'zu trocken',
  wind: 'zu ruhig',
};

/** Richtung der Abweichung als Wort: „zu warm“, „zu kalt“ oder „ziemlich genau“. */
export function biasWord(variable: Variable, bias: number): string {
  if (Math.abs(bias) < BIAS_NEUTRAL[variable]) return 'ziemlich genau';
  return bias > 0 ? TOO_HIGH[variable] : TOO_LOW[variable];
}

/** Ein Satz im Klartext, z. B. „Gestern wurde es im Mittel 1,2 °C zu warm vorhergesagt.“ */
export function summarySentence(
  variable: Variable,
  m: Metrics | null,
  dayLabel: string,
  summary?: SummaryRow[],
): string {
  if (!m) return `${dayLabel}: Für diesen Tag gibt es keine vergleichbaren Daten.`;
  const unit = UNITS[variable];
  if (variable === 'precipitation') {
    const row = summary?.find((r) => r.key === 'psum');
    if (row && row.forecast !== null && row.observed !== null) {
      return `${dayLabel} waren ${formatNumber(row.forecast)} mm vorhergesagt, gefallen sind ${formatNumber(row.observed)} mm.`;
    }
  }
  const word = biasWord(variable, m.bias);
  if (word === 'ziemlich genau') {
    return `${dayLabel} lag die Vorhersage im Mittel ziemlich genau (durchschnittlich ${formatNumber(m.mae)} ${unit} daneben).`;
  }
  return `${dayLabel} wurde es im Mittel ${formatNumber(Math.abs(m.bias))} ${unit} ${word} vorhergesagt.`;
}
