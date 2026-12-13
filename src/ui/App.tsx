import { useMemo, useState } from 'react';
import { ladeLetztenStandort, speichereLetztenStandort, type Standort } from '../core/standort';
import { browserDienste, type Dienste } from './dienste';
import { StandortAuswahl } from './standort/StandortAuswahl';
import { VorhersageAnsicht } from './vorhersage/VorhersageAnsicht';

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
        <VorhersageAnsicht dienste={dienste} standort={standort} />
      </main>
    </div>
  );
}
