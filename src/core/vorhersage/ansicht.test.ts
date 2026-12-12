import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatNumber } from '../format';
import { wetterbild } from '../wettercode';
import {
  aktuellerIndex,
  himmelsrichtung,
  modellName,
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

  it('Modellname', () => {
    expect(modellName()).toContain('Best Match');
    expect(modellName('best_match')).toContain('Best Match');
    expect(modellName('icon_d2')).toBe('icon_d2');
  });
});
