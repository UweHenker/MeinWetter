import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createHttpClient } from '../http/client';
import { ApiError } from '../http/fehler';
import type { SchluesselWertSpeicher } from '../standort/speicher';
import {
  bisDatenende,
  fetchForecast,
  forecastUrl,
  hatDaten,
  parseForecast,
  tagHatDaten,
} from '../vorhersage';
import {
  abfrageTage,
  celsiusZuFahrenheit,
  imModellgebiet,
  kmhZuMs,
  ladeEinstellungen,
  MODELLE,
  modellBeschreibung,
  modellInfo,
  modellName,
  SCHLUESSEL_EINSTELLUNGEN,
  speichereEinstellungen,
  STANDARD_EINSTELLUNGEN,
  temperaturIn,
  windIn,
} from '.';

const fixture = (name: string) =>
  readFileSync(join(import.meta.dirname, '../../../tests/fixtures/open-meteo', name), 'utf8');

const BERLIN = { breite: 52.52, laenge: 13.405 };
const WIEN = { breite: 48.2082, laenge: 16.3738 };
const TOKIO = { breite: 35.6895, laenge: 139.6917 };
const NEW_YORK = { breite: 40.71, laenge: -74.01 };

function speicher(start: Record<string, string> = {}): SchluesselWertSpeicher {
  const daten = new Map(Object.entries(start));
  return { getItem: (k) => daten.get(k) ?? null, setItem: (k, v) => void daten.set(k, v) };
}

describe('Modellkonfiguration', () => {
  it('enthält die Startliste mit Open-Meteo-Bezeichnern', () => {
    expect(MODELLE.map((m) => m.id)).toEqual([
      'best_match',
      'icon_d2',
      'icon_eu',
      'ecmwf_ifs025',
      'gfs_seamless',
      'meteofrance_arome_france',
    ]);
    for (const m of MODELLE) {
      expect(m.name).not.toBe('');
      expect(m.aufloesung).not.toBe('');
      expect(m.region).not.toBe('');
      expect(m.reichweiteStunden).toBeGreaterThan(0);
    }
  });

  it('TC-06.1: Modell ICON-D2 → URL enthält models=icon_d2', () => {
    const url = forecastUrl(BERLIN, { modell: 'icon_d2', tage: abfrageTage('icon_d2') });
    expect(url).toContain('models=icon_d2');
    expect(new URL(url).searchParams.get('forecast_days')).toBe('3');
  });

  it('Name, Beschreibung und unbekannte Bezeichner', () => {
    expect(modellName()).toContain('Best Match');
    expect(modellName('best_match')).toContain('Best Match');
    expect(modellName('icon_d2')).toBe('DWD ICON-D2');
    expect(modellName('gibts_nicht')).toBe('gibts_nicht');
    expect(modellBeschreibung(modellInfo('icon_d2')!)).toBe(
      '2 km · Mitteleuropa (Deutschland und Nachbarländer) · bis 48 Stunden',
    );
    expect(modellBeschreibung(modellInfo('ecmwf_ifs025')!)).toContain('bis 15 Tage');
  });

  it('Modellgebiet: Berlin und Wien in ICON-D2, Tokio und New York nicht', () => {
    expect(imModellgebiet('icon_d2', BERLIN)).toBe(true);
    expect(imModellgebiet('icon_d2', WIEN)).toBe(true);
    expect(imModellgebiet('icon_d2', TOKIO)).toBe(false);
    expect(imModellgebiet('icon_eu', NEW_YORK)).toBe(false);
    expect(imModellgebiet('meteofrance_arome_france', WIEN)).toBe(false);
    expect(imModellgebiet('ecmwf_ifs025', TOKIO)).toBe(true);
    expect(imModellgebiet('unbekannt', TOKIO)).toBe(true);
  });

  it('Abfragetage richten sich nach der Reichweite, höchstens 7', () => {
    expect(abfrageTage('best_match')).toBe(7);
    expect(abfrageTage('icon_d2')).toBe(3);
    expect(abfrageTage('meteofrance_arome_france')).toBe(3);
    expect(abfrageTage('icon_eu')).toBe(6);
    expect(abfrageTage('gfs_seamless', 16)).toBe(16);
    expect(abfrageTage('unbekannt')).toBe(7);
  });
});

