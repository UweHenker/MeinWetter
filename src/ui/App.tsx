import { useMemo, useState } from 'react';
import { formatNumber } from '../core/format';
import { ladeLetztenStandort, speichereLetztenStandort, type Standort } from '../core/standort';
import { browserDienste, type Dienste } from './dienste';
import { StandortAuswahl } from './standort/StandortAuswahl';

export function App({ dienste: vorgegeben }: { dienste?: Dienste } = {}) {
  const dienste = useMemo(() => vorgegeben ?? browserDienste(), [vorgegeben]);
  const [standort, setStandort] = useState<Standort | null>(() =>
    ladeLetztenStandort(dienste.speicher),
  );

  function waehle(s: Standort) {
    setStandort(s);
    speichereLetztenStandort(dienste.speicher, s);
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>MeinWetter</h1>
        <p className="tagline">Vorhersage und Rückblick: Wie gut war die Vorhersage von gestern?</p>
      </header>
      <main>
        <StandortAuswahl dienste={dienste} aktiv={standort} onWaehle={waehle} />
        <section aria-labelledby="status-heading" className="card">
          <h2 id="status-heading">Im Aufbau</h2>
          <p>
            Version {formatNumber(0.1, 1)} · Vorhersage und Rückblick folgen in den nächsten
            Meilensteinen.
          </p>
        </section>
      </main>
    </div>
  );
}
