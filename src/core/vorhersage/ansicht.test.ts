import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatNumber } from '../format';
import { wetterbild } from '../wettercode';
import {
  aktuellerIndex,
  himmelsrichtung,
  imRaster,
  istNacht,
  tagesAbschnitte,
  wochentag,
  stundenAbJetzt,
  tagesname,
  uhrzeit,
} from './ansicht';
import { parseForecast } from './client';

const berlin = parseForecast(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../tests/fixtures/open-meteo/forecast-berlin-7d.json'),
      'utf8',
    ),
  ),
);

describe('WMO-Wettercode (TC-05.2)', () => {
  it('61 → „Leichter Regen“, 999 → „Unbekannt“', () => {
    expect(wetterbild(61).text).toBe('Leichter Regen');
    expect(wetterbild(999).text).toBe('Unbekannt');
    expect(wetterbild(null).text).toBe('Unbekannt');
    expect(wetterbild(0)).toEqual({ text: 'Klar', symbol: '☀️' });
  });

  it('hat für alle von Open-Meteo dokumentierten Codes einen Text', () => {
    const codes = [0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77];
    for (const c of [...codes, 80, 81, 82, 85, 86, 95, 96, 99]) {
      expect(wetterbild(c).text, String(c)).not.toBe('Unbekannt');
    }
  });
});

describe('Zahlenformat (TC-05.7)', () => {
  it('12.5 → „12,5“', () => {
    expect(formatNumber(12.5, 1)).toBe('12,5');
  });
});

describe('Stunden ab jetzt', () => {
  it('beginnt mit der laufenden Stunde und liefert 48 Werte', () => {
    const jetzt = Date.UTC(2026, 11, 12, 14, 30); // 15:30 in Berlin
    const s = stundenAbJetzt(berlin, jetzt);
    expect(s).toHaveLength(48);
    expect(s[0]!.lokal).toBe('2026-12-12T15:00');
    expect(s[47]!.lokal).toBe('2026-12-14T14:00');
  });

  it('vor Beginn der Reihe startet sie bei der ersten Stunde, am Ende wird gekürzt', () => {
    expect(aktuellerIndex(berlin.stunden, 0)).toBe(0);
    expect(stundenAbJetzt(berlin, Date.UTC(2030, 0, 1))).toHaveLength(1);
    expect(aktuellerIndex([], 0)).toBeNull();
    expect(stundenAbJetzt({ ...berlin, stunden: [] }, 0)).toEqual([]);
  });
});

describe('Beschriftungen', () => {
  it('Uhrzeit und Tagesnamen in Ortszeit', () => {
    expect(uhrzeit('2026-12-12T07:00')).toBe('07:00');
    expect(tagesname('2026-12-12', '2026-12-12')).toBe('Heute');
    expect(tagesname('2026-12-13', '2026-12-12')).toBe('Morgen');
    expect(tagesname('2026-12-14', '2026-12-12')).toBe('Mo., 14.12.');
    expect(tagesname('2027-01-01', '2026-12-31')).toBe('Morgen');
  });

  it('Himmelsrichtung', () => {
    expect(himmelsrichtung(0)).toBe('N');
    expect(himmelsrichtung(322)).toBe('NW');
    expect(himmelsrichtung(359)).toBe('N');
    expect(himmelsrichtung(-90)).toBe('W');
    expect(himmelsrichtung(null)).toBeNull();
  });
});

describe('imRaster (MW-24)', () => {
  it('TC-24.1: jede n-te Stunde ab der ersten', () => {
    const z = Array.from({ length: 48 }, (_, i) => i);
    expect(imRaster(z, 1)).toEqual(z);
    expect(imRaster(z, 2)).toHaveLength(24);
    expect(imRaster(z, 3)).toEqual([0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39, 42, 45]);
    expect(imRaster([0, 1, 2, 3, 4], 2)).toEqual([0, 2, 4]);
    // Ungültige Werte: stündlich.
    expect(imRaster([0, 1, 2], 0)).toEqual([0, 1, 2]);
    expect(imRaster([0, 1, 2], 1.5)).toEqual([0, 1, 2]);
  });
});

describe('MW-30: Tag und Nacht', () => {
  const tage = [
    {
      datum: '2026-12-12',
      sonnenaufgang: { zeit: 0, lokal: '2026-12-12T08:07' },
      sonnenuntergang: { zeit: 0, lokal: '2026-12-12T15:52' },
    },
  ];
  const um = (lokal: string) => ({ lokal });

  it('TC-30.1: vor Sonnenaufgang und ab Sonnenuntergang ist Nacht', () => {
    expect(istNacht(um('2026-12-12T00:00'), tage)).toBe(true);
    expect(istNacht(um('2026-12-12T08:00'), tage)).toBe(true);
    expect(istNacht(um('2026-12-12T09:00'), tage)).toBe(false);
    expect(istNacht(um('2026-12-12T15:00'), tage)).toBe(false);
    expect(istNacht(um('2026-12-12T16:00'), tage)).toBe(true);
    expect(istNacht(um('2026-12-12T23:00'), tage)).toBe(true);
  });

  it('TC-30.2: ohne passenden Tag oder ohne Sonnenzeiten bleibt es Tag', () => {
    expect(istNacht(um('2026-12-13T00:00'), tage)).toBe(false);
    expect(
      istNacht(um('2026-12-12T00:00'), [
        { datum: '2026-12-12', sonnenaufgang: null, sonnenuntergang: null },
      ]),
    ).toBe(false);
  });

  it('TC-30.3: nachts Mond bzw. Wolke statt Sonne, Text bleibt gleich', () => {
    expect(wetterbild(0, true)).toEqual({ text: 'Klar', symbol: '🌙' });
    expect(wetterbild(1, true)).toEqual({ text: 'Überwiegend klar', symbol: '🌙' });
    expect(wetterbild(2, true)).toEqual({ text: 'Teilweise bewölkt', symbol: '☁️' });
    expect(wetterbild(61, true).symbol).toBe('🌧️');
    expect(wetterbild(2).symbol).toBe('⛅');
    expect(wetterbild(2, false).symbol).toBe('⛅');
    // Alle Nachtsymbole ohne Sonne.
    for (const code of [0, 1, 2, 3, 45, 51, 53, 55, 61, 63, 80, 81, 82, 95]) {
      expect(wetterbild(code, true).symbol).not.toMatch(/[☀🌤⛅🌦🌥]/u);
    }
  });
});

describe('MW-33: Tagesband', () => {
  it('TC-33.1: Wochentag lang und kurz', () => {
    expect(wochentag('2026-12-16')).toBe('Mittwoch');
    expect(wochentag('2026-12-17')).toBe('Donnerstag');
    expect(wochentag('2026-12-20', true)).toBe('So.');
  });

  it('TC-33.2: Abschnitte je Tag, auch im 3-Stunden-Raster ohne 00:00', () => {
    const s = (lokal: string) => ({ lokal });
    const r = tagesAbschnitte([
      s('2026-12-16T17:00'),
      s('2026-12-16T20:00'),
      s('2026-12-16T23:00'),
      s('2026-12-17T02:00'),
      s('2026-12-17T05:00'),
      s('2026-12-18T02:00'),
    ]);
    expect(r).toEqual([
      { datum: '2026-12-16', start: 0, anzahl: 3 },
      { datum: '2026-12-17', start: 3, anzahl: 2 },
      { datum: '2026-12-18', start: 5, anzahl: 1 },
    ]);
    expect(tagesAbschnitte([])).toEqual([]);
  });
});
