import { describe, expect, it } from 'vitest';
import { fakeFetch, fixture } from '../../tests/helpers/fixtures';
import {
  buildForecastUrl,
  buildGeocodingUrl,
  buildHistoricalUrl,
  buildPreviousRunsUrl,
  OpenMeteo,
  parseForecast,
  parseGeocoding,
  parseHistorical,
  parsePreviousRuns,
} from './openmeteo';

const berlin = { latitude: 52.52, longitude: 13.405 };
const q = (url: string) => new URL(url).searchParams;

describe('Open-Meteo-Client (MW-04, MW-06, MW-07)', () => {
  it('TC-04.2 Vorhersage-URL enthält alle Variablen und timezone=auto', () => {
    const p = q(buildForecastUrl(berlin));
    expect(p.get('latitude')).toBe('52.5200');
    expect(p.get('timezone')).toBe('auto');
    expect(p.get('forecast_days')).toBe('7');
    expect(p.get('hourly')).toContain('temperature_2m');
    expect(p.get('hourly')).toContain('precipitation_probability');
    expect(p.get('daily')).toContain('temperature_2m_max');
    expect(p.has('models')).toBe(false);
    expect(q(buildForecastUrl(berlin, { days: 40 })).get('forecast_days')).toBe('16');
  });

  it('TC-06.1 Modell wird als models= übertragen', () => {
    expect(q(buildForecastUrl(berlin, { model: 'icon_d2' })).get('models')).toBe('icon_d2');
  });

  it('TC-04.1 Fixture Berlin: 168 Stunden, 7 Tage, korrekte Typen', () => {
    const f = parseForecast(fixture('openmeteo-forecast-berlin.json'));
    expect(f.timezone).toBe('Europe/Berlin');
    expect(f.hourly).toHaveLength(168);
    expect(f.daily).toHaveLength(7);
    expect(typeof f.hourly[0]!.temperature).toBe('number');
    expect(f.hourly[0]!.time).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:00$/);
    expect(f.current?.weatherCode).toBe(61);
    expect(f.current?.isDay).toBe(false);
    expect(f.daily[0]!.sunrise).toMatch(/T/);
  });

  it('TC-04.6 Zeiten bleiben in Ortszeit des Standorts (Tokio)', () => {
    const f = parseForecast({
      latitude: 35.7,
      longitude: 139.7,
      timezone: 'Asia/Tokyo',
      hourly: { time: ['2026-12-14T00:00', '2026-12-14T01:00'], temperature_2m: [5, 4] },
      daily: { time: ['2026-12-14'] },
    });
    expect(f.hourly[0]!.time).toBe('2026-12-14T00:00');
    expect(f.current).toBeNull();
  });

  it('wirft bei Antwort ohne Zeitzone', () => {
    expect(() => parseForecast({ hourly: {} })).toThrow(/Zeitzone/);
  });

  it('TC-07.1/07.2 Previous-Runs-URL mit Datum und Vorlauf', () => {
    const p1 = q(buildPreviousRunsUrl(berlin, '2026-12-11', 1));
    expect(p1.get('start_date')).toBe('2026-12-11');
    expect(p1.get('end_date')).toBe('2026-12-11');
    expect(p1.get('hourly')).toBe(
      'temperature_2m_previous_day1,precipitation_previous_day1,wind_speed_10m_previous_day1',
    );
    expect(q(buildPreviousRunsUrl(berlin, '2026-12-11', 2)).get('hourly')).toContain(
      'temperature_2m_previous_day2',
    );
    expect(q(buildPreviousRunsUrl(berlin, '2026-12-11', 1, 'icon_d2')).get('models')).toBe(
      'icon_d2',
    );
  });

  it('TC-07.3 Fixture Previous Runs → 24 Stunden je Variable', () => {
    const r = parsePreviousRuns(fixture('openmeteo-previous-runs-berlin.json'), 1);
    expect(r.timezone).toBe('Europe/Berlin');
    expect(r.series.temperature.times).toHaveLength(24);
    expect(r.series.temperature.values[0]).toBe(0.9);
    expect(r.series.precipitation.values).toHaveLength(24);
    expect(r.series.wind.values.every((v) => typeof v === 'number')).toBe(true);
    const r3 = parsePreviousRuns(fixture('openmeteo-previous-runs-berlin.json'), 3);
    expect(r3.series.temperature.values).toHaveLength(24);
  });

  it('TC-07.4 null bleibt null', () => {
    const json = fixture<{ hourly: Record<string, unknown[]> }>(
      'openmeteo-previous-runs-berlin.json',
    );
    json.hourly.temperature_2m_previous_day1![5] = null;
    const r = parsePreviousRuns(json, 1);
    expect(r.series.temperature.values[5]).toBeNull();
  });

  it('Historical Forecast (Modellanalyse) wird gelesen', () => {
    expect(q(buildHistoricalUrl(berlin, '2026-12-13')).get('hourly')).toBe(
      'temperature_2m,precipitation,wind_speed_10m',
    );
    const r = parseHistorical(fixture('openmeteo-historical-berlin.json'));
    expect(r.series.temperature.values).toHaveLength(24);
  });

  it('TC-03.3 Ortssuche „Münch“ findet München, Bayern, Deutschland', () => {
    expect(q(buildGeocodingUrl(' Münch ')).get('name')).toBe('Münch');
    const r = parseGeocoding(fixture('openmeteo-geocoding-muench.json'));
    expect(r[0]).toMatchObject({
      name: 'München',
      region: 'Bayern',
      country: 'Deutschland',
      timezone: 'Europe/Berlin',
    });
    expect(parseGeocoding({})).toEqual([]);
    expect(parseGeocoding({ results: [null, { name: 'x' }] })).toEqual([]);
  });

  it('OpenMeteo-Klasse nutzt den Cache und kurze Suchbegriffe lösen keinen Request aus', async () => {
    const f = fakeFetch({
      'api.open-meteo.com': fixture('openmeteo-forecast-berlin.json'),
      'geocoding-api.open-meteo.com': fixture('openmeteo-geocoding-muench.json'),
    });
    const om = new OpenMeteo(f);
    await om.forecast(berlin);
    await om.forecast(berlin);
    expect(f.calls).toHaveLength(1);
    expect(await om.search('M')).toEqual([]);
    expect(f.calls).toHaveLength(1);
    expect((await om.search('Münch'))[0]?.name).toBe('München');
  });
});
