import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bereinigeSnapshots, speichereSnapshot } from '../core/snapshots';
import { parseForecast } from '../core/vorhersage';
import { indexedDbSnapshotSpeicher } from './snapshotDb';

const V = parseForecast(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../tests/fixtures/open-meteo/forecast-berlin-7d.json'),
      'utf8',
    ),
  ),
);
const BERLIN = { breite: 52.52, laenge: 13.405 };
const JETZT = Date.UTC(2026, 11, 12, 14, 30);

describe('IndexedDB-Speicher (fake-indexeddb)', () => {
  it('TC-11.1: 2 Abrufe innerhalb von 10 min → 1 Snapshot', async () => {
    const sp = indexedDbSnapshotSpeicher(new IDBFactory());
    await speichereSnapshot(sp, BERLIN, 'best_match', V, JETZT);
    await speichereSnapshot(sp, BERLIN, 'best_match', V, JETZT + 10 * 60_000);
    const alle = await sp.alle();
    expect(alle).toHaveLength(1);
    expect(alle[0]!.stunden).toHaveLength(48);
  });

  it('TC-11.2: 31 Tage alter Snapshot wird gelöscht; Daten bleiben über neue Verbindungen', async () => {
    const idb = new IDBFactory();
    await speichereSnapshot(indexedDbSnapshotSpeicher(idb), BERLIN, 'best_match', V, JETZT);
    const sp = indexedDbSnapshotSpeicher(idb);
    expect(await sp.alle()).toHaveLength(1);
    expect(await bereinigeSnapshots(sp, JETZT + 31 * 86_400_000)).toBe(1);
    expect(await indexedDbSnapshotSpeicher(idb).alle()).toEqual([]);
  });
});
