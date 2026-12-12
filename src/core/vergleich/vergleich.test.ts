import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  ampel,
  dailySummary,
  hourlyDeviation,
  lokalesDatum,
  metrics,
  niederschlagKategorien,
  stundenProTag,
  tagesbeginn,
  type StundenWerte,
  type VergleichsStunde,
} from './index';

const BERLIN = 'Europe/Berlin';
const H = 3_600_000;

function ok(k: ReturnType<typeof metrics>) {
  if (k.status !== 'ok') throw new Error('Kennzahlen erwartet');
  return k;
}

describe('Kennzahlen', () => {
  it('TC-09.1: V = [10, 12, 14], I = [11, 12, 12]', () => {
    expect(hourlyDeviation([10, 12, 14], [11, 12, 12])).toEqual([-1, 0, 2]);
    const k = ok(metrics([10, 12, 14], [11, 12, 12]));
    expect(k.bias).toBeCloseTo(0.333, 3);
    expect(k.mae).toBeCloseTo(1.0, 3);
    expect(k.rmse).toBeCloseTo(1.291, 3);
    expect(k.maxAbweichung).toBe(2);
    expect(k.maxIndex).toBe(2); // Stunde 3
    expect(k.n).toBe(3);
    expect(k.fehlend).toBe(0);
  });

  it('TC-09.2: identische Reihen ergeben 0 und Ampel grün', () => {
    const k = ok(metrics([3, -1, 7.5], [3, -1, 7.5]));
    expect([k.bias, k.mae, k.rmse, k.maxAbweichung]).toEqual([0, 0, 0, 0]);
    expect(ampel(k.mae)).toBe('gruen');
  });

  it('TC-09.3: fehlender Ist-Wert wird ausgelassen und gezählt', () => {
    const k = ok(metrics([10, 12, 14], [11, null, 12]));
    expect(k.n).toBe(2);
    expect(k.fehlend).toBe(1);
    for (const v of [k.bias, k.mae, k.rmse]) expect(Number.isFinite(v)).toBe(true);
    expect(hourlyDeviation([10, 12, 14], [11, null, 12])).toEqual([-1, null, 2]);
  });

  it('unterschiedlich lange Reihen und nicht-endliche Werte gelten als fehlend', () => {
    const k = ok(metrics([1, 2, Number.NaN], [1]));
    expect(k.n).toBe(1);
    expect(k.fehlend).toBe(2);
  });

  it('bei gleich großen Abweichungen gilt die erste Stunde als Maximum', () => {
    const k = ok(metrics([0, 2], [2, 0]));
    expect(k.maxAbweichung).toBe(-2);
    expect(k.maxIndex).toBe(0);
  });

  it('TC-09.7: leere Reihen ergeben „keine Daten“ ohne Exception', () => {
    expect(metrics([], [])).toEqual({ status: 'keine-daten', n: 0, fehlend: 0 });
    expect(metrics([null], [1])).toEqual({ status: 'keine-daten', n: 0, fehlend: 1 });
    expect(niederschlagKategorien([], []).anteilRichtig).toBeNull();
    expect(dailySummary([], BERLIN)).toEqual([]);
    expect(ampel(null)).toBe('keine-daten');
  });

  it('TC-09.8: |Bias| ≤ MAE ≤ RMSE für zufällige Reihen', () => {
    const wert = fc.option(fc.double({ min: -60, max: 60, noNaN: true }), { nil: null });
    fc.assert(
      fc.property(fc.array(wert, { maxLength: 72 }), fc.array(wert, { maxLength: 72 }), (v, i) => {
        const k = metrics(v, i);
        if (k.status === 'keine-daten') return k.n === 0;
        const eps = 1e-9;
        return (
          Math.abs(k.bias) <= k.mae + eps &&
          k.mae <= k.rmse + eps &&
          Math.abs(k.maxAbweichung) >= k.mae - eps &&
          k.n + k.fehlend === Math.max(v.length, i.length)
        );
      }),
      { numRuns: 500 },
    );
  });

  it('TC-09.9: Ampel für Temperatur-MAE 0,9 / 1,8 / 3,0', () => {
    expect(ampel(0.9)).toBe('gruen');
    expect(ampel(1.8)).toBe('gelb');
    expect(ampel(3.0)).toBe('rot');
    expect(ampel(1)).toBe('gelb');
    expect(ampel(2.5)).toBe('gelb');
    expect(ampel(0.4, { gruenBis: 0.5, gelbBis: 1 })).toBe('gruen');
  });
});

describe('Niederschlag kategorisch', () => {
  it('TC-09.4: V = [0, 0.5, 2, 0], I = [0, 0, 1.5, 0.3]', () => {
    const k = niederschlagKategorien([0, 0.5, 2, 0], [0, 0, 1.5, 0.3]);
    expect(k).toMatchObject({ treffer: 1, fehlalarm: 1, verpasst: 1, korrektTrocken: 1, n: 4 });
    expect(k.anteilRichtig).toBe(0.5);
  });

  it('Schwelle ist konfigurierbar, fehlende Stunden werden gezählt', () => {
    const k = niederschlagKategorien([0.3, null], [0.3, 1], 0.5);
    expect(k).toMatchObject({ korrektTrocken: 1, n: 1, fehlend: 1, anteilRichtig: 1 });
  });
});

function werte(t: number | null, n: number | null = 0, w: number | null = 10): StundenWerte {
  return { temperatur: t, niederschlag: n, wind: w, boe: w === null ? null : w * 1.5 };
}

