import { useEffect, useMemo, useState } from 'react';
import {
  ladeEinstellungen,
  speichereEinstellungen,
  type Einstellungen,
} from '../core/einstellungen';
import { ladeLetztenStandort, speichereLetztenStandort, type Standort } from '../core/standort';
import { bereinigeSnapshots } from '../core/snapshots';
import { browserDienste, type Dienste } from './dienste';
import { SnapshotExport } from './einstellungen/SnapshotExport';
import { EinstellungenAuswahl } from './einstellungen/EinstellungenAuswahl';
import { Genauigkeit } from './genauigkeit/Genauigkeit';
import { Info, VERSION } from './info/Info';
import { Rueckblick } from './rueckblick/Rueckblick';
import { SEITEN, usePfad, type Pfad } from './router';
import { StandortAuswahl } from './standort/StandortAuswahl';
import { VorhersageAnsicht } from './vorhersage/VorhersageAnsicht';

export function App({ dienste: vorgegeben }: { dienste?: Dienste } = {}) {
  const dienste = useMemo(() => vorgegeben ?? browserDienste(), [vorgegeben]);
  const [standort, setStandort] = useState<Standort | null>(() =>
    ladeLetztenStandort(dienste.speicher),
  );
  const [pfad, gehe] = usePfad();
  const [einstellungen, setEinstellungen] = useState<Einstellungen>(() =>
    ladeEinstellungen(dienste.speicher),
  );

  // MW-11: Snapshots älter als 30 Tage beim Start löschen.
  useEffect(() => {
    if (dienste.snapshots) void bereinigeSnapshots(dienste.snapshots, Date.now());
  }, [dienste.snapshots]);

  function waehle(s: Standort) {
    setStandort(s);
    speichereLetztenStandort(dienste.speicher, s);
  }

  function aendere(e: Einstellungen) {
    setEinstellungen(e);
    speichereEinstellungen(dienste.speicher, e);
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>MeinWetter</h1>
        <p className="app-version" data-testid="app-version">
          Version {VERSION}
        </p>
        <p className="tagline">Vorhersage und Rückblick: Wie gut war die Vorhersage von gestern?</p>
      </header>
      <nav className="navigation" aria-label="Bereiche">
        {(Object.keys(SEITEN) as Pfad[]).map((p) => (
          <a
            key={p}
            href={p}
            aria-current={p === pfad ? 'page' : undefined}
            onClick={(ev) => {
              if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button !== 0) return;
              ev.preventDefault();
              gehe(p);
            }}
          >
            {SEITEN[p]}
          </a>
        ))}
      </nav>
      <main className={pfad === '/info' ? undefined : 'zweispaltig'}>
        {pfad === '/info' ? (
          <Info />
        ) : (
          <>
            {/* MW-21: Im Querformat stehen Standort und Einstellungen links, die Ansicht rechts. */}
            <div className="seitenleiste">
              <StandortAuswahl dienste={dienste} aktiv={standort} onWaehle={waehle} />
              <div className="seitenleiste-unten">
                <EinstellungenAuswahl einstellungen={einstellungen} onAendern={aendere} />
                {dienste.snapshots && <SnapshotExport speicher={dienste.snapshots} />}
              </div>
            </div>
            <div className="hauptbereich">
              {pfad === '/rueckblick' ? (
                <Rueckblick dienste={dienste} standort={standort} einstellungen={einstellungen} />
              ) : pfad === '/genauigkeit' ? (
                <Genauigkeit dienste={dienste} standort={standort} einstellungen={einstellungen} />
              ) : (
                <VorhersageAnsicht
                  dienste={dienste}
                  standort={standort}
                  einstellungen={einstellungen}
                />
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
