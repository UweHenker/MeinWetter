import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHttpClient } from '../http/client';
import { AntwortFormatError, ApiError, NetworkError } from '../http/fehler';
import { lokaleZeitZuUtc, lokalesDatum } from '../vergleich/zeit';
import {
  fetchForecast,
  forecastUrl,
  parseForecast,
  STUNDEN_VARIABLEN,
  TAGES_VARIABLEN,
} from './client';

const fixture = (name: string): unknown =>
  JSON.parse(
    readFileSync(join(import.meta.dirname, '../../../tests/fixtures/open-meteo', name), 'utf8'),
  );
const BERLIN = { breite: 52.52, laenge: 13.405 };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** HTTP-Client ohne Wartezeiten, `fetch` liefert die vorbereiteten Antworten der Reihe nach. */
function setup(...antworten: Array<Response | Error>) {
  const fetch = vi.fn(async () => {
    const a = antworten.shift();
    if (!a) throw new Error('keine Antwort vorbereitet');
    if (a instanceof Error) throw a;
    return a;
  });
  const http = createHttpClient({ fetch, sleep: async () => {}, maxRetries: 0 });
  return { http, fetch };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('Open-Meteo-Vorhersage: Fixture Berlin (TC-04.1)', () => {
  const v = parseForecast(fixture('forecast-berlin-7d.json'));

  it('liefert 168 Stundenwerte und 7 Tageswerte', () => {
    expect(v.stunden).toHaveLength(168);
    expect(v.tage).toHaveLength(7);
    expect(v.zeitzone).toBe('Europe/Berlin');
  });

  it('übersetzt Typen und Einheiten korrekt', () => {
    const s = v.stunden[0]!;
    expect(s.lokal).toBe('2026-12-12T00:00');
    expect(s.zeit).toBe(Date.UTC(2026, 11, 11, 23));
    expect(s).toMatchObject({ temperatur: 2.1, wind: 15.9, boeen: 37.8, wettercode: 3 });
    for (const st of v.stunden) {
      for (const [k, w] of Object.entries(st)) {
        if (k !== 'lokal') expect(typeof w, k).toBe('number');
      }
    }
    expect(v.stunden[1]!.zeit - s.zeit).toBe(3_600_000);
    const t = v.tage[0]!;
    expect(t).toMatchObject({ datum: '2026-12-12', tmax: 3.5, tmin: -0.4, niederschlagSumme: 1.1 });
    expect(t.sonnenaufgang).toEqual({
      lokal: '2026-12-12T08:07',
      zeit: Date.UTC(2026, 11, 12, 7, 7),
    });
    expect(t.sonnenuntergang?.lokal).toBe('2026-12-12T15:52');
  });
});

describe('URL-Aufbau (TC-04.2)', () => {
  it('enthält alle Variablen, timezone=auto und Standard 7 Tage', () => {
    const q = new URL(forecastUrl(BERLIN)).searchParams;
    expect(q.get('hourly')?.split(',')).toEqual([...STUNDEN_VARIABLEN]);
    expect(q.get('daily')?.split(',')).toEqual([...TAGES_VARIABLEN]);
    expect(q.get('timezone')).toBe('auto');
    expect(q.get('forecast_days')).toBe('7');
    expect(q.get('latitude')).toBe('52.5200');
    expect(q.get('longitude')).toBe('13.4050');
    expect(q.has('models')).toBe(false);
  });

  it('übernimmt Tage und Modell und lehnt mehr als 16 Tage ab', () => {
    const q = new URL(forecastUrl(BERLIN, { tage: 16, modell: 'icon_d2' })).searchParams;
    expect(q.get('forecast_days')).toBe('16');
    expect(q.get('models')).toBe('icon_d2');
    expect(() => forecastUrl(BERLIN, { tage: 17 })).toThrow(RangeError);
    expect(() => forecastUrl(BERLIN, { tage: 0 })).toThrow(/1 bis 16 Tage/);
    expect(() => forecastUrl(BERLIN, { tage: 2.5 })).toThrow(RangeError);
  });
});

describe('Fehler', () => {
  it('HTTP 400 mit reason ergibt ApiError mit diesem Grund (TC-04.3)', async () => {
    const reason = 'Latitude must be in range of -90 to 90°. Given: 91.0.';
    const { http } = setup(json({ error: true, reason }, 400));
    const fehler = await fetchForecast(http, { breite: 91, laenge: 0 }).catch((e) => e);
    expect(fehler).toBeInstanceOf(ApiError);
    expect(fehler).toMatchObject({ status: 400, reason });
    expect(fehler.message).toContain('Der Wetterdienst meldet einen Fehler (400)');
  });

  it('fetch wirft TypeError: NetworkError (TC-04.4)', async () => {
    const { http } = setup(new TypeError('Failed to fetch'));
    const fehler = await fetchForecast(http, BERLIN).catch((e) => e);
    expect(fehler).toBeInstanceOf(NetworkError);
    expect(fehler.message).toBe(
      'Keine Verbindung zum Wetterdienst. Bitte Internetverbindung prüfen.',
    );
  });

  it('{"error": true} auch bei HTTP 200 ergibt ApiError', () => {
    expect(() => parseForecast({ error: true, reason: 'Kaputt' })).toThrow(ApiError);
  });

  it('ungültige Antwort ergibt AntwortFormatError mit deutscher Meldung', () => {
    const f = (() => {
      try {
        parseForecast({ latitude: 'x' });
      } catch (e) {
        return e as AntwortFormatError;
      }
    })();
    expect(f).toBeInstanceOf(AntwortFormatError);
    expect(f?.message).toContain('unerwartete Daten');
    expect(f?.details).toContain('latitude');
  });

  it('unbekannte Zeitzone ergibt AntwortFormatError', () => {
    const a = { ...(fixture('forecast-berlin-7d.json') as object), timezone: 'Mars/Olymp' };
    expect(() => parseForecast(a)).toThrow(AntwortFormatError);
  });
});

describe('Cache (TC-04.5)', () => {
  it('2 Aufrufe in 15 min, dritter nach 16 min: 2 fetch-Aufrufe', async () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 12, 12) });
    const body = fixture('forecast-berlin-7d.json');
    const { http, fetch } = setup(json(body), json(body));
    await fetchForecast(http, BERLIN);
    vi.advanceTimersByTime(14 * 60_000);
    await fetchForecast(http, BERLIN);
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2 * 60_000);
    await fetchForecast(http, BERLIN);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe('Ortszeit des Standorts (TC-04.6)', () => {
  // Synthetische Antwort im Format von Open-Meteo: api.open-meteo.com war beim Abruf der
  // Fixtures wegen des geteilten Tageskontingents gesperrt (ADR 001).
  const tokio = {
    latitude: 35.7,
    longitude: 139.6875,
    elevation: 40,
    utc_offset_seconds: 32400,
    timezone: 'Asia/Tokyo',
    timezone_abbreviation: 'GMT+9',
    hourly: {
      time: Array.from({ length: 24 }, (_, h) => `2026-12-12T${String(h).padStart(2, '0')}:00`),
      temperature_2m: Array.from({ length: 24 }, (_, h) => 5 + h / 4),
    },
    daily: { time: ['2026-12-12'], sunrise: ['2026-12-12T06:40'], sunset: ['2026-12-12T16:28'] },
  };

  it('erste Stunde ist 00:00 Ortszeit Tokio, auch wenn das Gerät in Europe/Berlin steht', () => {
    vi.stubEnv('TZ', 'Europe/Berlin');
    const v = parseForecast(tokio);
    const erste = v.stunden[0]!;
    expect(erste.lokal).toBe('2026-12-12T00:00');
    expect(erste.zeit).toBe(Date.UTC(2026, 11, 11, 15));
    expect(lokalesDatum(erste.zeit, v.zeitzone)).toBe('2026-12-12');
    expect(v.tage[0]!.sonnenaufgang?.zeit).toBe(Date.UTC(2026, 11, 11, 21, 40));
  });

  it('fehlende Variablen und null-Werte bleiben null, nie 0', () => {
    const v = parseForecast({
      ...tokio,
      hourly: { ...tokio.hourly, temperature_2m: [null, ...tokio.hourly.temperature_2m.slice(1)] },
    });
    expect(v.stunden[0]!.temperatur).toBeNull();
    expect(v.stunden[0]!.niederschlag).toBeNull();
    expect(v.tage[0]!.tmax).toBeNull();
  });

  it('ohne hourly/daily entstehen leere Listen', () => {
    const kopf: Partial<typeof tokio> = { ...tokio };
    delete kopf.hourly;
    delete kopf.daily;
    const v = parseForecast(kopf);
    expect(v).toMatchObject({ stunden: [], tage: [], hoehe: 40, zeitzoneKuerzel: 'GMT+9' });
  });
});

