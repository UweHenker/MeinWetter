import { describe, expect, it, vi } from 'vitest';
import { createHttpClient } from '../http/client';
import type { SchluesselWertSpeicher } from '../standort/speicher';
import {
  addiere,
  ladeGenauigkeit,
  leereStatistik,
  letzteTage,
  parseVorhersageBereich,
  previousRunsBereichUrl,
  rangliste,
  vergleichsModelle,
  type TagesStatistik,
} from '.';

const BERLIN = { breite: 52.52, laenge: 13.405 };
const TZ = 'Europe/Berlin';
/** 13.12.2026, 10:00 Uhr in Berlin. */
const JETZT = Date.UTC(2026, 11, 13, 9);
const MODELLE = ['icon_d2', 'ecmwf_ifs025', 'gfs_seamless'];
const VERSATZ: Record<string, number> = { icon_d2: 0.9, ecmwf_ifs025: 1.4, gfs_seamless: -1.1 };

function tageZwischen(von: string, bis: string): string[] {
  const out: string[] = [];
  for (let d = von; d <= bis;) {
    out.push(d);
    const [y, m, t] = d.split('-').map(Number) as [number, number, number];
    d = new Date(Date.UTC(y, m - 1, t + 1)).toISOString().slice(0, 10);
  }
  return out;
}

const istTemp = (tagIndex: number, h: number) => 2 + Math.sin(h / 4) * 3 + (tagIndex % 5);
const istRegen = (h: number) => (h % 6 === 0 ? 0.5 : 0);

/** Synthetische Antworten im Format der APIs (Winterzeit, +01:00). */
function previousRuns(url: string) {
  const q = new URL(url).searchParams;
  const tage = tageZwischen(q.get('start_date')!, q.get('end_date')!);
  const modelle = q.get('models')!.split(',');
  const time = tage.flatMap((d) =>
    Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, '0')}:00`),
  );
  const hourly: Record<string, unknown[]> = { time };
  for (const m of modelle) {
    hourly[`temperature_2m_previous_day1_${m}`] = time.map((_, i) => {
      const tag = Math.floor(i / 24);
      return istTemp(tag, i % 24) + (VERSATZ[m] ?? 0);
    });
    hourly[`precipitation_previous_day1_${m}`] = time.map((_, i) => istRegen(i % 24));
  }
  return { latitude: 52.52, longitude: 13.4, utc_offset_seconds: 3600, timezone: TZ, hourly };
}

function brightSky(url: string, ohne: string[] = []) {
  const q = new URL(url).searchParams;
  const tage = tageZwischen(q.get('date')!, q.get('last_date')!).slice(0, -1);
  const weather = tage.flatMap((d, tag) =>
    ohne.includes(d)
      ? []
      : Array.from({ length: 24 }, (_, h) => ({
          timestamp: `${d}T${String(h).padStart(2, '0')}:00:00+01:00`,
          source_id: 1,
          precipitation: istRegen(h),
          pressure_msl: null,
          sunshine: null,
          temperature: istTemp(tag, h),
          wind_direction: null,
          wind_speed: 10,
          cloud_cover: null,
          dew_point: null,
          relative_humidity: null,
          visibility: null,
          wind_gust_direction: null,
          wind_gust_speed: 20,
          condition: null,
        })),
  );
  return {
    weather,
    sources: [
      {
        id: 1,
        dwd_station_id: '00433',
        wmo_station_id: '10384',
        observation_type: 'historical',
        lat: 52.47,
        lon: 13.4,
        height: 48,
        station_name: 'Berlin-Tempelhof',
        first_record: '2020-01-01T00:00:00+00:00',
        last_record: '2026-12-13T00:00:00+00:00',
        distance: 5000,
      },
    ],
  };
}

function historical(url: string) {
  const q = new URL(url).searchParams;
  const tage = tageZwischen(q.get('start_date')!, q.get('end_date')!);
  const time = tage.flatMap((d) =>
    Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, '0')}:00`),
  );
  return {
    latitude: 52.52,
    longitude: 13.4,
    utc_offset_seconds: 3600,
    timezone: TZ,
    hourly: { time, temperature_2m: time.map(() => null), precipitation: time.map(() => null) },
  };
}

