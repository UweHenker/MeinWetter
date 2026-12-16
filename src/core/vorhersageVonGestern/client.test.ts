import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createHttpClient, openMeteoCallWeight } from '../http/client';
import { AntwortFormatError, ApiError } from '../http/fehler';
import { dailySummary } from '../vergleich';
import {
  alsStunden,
  erlaubteTage,
  fetchPastForecast,
  parsePastForecast,
  pastForecastUrl,
  pruefeAnfrage,
  UngueltigeAnfrageError,
  variablenMitVorlauf,
  VORLAUF_ERKLAERUNG,
} from '.';

const fixture = (name: string): Record<string, unknown> =>
  JSON.parse(
    readFileSync(join(import.meta.dirname, '../../../tests/fixtures/open-meteo', name), 'utf8'),
  ) as Record<string, unknown>;
const BERLIN = { breite: 52.52, laenge: 13.405 };
const WIEN = { breite: 48.2082, laenge: 16.3738 };
/** 13.12.2026, 10:14 Uhr in Berlin. */
const JETZT = Date.UTC(2026, 11, 13, 9, 14);

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function setup(...antworten: Response[]) {
  const fetch = vi.fn(async (...args: [string]) => {
    void args;
    const a = antworten.shift();
    if (!a) throw new Error('keine Antwort vorbereitet');
    return a;
  });
  const http = createHttpClient({ fetch, sleep: async () => {}, maxRetries: 0 });
  return { http, fetch };
}

describe('URL-Aufbau', () => {
  it('TC-28.5: Windrichtung kostet keine zusätzliche Anfrage und kein Mehrgewicht', () => {
    expect(variablenMitVorlauf(1)).toHaveLength(5);
    expect(openMeteoCallWeight(variablenMitVorlauf(1).length, 1)).toBe(1);
  });

  it('TC-28.6: Previous Runs liefert die Windrichtung mit Vorlauf je Stunde', () => {
    const a = fixture('previous-runs-berlin-2026-12-11.json');
    const hourly = a.hourly as Record<string, unknown[]>;
    hourly.wind_direction_10m_previous_day1 = hourly.time!.map(() => 225);
    const v = parsePastForecast(a, { datum: '2026-12-11', vorlaufTage: 1 });
    expect(v.richtungen).toHaveLength(24);
    expect(v.richtungen!.every((r) => r.grad === 225)).toBe(true);
    expect(v.richtungen![0]!.zeit).toBe(v.werte[0]!.zeit);
  });

  it('TC-07.1: D = 2026-12-11, N = 1 → start_date=end_date=D, *_previous_day1', () => {
    const url = pastForecastUrl(BERLIN, '2026-12-11', 1);
    expect(url).toContain('previous-runs-api.open-meteo.com/v1/forecast');
    expect(url).toContain('start_date=2026-12-11&end_date=2026-12-11');
    const q = new URL(url).searchParams;
    expect(q.get('hourly')?.split(',')).toEqual([
      'temperature_2m_previous_day1',
      'precipitation_previous_day1',
      'wind_speed_10m_previous_day1',
      'wind_gusts_10m_previous_day1',
      'wind_direction_10m_previous_day1',
    ]);
    expect(q.get('timezone')).toBe('auto');
    expect(q.get('latitude')).toBe('52.5200');
    expect(q.has('models')).toBe(false);
  });

  it('TC-07.2: N = 2 → Variablen *_previous_day2', () => {
    const q = new URL(pastForecastUrl(BERLIN, '2026-12-11', 2)).searchParams;
    expect(q.get('hourly')).toContain('temperature_2m_previous_day2');
    expect(variablenMitVorlauf(2).every((v) => v.endsWith('_previous_day2'))).toBe(true);
    expect(variablenMitVorlauf(3)[0]).toBe('temperature_2m_previous_day3');
  });

  it('übernimmt das Modell', () => {
    expect(pastForecastUrl(BERLIN, '2026-12-11', 1, 'icon_d2')).toContain('models=icon_d2');
  });
});

