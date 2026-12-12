import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  brightSkyAntwortSchema,
  openMeteoAntwortSchema,
  openMeteoFehlerSchema,
} from '../../src/core/schemas';

const ordner = join(import.meta.dirname, '..', 'fixtures');
const lade = (datei: string): unknown => JSON.parse(readFileSync(join(ordner, datei), 'utf8'));
const dateien = (unterordner: string) =>
  readdirSync(join(ordner, unterordner))
    .filter((d) => d.endsWith('.json'))
    .map((d) => `${unterordner}/${d}`);

// TC-02.4: Alle Fixtures (echte API-Antworten) passen zu den Schemas.
describe('Fixtures gegen Schemas (TC-02.4)', () => {
  it.each(dateien('open-meteo').filter((d) => !d.includes('fehler')))('%s', (datei) => {
    const r = openMeteoAntwortSchema.safeParse(lade(datei));
    expect(r.error?.issues ?? []).toEqual([]);
  });

  it.each(dateien('open-meteo').filter((d) => d.includes('fehler')))('%s', (datei) => {
    expect(openMeteoFehlerSchema.safeParse(lade(datei)).success).toBe(true);
  });

  it.each(dateien('brightsky'))('%s', (datei) => {
    const r = brightSkyAntwortSchema.safeParse(lade(datei));
    expect(r.error?.issues ?? []).toEqual([]);
  });
});

describe('Inhalt der Fixtures', () => {
  it('Previous Runs Berlin: 24 nicht-leere Werte temperature_2m_previous_day1 (TC-02.1)', () => {
    const a = openMeteoAntwortSchema.parse(lade('open-meteo/previous-runs-berlin-2026-12-11.json'));
    const werte = a.hourly?.temperature_2m_previous_day1 ?? [];
    expect(werte).toHaveLength(24);
    expect(werte.every((w) => typeof w === 'number')).toBe(true);
    expect(a.timezone).toBe('Europe/Berlin');
  });

  it('Bright Sky Berlin: ≥ 24 Stundenwerte von DWD-Stationen (TC-02.2)', () => {
    const a = brightSkyAntwortSchema.parse(lade('brightsky/weather-berlin-2026-12-11.json'));
    expect(a.weather.length).toBeGreaterThanOrEqual(24);
    const ids = new Set(a.sources.map((s) => s.id));
    expect(a.weather.every((w) => ids.has(w.source_id))).toBe(true);
    expect(a.sources[0]?.dwd_station_id).not.toBeNull();
  });

  it('Bright Sky Wien: nur SYNOP-Station ohne DWD-Kennung, mit Lücken (TC-02.3)', () => {
    const a = brightSkyAntwortSchema.parse(lade('brightsky/weather-wien-2026-12-11.json'));
    const haupt = a.sources.find((s) => s.id === a.weather[0]?.source_id);
    expect(haupt?.dwd_station_id).toBeNull();
    expect(haupt?.observation_type).toBe('current');
    expect(a.weather.some((w) => w.precipitation === null)).toBe(true);
  });

  it('meldet Arrays mit falscher Länge', () => {
    const r = openMeteoAntwortSchema.safeParse({
      latitude: 1,
      longitude: 2,
      utc_offset_seconds: 0,
      timezone: 'GMT',
      hourly: { time: ['2026-01-01T00:00', '2026-01-01T01:00'], temperature_2m: [1] },
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(['hourly', 'temperature_2m']);
  });
});