describe('lokaleZeitZuUtc', () => {
  it('rechnet Winter- und Sommerzeit', () => {
    expect(lokaleZeitZuUtc('2026-01-15T12:00', 'Europe/Berlin')).toBe(Date.UTC(2026, 0, 15, 11));
    expect(lokaleZeitZuUtc('2026-07-15T12:00', 'Europe/Berlin')).toBe(Date.UTC(2026, 6, 15, 10));
    expect(lokaleZeitZuUtc('2026-07-15', 'Europe/Berlin')).toBe(Date.UTC(2026, 6, 14, 22));
  });

  it('nimmt in der doppelten Stunde die frühere, in der Lücke die spätere Zeit', () => {
    expect(lokaleZeitZuUtc('2026-10-25T02:30', 'Europe/Berlin')).toBe(Date.UTC(2026, 9, 25, 0, 30));
    expect(lokaleZeitZuUtc('2026-03-29T02:30', 'Europe/Berlin')).toBe(Date.UTC(2026, 2, 29, 1, 30));
  });

  it('lehnt ungültige Zeitangaben ab', () => {
    expect(() => lokaleZeitZuUtc('12.12.2026', 'Europe/Berlin')).toThrow(RangeError);
  });

  it('Stunden am Tag der Zeitumstellung bleiben eindeutig (25 Stunden)', () => {
    const time = [
      ...Array.from({ length: 3 }, (_, h) => `2026-10-25T0${h}:00`),
      '2026-10-25T02:00',
      ...Array.from({ length: 21 }, (_, h) => `2026-10-25T${String(h + 3).padStart(2, '0')}:00`),
    ];
    const v = parseForecast({
      latitude: 52.52,
      longitude: 13.4,
      utc_offset_seconds: 3600,
      timezone: 'Europe/Berlin',
      hourly: { time },
    });
    const zeiten = v.stunden.map((s) => s.zeit);
    expect(new Set(zeiten).size).toBe(25);
    expect(zeiten[0]).toBe(Date.UTC(2026, 9, 24, 22));
    expect(zeiten[24]).toBe(Date.UTC(2026, 9, 25, 22));
  });
});