describe('Reichweite und Gebiet mit echten Antworten', () => {
  it('TC-06.2: ICON-D2 Berlin, null ab Stunde 48 → abgeschnitten, keine 0-Werte', () => {
    const v = parseForecast(JSON.parse(fixture('forecast-berlin-icon-d2-7d.json')));
    expect(v.stunden).toHaveLength(168);
    expect(v.stunden[47]!.temperatur).toBeNull();
    const { eintraege, luecke } = bisDatenende(v.stunden, hatDaten);
    expect(eintraege).toHaveLength(47);
    expect(eintraege.every(hatDaten)).toBe(true);
    expect(luecke?.lokal).toBe('2026-12-14T23:00');
    // Nach dem Ende ist nichts zu 0 geworden.
    expect(v.stunden.slice(47).every((s) => s.temperatur === null && s.wind === null)).toBe(true);

    const tage = bisDatenende(v.tage, tagHatDaten);
    expect(tage.eintraege.map((t) => t.datum)).toEqual(['2026-12-13']);
    expect(tage.luecke?.datum).toBe('2026-12-14');
  });

  it('ohne Lücke bleibt alles erhalten', () => {
    const v = parseForecast(JSON.parse(fixture('forecast-berlin-7d.json')));
    const r = bisDatenende(v.stunden, hatDaten);
    expect(r.eintraege).toHaveLength(v.stunden.length);
    expect(r.luecke).toBeNull();
    expect(bisDatenende([], hatDaten)).toEqual({ eintraege: [], luecke: null });
  });

  it('ICON-D2 außerhalb des Gebiets: Open-Meteo antwortet mit 400 „No data …“', async () => {
    const body = fixture('fehler-icon-d2-ausserhalb-tokio.json');
    const http = createHttpClient({
      fetch: async () => new Response(body, { status: 400 }),
      maxRetries: 0,
    });
    const fehler = await fetchForecast(http, TOKIO, { modell: 'icon_d2' }).catch((e: unknown) => e);
    expect(fehler).toBeInstanceOf(ApiError);
    expect((fehler as ApiError).reason).toBe('No data is available for this location');
  });
});

describe('Einheiten', () => {
  it('TC-06.3: °C → °F: 0, 20, −40 → 32, 68, −40', () => {
    expect([0, 20, -40].map(celsiusZuFahrenheit)).toEqual([32, 68, -40]);
  });

  it('TC-06.4: km/h → m/s: 36 → 10', () => {
    expect(kmhZuMs(36)).toBe(10);
  });

  it('fehlende Werte bleiben null, nie 0', () => {
    expect(celsiusZuFahrenheit(null)).toBeNull();
    expect(kmhZuMs(null)).toBeNull();
    expect(temperaturIn(null, 'F')).toBeNull();
    expect(windIn(null, 'ms')).toBeNull();
  });

  it('Standardeinheiten ändern nichts', () => {
    expect(temperaturIn(-3.4, 'C')).toBe(-3.4);
    expect(windIn(17, 'kmh')).toBe(17);
    expect(temperaturIn(100, 'F')).toBe(212);
    expect(windIn(3.6, 'ms')).toBeCloseTo(1);
  });

  it('Hin- und Rückrechnung ist verlustfrei (Eigenschaft)', () => {
    fc.assert(
      fc.property(fc.double({ min: -90, max: 60, noNaN: true }), (c) => {
        expect(((celsiusZuFahrenheit(c)! - 32) * 5) / 9).toBeCloseTo(c, 9);
      }),
    );
    fc.assert(
      fc.property(fc.double({ min: 0, max: 400, noNaN: true }), (v) => {
        expect(kmhZuMs(v)! * 3.6).toBeCloseTo(v, 9);
      }),
    );
  });
});

describe('Einstellungen speichern', () => {
  it('ohne Eintrag: Standard', () => {
    expect(ladeEinstellungen(speicher())).toEqual(STANDARD_EINSTELLUNGEN);
  });

  it('speichern und wieder laden', () => {
    const sp = speicher();
    const e = {
      modell: 'icon_d2',
      temperatur: 'F',
      wind: 'ms',
      istQuelle: 'dwd',
      raster: 3,
    } as const;
    expect(speichereEinstellungen(sp, e)).toBe(true);
    expect(ladeEinstellungen(sp)).toEqual(e);
  });

  it('ungültige Inhalte fallen feldweise auf den Standard zurück', () => {
    const k = SCHLUESSEL_EINSTELLUNGEN;
    expect(ladeEinstellungen(speicher({ [k]: '{kaputt' }))).toEqual(STANDARD_EINSTELLUNGEN);
    expect(ladeEinstellungen(speicher({ [k]: '42' }))).toEqual(STANDARD_EINSTELLUNGEN);
    expect(
      ladeEinstellungen(
        speicher({
          [k]: JSON.stringify({
            modell: 'xyz',
            temperatur: 'K',
            wind: 'ms',
            istQuelle: 'x',
            raster: 4,
          }),
        }),
      ),
    ).toEqual({ ...STANDARD_EINSTELLUNGEN, wind: 'ms' });
  });

  it('gesperrter Speicher: kein Absturz', () => {
    const gesperrt: SchluesselWertSpeicher = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(ladeEinstellungen(gesperrt)).toEqual(STANDARD_EINSTELLUNGEN);
    expect(speichereEinstellungen(gesperrt, STANDARD_EINSTELLUNGEN)).toBe(false);
  });
});
