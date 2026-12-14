import { describe, expect, it } from 'vitest';
import type { HourlySeries, SeriesSet } from './types';
import {
  aggregate,
  biasWord,
  dailySummary,
  hourlyDeviation,
  metrics,
  precipitationCategories,
  rate,
  summarySentence,
} from './vergleich';

const times = (n: number) =>
  Array.from({ length: n }, (_, i) => `2026-12-13T${String(i).padStart(2, '0')}:00`);
const s = (values: (number | null)[]): HourlySeries => ({ times: times(values.length), values });

describe('Vergleichs-Engine (MW-09)', () => {
  it('TC-09.1 Abweichung, Bias, MAE, RMSE, Maximum', () => {
    const devs = hourlyDeviation(s([10, 12, 14]), s([11, 12, 12]));
    expect(devs.map((d) => d.deviation)).toEqual([-1, 0, 2]);
    const m = metrics(devs)!;
    expect(m.bias).toBeCloseTo(0.333, 3);
    expect(m.mae).toBeCloseTo(1.0, 3);
    expect(m.rmse).toBeCloseTo(1.291, 3);
    expect(m.maxAbs).toEqual({ value: 2, time: '2026-12-13T02:00' });
    expect(m.n).toBe(3);
  });

  it('TC-09.2 identische Reihen → alles 0, Ampel grün', () => {
    const m = metrics(hourlyDeviation(s([1, 2, 3]), s([1, 2, 3])))!;
    expect([m.bias, m.mae, m.rmse, m.maxAbs.value]).toEqual([0, 0, 0, 0]);
    expect(rate('temperature', m.mae)).toBe('gut');
  });

  it('TC-09.3 fehlender Ist-Wert wird ausgelassen, nie als 0 gezählt', () => {
    const devs = hourlyDeviation(s([10, 12, 14]), s([11, null, 12]));
    const m = metrics(devs)!;
    expect(m.n).toBe(2);
    expect(m.missing).toBe(1);
    expect(m.mae).toBeCloseTo(1.5);
    expect(Number.isNaN(m.bias)).toBe(false);
  });

  it('paart über den Zeitstempel, nicht über die Position', () => {
    const fc: HourlySeries = { times: ['a', 'b', 'c'], values: [1, 2, 3] };
    const obs: HourlySeries = { times: ['c', 'a'], values: [5, 1] };
    expect(hourlyDeviation(fc, obs).map((d) => d.deviation)).toEqual([0, null, -2]);
  });

  it('TC-09.4 Niederschlag nass/trocken', () => {
    const c = precipitationCategories(hourlyDeviation(s([0, 0.5, 2, 0]), s([0, 0, 1.5, 0.3])));
    expect(c).toMatchObject({ hits: 1, falseAlarms: 1, misses: 1, correctNegatives: 1, n: 4 });
    expect(c.accuracy).toBe(0.5);
  });

  it('Niederschlag ohne Daten → accuracy null', () => {
    expect(precipitationCategories([]).accuracy).toBeNull();
  });

  it('TC-09.5 Tagessumme Niederschlag', () => {
    const set = (t: number[], p: number[]): SeriesSet => ({
      temperature: s(t),
      precipitation: s(p),
      wind: s(t.map(() => 10)),
    });
    const rows = dailySummary(set([1, 5, 3], [1, 1.5, 0]), set([2, 4, 3], [0.8, 1, 0]));
    const psum = rows.find((r) => r.key === 'psum')!;
    expect(psum.forecast).toBeCloseTo(2.5);
    expect(psum.observed).toBeCloseTo(1.8);
    expect(psum.diff).toBeCloseTo(0.7);
    expect(rows.find((r) => r.key === 'tmax')).toMatchObject({ forecast: 5, observed: 4, diff: 1 });
    expect(rows.find((r) => r.key === 'tmin')).toMatchObject({
      forecast: 1,
      observed: 2,
      diff: -1,
    });
  });

  it('Tageszusammenfassung nutzt nur gepaarte Stunden', () => {
    const fc: SeriesSet = { temperature: s([10, 20]), precipitation: s([0, 0]), wind: s([1, 1]) };
    const obs: SeriesSet = {
      temperature: s([11, null]),
      precipitation: s([0, 0]),
      wind: s([1, 1]),
    };
    const tmax = dailySummary(fc, obs).find((r) => r.key === 'tmax')!;
    expect(tmax).toMatchObject({ forecast: 10, observed: 11, n: 1 });
  });

  it('TC-09.7 leere Reihen → keine Daten, keine Exception', () => {
    expect(metrics(hourlyDeviation(s([]), s([])))).toBeNull();
    expect(aggregate([], 'max')).toBeNull();
    const empty: SeriesSet = { temperature: s([]), precipitation: s([]), wind: s([]) };
    expect(dailySummary(empty, empty).every((r) => r.diff === null)).toBe(true);
    expect(summarySentence('temperature', null, 'Gestern')).toContain('keine vergleichbaren Daten');
  });

  it('TC-09.8 Eigenschaft: |Bias| ≤ MAE ≤ RMSE (1000 Zufallsreihen)', () => {
    let seed = 42;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 40 - 20;
    for (let k = 0; k < 1000; k++) {
      const n = 1 + (k % 30);
      const fc = Array.from({ length: n }, rnd);
      const ob = Array.from({ length: n }, () => (rnd() > 18 ? null : rnd()));
      const m = metrics(hourlyDeviation(s(fc), s(ob)));
      if (!m) continue;
      expect(Math.abs(m.bias)).toBeLessThanOrEqual(m.mae + 1e-9);
      expect(m.mae).toBeLessThanOrEqual(m.rmse + 1e-9);
    }
  });

  it('TC-09.9 Ampel für Temperatur', () => {
    expect(rate('temperature', 0.9)).toBe('gut');
    expect(rate('temperature', 1.8)).toBe('mittel');
    expect(rate('temperature', 3.0)).toBe('schlecht');
  });

  it('TC-10.4 Klartext: zu warm / zu kalt / ziemlich genau', () => {
    expect(biasWord('temperature', 1.2)).toBe('zu warm');
    expect(biasWord('temperature', -0.8)).toBe('zu kalt');
    expect(biasWord('temperature', 0.1)).toBe('ziemlich genau');
    expect(biasWord('wind', 3)).toBe('zu windig');
    expect(biasWord('precipitation', -0.3)).toBe('zu trocken');
    const m = metrics(hourlyDeviation(s([12, 12]), s([10.8, 10.8])));
    expect(summarySentence('temperature', m, 'Gestern')).toBe(
      'Gestern wurde es im Mittel 1,2 °C zu warm vorhergesagt.',
    );
    const exact = metrics(hourlyDeviation(s([10, 10]), s([10.1, 9.9])));
    expect(summarySentence('temperature', exact, 'Gestern')).toContain('ziemlich genau');
  });

  it('Klartext Niederschlag nennt beide Summen', () => {
    const fc: SeriesSet = { temperature: s([0]), precipitation: s([2.5]), wind: s([0]) };
    const ob: SeriesSet = { temperature: s([0]), precipitation: s([1.8]), wind: s([0]) };
    const m = metrics(hourlyDeviation(fc.precipitation, ob.precipitation));
    expect(summarySentence('precipitation', m, 'Gestern', dailySummary(fc, ob))).toBe(
      'Gestern waren 2,5 mm vorhergesagt, gefallen sind 1,8 mm.',
    );
  });
});
