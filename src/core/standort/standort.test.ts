import { describe, expect, it, vi } from 'vitest';
import { createHttpClient } from '../http/client';
import {
  entferneFavorit,
  formatKoordinaten,
  fuegeFavoritHinzu,
  geocodingUrl,
  GpsFehler,
  holeGpsStandort,
  istStandort,
  ladeFavoriten,
  ladeLetztenStandort,
  MAX_FAVORITEN,
  parseGeocoding,
  parseKoordinate,
  SCHLUESSEL_FAVORITEN,
  SCHLUESSEL_LETZTER,
  speichereLetztenStandort,
  standortTitel,
  sucheOrte,
  type GeolocationLike,
  type SchluesselWertSpeicher,
  type Standort,
} from './index';

function ort(breite: number, laenge: number, name: string | null = null): Standort {
  return { breite, laenge, name, region: null, land: null, quelle: name ? 'suche' : 'manuell' };
}

function speicher(start: Record<string, string> = {}): SchluesselWertSpeicher & {
  daten: Record<string, string>;
} {
  const daten = { ...start };
  return {
    daten,
    getItem: (k) => (k in daten ? daten[k]! : null),
    setItem: (k, v) => {
      daten[k] = v;
    },
  };
}

describe('Koordinatenprüfung (TC-03.4)', () => {
  it.each([
    ['90', 'breite', true],
    ['-90', 'breite', true],
    ['90.0001', 'breite', false],
    ['180', 'laenge', true],
    ['-180.0001', 'laenge', false],
    ['abc', 'breite', false],
    ['abc', 'laenge', false],
  ] as const)('%s als %s → gültig: %s', (eingabe, art, gueltig) => {
    expect(parseKoordinate(eingabe, art).ok).toBe(gueltig);
  });

  it('akzeptiert Dezimalkomma, Minuszeichen und Zahlen', () => {
    expect(parseKoordinate('52,52', 'breite')).toEqual({ ok: true, wert: 52.52 });
    expect(parseKoordinate('−13.4', 'laenge')).toEqual({ ok: true, wert: -13.4 });
    expect(parseKoordinate(' +.5 ', 'laenge')).toEqual({ ok: true, wert: 0.5 });
    expect(parseKoordinate(48, 'breite')).toEqual({ ok: true, wert: 48 });
  });

  it('meldet verständliche Fehler', () => {
    expect(parseKoordinate('', 'breite')).toEqual({
      ok: false,
      fehler: 'Breite: bitte eine Zahl eingeben.',
    });
    expect(parseKoordinate('1e2', 'laenge').ok).toBe(false);
    expect(parseKoordinate('200', 'laenge')).toEqual({
      ok: false,
      fehler: 'Länge muss zwischen −180 bis 180 liegen.',
    });
  });
});

describe('Anzeige', () => {
  it('formatiert Koordinaten mit 4 Nachkommastellen und Komma', () => {
    expect(formatKoordinaten(52.52, 13.405)).toBe('52,5200, 13,4050');
    expect(formatKoordinaten(-33.86882, 151.20929)).toBe('-33,8688, 151,2093');
  });

  it('standortTitel nutzt Name, Region und Land oder die Koordinaten', () => {
    expect(standortTitel(ort(52.52, 13.405))).toBe('52,5200, 13,4050');
    expect(
      standortTitel({ ...ort(48.14, 11.58, 'München'), region: 'Bayern', land: 'Deutschland' }),
    ).toBe('München, Bayern, Deutschland');
    expect(standortTitel({ ...ort(52.52, 13.41, 'Berlin'), region: 'Berlin', land: null })).toBe(
      'Berlin',
    );
  });

  it('istStandort lehnt kaputte Daten ab', () => {
    expect(istStandort(ort(1, 2))).toBe(true);
    expect(istStandort(null)).toBe(false);
    expect(istStandort({ ...ort(1, 2), breite: 91 })).toBe(false);
    expect(istStandort({ ...ort(1, 2), quelle: 'x' })).toBe(false);
    expect(istStandort({ ...ort(1, 2), name: 5 })).toBe(false);
  });
});

