import { lokalesDatum } from '../vergleich/zeit';
import type { Wert } from '../vergleich/kennzahlen';
import { stundenAbJetzt } from '../vorhersage/ansicht';
import type { Koordinaten, Vorhersage } from '../vorhersage/client';
import { EINHEITEN, GROESSEN, type Groesse, type ZeitreihenWert } from '../zeitreihe';

/**
 * Eigene Vorhersage-Snapshots (MW-11): Was hat die App selbst angezeigt?
 *
 * Nach einem Abruf wird gespeichert, was die Vorhersage für die nächsten 48 Stunden sagte,
 * höchstens einmal pro Stunde je Standort und Modell. Snapshots älter als 30 Tage werden
 * beim Start gelöscht. Der Speicher (im Browser IndexedDB) wird injiziert, damit `src/core`
 * frei von Browser-APIs bleibt.
 */
export const SNAPSHOT_STUNDEN = 48;
export const SNAPSHOT_ABSTAND_MS = 60 * 60_000;
export const SNAPSHOT_AUFBEWAHRUNG_TAGE = 30;
const TAG_MS = 86_400_000;

export interface SnapshotStunde {
  zeit: number;
  lokal: string;
  temperatur: Wert;
  niederschlag: Wert;
  wind: Wert;
  boe: Wert;
}

export interface Snapshot {
  /** `ort|modell|abgerufen` */
  id: string;
  /** Koordinaten auf 4 Stellen, z. B. `52.5200,13.4050`. */
  ort: string;
  breite: number;
  laenge: number;
  modell: string;
  /** Zeitpunkt des Abrufs in ms (UTC). */
  abgerufen: number;
  zeitzone: string;
  stunden: SnapshotStunde[];
}

/** Asynchroner Speicher für Snapshots (IndexedDB im Browser, Map in Tests). */
export interface SnapshotSpeicher {
  alle(): Promise<Snapshot[]>;
  speichere(s: Snapshot): Promise<void>;
  loesche(ids: readonly string[]): Promise<void>;
}

export function ortSchluessel(o: Koordinaten): string {
  return `${o.breite.toFixed(4)},${o.laenge.toFixed(4)}`;
}

/** Baut einen Snapshot aus den nächsten 48 Stunden der Vorhersage. */
export function erstelleSnapshot(
  ort: Koordinaten,
  modell: string,
  v: Vorhersage,
  jetzt: number,
): Snapshot {
  const ortKey = ortSchluessel(ort);
  return {
    id: `${ortKey}|${modell}|${jetzt}`,
    ort: ortKey,
    breite: Number(ort.breite.toFixed(4)),
    laenge: Number(ort.laenge.toFixed(4)),
    modell,
    abgerufen: jetzt,
    zeitzone: v.zeitzone,
    stunden: stundenAbJetzt(v, jetzt, SNAPSHOT_STUNDEN).map((s) => ({
      zeit: s.zeit,
      lokal: s.lokal,
      temperatur: s.temperatur,
      niederschlag: s.niederschlag,
      wind: s.wind,
      boe: s.boeen,
    })),
  };
}

/**
 * Speichert einen Snapshot, wenn der letzte für denselben Ort und dasselbe Modell mindestens
 * eine Stunde alt ist. Liefert `true`, wenn gespeichert wurde. Fehler des Speichers werden
 * geschluckt (Snapshots sind eine Zusatzfunktion).
 */
export async function speichereSnapshot(
  sp: SnapshotSpeicher,
  ort: Koordinaten,
  modell: string,
  v: Vorhersage,
  jetzt: number,
): Promise<boolean> {
  try {
    const s = erstelleSnapshot(ort, modell, v, jetzt);
    if (s.stunden.length === 0) return false;
    const vorhanden = await sp.alle();
    const zuFrueh = vorhanden.some(
      (x) =>
        x.ort === s.ort &&
        x.modell === modell &&
        Math.abs(jetzt - x.abgerufen) < SNAPSHOT_ABSTAND_MS,
    );
    if (zuFrueh) return false;
    await sp.speichere(s);
    return true;
  } catch {
    return false;
  }
}

/** Löscht Snapshots, die älter als 30 Tage sind; liefert die Anzahl. */
export async function bereinigeSnapshots(sp: SnapshotSpeicher, jetzt: number): Promise<number> {
  try {
    const grenze = jetzt - SNAPSHOT_AUFBEWAHRUNG_TAGE * TAG_MS;
    const alt = (await sp.alle()).filter((s) => s.abgerufen < grenze).map((s) => s.id);
    if (alt.length) await sp.loesche(alt);
    return alt.length;
  } catch {
    return 0;
  }
}

/**
 * Snapshots für einen Ort, die Stunden des Tages `datum` (Ortszeit) enthalten und vor dem
 * Ende dieses Tages abgerufen wurden; neueste zuerst.
 */
export function snapshotsFuerTag(
  alle: readonly Snapshot[],
  ort: Koordinaten,
  datum: string,
): Snapshot[] {
  const key = ortSchluessel(ort);
  return alle
    .filter(
      (s) =>
        s.ort === key &&
        s.stunden.some((h) => h.lokal.slice(0, 10) === datum) &&
        lokalesDatum(s.abgerufen, s.zeitzone) <= datum,
    )
    .sort((a, b) => b.abgerufen - a.abgerufen);
}

/** Stunden des Tages aus einem Snapshot als normalisierte Zeitreihe (wie MW-07). */
export function snapshotZeitreihe(s: Snapshot, datum: string): ZeitreihenWert[] {
  return s.stunden
    .filter((h) => h.lokal.slice(0, 10) === datum)
    .flatMap((h) =>
      GROESSEN.map((g: Groesse) => ({
        zeit: h.zeit,
        lokal: h.lokal,
        variable: g,
        wert: h[g],
        einheit: EINHEITEN[g],
      })),
    );
}

const CSV_KOPF = [
  'abgerufen_utc',
  'modell',
  'breite',
  'laenge',
  'zeitzone',
  'zeit_utc',
  'ortszeit',
  'temperatur_c',
  'niederschlag_mm',
  'wind_kmh',
  'boe_kmh',
];

const csvWert = (v: Wert) => (v === null ? '' : String(v));

/** CSV mit Kopfzeile, eine Zeile je Snapshot-Stunde. Fehlende Werte bleiben leer, nie 0. */
export function snapshotsAlsCsv(snapshots: readonly Snapshot[]): string {
  const zeilen = [CSV_KOPF.join(',')];
  for (const s of snapshots) {
    const kopf = [new Date(s.abgerufen).toISOString(), s.modell, s.breite, s.laenge, s.zeitzone];
    for (const h of s.stunden) {
      zeilen.push(
        [
          ...kopf,
          new Date(h.zeit).toISOString(),
          h.lokal,
          csvWert(h.temperatur),
          csvWert(h.niederschlag),
          csvWert(h.wind),
          csvWert(h.boe),
        ].join(','),
      );
    }
  }
  return zeilen.join('\n') + '\n';
}

export function snapshotsAlsJson(snapshots: readonly Snapshot[]): string {
  return JSON.stringify({ format: 'meinwetter-snapshots', version: 1, snapshots }, null, 2);
}

/** Einfacher Speicher im Arbeitsspeicher (Tests, Fallback ohne IndexedDB). */
export function snapshotSpeicherImArbeitsspeicher(): SnapshotSpeicher {
  const daten = new Map<string, Snapshot>();
  return {
    alle: async () => [...daten.values()],
    speichere: async (s) => void daten.set(s.id, s),
    loesche: async (ids) => ids.forEach((id) => daten.delete(id)),
  };
}