function setup(ohne: string[] = []) {
  const fetch = vi.fn(async (url: string) => {
    const body = url.includes('previous-runs')
      ? previousRuns(url)
      : url.includes('brightsky')
        ? brightSky(url, ohne)
        : historical(url);
    return new Response(JSON.stringify(body));
  });
  return { http: createHttpClient({ fetch, sleep: async () => {}, maxRetries: 0 }), fetch };
}

function speicher(): SchluesselWertSpeicher {
  const d = new Map<string, string>();
  return { getItem: (k) => d.get(k) ?? null, setItem: (k, v) => void d.set(k, v) };
}

function stat(datum: string, mae: number, n = 24): TagesStatistik {
  return {
    ...leereStatistik(datum, 'dwd'),
    n,
    summeBetrag: mae * n,
    summe: mae * n,
    summeQuadrat: mae * mae * n,
  };
}

describe('Rangliste', () => {
  it('TC-12.1: 7 Tage, MAE A 0,9 / B 1,4 / C 1,1 → A, C, B', () => {
    const tage = letzteTage('2026-12-13', 7);
    const je = (mae: number) => Object.fromEntries(tage.map((d) => [d, stat(d, mae)]));
    const r = rangliste(tage, { A: je(0.9), B: je(1.4), C: je(1.1), D: {} });
    expect(r.map((m) => m.modell)).toEqual(['A', 'C', 'B', 'D']);
    expect(r[0]!.mae).toBeCloseTo(0.9);
    expect(r[0]!.tage).toBe(7);
    expect(r[0]!.n).toBe(168);
    expect(r[3]!.mae).toBeNull();
    expect(r[0]!.verlauf).toHaveLength(7);
  });

  it('Statistik: Regen-Treffer und fehlende Werte', () => {
    const s = leereStatistik('2026-12-12', 'dwd');
    addiere(s, { temperaturV: 3, temperaturI: 1, niederschlagV: 0.5, niederschlagI: 0 });
    addiere(s, { temperaturV: null, temperaturI: 1, niederschlagV: 0, niederschlagI: 0 });
    expect(s).toMatchObject({
      n: 1,
      summe: 2,
      summeBetrag: 2,
      summeQuadrat: 4,
      regenN: 2,
      regenRichtig: 1,
    });
  });

  it('Hilfen: letzte Tage, Modelle im Gebiet, URL', () => {
    expect(letzteTage('2026-12-13', 3)).toEqual(['2026-12-10', '2026-12-11', '2026-12-12']);
    expect(vergleichsModelle(BERLIN)).toContain('icon_d2');
    expect(vergleichsModelle({ breite: 35.7, laenge: 139.7 })).not.toContain('icon_d2');
    const q = new URL(previousRunsBereichUrl(BERLIN, MODELLE, '2026-12-01', '2026-12-12'))
      .searchParams;
    expect(q.get('models')).toBe('icon_d2,ecmwf_ifs025,gfs_seamless');
    expect(q.get('hourly')).toBe('temperature_2m_previous_day1,precipitation_previous_day1');
  });

  it('ein Modell: Variablen ohne Modell-Zusatz', () => {
    const b = parseVorhersageBereich(
      {
        latitude: 1,
        longitude: 1,
        utc_offset_seconds: 0,
        timezone: 'UTC',
        hourly: { time: ['2026-12-12T00:00'], temperature_2m_previous_day1: [1] },
      },
      ['icon_d2'],
    );
    expect(b.modelle.get('icon_d2')?.get(Date.UTC(2026, 11, 12))).toEqual({ t: 1, n: null });
  });
});

