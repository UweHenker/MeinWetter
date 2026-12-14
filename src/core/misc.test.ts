import { describe, expect, it } from 'vitest';
import { formatCoordinates, parseCoordinate, validateCoordinates } from './coords';
import { modelById, MODELS } from './models';
import { weatherIcon, weatherText, windDirection } from './wmo';

describe('Koordinaten (TC-03.4)', () => {
  it('Grenzwerte', () => {
    expect(validateCoordinates(90, 0).ok).toBe(true);
    expect(validateCoordinates(-90, 0).ok).toBe(true);
    expect(validateCoordinates(90.0001, 0).ok).toBe(false);
    expect(validateCoordinates(0, 180).ok).toBe(true);
    expect(validateCoordinates(0, -180.0001).ok).toBe(false);
    expect(validateCoordinates(parseCoordinate('abc'), 0).ok).toBe(false);
    expect(validateCoordinates(0, null).ok).toBe(false);
  });

  it('liest Dezimalkomma und formatiert deutsch', () => {
    expect(parseCoordinate(' 52,52 ')).toBe(52.52);
    expect(parseCoordinate('-13.4')).toBe(-13.4);
    expect(parseCoordinate('1e5')).toBeNull();
    expect(formatCoordinates(52.52, 13.405)).toBe('52,5200, 13,4050');
  });
});

describe('Wettercodes (TC-05.2)', () => {
  it('Text und Symbol', () => {
    expect(weatherText(61)).toBe('Leichter Regen');
    expect(weatherText(999)).toBe('Unbekannt');
    expect(weatherText(null)).toBe('Unbekannt');
    expect(weatherIcon(0)).toBe('clear');
    expect(weatherIcon(95)).toBe('thunder');
    expect(weatherIcon(999)).toBe('cloudy');
    expect(weatherIcon(undefined)).toBe('cloudy');
  });

  it('Windrichtung', () => {
    expect(windDirection(0)).toBe('N');
    expect(windDirection(225)).toBe('SW');
    expect(windDirection(350)).toBe('N');
    expect(windDirection(-90)).toBe('W');
    expect(windDirection(null)).toBe('–');
  });
});

describe('Modelle', () => {
  it('unbekanntes Modell → Automatisch', () => {
    expect(modelById('gibtsnicht').id).toBe('best_match');
    expect(modelById('icon_d2').name).toBe('DWD ICON-D2');
    expect(new Set(MODELS.map((m) => m.id)).size).toBe(MODELS.length);
  });
});
