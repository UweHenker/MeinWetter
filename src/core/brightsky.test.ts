import { describe, expect, it } from 'vitest';
import { fakeFetch, fixture, jsonResponse } from '../../tests/helpers/fixtures';
import { loadObservation } from './beobachtung';
import { buildBrightSkyUrl, parseBrightSky } from './brightsky';
import { JsonClient } from './http';
import { OpenMeteo } from './openmeteo';

const berlin = { latitude: 52.52, longitude: 13.405 };
const DATE = '2026-12-13';

type Bs = {
  weather: { source_id: number; temperature: number | null }[];
  sources: { distance: number; observation_type: string }[];
};

function deps(routes: Parameters<typeof fakeFetch>[0]) {
  const f = fakeFetch(routes);
  const client = new JsonClient(f);
  return { client, openMeteo: new OpenMeteo(client), calls: f.calls };
}

describe('Ist-Wetter (MW-08)', () => {
  it('URL mit Datum, Folgetag und Zeitzone', () => {
    const p = new URL(buildBrightSkyUrl(berlin, DATE, 'Europe/Berlin')).searchParams;
    expect(p.get('date')).toBe(DATE);
    expect(p.get('last_date')).toBe('2026-12-14');
    expect(p.get('tz')).toBe('Europe/Berlin');
  });

  it('TC-08.1 Berlin: nächste DWD-Station mit Name und Entfernung', () => {
    const o = parseBrightSky(fixture('brightsky-weather-berlin.json'), DATE)!;
    expect(o.station.name).toBe('Berlin-Friedrichshain/Spree');
    expect(o.station.distanceKm).toBeCloseTo(1.86, 2);
    expect(o.station.dwdId).toBe('17473');
    expect(o.hoursWithData).toBe(24);
    // Der Folgetag (00:00 am 14.12.) gehört nicht dazu
    expect(o.series.temperature.times.at(-1)).toBe('2026-12-13T23:00');
    expect(o.series.temperature.values[0]).toBe(-1.0);
  });

  it('Wien: internationale SYNOP-Station wird erkannt', () => {
    const o = parseBrightSky(fixture('brightsky-weather-wien.json'), DATE)!;
    expect(o.station.name).toBe('WIEN/HOHE WARTE');
    expect(o.station.observationType).toBe('current');
  });

  it('Vorhersage-Quellen (MOSMIX) zählen nicht als Messung', () => {
    const json = fixture<Bs>('brightsky-weather-berlin.json');
    json.sources.forEach((s) => (s.observation_type = 'forecast'));
    expect(parseBrightSky(json, DATE)).toBeNull();
  });

  it('TC-08.4 unvollständiger Tag wird gezählt', () => {
    const json = fixture<Bs>('brightsky-weather-berlin.json');
    for (const i of [1, 2, 3, 4]) json.weather[i]!.temperature = null;
    expect(parseBrightSky(json, DATE)!.hoursWithData).toBe(20);
  });

  it('auto: nahe Station mit vollständigen Daten wird verwendet', async () => {
    const d = deps({ 'api.brightsky.dev': fixture('brightsky-weather-berlin.json') });
    const o = await loadObservation(d, berlin, DATE, 'Europe/Berlin', 24);
    expect(o.kind).toBe('station');
    expect(o.notice).toBeNull();
    expect(d.calls).toHaveLength(1);
  });

  it('TC-08.2 Station 40 km entfernt → Modellanalyse mit Hinweis', async () => {
    const json = fixture<Bs>('brightsky-weather-berlin.json');
    json.sources.forEach((s) => (s.distance = 40_000));
    const d = deps({
      'api.brightsky.dev': json,
      'historical-forecast-api.open-meteo.com': fixture('openmeteo-historical-berlin.json'),
    });
    const o = await loadObservation(d, berlin, DATE, 'Europe/Berlin', 24);
    expect(o.kind).toBe('analyse');
    expect(o.notice).toMatch(/40 km entfernt.*Modellanalyse/);
  });

  it('TC-08.3 Bright Sky nicht erreichbar (503) → Modellanalyse mit Hinweis', async () => {
    const d = deps({
      'api.brightsky.dev': () => jsonResponse({}, 503),
      'historical-forecast-api.open-meteo.com': fixture('openmeteo-historical-berlin.json'),
    });
    const o = await loadObservation(d, berlin, DATE, 'Europe/Berlin', 24);
    expect(o.kind).toBe('analyse');
    expect(o.notice).toMatch(/Messdaten sind gerade nicht verfügbar/);
    expect(o.hoursWithData).toBe(24);
  });

  it('zu wenige Stunden (unter 20) → Modellanalyse', async () => {
    const json = fixture<Bs>('brightsky-weather-berlin.json');
    for (let i = 0; i < 6; i++) json.weather[i]!.temperature = null;
    const d = deps({
      'api.brightsky.dev': json,
      'historical-forecast-api.open-meteo.com': fixture('openmeteo-historical-berlin.json'),
    });
    const o = await loadObservation(d, berlin, DATE, 'Europe/Berlin', 24);
    expect(o.kind).toBe('analyse');
    expect(o.notice).toMatch(/18 von 24/);
  });

  it('keine Station gefunden → Modellanalyse', async () => {
    const d = deps({
      'api.brightsky.dev': { weather: [], sources: [] },
      'historical-forecast-api.open-meteo.com': fixture('openmeteo-historical-berlin.json'),
    });
    const o = await loadObservation(d, berlin, DATE, 'Europe/Berlin', 24);
    expect(o.kind).toBe('analyse');
    expect(o.notice).toMatch(/Keine Messstation/);
  });

  it('TC-08.5 manuell „Modellanalyse“ → Bright Sky wird nicht gefragt', async () => {
    const d = deps({
      'historical-forecast-api.open-meteo.com': fixture('openmeteo-historical-berlin.json'),
    });
    const o = await loadObservation(d, berlin, DATE, 'Europe/Berlin', 24, 'analyse');
    expect(o.kind).toBe('analyse');
    expect(o.notice).toBeNull();
    expect(d.calls.every((c) => !c.includes('brightsky'))).toBe(true);
  });

  it('manuell „Messstation“: auch weit entfernte Station wird genommen', async () => {
    const json = fixture<Bs>('brightsky-weather-berlin.json');
    json.sources.forEach((s) => (s.distance = 40_000));
    const d = deps({ 'api.brightsky.dev': json });
    const o = await loadObservation(d, berlin, DATE, 'Europe/Berlin', 24, 'station');
    expect(o.kind).toBe('station');
  });

  it('manuell „Messstation“ ohne Station → Fehler', async () => {
    const d = deps({ 'api.brightsky.dev': { weather: [], sources: [] } });
    await expect(loadObservation(d, berlin, DATE, 'Europe/Berlin', 24, 'station')).rejects.toThrow(
      /Keine Messstation/,
    );
  });
});
