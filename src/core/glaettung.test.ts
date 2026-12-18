import { describe, expect, it } from 'vitest';
import { glatterPfad, glatterWert, steigungen, type Punkt } from './glaettung';

const reihe = (ys: number[]): Punkt[] => ys.map((y, x) => ({ x, y }));

describe('MW-38: glatte Kurve', () => {
  it('TC-38.1: Kurve geht durch jeden Punkt und besteht aus Bézier-Stücken', () => {
    const p = reihe([3, 5, 4, 8, 8, 2]);
    for (const q of p) expect(glatterWert(p, q.x)).toBeCloseTo(q.y, 9);
    const pfad = glatterPfad(p);
    expect(pfad.startsWith('M0.0,3.0 C')).toBe(true);
    expect(pfad.match(/C/g)).toHaveLength(p.length - 1);
    expect(pfad.endsWith(' 5.0,2.0')).toBe(true);
    expect(pfad).not.toMatch(/L/);
  });

  it('TC-38.2: kein Überschießen – Kurve bleibt zwischen den Nachbarwerten', () => {
    const p = reihe([0, 10, 10, 2, 3, -4, -4, 7, 1]);
    for (let i = 0; i < p.length - 1; i++) {
      const lo = Math.min(p[i]!.y, p[i + 1]!.y);
      const hi = Math.max(p[i]!.y, p[i + 1]!.y);
      for (let k = 0; k <= 20; k++) {
        const v = glatterWert(p, i + k / 20)!;
        expect(v).toBeGreaterThanOrEqual(lo - 1e-9);
        expect(v).toBeLessThanOrEqual(hi + 1e-9);
      }
    }
    // Hoch- und Tiefpunkte sowie Plateaus sind waagerecht.
    const m = steigungen(p);
    expect(m[1]).toBe(0);
    expect(m[2]).toBe(0);
    expect(m[5]).toBe(0);
  });

  it('TC-38.3: Gerade bleibt Gerade, Randfälle', () => {
    const g = reihe([1, 2, 3, 4]);
    expect(glatterWert(g, 1.5)).toBeCloseTo(2.5, 9);
    // Zwei Punkte: Strecke.
    expect(glatterWert(reihe([0, 3]), 1 / 3)).toBeCloseTo(1, 9);
    // Außerhalb begrenzt, leer bzw. einzelner Punkt.
    expect(glatterWert(g, -1)).toBe(1);
    expect(glatterWert(g, 9)).toBe(4);
    expect(glatterWert([], 0)).toBeNull();
    expect(glatterPfad([])).toBe('');
    expect(glatterPfad([{ x: 1, y: 2 }])).toBe('M1.0,2.0');
  });
});