describe('Übersetzung echter Antworten', () => {
  it('TC-07.3: Berlin 11.12., N = 1 → 24 Stunden korrekt gemappt (Zeit, Wert, Einheit)', () => {
    const v = parsePastForecast(fixture('previous-runs-berlin-2026-12-11.json'), {
      datum: '2026-12-11',
      vorlaufTage: 1,
    });
    expect(v.zeitzone).toBe('Europe/Berlin');
    expect(v.werte).toHaveLength(24 * 4);
    const stunden = alsStunden(v.werte);
    expect(stunden).toHaveLength(24);
    expect(stunden[0]).toEqual({
      zeit: Date.UTC(2026, 11, 10, 23),
      lokal: '2026-12-11T00:00',
      temperatur: 2.9,
      niederschlag: 0,
      wind: 18.9,
      boe: 47.2,
    });
    expect(stunden[11]).toMatchObject({ lokal: '2026-12-11T11:00', niederschlag: 1.7 });
    expect(stunden[23]).toMatchObject({ lokal: '2026-12-11T23:00', temperatur: 2.0 });
    expect(stunden[23]!.zeit - stunden[0]!.zeit).toBe(23 * 3_600_000);
    const erste = v.werte.filter((w) => w.lokal === '2026-12-11T00:00');
    expect(erste.map((w) => [w.variable, w.einheit])).toEqual([
      ['temperatur', '°C'],
      ['niederschlag', 'mm'],
      ['wind', 'km/h'],
      ['boe', 'km/h'],
    ]);
    // Nicht die neueste Vorhersage (temperature_2m), sondern die von gestern.
    expect(stunden.map((s) => s.temperatur)).toEqual(
      (fixture('previous-runs-berlin-2026-12-11.json').hourly as Record<string, number[]>)
        .temperature_2m_previous_day1,
    );
  });

  it('Wien 12.12., N = 2 (echte Antwort) → 24 Stunden ohne null', () => {
    const v = parsePastForecast(fixture('previous-runs-wien-2026-12-12-tag2.json'), {
      datum: '2026-12-12',
      vorlaufTage: 2,
      modell: 'best_match',
    });
    expect(v.zeitzone).toBe('Europe/Vienna');
    expect(v.vorlaufTage).toBe(2);
    expect(v.modell).toBe('best_match');
    expect(v.werte).toHaveLength(96);
    expect(v.werte.every((w) => typeof w.wert === 'number')).toBe(true);
    expect(alsStunden(v.werte)[0]).toMatchObject({ temperatur: 2.7, niederschlag: 0.5, boe: 61.9 });
  });

  it('TC-07.4: null in Stunde 5 bleibt null, nicht 0', () => {
    const a = fixture('previous-runs-berlin-2026-12-11.json');
    const h = a.hourly as Record<string, Array<number | null>>;
    for (const k of Object.keys(h)) if (k !== 'time') h[k]![5] = null;
    const v = parsePastForecast(a, { datum: '2026-12-11', vorlaufTage: 1 });
    const s5 = alsStunden(v.werte)[5]!;
    expect(s5).toMatchObject({ temperatur: null, niederschlag: null, wind: null, boe: null });
    expect(alsStunden(v.werte)[4]!.temperatur).toBe(2.3);
    // In der Tageszusammenfassung zählt die Stunde als fehlend, nicht als 0.
    const vergleich = alsStunden(v.werte).map((s) => ({ zeit: s.zeit, vorhersage: s, ist: s }));
    const [tag] = dailySummary(vergleich, v.zeitzone);
    expect(tag!.tmin.fehlend).toBe(1);
    expect(tag!.tmin.vorhersage).toBe(0.3);
  });

  it('fehlt eine Variable in der Antwort (z. B. N = 2 für Niederschlag), bleibt sie null', () => {
    const v = parsePastForecast(fixture('previous-runs-berlin-2026-12-11.json'), {
      datum: '2026-12-11',
      vorlaufTage: 2,
    });
    const s = alsStunden(v.werte);
    expect(s[0]).toMatchObject({ temperatur: 1.6, niederschlag: null, wind: null, boe: null });
    expect(v.werte.find((w) => w.variable === 'boe')?.einheit).toBe('km/h');
  });

  it('heute: nur bis zur letzten vollen Stunde', () => {
    const a = fixture('previous-runs-berlin-2026-12-11.json');
    // 11.12.2026, 10:14 Uhr Ortszeit → Stunden 00:00 bis 10:00
    const v = parsePastForecast(a, {
      datum: '2026-12-11',
      vorlaufTage: 1,
      jetzt: Date.UTC(2026, 11, 11, 9, 14),
    });
    const s = alsStunden(v.werte);
    expect(s).toHaveLength(11);
    expect(s.at(-1)!.lokal).toBe('2026-12-11T10:00');
  });

  it('Fehlerantwort → ApiError; falsches Format → AntwortFormatError', () => {
    expect(() =>
      parsePastForecast(fixture('fehler-429-tageslimit.json'), { datum: 'x', vorlaufTage: 1 }),
    ).toThrow(ApiError);
    expect(() => parsePastForecast({ hourly: 1 }, { datum: 'x', vorlaufTage: 1 })).toThrow(
      AntwortFormatError,
    );
    const a = fixture('previous-runs-berlin-2026-12-11.json');
    a.timezone = 'Mars/Olympus';
    expect(() => parsePastForecast(a, { datum: '2026-12-11', vorlaufTage: 1 })).toThrow(
      AntwortFormatError,
    );
  });

  it('ohne Stundenwerte → leere Zeitreihe', () => {
    const a = fixture('previous-runs-berlin-2026-12-11.json');
    delete a.hourly;
    delete a.elevation;
    const v = parsePastForecast(a, { datum: '2026-12-11', vorlaufTage: 1 });
    expect(v.werte).toEqual([]);
    expect(v.hoehe).toBeNull();
  });
});

