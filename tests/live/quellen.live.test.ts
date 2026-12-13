import { describe, expect, it } from 'vitest';
import { createHttpClient } from '../../src/core/http/client';
import { brightSkyAntwortSchema, openMeteoAntwortSchema } from '../../src/core/schemas';
import { ladeGenauigkeit } from '../../src/core/genauigkeit';
import { fetchObservations } from '../../src/core/istWetter';
import { alsStunden, fetchPastForecast } from '../../src/core/vorhersageVonGestern';

/**
 * Integrationstests gegen die echten APIs (`npm run test:live`). Laufen nacheinander und
 * selten, damit das freie Kontingent von Open-Meteo geschont wird. In der Cloud-Umgebung
 * kann Open-Meteo wegen geteilter Ausgangs-IPs mit 429 antworten (siehe ADR 001).
 */
const http = createHttpClient({ fetch: (url, init) => fetch(url, init), minIntervalMs: 1000 });

function gestern(timeZone: string): string {
  const heute = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
  const d = new Date(`${heute}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

describe('Live: Datenquellen', () => {
  it('TC-02.1 Previous Runs, Berlin, gestern: 24 Werte temperature_2m_previous_day1', async () => {
    const tag = gestern('Europe/Berlin');
    const url =
      'https://previous-runs-api.open-meteo.com/v1/forecast?latitude=52.52&longitude=13.405' +
      `&hourly=temperature_2m_previous_day1&start_date=${tag}&end_date=${tag}&timezone=auto`;
    const a = openMeteoAntwortSchema.parse(await http.getJson(url));
    const werte = a.hourly?.temperature_2m_previous_day1 ?? [];
    expect(werte).toHaveLength(24);
    expect(werte.every((w) => w !== null)).toBe(true);
  });

  it('TC-02.2 Bright Sky, Berlin, gestern: ≥ 24 Stundenwerte mit Station', async () => {
    const tag = gestern('Europe/Berlin');
    const url = `https://api.brightsky.dev/weather?lat=52.52&lon=13.405&date=${tag}&tz=Europe/Berlin`;
    const a = brightSkyAntwortSchema.parse(await http.getJson(url));
    expect(a.weather.length).toBeGreaterThanOrEqual(24);
    expect(a.sources.length).toBeGreaterThan(0);
  });

  it('TC-02.3 Bright Sky, Wien: Station ohne DWD-Kennung', async () => {
    const tag = gestern('Europe/Vienna');
    const url = `https://api.brightsky.dev/weather?lat=48.2082&lon=16.3738&date=${tag}&tz=Europe/Vienna`;
    const a = brightSkyAntwortSchema.parse(await http.getJson(url));
    for (const s of a.sources) expect(s.dwd_station_id).toBeNull();
  });

  it('MW-07 fetchPastForecast, Berlin, gestern, ICON-D2, Vorlauf 1: 24 vollständige Stunden', async () => {
    const v = await fetchPastForecast(
      http,
      { breite: 52.52, laenge: 13.405 },
      gestern('Europe/Berlin'),
      1,
      {
        modell: 'icon_d2',
        zeitzone: 'Europe/Berlin',
      },
    );
    const stunden = alsStunden(v.werte);
    expect(stunden).toHaveLength(24);
    expect(stunden.every((s) => s.temperatur !== null && s.boe !== null)).toBe(true);
  });

  it('MW-08 fetchObservations, Berlin, gestern: DWD-Station', async () => {
    const i = await fetchObservations(
      http,
      { breite: 52.52, laenge: 13.405 },
      gestern('Europe/Berlin'),
      {
        zeitzone: 'Europe/Berlin',
      },
    );
    expect(i.quelle).toBe('dwd');
    expect(i.station?.entfernungKm).toBeLessThan(25);
  });

  it('MW-12 ladeGenauigkeit, Berlin, 7 Tage, 3 Modelle: Modell-Zusatz an den Variablen', async () => {
    const g = await ladeGenauigkeit(
      http,
      { breite: 52.52, laenge: 13.405 },
      {
        zeitraum: 7,
        zeitzone: 'Europe/Berlin',
        modelle: ['icon_d2', 'ecmwf_ifs025', 'gfs_seamless'],
      },
    );
    expect(g.abrufe).toBeLessThanOrEqual(3);
    for (const m of g.rangliste) expect(m.tage).toBeGreaterThanOrEqual(6);
  });
});
