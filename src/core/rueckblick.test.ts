import { describe, expect, it } from 'vitest';
import { fakeFetch, fixture } from '../../tests/helpers/fixtures';
import { JsonClient } from './http';
import { OpenMeteo } from './openmeteo';
import { loadReview } from './rueckblick';
import { hourlyDeviation, metrics } from './vergleich';

describe('Rückblick laden (MW-07 + MW-08 + MW-09)', () => {
  it('echte Daten Berlin 13.12.2026: Vorhersage vom Vortag gegen DWD-Station', async () => {
    const f = fakeFetch({
      'previous-runs-api.open-meteo.com': fixture('openmeteo-previous-runs-berlin.json'),
      'api.brightsky.dev': fixture('brightsky-weather-berlin.json'),
    });
    const client = new JsonClient(f);
    const r = await loadReview(
      { client, openMeteo: new OpenMeteo(client) },
      { latitude: 52.52, longitude: 13.405 },
      '2026-12-13',
      1,
      'best_match',
      'auto',
    );
    expect(r.timezone).toBe('Europe/Berlin');
    expect(r.hoursExpected).toBe(24);
    expect(r.observation.kind).toBe('station');
    expect(f.calls[1]).toContain('tz=Europe%2FBerlin');
    const m = metrics(hourlyDeviation(r.forecast.temperature, r.observation.series.temperature))!;
    expect(m.n).toBe(24);
    expect(m.missing).toBe(0);
    expect(m.mae).toBeGreaterThan(0);
    expect(m.mae).toBeLessThan(3);
  });
});