describe('Tageszusammenfassung', () => {
  it('TC-09.5: Niederschlagssumme V = 2,5 mm, I = 1,8 mm → +0,7 mm', () => {
    const start = tagesbeginn('2026-12-11', BERLIN);
    const v = [0.5, 1, 1, 0];
    const i = [0.3, 0.5, 0.6, 0.4];
    const stunden: VergleichsStunde[] = v.map((x, k) => ({
      zeit: start + k * H,
      vorhersage: werte(5, x),
      ist: werte(5, i[k]!),
    }));
    const [tag] = dailySummary(stunden, BERLIN);
    expect(tag!.niederschlagSumme.vorhersage).toBeCloseTo(2.5, 9);
    expect(tag!.niederschlagSumme.ist).toBeCloseTo(1.8, 9);
    expect(tag!.niederschlagSumme.differenz).toBeCloseTo(0.7, 9);
  });

  it('berechnet Tmax, Tmin, Mittel und Wind je lokalem Tag', () => {
    const start = tagesbeginn('2026-07-01', BERLIN);
    const stunden: VergleichsStunde[] = Array.from({ length: 24 }, (_, k) => ({
      zeit: start + k * H,
      vorhersage: werte(15 + (k % 12), 0, 10 + k),
      ist: werte(14 + (k % 12), 0, 12 + k),
    }));
    const [tag] = dailySummary(stunden, BERLIN);
    expect(tag).toMatchObject({ datum: '2026-07-01', stundenImTag: 24, stundenMitDaten: 24 });
    expect(tag!.tmax).toEqual({ vorhersage: 26, ist: 25, differenz: 1, fehlend: 0 });
    expect(tag!.tmin).toEqual({ vorhersage: 15, ist: 14, differenz: 1, fehlend: 0 });
    expect(tag!.tmittel.differenz).toBeCloseTo(1, 9);
    expect(tag!.windMax).toEqual({ vorhersage: 33, ist: 35, differenz: -2, fehlend: 0 });
    expect(tag!.boeMax.differenz).toBeCloseTo(-3, 9);
  });

  it('teilt Stunden nach der Ortszeit des Standorts in Tage, nicht nach UTC', () => {
    // 23:30 UTC am 11.12. ist in Berlin bereits der 12.12.
    const zeit = Date.UTC(2026, 11, 11, 23);
    const [tag] = dailySummary([{ zeit, vorhersage: werte(1), ist: werte(2) }], BERLIN);
    expect(tag!.datum).toBe('2026-12-12');
    const [tokio] = dailySummary(
      [{ zeit: Date.UTC(2026, 11, 11, 15), vorhersage: werte(1), ist: werte(2) }],
      'Asia/Tokyo',
    );
    expect(tokio!.datum).toBe('2026-12-12');
  });

  it('fehlende Werte zählen nie als 0, unvollständige Tage melden fehlende Stunden', () => {
    const start = tagesbeginn('2026-12-11', BERLIN);
    const stunden: VergleichsStunde[] = [
      { zeit: start, vorhersage: werte(-5, 1, null), ist: werte(-3, 2, null) },
      { zeit: start + H, vorhersage: werte(null, 1), ist: werte(0, 2) },
    ];
    const [tag] = dailySummary(stunden, BERLIN);
    expect(tag!.tmax).toEqual({ vorhersage: -5, ist: -3, differenz: -2, fehlend: 23 });
    expect(tag!.niederschlagSumme).toMatchObject({ vorhersage: 2, ist: 4, fehlend: 22 });
    expect(tag!.windMax).toEqual({ vorhersage: 10, ist: 10, differenz: 0, fehlend: 23 });
    const nurFehlend = dailySummary(
      [{ zeit: start, vorhersage: werte(null), ist: werte(1) }],
      BERLIN,
    );
    expect(nurFehlend[0]!.tmax).toEqual({
      vorhersage: null,
      ist: null,
      differenz: null,
      fehlend: 24,
    });
  });

  it('TC-09.6: Zeitumstellung 29.03.2026 (23 h) und 25.10.2026 (25 h)', () => {
    expect(stundenProTag('2026-03-29', BERLIN)).toBe(23);
    expect(stundenProTag('2026-10-25', BERLIN)).toBe(25);
    expect(stundenProTag('2026-12-11', BERLIN)).toBe(24);
    expect(stundenProTag('2026-03-29', 'Asia/Tokyo')).toBe(24);

    for (const [datum, laenge] of [
      ['2026-03-29', 23],
      ['2026-10-25', 25],
    ] as const) {
      const start = tagesbeginn(datum, BERLIN);
      // Eine Stunde vor und nach dem Tag dazunehmen: Sie dürfen nicht mitgezählt werden.
      const stunden: VergleichsStunde[] = Array.from({ length: laenge + 2 }, (_, k) => ({
        zeit: start + (k - 1) * H,
        vorhersage: werte(10, 1),
        ist: werte(9, 0.5),
      }));
      const tage = dailySummary(stunden, BERLIN);
      const tag = tage.find((t) => t.datum === datum)!;
      expect(tage).toHaveLength(3);
      expect(tag.stundenImTag).toBe(laenge);
      expect(tag.stundenMitDaten).toBe(laenge);
      expect(tag.niederschlagSumme.vorhersage).toBe(laenge);
      expect(tag.tmax.fehlend).toBe(0);
    }
  });

  it('tagesbeginn und lokalesDatum passen zusammen', () => {
    const t = tagesbeginn('2026-10-25', BERLIN);
    expect(new Date(t).toISOString()).toBe('2026-10-24T22:00:00.000Z');
    expect(lokalesDatum(t, BERLIN)).toBe('2026-10-25');
    expect(lokalesDatum(t - 1, BERLIN)).toBe('2026-10-24');
  });
});