describe('Lokale Speicherung (TC-03.5, TC-03.6)', () => {
  it('speichert und lädt den letzten Standort', () => {
    const sp = speicher();
    expect(ladeLetztenStandort(sp)).toBeNull();
    expect(speichereLetztenStandort(sp, ort(52.52, 13.405, 'Berlin'))).toBe(true);
    expect(ladeLetztenStandort(sp)).toEqual(ort(52.52, 13.405, 'Berlin'));
  });

  it('ignoriert kaputtes JSON und Schreibfehler', () => {
    const sp = speicher({ [SCHLUESSEL_LETZTER]: '{kaputt', [SCHLUESSEL_FAVORITEN]: '{"a":1}' });
    expect(ladeLetztenStandort(sp)).toBeNull();
    expect(ladeFavoriten(sp)).toEqual([]);
    const voll: SchluesselWertSpeicher = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(speichereLetztenStandort(voll, ort(1, 1))).toBe(false);
  });

  it('begrenzt Favoriten auf 10 mit Hinweis und verhindert Doppelte', () => {
    const sp = speicher();
    for (let i = 0; i < MAX_FAVORITEN; i++) {
      expect(fuegeFavoritHinzu(sp, ort(i, i)).ok).toBe(true);
    }
    const elfter = fuegeFavoritHinzu(sp, ort(50, 50));
    expect(elfter).toMatchObject({ ok: false, grund: 'limit' });
    expect(elfter.ok ? '' : elfter.meldung).toMatch(/höchstens 10/);
    expect(ladeFavoriten(sp)).toHaveLength(10);

    const doppelt = fuegeFavoritHinzu(sp, ort(3.00001, 3));
    expect(doppelt).toMatchObject({ ok: false, grund: 'doppelt' });

    expect(entferneFavorit(sp, ort(3, 3))).toHaveLength(9);
    expect(fuegeFavoritHinzu(sp, ort(50, 50)).ok).toBe(true);
  });

  it('kürzt manipulierte Listen auf 10 und filtert ungültige Einträge', () => {
    const liste = [...Array.from({ length: 12 }, (_, i) => ort(i, i)), { kaputt: true }];
    const sp = speicher({ [SCHLUESSEL_FAVORITEN]: JSON.stringify(liste) });
    expect(ladeFavoriten(sp)).toHaveLength(10);
  });
});

const MUENCHEN_ANTWORT = {
  results: [
    {
      id: 2867714,
      name: 'München',
      latitude: 48.13743,
      longitude: 11.57549,
      country: 'Deutschland',
      admin1: 'Bayern',
    },
    { name: 'Ohne Koordinaten' },
    null,
  ],
};

describe('Ortssuche (TC-03.3, Unit-Teil)', () => {
  it('baut die URL mit language=de', () => {
    const url = new URL(geocodingUrl(' Münch '));
    expect(url.host).toBe('geocoding-api.open-meteo.com');
    expect(url.searchParams.get('name')).toBe('Münch');
    expect(url.searchParams.get('language')).toBe('de');
    expect(url.searchParams.get('count')).toBe('10');
  });

  it('wandelt Treffer um und verwirft unvollständige', () => {
    expect(parseGeocoding(MUENCHEN_ANTWORT)).toEqual([
      {
        name: 'München',
        region: 'Bayern',
        land: 'Deutschland',
        breite: 48.13743,
        laenge: 11.57549,
        quelle: 'suche',
      },
    ]);
    expect(parseGeocoding({ generationtime_ms: 0.5 })).toEqual([]);
    expect(parseGeocoding(null)).toEqual([]);
  });

  it('sucht über den HTTP-Client, kurze Begriffe ohne Request', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(MUENCHEN_ANTWORT)));
    const http = createHttpClient({ fetch });
    expect(await sucheOrte(http, 'M')).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
    const treffer = await sucheOrte(http, 'Münch');
    expect(standortTitel(treffer[0]!)).toBe('München, Bayern, Deutschland');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('GPS', () => {
  const geo = (verhalten: (ok: never, err: never) => void): GeolocationLike => ({
    getCurrentPosition: vi.fn((ok, err, optionen) => {
      expect(optionen?.timeout).toBe(10_000);
      verhalten(ok as never, err as never);
    }),
  });

  it('liefert den Standort mit Quelle gps', async () => {
    const g = geo((ok: (p: unknown) => void) =>
      ok({ coords: { latitude: 52.52, longitude: 13.405 } }),
    );
    await expect(holeGpsStandort(g)).resolves.toMatchObject({
      breite: 52.52,
      laenge: 13.405,
      quelle: 'gps',
    });
  });

  it.each([
    [1, 'verweigert', /verweigert/],
    [2, 'nicht-verfuegbar', /nicht bestimmt/],
    [3, 'zeitueberschreitung', /zu lange/],
  ] as const)('Fehlercode %i → %s', async (code, art, meldung) => {
    const g = geo((_ok: unknown, err: (e: unknown) => void) => err({ code }));
    const fehler = (await holeGpsStandort(g).catch((e: unknown) => e)) as GpsFehler;
    expect(fehler).toBeInstanceOf(GpsFehler);
    expect(fehler.art).toBe(art);
    expect(fehler.message).toMatch(meldung);
  });

  it('ohne Geolocation-Unterstützung', async () => {
    await expect(holeGpsStandort(undefined)).rejects.toMatchObject({ art: 'fehlt' });
  });
});