describe('Prüfung vor dem Abruf', () => {
  it('TC-07.5: Datum morgen bzw. heute − 8 Tage → Fehler, kein fetch', async () => {
    const { http, fetch } = setup();
    const opt = { zeitzone: 'Europe/Berlin', jetzt: JETZT };
    await expect(fetchPastForecast(http, BERLIN, '2026-12-14', 1, opt)).rejects.toThrow(
      UngueltigeAnfrageError,
    );
    await expect(fetchPastForecast(http, BERLIN, '2026-12-05', 1, opt)).rejects.toThrow(
      /mehr als 7 Tage/,
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it('Grenzen: heute und heute − 7 erlaubt; Vorlauf 1–3; ungültige Daten', () => {
    expect(() => pruefeAnfrage('2026-12-13', 1, '2026-12-13')).not.toThrow();
    expect(() => pruefeAnfrage('2026-12-06', 3, '2026-12-13')).not.toThrow();
    expect(() => pruefeAnfrage('2026-12-12', 0, '2026-12-13')).toThrow(/Vorlauf/);
    expect(() => pruefeAnfrage('2026-12-12', 4, '2026-12-13')).toThrow(/Vorlauf/);
    expect(() => pruefeAnfrage('2026-12-12', 1.5, '2026-12-13')).toThrow(/Vorlauf/);
    expect(() => pruefeAnfrage('2026-02-30', 1, '2026-03-01')).toThrow(/Ungültiges Datum/);
    expect(() => pruefeAnfrage('12.12.2026', 1, '2026-12-13')).toThrow(/Ungültiges Datum/);
    expect(() => pruefeAnfrage('2026-12-14', 1, '2026-12-13')).toThrow(/Zukunft/);
  });

  it('„heute“ richtet sich nach der Zeitzone des Standorts', () => {
    // 13.12. 23:30 UTC ist in Berlin schon der 14.12., in New York noch der 13.12.
    const spaet = Date.UTC(2026, 11, 13, 23, 30);
    const { http } = setup();
    return expect(
      fetchPastForecast(http, BERLIN, '2026-12-06', 1, { zeitzone: 'Europe/Berlin', jetzt: spaet }),
    ).rejects.toThrow(/mehr als 7 Tage/);
  });

  it('erlaubte Tage: heute bis heute − 7, auch über den Monatswechsel', () => {
    expect(erlaubteTage('2026-12-03')).toEqual([
      '2026-12-03',
      '2026-12-02',
      '2026-12-01',
      '2026-11-30',
      '2026-11-29',
      '2026-11-28',
      '2026-11-27',
      '2026-11-26',
    ]);
  });
});

describe('fetchPastForecast', () => {
  it('ruft die Previous Runs API ab und liefert die Zeitreihe', async () => {
    const { http, fetch } = setup(json(fixture('previous-runs-wien-2026-12-12-tag2.json')));
    const v = await fetchPastForecast(http, WIEN, '2026-12-12', 2, {
      zeitzone: 'Europe/Vienna',
      jetzt: JETZT,
    });
    expect(fetch).toHaveBeenCalledOnce();
    expect(String(fetch.mock.calls[0]![0])).toContain('wind_gusts_10m_previous_day2');
    expect(v.werte).toHaveLength(96);
    expect(v.modell).toBeNull();
  });

  it('Standard: Vorlauf 1 und Zeitzone des Geräts', async () => {
    const { http, fetch } = setup(json(fixture('previous-runs-berlin-2026-12-11.json')));
    const v = await fetchPastForecast(http, BERLIN, '2026-12-11', undefined, {
      jetzt: Date.UTC(2026, 11, 12, 12),
    });
    expect(String(fetch.mock.calls[0]![0])).toContain('temperature_2m_previous_day1');
    expect(v.vorlaufTage).toBe(1);
    expect(v.werte).toHaveLength(96);
  });

  it('Erklärung zum Vorlauf ist vorhanden', () => {
    expect(VORLAUF_ERKLAERUNG).toMatch(/24 Stunden vorher/);
  });
});
