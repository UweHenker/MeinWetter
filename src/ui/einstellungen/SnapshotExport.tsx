import { useEffect, useId, useState } from 'react';
import {
  SNAPSHOT_AUFBEWAHRUNG_TAGE,
  snapshotsAlsCsv,
  snapshotsAlsJson,
  type SnapshotSpeicher,
} from '../../core/snapshots';

function herunterladen(inhalt: string, name: string, typ: string) {
  const url = URL.createObjectURL(new Blob([inhalt], { type: typ }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Eigene gespeicherte Vorhersagen (MW-11): Anzahl und Export als CSV oder JSON. */
export function SnapshotExport({ speicher }: { speicher: SnapshotSpeicher }) {
  const id = useId();
  const [anzahl, setAnzahl] = useState<number | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);

  useEffect(() => {
    let aktuell = true;
    speicher.alle().then(
      (a) => aktuell && setAnzahl(a.length),
      () => aktuell && setAnzahl(0),
    );
    return () => {
      aktuell = false;
    };
  }, [speicher]);

  async function exportiere(art: 'csv' | 'json') {
    try {
      const alle = (await speicher.alle()).sort((a, b) => a.abgerufen - b.abgerufen);
      setAnzahl(alle.length);
      const datum = new Date().toISOString().slice(0, 10);
      if (art === 'csv') {
        herunterladen(snapshotsAlsCsv(alle), `meinwetter-snapshots-${datum}.csv`, 'text/csv');
      } else {
        herunterladen(
          snapshotsAlsJson(alle),
          `meinwetter-snapshots-${datum}.json`,
          'application/json',
        );
      }
      setMeldung(`${alle.length} Snapshots exportiert.`);
    } catch {
      setMeldung('Export fehlgeschlagen.');
    }
  }

  return (
    <section aria-labelledby={`${id}-titel`} className="card snapshots">
      <h2 id={`${id}-titel`}>Meine gespeicherten Vorhersagen</h2>
      <p className="hinweis" data-testid="snapshot-anzahl">
        {anzahl === null ? 'Wird gezählt …' : `${anzahl} gespeichert`} · höchstens eine pro Stunde
        je Ort und Modell, jeweils 48 Stunden, gelöscht nach {SNAPSHOT_AUFBEWAHRUNG_TAGE} Tagen. Im
        Rückblick als Quelle „Meine gespeicherte Vorhersage“ wählbar.
      </p>
      <div className="knopfreihe">
        <button type="button" className="knopf" onClick={() => void exportiere('csv')}>
          Als CSV exportieren
        </button>
        <button type="button" className="knopf" onClick={() => void exportiere('json')}>
          Als JSON exportieren
        </button>
      </div>
      {meldung && (
        <p role="status" className="hinweis">
          {meldung}
        </p>
      )}
    </section>
  );
}
