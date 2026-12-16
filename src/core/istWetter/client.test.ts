import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createHttpClient } from '../http/client';
import { AntwortFormatError, ApiError } from '../http/fehler';
import { fetchPastForecast, alsStunden } from '../vorhersageVonGestern';
import {
  attribution,
  brightSkyUrl,
  DwdStationSource,
  erwarteteStunden,
  fetchObservations,
  MESSDATEN_NICHT_VERFUEGBAR,
  MODELLANALYSE_HINWEIS,
  modellAnalyseUrl,
  ModelAnalysisSource,
  msZuKmh,
  mitOrtshoehe,
  parseBrightSky,
  parseModellAnalyse,
  quellenText,
  unvollstaendigText,
} from '.';

type Json = Record<string, unknown>;
const fixture = (pfad: string): Json =>
  JSON.parse(
    readFileSync(join(import.meta.dirname, '../../../tests/fixtures', pfad), 'utf8'),
  ) as Json;

const BERLIN = { breite: 52.52, laenge: 13.405 };
const WIEN = { breite: 48.2082, laenge: 16.3738 };
const TAG = '2026-12-11';
const JETZT = Date.UTC(2026, 11, 13, 9, 14);
const TZ = 'Europe/Berlin';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** Antworten je Host; jede Antwort wird einmal verwendet. */
function setup(antworten: { brightsky?: Response[]; historical?: Response[] }) {
  const fetch = vi.fn(async (url: string) => {
    const liste = url.includes('brightsky') ? antworten.brightsky : antworten.historical;
    const a = liste?.shift();
    if (!a) throw new Error(`keine Antwort vorbereitet für ${url}`);
    return a;
  });
  const http = createHttpClient({ fetch, sleep: async () => {}, maxRetries: 0 });
  return { http, fetch };
}

const brightSkyBerlin = () => fixture('brightsky/weather-berlin-2026-12-11.json');
const brightSkyWien = () => fixture('brightsky/weather-wien-2026-12-11.json');
const historicalBerlin = () => fixture('open-meteo/historical-forecast-berlin-2026-12-11.json');
const historicalWien = () => fixture('open-meteo/historical-forecast-wien-2026-12-11.json');

/** Verschiebt alle Quellen der Bright-Sky-Antwort auf die angegebene Entfernung. */
function mitEntfernung(a: Json, meter: number): Json {
  const sources = (a.sources as Json[]).map((s) => ({ ...s, distance: meter }));
  return { ...a, sources };
}

/** Entfernt die Temperatur in den ersten `n` Stunden des Tages. */
function ohneTemperatur(a: Json, n: number): Json {
  const weather = (a.weather as Json[]).map((w, i) => (i < n ? { ...w, temperature: null } : w));
  return { ...a, weather };
}

describe('URLs', () => {
  it('Bright Sky: Datum, Zeitzone, 4 Nachkommastellen', () => {
    const q = new URL(brightSkyUrl(BERLIN, TAG, TZ)).searchParams;
    expect(q.get('lat')).toBe('52.5200');
    expect(q.get('lon')).toBe('13.4050');
    expect(q.get('date')).toBe(TAG);
    expect(q.get('tz')).toBe(TZ);
  });

  it('TC-28.4: Modellanalyse liefert Windrichtung, ohne Variable bleibt sie null', () => {
    const h = historicalBerlin();
    const hourly = h.hourly as Record<string, unknown[]>;
    hourly.wind_direction_10m = hourly.time!.map((_, i) => (i === 1 ? null : 270));
    const m = parseModellAnalyse(h, TAG);
    expect(m.richtungen).toHaveLength(24);
    expect(m.richtungen[0]!.grad).toBe(270);
    expect(m.richtungen[1]!.grad).toBeNull();
    expect(
      parseModellAnalyse(historicalBerlin(), TAG).richtungen.every((r) => r.grad === null),
    ).toBe(true);
  });

  it('Historical Forecast: ein Tag, 5 Variablen (MW-28: mit Windrichtung)', () => {
    const url = modellAnalyseUrl(BERLIN, TAG);
    expect(url).toContain('historical-forecast-api.open-meteo.com/v1/forecast');
    const q = new URL(url).searchParams;
    expect(q.get('start_date')).toBe(TAG);
    expect(q.get('end_date')).toBe(TAG);
    expect(q.get('hourly')).toBe(
      'temperature_2m,precipitation,wind_speed_10m,wind_gusts_10m,wind_direction_10m',
    );
  });
});

