import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { achsenTeilung, schoenerSchritt } from './achse';

describe('Achsenteilung (MW-23)', () => {
  it('TC-23.1: Temperatur 2,6 bis 8,8 °C → 2, 4, 6, 8, 10', () => {
    expect(achsenTeilung(2.6, 8.8)).toEqual({
      von: 2,
      bis: 10,
      schritt: 2,
      ticks: [2, 4, 6, 8, 10],
    });
  });

  it('TC-23.2: Niederschlag 0 bis 1 mm/h → 0, 0,25 … 1; 0 bis 2 → 0, 0,5 … 2', () => {
    expect(achsenTeilung(0, 1).ticks).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(achsenTeilung(0, 2).ticks).toEqual([0, 0.5, 1, 1.5, 2]);
    expect(achsenTeilung(0, 7.3).ticks).toEqual([0, 2, 4, 6, 8]);
  });

  it('Rundungsrauschen am Rand (CI-Fund 15.12.2026)', () => {
    const a = achsenTeilung(0, 5.000000001, 4);
    expect(a.bis).toBeGreaterThanOrEqual(5.000000001);
  });

  it('negative Werte und gleiche Grenzen', () => {
    expect(achsenTeilung(-3.2, 1.1).ticks).toEqual([-4, -2, 0, 2]);
    expect(achsenTeilung(5, 5)).toMatchObject({ von: 5, bis: 6 });
    expect(achsenTeilung(9, 1).von).toBe(0);
    expect(() => achsenTeilung(Number.NaN, 1)).toThrow(RangeError);
    expect(schoenerSchritt(0, 4)).toBe(1);
  });

  it('umfasst immer min und max mit höchstens maxIntervalle Intervallen', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -60, max: 60, noNaN: true }),
        fc.double({ min: 0, max: 80, noNaN: true }),
        fc.integer({ min: 2, max: 8 }),
        (min, spanne, n) => {
          const a = achsenTeilung(min, min + spanne, n);
          expect(a.von).toBeLessThanOrEqual(min + 1e-9);
          expect(a.bis).toBeGreaterThanOrEqual(min + spanne - 1e-9);
          expect(a.ticks.length - 1).toBeLessThanOrEqual(n);
          expect(a.ticks.length).toBeGreaterThanOrEqual(2);
        },
      ),
      { numRuns: 1000 },
    );
  });
});
