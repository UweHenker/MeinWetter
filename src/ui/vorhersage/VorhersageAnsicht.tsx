import { useEffect, useId, useState } from 'react';
import { formatNumber } from '../../core/format';
import type { Standort } from '../../core/standort';
import { lokalesDatum } from '../../core/vergleich';
import {
  fetchForecast,
  himmelsrichtung,
  modellName,
  stundenAbJetzt,
  tagesname,
  uhrzeit,
  type Vorhersage,
  type VorhersageStunde,
} from '../../core/vorhersage';
import { wetterbild } from '../../core/wettercode';
import type { Dienste } from '../dienste';
import { Diagramm } from './Diagramm';

interface Props {
  dienste: Dienste;
  standort: Standort | null;
  /** Open-Meteo-Modell; ohne Angabe automatische Wahl (MW-06 macht es wählbar). */
  modell?: string;
}

type Ergebnis =
  | { schluessel: string; art: 'daten'; vorhersage: Vorhersage; jetzt: number }
  | { schluessel: string; art: 'fehler'; meldung: string };

/** Vorhersage-Ansicht (MW-05): Jetzt, 48 Stunden mit Diagramm, 7 Tage, Quellenangabe. */
export function VorhersageAnsicht({ dienste, standort, modell }: Props) {
  const id = useId();
  const [versuch, setVersuch] = useState(0);
  const [ergebnis, setErgebnis] = useState<Ergebnis | null>(null);

  const schluessel = standort
    ? `${standort.breite},${standort.laenge},${modell ?? ''}#${versuch}`
    : null;

  useEffect(() => {
    if (!standort || !schluessel) return;
    let aktuell = true;
    fetchForecast(dienste.http, standort, { modell }).then(
      (vorhersage) => {
        if (aktuell) setErgebnis({ schluessel, art: 'daten', vorhersage, jetzt: Date.now() });
      },
      (e: unknown) => {
        if (!aktuell) return;
        const meldung = e instanceof Error ? e.message : 'Die Vorhersage ist nicht verfügbar.';
        setErgebnis({ schluessel, art: 'fehler', meldung });
      },
    );
    return () => {
      aktuell = false;
    };
    // `standort` steckt vollständig im Schlüssel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schluessel, dienste.http]);

  const titel = <h2 id={`${id}-titel`}>Vorhersage</h2>;

  let inhalt;
  if (!standort) {
    inhalt = <p className="hinweis">Bitte zuerst einen Standort wählen.</p>;
  } else if (!ergebnis || ergebnis.schluessel !== schluessel) {
    inhalt = (
      <p role="status" className="laden" data-testid="laden">
        <span className="kreisel" aria-hidden="true" /> Vorhersage wird geladen …
      </p>
    );
  } else if (ergebnis.art === 'fehler') {
    inhalt = (
      <div className="fehlerbox">
        <p role="alert" className="fehler">
          {ergebnis.meldung}
        </p>
        <button type="button" className="knopf" onClick={() => setVersuch((n) => n + 1)}>
          Erneut versuchen
        </button>
      </div>
    );
  } else {
    inhalt = <Daten v={ergebnis.vorhersage} jetzt={ergebnis.jetzt} id={id} />;
  }

  return (
    <section aria-labelledby={`${id}-titel`} className="card vorhersage">
      {titel}
      {inhalt}
      <p className="quelle">
        Wetterdaten: <a href="https://open-meteo.com/">Open-Meteo.com</a> (
        <a href="https://creativecommons.org/licenses/by/4.0/deed.de">CC BY 4.0</a>) · Modell:{' '}
        <span data-testid="modell">{modellName(modell)}</span>
      </p>
    </section>
  );
}

function Daten({ v, jetzt, id }: { v: Vorhersage; jetzt: number; id: string }) {
  const stunden = stundenAbJetzt(v, jetzt, 48);
  const jetztStunde = stunden[0];
  if (!jetztStunde)
    return <p className="hinweis">Für diesen Ort liegen keine Vorhersagedaten vor.</p>;
  const heute = lokalesDatum(jetzt, v.zeitzone);

  return (
    <>
      <Jetzt s={jetztStunde} />

      <h3 id={`${id}-stunden`}>Nächste 48 Stunden</h3>
      <Diagramm stunden={stunden} />
      <ol className="stundenleiste" aria-labelledby={`${id}-stunden`} tabIndex={0}>
        {stunden.map((s) => {
          const bild = wetterbild(s.wettercode);
          return (
            <li key={s.zeit} className="stunde" data-testid="stunde">
              <span className="zeit">{uhrzeit(s.lokal)}</span>
              <span className="symbol" role="img" aria-label={bild.text}>
                {bild.symbol}
              </span>
              <span className="temp">{grad(s.temperatur)}°</span>
              <span className="nass">{formatNumber(s.niederschlag, 1)} mm</span>
              <span className="wkt">{formatNumber(s.niederschlagWahrscheinlichkeit, 0)} %</span>
            </li>
          );
        })}
      </ol>

      <h3 id={`${id}-tage`}>{v.tage.length} Tage</h3>
      <ul className="tagesliste" aria-labelledby={`${id}-tage`}>
        {v.tage.map((t) => {
          const bild = wetterbild(t.wettercode);
          return (
            <li key={t.datum} className="tag" data-testid="tag">
              <span className="tagname">{tagesname(t.datum, heute)}</span>
              <span className="symbol" role="img" aria-label={bild.text}>
                {bild.symbol}
              </span>
              <span className="temps">
                <span className="tmax" aria-label="Höchsttemperatur">
                  {grad(t.tmax)}°
                </span>{' '}
                <span className="tmin" aria-label="Tiefsttemperatur">
                  {grad(t.tmin)}°
                </span>
              </span>
              <span className="nass">
                {formatNumber(t.niederschlagSumme, 1)} mm ·{' '}
                {formatNumber(t.niederschlagWahrscheinlichkeit, 0)} %
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Jetzt({ s }: { s: VorhersageStunde }) {
  const bild = wetterbild(s.wettercode);
  const richtung = himmelsrichtung(s.windrichtung);
  return (
    <div className="jetzt" data-testid="jetzt">
      <span className="jetzt-symbol" role="img" aria-label={bild.text}>
        {bild.symbol}
      </span>
      <div>
        <p className="jetzt-temp">{formatNumber(s.temperatur, 1)} °C</p>
        <p className="jetzt-text">
          {bild.text} · gefühlt {formatNumber(s.gefuehlt, 1)} °C
        </p>
      </div>
      <dl className="jetzt-werte">
        <div>
          <dt>Wind</dt>
          <dd>
            {formatNumber(s.wind, 0)} km/h{richtung ? ` aus ${richtung}` : ''}, Böen{' '}
            {formatNumber(s.boeen, 0)} km/h
          </dd>
        </div>
        <div>
          <dt>Niederschlag</dt>
          <dd>
            {formatNumber(s.niederschlag, 1)} mm (
            {formatNumber(s.niederschlagWahrscheinlichkeit, 0)} %)
          </dd>
        </div>
        <div>
          <dt>Stand</dt>
          <dd>{uhrzeit(s.lokal)} Uhr Ortszeit</dd>
        </div>
      </dl>
    </div>
  );
}

/** Ganze Grad ohne „-0“ (−0,4 °C wird als 0° angezeigt). */
function grad(t: number | null): string {
  return formatNumber(t === null ? null : Math.round(t) + 0, 0);
}
