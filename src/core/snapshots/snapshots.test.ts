import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseForecast } from '../vorhersage';
import {
  bereinigeSnapshots,
  erstelleSnapshot,
  snapshotsAlsCsv,
  snapshotsAlsJson,
  snapshotsFuerTag,
  snapshotSpeicherImArbeitsspeicher,
  snapshotZeitreihe,
  speichereSnapshot,
  type SnapshotSpeicher,
} from '.';

const V = parseForecast(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../tests/fixtures/open-meteo/forecast-berlin-7d.json'),
      'utf8',
    ),
  ),
);
const BERLIN = { breite: 52.52, laenge: 13.405 };
/** 12.12.2026, 15:30 Uhr in Berlin. */
const JETZT = Date.UTC(2026, 11, 12, 14, 30);
const MIN = 60_000;

describe('Snapshots (MW-11)', () => {
  it('Snapshot enthält die nächsten 48 Stunden', () => {
    const s = erstelleSnapshot(BERLIN, 'best_match', V, JETZT);
    expect(s.stunden).toHaveLength(48);
    expect(s.stunden[0]!.lokal).toBe('2026-12-12T15:00');
    expect(s.ort).toBe('52.5200,13.4050');
    expect(s.zeitzone).toBe('Europe/Berlin');
  });

  it('TC-11.1: 2 Abrufe innerhalb von 10 min → 1 Snapshot', async () => {
    const sp = snapshotSpeicherImArbeitsspeicher();
    expect(await speichereSnapshot(sp, BERLIN, 'best_match', V, JETZT)).toBe(true);
    expect(await speichereSnapshot(sp, BERLIN, 'best_match', V, JETZT + 10 * MIN)).toBe(false);
    expect(await sp.alle()).toHaveLength(1);
    // Anderes Modell oder eine Stunde später: neuer Snapshot.
    expect(await speichereSnapshot(sp, BERLIN, 'icon_d2', V, JETZT + 10 * MIN)).toBe(true);
    expect(await speichereSnapshot(sp, BERLIN, 'best_match', V, JETZT + 60 * MIN)).toBe(true);
    expect(await sp.alle()).toHaveLength(3);
  });

  it('TC-11.2: Snapshot 31 Tage alt wird beim Start gelöscht, 29 Tage bleibt', async () => {
    const sp = snapshotSpeicherImArbeitsspeicher();
    await sp.speichere(erstelleSnapshot(BERLIN, 'best_match', V, JETZT - 31 * 86_400_000));
    await sp.speichere(erstelleSnapshot(BERLIN, 'best_match', V, JETZT - 29 * 86_400_000));
    expect(await bereinigeSnapshots(sp, JETZT)).toBe(1);
    expect(await sp.alle()).toHaveLength(1);
    expect(await bereinigeSnapshots(sp, JETZT)).toBe(0);
  });

  it('TC-11.4: CSV-Export von 2 Snapshots × 48 h → Kopfzeile + 96 Datenzeilen', async () => {
    const a = erstelleSnapshot(BERLIN, 'best_match', V, JETZT);
    const b = erstelleSnapshot(BERLIN, 'icon_d2', V, JETZT);
    const zeilen = snapshotsAlsCsv([a, b]).trimEnd().split('\n');
    expect(zeilen).toHaveLength(97);
    expect(zeilen[0]).toBe(
      'abgerufen_utc,modell,breite,laenge,zeitzone,zeit_utc,ortszeit,temperatur_c,niederschlag_mm,wind_kmh,boe_kmh',
    );
    expect(zeilen[1]).toMatch(/^2026-12-12T14:30:00.000Z,best_match,52.52,13.405,Europe\/Berlin,/);
    const json = JSON.parse(snapshotsAlsJson([a, b])) as { snapshots: unknown[] };
    expect(json.snapshots).toHaveLength(2);
  });

  it('fehlende Werte bleiben in der CSV leer, nicht 0', () => {
    const s = erstelleSnapshot(BERLIN, 'best_match', V, JETZT);
    s.stunden = [{ ...s.stunden[0]!, temperatur: null }];
    expect(snapshotsAlsCsv([s]).split('\n')[1]).toMatch(/,2026-12-12T15:00,,/);
  });

  it('Snapshots für einen Tag: nur passender Ort, Stunden des Tages, neueste zuerst', () => {
    const frueh = erstelleSnapshot(BERLIN, 'best_match', V, JETZT);
    const spaet = erstelleSnapshot(BERLIN, 'icon_d2', V, JETZT + 2 * 3_600_000);
    const woanders = erstelleSnapshot({ breite: 48.1, laenge: 11.6 }, 'best_match', V, JETZT);
    const alle = [frueh, spaet, woanders];
    expect(snapshotsFuerTag(alle, BERLIN, '2026-12-13').map((s) => s.modell)).toEqual([
      'icon_d2',
      'best_match',
    ]);
    expect(snapshotsFuerTag(alle, BERLIN, '2026-12-15')).toEqual([]);
    // Abgerufen am 12.12.: zählt nicht als Vorhersage für den 11.12.
    expect(snapshotsFuerTag(alle, BERLIN, '2026-12-11')).toEqual([]);
    const reihe = snapshotZeitreihe(frueh, '2026-12-13');
    expect(reihe).toHaveLength(24 * 4);
    expect(reihe[0]).toMatchObject({ lokal: '2026-12-13T00:00', variable: 'temperatur' });
  });

  it('Speicherfehler werden geschluckt', async () => {
    const kaputt: SnapshotSpeicher = {
      alle: () => Promise.reject(new Error('x')),
      speichere: () => Promise.reject(new Error('x')),
      loesche: () => Promise.reject(new Error('x')),
    };
    expect(await speichereSnapshot(kaputt, BERLIN, 'best_match', V, JETZT)).toBe(false);
    expect(await bereinigeSnapshots(kaputt, JETZT)).toBe(0);
  });

  it('ohne Stunden wird nichts gespeichert', async () => {
    const sp = snapshotSpeicherImArbeitsspeicher();
    const leer = { ...V, stunden: [] };
    expect(await speichereSnapshot(sp, BERLIN, 'best_match', leer, JETZT)).toBe(false);
  });
});
