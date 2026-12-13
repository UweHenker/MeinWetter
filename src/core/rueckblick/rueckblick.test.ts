import { describe, expect, it } from 'vitest';
import { STANDARD_EINSTELLUNGEN } from '../einstellungen';
import { metrics } from '../vergleich';
import type { ZeitreihenWert } from '../zeitreihe';
import {
  ampelFuer,
  bewertung,
  bewertungsWort,
  differenzIn,
  einheitText,
  formatAbweichung,
  kennzahlenFuer,
  klartext,
  stellen,
  vergleichsStunden,
  wertIn,
} from '.';

const C = STANDARD_EINSTELLUNGEN;
const F = { temperatur: 'F', wind: 'ms' } as const;

function reihe(werte: Array<number | null>, variable: ZeitreihenWert['variable'] = 'temperatur') {
  return werte.map((wert, i): ZeitreihenWert => ({
    zeit: Date.UTC(2026, 11, 10, 23 + i),
    lokal: `2026-12-11T${String(i).padStart(2, '0')}:00`,
    variable,
    wert,
    einheit: '°C',
  }));
}

describe('vergleichsStunden', () => {
  it('verbindet Vorhersage und Ist über die Zeit; Fehlendes bleibt null', () => {
    const s = vergleichsStunden(reihe([10, 12, 14]), reihe([11, null]));
    expect(s).toHaveLength(3);
    expect(s[0]!.vorhersage.temperatur).toBe(10);
    expect(s[0]!.ist.temperatur).toBe(11);
    expect(s[1]!.ist.temperatur).toBeNull();
    expect(s[2]!.ist.temperatur).toBeNull();
    expect(s[0]!.ist.wind).toBeNull();
    expect(s[2]!.lokal).toBe('2026-12-11T02:00');
  });

  it('Ist-Stunden ohne Vorhersage kommen hinzu, sortiert', () => {
    const s = vergleichsStunden(reihe([10]), reihe([11, 12, 13]));
    expect(s.map((x) => x.vorhersage.temperatur)).toEqual([10, null, null]);
  });

  it('TC-09.1 über die Rückblick-Daten: MAE 1,0, Bias +0,3', () => {
    const k = kennzahlenFuer(
      vergleichsStunden(reihe([10, 12, 14]), reihe([11, 12, 12])),
      'temperatur',
    );
    expect(k.status).toBe('ok');
    if (k.status !== 'ok') return;
    expect(formatAbweichung(k.bias)).toBe('+0,3');
    expect(k.mae).toBeCloseTo(1);
  });
});

describe('Bewertung und Klartext', () => {
  it('TC-10.4: Bias +1,2 / −0,8 / +0,1 → zu warm / zu kalt / ziemlich genau', () => {
    expect(bewertungsWort(1.2, 'temperatur')).toBe('zu warm');
    expect(bewertungsWort(-0.8, 'temperatur')).toBe('zu kalt');
    expect(bewertungsWort(0.1, 'temperatur')).toBe('ziemlich genau');
    expect(bewertung(0.1, 'temperatur')).toBe('genau');
  });

  it('Klartext wie im Issue', () => {
    const k = metrics([11.2, 12.2], [10, 11]);
    expect(klartext(k, 'temperatur', 'Gestern', C)).toBe(
      'Gestern wurde es im Mittel 1,2 °C zu warm vorhergesagt.',
    );
    expect(klartext(metrics([9], [10]), 'temperatur', 'Am 10.12.', F)).toBe(
      'Am 10.12. wurde es im Mittel 1,8 °F zu kalt vorhergesagt.',
    );
    expect(klartext(metrics([10.1], [10]), 'temperatur', 'Gestern', C)).toBe(
      'Gestern war die Vorhersage für Temperatur im Mittel ziemlich genau (+0,1 °C).',
    );
    expect(klartext(metrics([1], [0]), 'niederschlag', 'Gestern', C)).toBe(
      'Gestern wurde es im Mittel 1,0 mm pro Stunde zu nass vorhergesagt.',
    );
    expect(klartext(metrics([10], [20]), 'wind', 'Gestern', C)).toBe(
      'Gestern wurde es im Mittel 10 km/h zu schwach vorhergesagt.',
    );
    expect(klartext(metrics([null], [1]), 'boe', 'Gestern', C)).toBe(
      'Gestern: Kein Vergleich möglich, es fehlen Daten.',
    );
    expect(bewertungsWort(5, 'boe')).toBe('zu böig');
  });

  it('Ampel je Größe', () => {
    expect(ampelFuer(metrics([1], [0.5]), 'temperatur')).toBe('gruen');
    expect(ampelFuer(metrics([12], [0]), 'wind')).toBe('rot');
    expect(ampelFuer(metrics([0.3], [0]), 'niederschlag')).toBe('gelb');
    expect(ampelFuer(metrics([], []), 'boe')).toBe('keine-daten');
  });
});

describe('Einheiten', () => {
  it('Werte und Differenzen in °F und m/s', () => {
    expect(wertIn('temperatur', 10, F)).toBe(50);
    expect(differenzIn('temperatur', 10, F)).toBe(18);
    expect(differenzIn('temperatur', 1, C)).toBe(1);
    expect(wertIn('wind', 36, F)).toBe(10);
    expect(differenzIn('boe', 36, F)).toBe(10);
    expect(wertIn('niederschlag', 2, F)).toBe(2);
    expect(differenzIn('niederschlag', 2, F)).toBe(2);
    expect(differenzIn('wind', null, C)).toBeNull();
    expect(einheitText('temperatur', F)).toBe('°F');
    expect(einheitText('niederschlag', F)).toBe('mm');
    expect(einheitText('wind', F)).toBe('m/s');
    expect(stellen('wind', F)).toBe(1);
    expect(stellen('wind', C)).toBe(0);
    expect(stellen('niederschlag', C)).toBe(1);
  });

  it('Abweichung mit Vorzeichen, nie „-0“', () => {
    expect(formatAbweichung(1.24)).toBe('+1,2');
    expect(formatAbweichung(-0.8)).toBe('−0,8');
    expect(formatAbweichung(-0.01)).toBe('±0,0');
    expect(formatAbweichung(null)).toBe('–');
    expect(formatAbweichung(3, 0)).toBe('+3');
  });
});