describe('Abruf (MW-12)', () => {
  it('TC-12.2: 30 Tage × 3 Modelle → höchstens 3 Requests, Rangliste nach MAE', async () => {
    const { http, fetch } = setup();
    const e = await ladeGenauigkeit(http, BERLIN, {
      zeitraum: 30,
      zeitzone: TZ,
      jetzt: JETZT,
      modelle: MODELLE,
    });
    expect(fetch.mock.calls.length).toBeLessThanOrEqual(3);
    expect(e.abrufe).toBe(2);
    expect(e.tage).toHaveLength(30);
    expect(e.rangliste.map((m) => m.modell)).toEqual(['icon_d2', 'gfs_seamless', 'ecmwf_ifs025']);
    expect(e.rangliste[0]!.mae).toBeCloseTo(0.9);
    expect(e.rangliste[1]!.bias).toBeCloseTo(-1.1);
    expect(e.rangliste[0]!.tage).toBe(30);
    expect(e.rangliste[0]!.n).toBe(720);
    expect(e.rangliste[0]!.anteilRichtig).toBe(1);
    expect(e.ohneIst).toEqual([]);
    const url = String(fetch.mock.calls[0]![0]);
    expect(url).toContain('start_date=2026-11-13&end_date=2026-12-12');
  });

  it('TC-12.3: zweiter Abruf am Folgetag lädt nur den neuen Tag', async () => {
    const sp = speicher();
    const erster = setup();
    await ladeGenauigkeit(erster.http, BERLIN, {
      zeitraum: 30,
      zeitzone: TZ,
      jetzt: JETZT,
      modelle: MODELLE,
      speicher: sp,
    });
    const zweiter = setup();
    const e = await ladeGenauigkeit(zweiter.http, BERLIN, {
      zeitraum: 30,
      zeitzone: TZ,
      jetzt: JETZT + 86_400_000,
      modelle: MODELLE,
      speicher: sp,
    });
    const urls = zweiter.fetch.mock.calls.map((c) => String(c[0]));
    expect(urls[0]).toContain('start_date=2026-12-13&end_date=2026-12-13');
    expect(urls[1]).toContain('date=2026-12-13&');
    expect(e.rangliste[0]!.tage).toBe(30);
    // Am selben Tag nochmal: alles aus dem Cache.
    const dritter = setup();
    await ladeGenauigkeit(dritter.http, BERLIN, {
      zeitraum: 30,
      zeitzone: TZ,
      jetzt: JETZT + 86_400_000,
      modelle: MODELLE,
      speicher: sp,
    });
    expect(dritter.fetch).not.toHaveBeenCalled();
  });

  it('TC-12.4: ein Tag ohne Ist-Daten → n = 29 Tage, Hinweis', async () => {
    const { http, fetch } = setup(['2026-12-05']);
    const e = await ladeGenauigkeit(http, BERLIN, {
      zeitraum: 30,
      zeitzone: TZ,
      jetzt: JETZT,
      modelle: MODELLE,
    });
    expect(e.rangliste[0]!.tage).toBe(29);
    expect(e.ohneIst).toEqual(['2026-12-05']);
    expect(fetch.mock.calls.length).toBe(3);
    expect(String(fetch.mock.calls[2]![0])).toContain('start_date=2026-12-05&end_date=2026-12-05');
  });

  it('Quelle Modellanalyse: kein Bright-Sky-Abruf', async () => {
    const { http, fetch } = setup();
    const e = await ladeGenauigkeit(http, BERLIN, {
      zeitraum: 7,
      zeitzone: TZ,
      jetzt: JETZT,
      modelle: MODELLE,
      wahl: 'modellanalyse',
    });
    expect(fetch.mock.calls.some((c) => String(c[0]).includes('brightsky'))).toBe(false);
    expect(e.ohneIst).toHaveLength(7);
  });

  it('Bright Sky nicht erreichbar → Modellanalyse', async () => {
    const fetch = vi.fn(async (url: string) =>
      url.includes('brightsky')
        ? new Response('{}', { status: 503 })
        : new Response(
            JSON.stringify(url.includes('previous') ? previousRuns(url) : historical(url)),
          ),
    );
    const http = createHttpClient({ fetch, sleep: async () => {}, maxRetries: 0 });
    const e = await ladeGenauigkeit(http, BERLIN, {
      zeitraum: 7,
      zeitzone: TZ,
      jetzt: JETZT,
      modelle: MODELLE,
    });
    expect(e.abrufe).toBe(3);
    expect(e.ohneIst).toHaveLength(7);
  });

  it('kaputter Cache wird ignoriert; Standardwerte', async () => {
    const sp: SchluesselWertSpeicher = {
      getItem: () => '{kaputt',
      setItem: () => {
        throw new Error('voll');
      },
    };
    const { http } = setup();
    const e = await ladeGenauigkeit(http, BERLIN, {
      zeitraum: 7,
      zeitzone: TZ,
      jetzt: JETZT,
      speicher: sp,
    });
    expect(e.rangliste.length).toBeGreaterThanOrEqual(3);
  });
});