describe('Bright Sky normalisieren', () => {
  it('nimmt nur die 24 Stunden des Tages (ohne 00:00 des Folgetags)', () => {
    const e = parseBrightSky(brightSkyBerlin(), TAG, TZ);
    const temp = e.werte.filter((w) => w.variable === 'temperatur');
    expect(temp).toHaveLength(24);
    expect(temp[0]!.lokal).toBe('2026-12-11T00:00');
    expect(temp[0]!.zeit).toBe(Date.UTC(2026, 11, 10, 23));
    expect(temp[0]!.wert).toBe(3.8);
    expect(temp.at(-1)!.lokal).toBe('2026-12-11T23:00');
    expect(e.werte.find((w) => w.variable === 'wind')!.einheit).toBe('km/h');
  });

  it('TC-28.3: Windrichtung je Stunde aus wind_direction', () => {
    const e = parseBrightSky(brightSkyBerlin(), TAG, TZ);
    expect(e.richtungen).toHaveLength(24);
    expect(e.richtungen[0]).toEqual({ zeit: Date.UTC(2026, 11, 10, 23), grad: 340 });
    const a = brightSkyBerlin();
    (a.weather as Json[])[0] = { ...(a.weather as Json[])[0], wind_direction: null };
    expect(parseBrightSky(a, TAG, TZ).richtungen[0]!.grad).toBeNull();
  });

  it('Hauptstation ist die Quelle der meisten Temperaturwerte', () => {
    const e = parseBrightSky(brightSkyBerlin(), TAG, TZ);
    expect(e.quelle?.station_name).toBe('Berlin-Friedrichshain/Spree');
  });

  it('fehlende Werte bleiben null', () => {
    const a = brightSkyBerlin();
    (a.weather as Json[])[3] = { ...(a.weather as Json[])[3], precipitation: null };
    const e = parseBrightSky(a, TAG, TZ);
    const n = e.werte.filter((w) => w.variable === 'niederschlag');
    expect(n[3]!.wert).toBeNull();
  });

  it('ohne Temperaturwerte wird die nächstgelegene Quelle genannt', () => {
    const e = parseBrightSky(ohneTemperatur(brightSkyBerlin(), 30), TAG, TZ);
    expect(e.quelle?.station_name).toBe('Berlin-Friedrichshain/Spree');
  });

  it('ungültige Antwort → AntwortFormatError', () => {
    expect(() => parseBrightSky({ weather: 'x' }, TAG, TZ)).toThrow(AntwortFormatError);
  });
});

describe('Auswahlregel (MW-08)', () => {
  it('TC-08.1: Berlin → DWD-Station mit Name, Entfernung und Höhenunterschied', async () => {
    const { http, fetch } = setup({ brightsky: [json(brightSkyBerlin())] });
    const i = await fetchObservations(http, BERLIN, TAG, {
      zeitzone: TZ,
      jetzt: JETZT,
      hoeheOrt: 34,
    });
    expect(i.quelle).toBe('dwd');
    expect(i.fallbackGrund).toBeNull();
    expect(i.station).toEqual({
      name: 'Berlin-Friedrichshain/Spree',
      dwdId: '17473',
      entfernungKm: 1.86,
      hoeheM: 34.91,
      hoehenunterschiedM: 1,
    });
    expect(i.vollstaendigkeit).toEqual({ vorhanden: 24, erwartet: 24 });
    expect(i.hinweise).toEqual([]);
    expect(quellenText(i)).toBe(
      'DWD-Station Berlin-Friedrichshain/Spree (1,9 km entfernt, +1 m Höhenunterschied)',
    );
    expect(attribution(i)).toContain('Deutscher Wetterdienst');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('TC-08.2: Station 40 km entfernt → Modellanalyse mit Hinweis', async () => {
    const { http } = setup({
      brightsky: [json(mitEntfernung(brightSkyBerlin(), 40_000))],
      historical: [json(historicalBerlin())],
    });
    const i = await fetchObservations(http, BERLIN, TAG, { zeitzone: TZ, jetzt: JETZT });
    expect(i.quelle).toBe('modellanalyse');
    expect(i.fallbackGrund).toBe('entfernung');
    expect(i.station).toBeNull();
    expect(i.hinweise[0]).toContain('40 km entfernt');
    expect(i.hinweise).toContain(MODELLANALYSE_HINWEIS);
    expect(i.werte.filter((w) => w.variable === 'temperatur')).toHaveLength(24);
    expect(quellenText(i)).toBe('Modellanalyse (Open-Meteo), keine Messung');
    expect(attribution(i)).toContain('Open-Meteo');
  });

  it('TC-08.3: Bright Sky nicht erreichbar (HTTP 503) → Fallback und Hinweis', async () => {
    const { http } = setup({
      brightsky: [json({ detail: 'Service Unavailable' }, 503)],
      historical: [json(historicalBerlin())],
    });
    const i = await fetchObservations(http, BERLIN, TAG, { zeitzone: TZ, jetzt: JETZT });
    expect(i.quelle).toBe('modellanalyse');
    expect(i.fallbackGrund).toBe('nicht-erreichbar');
    expect(i.hinweise[0]).toBe(MESSDATEN_NICHT_VERFUEGBAR);
    expect(i.hinweise[0]).toContain('Messdaten nicht verfügbar');
  });

  it('TC-08.4: nur 20 von 24 Stunden → DWD mit Kennzeichnung „unvollständig (20/24)“', async () => {
    const { http } = setup({ brightsky: [json(ohneTemperatur(brightSkyBerlin(), 4))] });
    const i = await fetchObservations(http, BERLIN, TAG, { zeitzone: TZ, jetzt: JETZT });
    expect(i.quelle).toBe('dwd');
    expect(i.vollstaendigkeit).toEqual({ vorhanden: 20, erwartet: 24 });
    expect(unvollstaendigText(i.vollstaendigkeit)).toBe('unvollständig (20/24)');
    expect(i.hinweise).toContain('Messwerte unvollständig (20/24).');
  });

  it('weniger als 20 von 24 Stunden → Modellanalyse', async () => {
    const { http } = setup({
      brightsky: [json(ohneTemperatur(brightSkyBerlin(), 5))],
      historical: [json(historicalBerlin())],
    });
    const i = await fetchObservations(http, BERLIN, TAG, { zeitzone: TZ, jetzt: JETZT });
    expect(i.quelle).toBe('modellanalyse');
    expect(i.fallbackGrund).toBe('unvollstaendig');
    expect(i.hinweise[0]).toContain('19/24');
  });

  it('TC-08.5: manuelle Quelle „Modellanalyse“ in Berlin → kein Bright-Sky-Abruf', async () => {
    const { http, fetch } = setup({ historical: [json(historicalBerlin())] });
    const i = await fetchObservations(http, BERLIN, TAG, {
      zeitzone: TZ,
      jetzt: JETZT,
      wahl: 'modellanalyse',
    });
    expect(i.quelle).toBe('modellanalyse');
    expect(i.fallbackGrund).toBe('gewaehlt');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]![0]).toContain('historical-forecast-api');
  });

  it('manuelle Quelle „DWD“ nutzt auch eine weit entfernte Station, mit Hinweis', async () => {
    const { http } = setup({ brightsky: [json(mitEntfernung(brightSkyBerlin(), 40_000))] });
    const i = await fetchObservations(http, BERLIN, TAG, {
      zeitzone: TZ,
      jetzt: JETZT,
      wahl: 'dwd',
    });
    expect(i.quelle).toBe('dwd');
    expect(i.station?.entfernungKm).toBe(40);
    expect(i.station?.hoehenunterschiedM).toBeNull();
    expect(i.hinweise[0]).toContain('40 km');
  });

  it('Wien: keine DWD-Station (SYNOP) → Modellanalyse', async () => {
    const { http } = setup({
      brightsky: [json(brightSkyWien())],
      historical: [json(historicalWien())],
    });
    const i = await fetchObservations(http, WIEN, TAG, {
      zeitzone: 'Europe/Vienna',
      jetzt: JETZT,
      wahl: 'dwd',
    });
    expect(i.quelle).toBe('modellanalyse');
    expect(i.fallbackGrund).toBe('keine-station');
    expect(i.zeitzone).toBe('Europe/Vienna');
  });

  it('Bright Sky 404 (keine Station) → Modellanalyse „keine-station“', async () => {
    const { http } = setup({
      brightsky: [json({ title: 'Not Found', detail: 'No sources match your criteria.' }, 404)],
      historical: [json(historicalBerlin())],
    });
    const i = await fetchObservations(http, BERLIN, TAG, { zeitzone: TZ, jetzt: JETZT });
    expect(i.fallbackGrund).toBe('keine-station');
  });

  it('fällt auch die Modellanalyse aus, wird der Fehler weitergegeben', async () => {
    const { http } = setup({
      brightsky: [json({}, 503)],
      historical: [json({ error: true, reason: 'Kaputt' }, 400)],
    });
    await expect(
      fetchObservations(http, BERLIN, TAG, { zeitzone: TZ, jetzt: JETZT }),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it('Standardwerte für Zeitzone und Zeitpunkt', async () => {
    const { http } = setup({ historical: [json(historicalBerlin())] });
    const i = await fetchObservations(http, BERLIN, TAG, { wahl: 'modellanalyse' });
    expect(i.werte.length).toBe(96);
  });
});

describe('Quellen einzeln', () => {
  it('DwdStationSource.abrufen liefert die Station ohne Auswahlregel', async () => {
    const { http } = setup({ brightsky: [json(mitEntfernung(brightSkyBerlin(), 40_000))] });
    const i = await new DwdStationSource().abrufen(http, BERLIN, TAG, {
      zeitzone: TZ,
      jetzt: JETZT,
    });
    expect(i.quelle).toBe('dwd');
    expect(i.station?.entfernungKm).toBe(40);
  });

  it('ModelAnalysisSource: heute nur bis zur letzten vollen Stunde, „unvollständig“ markiert', async () => {
    const a = historicalBerlin();
    const h = a.hourly as Record<string, unknown[]>;
    h.temperature_2m = h.temperature_2m!.map((v, i) => (i === 2 ? null : v));
    const jetzt = Date.UTC(2026, 11, 11, 9, 30); // 10:30 Uhr in Berlin
    const { http } = setup({ historical: [json(a)] });
    const i = await new ModelAnalysisSource().abrufen(http, BERLIN, TAG, {
      zeitzone: TZ,
      jetzt,
    });
    expect(i.vollstaendigkeit).toEqual({ vorhanden: 10, erwartet: 11 });
    expect(i.hinweise).toContain('Modellanalyse unvollständig (10/11).');
  });

  it('parseModellAnalyse: Fehlerobjekt und kaputtes Format', () => {
    expect(() => parseModellAnalyse({ error: true, reason: 'x' }, TAG)).toThrow(ApiError);
    expect(() => parseModellAnalyse({ latitude: 'x' }, TAG)).toThrow(AntwortFormatError);
  });

  it('DWD ohne Station in der Antwort → Fehler', async () => {
    const { http } = setup({ brightsky: [json({ weather: [], sources: [] })] });
    await expect(
      new DwdStationSource().abrufen(http, BERLIN, TAG, { zeitzone: TZ, jetzt: JETZT }),
    ).rejects.toThrow('keine Station');
  });
});

describe('Hilfsfunktionen', () => {
  it('TC-08.6: Wind m/s → km/h: 10 → 36; null bleibt null', () => {
    expect(msZuKmh(10)).toBe(36);
    expect(msZuKmh(null)).toBeNull();
  });

  it('erwartete Stunden: ganzer Tag, Zeitumstellung, heute', () => {
    expect(erwarteteStunden(TAG, TZ, JETZT)).toBe(24);
    expect(erwarteteStunden('2026-10-25', TZ, JETZT)).toBe(25);
    expect(erwarteteStunden('2026-12-13', TZ, JETZT)).toBe(11);
    expect(erwarteteStunden('2026-12-14', TZ, JETZT)).toBe(0);
  });

  it('Höhenunterschied negativ und null', () => {
    const e = parseBrightSky(brightSkyBerlin(), TAG, TZ);
    const s = new DwdStationSource();
    const tief = s.ergebnis(e, TAG, { zeitzone: TZ, jetzt: JETZT, hoeheOrt: 100 });
    expect(quellenText(tief)).toContain('−65 m Höhenunterschied');
    const gleich = s.ergebnis(e, TAG, { zeitzone: TZ, jetzt: JETZT, hoeheOrt: 35 });
    expect(quellenText(gleich)).toContain('±0 m');
  });
});

describe('Gleiche Zeitreihe wie MW-07', () => {
  it('Vorhersage von gestern und Ist-Wetter haben dieselben Stunden', async () => {
    const { http } = setup({ brightsky: [json(brightSkyBerlin())] });
    const ist = await fetchObservations(http, BERLIN, TAG, { zeitzone: TZ, jetzt: JETZT });
    const pv = createHttpClient({
      fetch: async () => json(fixture('open-meteo/previous-runs-berlin-2026-12-11.json')),
      sleep: async () => {},
    });
    const v = await fetchPastForecast(pv, BERLIN, TAG, 1, { zeitzone: TZ, jetzt: JETZT });
    const a = alsStunden(v.werte).map((s) => [s.zeit, s.lokal]);
    const b = alsStunden(ist.werte).map((s) => [s.zeit, s.lokal]);
    expect(b).toEqual(a);
    expect(Object.keys(ist.werte[0]!).sort()).toEqual(Object.keys(v.werte[0]!).sort());
  });
});

describe('mitOrtshoehe', () => {
  it('setzt den Höhenunterschied nachträglich, ohne Höhe unverändert', () => {
    const e = parseBrightSky(brightSkyBerlin(), TAG, TZ);
    const i = new DwdStationSource().ergebnis(e, TAG, { zeitzone: TZ, jetzt: JETZT });
    expect(i.station?.hoehenunterschiedM).toBeNull();
    expect(mitOrtshoehe(i, 30).station?.hoehenunterschiedM).toBe(5);
    expect(mitOrtshoehe(i, null)).toBe(i);
  });
});
