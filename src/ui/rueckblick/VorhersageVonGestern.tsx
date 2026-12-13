import { useEffect, useId, useState } from 'react';
import {
  EINHEIT_TEXT,
  imModellgebiet,
  modellInfo,
  modellName,
  STANDARD_EINSTELLUNGEN,
  temperaturIn,
  WIND_STELLEN,
  windIn,
  type Einstellungen,
} from '../../core/einstellungen';
import { formatNumber } from '../../core/format';
import { fetchObservations, mitOrtshoehe, type IstWetter } from '../../core/istWetter';
import type { Standort } from '../../core/standort';
import { lokalesDatum } from '../../core/vergleich';
import { tagesname, uhrzeit } from '../../core/vorhersage';
import {
  alsStunden,
  erlaubteTage,
  fetchPastForecast,
  MAX_VORLAUF,
  MIN_VORLAUF,
  STANDARD_VORLAUF,
  VORLAUF_ERKLAERUNG,
  type VergangeneVorhersage,
} from '../../core/vorhersageVonGestern';
import type { Dienste } from '../dienste';
import { IstQuelle } from './IstQuelle';

interface Props {
  dienste: Dienste;
  standort: Standort | null;
  einstellungen?: Einstellungen;
  /** Aktueller Zeitpunkt (für Tests); Standard `Date.now()` beim ersten Anzeigen. */
  jetzt?: number;
}

type IstErgebnis = { art: 'daten'; ist: IstWetter } | { art: 'fehler'; meldung: string };

type Ergebnis =
  | { schluessel: string; art: 'daten'; v: VergangeneVorhersage; ist: IstErgebnis }
  | { schluessel: string; art: 'fehler'; meldung: string };

const VORLAEUFE = Array.from({ length: MAX_VORLAUF - MIN_VORLAUF + 1 }, (_, i) => MIN_VORLAUF + i);

function geraeteZeitzone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function tagText(datum: string, heute: string): string {
  if (datum === heute) return 'Heute (bis jetzt)';
  if (datum === erlaubteTage(heute)[1]) return 'Gestern';
  return tagesname(datum, heute);
}

/**
 * Vorhersage von gestern (MW-07): Was hat das Modell für einen vergangenen Tag vorhergesagt?
 * Der Vergleich mit dem Ist-Wetter folgt in MW-08 bis MW-10.
 */
export function VorhersageVonGestern({ dienste, standort, einstellungen, jetzt: vorgabe }: Props) {
  const id = useId();
  const [jetzt] = useState(() => vorgabe ?? Date.now());
  const zeitzone = geraeteZeitzone();
  const heute = lokalesDatum(jetzt, zeitzone);
  const tage = erlaubteTage(heute);
  const [datum, setDatum] = useState(tage[1]!);
  const [vorlauf, setVorlauf] = useState(STANDARD_VORLAUF);
  const [versuch, setVersuch] = useState(0);
  const [ergebnis, setErgebnis] = useState<Ergebnis | null>(null);
  const e = einstellungen ?? STANDARD_EINSTELLUNGEN;
  const modell = e.modell;
  const istQuelle = e.istQuelle;
  const imGebiet = standort ? imModellgebiet(modell, standort) : true;

  const schluessel = standort
    ? `${standort.breite},${standort.laenge},${modell},${datum},${vorlauf},${istQuelle}#${versuch}`
    : null;

  useEffect(() => {
    if (!standort || !schluessel || !imGebiet) return;
    let aktuell = true;
    const ist: Promise<IstErgebnis> = fetchObservations(dienste.http, standort, datum, {
      wahl: istQuelle,
      zeitzone,
      jetzt,
    }).then(
      (i): IstErgebnis => ({ art: 'daten', ist: i }),
      (f: unknown): IstErgebnis => ({
        art: 'fehler',
        meldung: f instanceof Error ? f.message : 'Das Ist-Wetter ist nicht verfügbar.',
      }),
    );
    Promise.all([
      fetchPastForecast(dienste.http, standort, datum, vorlauf, { modell, zeitzone, jetzt }),
      ist,
    ]).then(
      ([v, i]) => {
        if (!aktuell) return;
        const mitHoehe: IstErgebnis =
          i.art === 'daten' ? { art: 'daten', ist: mitOrtshoehe(i.ist, v.hoehe) } : i;
        setErgebnis({ schluessel, art: 'daten', v, ist: mitHoehe });
      },
      (fehler: unknown) => {
        if (!aktuell) return;
        const meldung =
          fehler instanceof Error
            ? fehler.message
            : 'Die Vorhersage von gestern ist nicht verfügbar.';
        setErgebnis({ schluessel, art: 'fehler', meldung });
      },
    );
    return () => {
      aktuell = false;
    };
    // Alle Eingaben stecken im Schlüssel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schluessel, imGebiet, dienste.http]);

  let inhalt;
  if (!standort) {
    inhalt = <p className="hinweis">Bitte zuerst einen Standort wählen.</p>;
  } else if (!imGebiet) {
    const info = modellInfo(modell);
    inhalt = (
      <p className="hinweis" role="note" data-testid="gestern-keine-daten">
        Keine Daten für dieses Modell: Der Ort liegt außerhalb des Gebiets von{' '}
        {info?.name ?? 'diesem Modell'}.
      </p>
    );
  } else if (!ergebnis || ergebnis.schluessel !== schluessel) {
    inhalt = (
      <p role="status" className="laden" data-testid="gestern-laden">
        <span className="kreisel" aria-hidden="true" /> Vorhersage von gestern wird geladen …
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
    inhalt = (
      <>
        <Tabelle v={ergebnis.v} e={e} id={id} />
        {ergebnis.ist.art === 'daten' ? (
          <IstQuelle ist={ergebnis.ist.ist} />
        ) : (
          <p className="hinweis" role="note" data-testid="ist-fehler">
            Ist-Wetter nicht verfügbar: {ergebnis.ist.meldung}
          </p>
        )}
      </>
    );
  }

  return (
    <section aria-labelledby={`${id}-titel`} className="card gestern">
      <h2 id={`${id}-titel`}>Vorhersage von gestern</h2>
      <p className="hinweis">Was hat das Modell vorher für diesen Tag vorhergesagt?</p>
      <div className="einstellungen-felder">
        <label className="feld">
          <span>Tag</span>
          <select value={datum} onChange={(ev) => setDatum(ev.target.value)}>
            {tage.map((d) => (
              <option key={d} value={d}>
                {tagText(d, heute)}
              </option>
            ))}
          </select>
        </label>
        <label className="feld">
          <span>Vorlauf</span>
          <select value={vorlauf} onChange={(ev) => setVorlauf(Number(ev.target.value))}>
            {VORLAEUFE.map((n) => (
              <option key={n} value={n}>
                {n === 1 ? '1 Tag (gestern)' : `${n} Tage`}
              </option>
            ))}
          </select>
        </label>
      </div>
      <details className="hilfe">
        <summary>Was bedeutet Vorlauf?</summary>
        <p data-testid="vorlauf-hilfe">{VORLAUF_ERKLAERUNG}</p>
      </details>
      {inhalt}
      <p className="quelle">
        Wetterdaten: <a href="https://open-meteo.com/">Open-Meteo.com</a> (
        <a href="https://creativecommons.org/licenses/by/4.0/deed.de">CC BY 4.0</a>), frühere
        Modellläufe · Modell: {modellName(modell)}
      </p>
    </section>
  );
}

function Tabelle({ v, e, id }: { v: VergangeneVorhersage; e: Einstellungen; id: string }) {
  const stunden = alsStunden(v.werte);
  if (stunden.length === 0)
    return <p className="hinweis">Für diesen Tag liegen noch keine Stunden vor.</p>;
  const tText = EINHEIT_TEXT[e.temperatur];
  const wText = EINHEIT_TEXT[e.wind];
  const stellen = WIND_STELLEN[e.wind];
  const zahlen = (f: (s: (typeof stunden)[number]) => number | null) =>
    stunden.map(f).filter((x): x is number => x !== null);
  const temps = zahlen((s) => s.temperatur);
  const nass = zahlen((s) => s.niederschlag);
  const boeen = zahlen((s) => s.boe);
  const t = (c: number | null) => formatNumber(temperaturIn(c, e.temperatur), 1);
  const w = (k: number | null) => formatNumber(windIn(k, e.wind), stellen);

  return (
    <>
      <dl className="jetzt-werte gestern-summe" data-testid="gestern-summe">
        <div>
          <dt>Temperatur</dt>
          <dd>
            {t(temps.length ? Math.min(...temps) : null)} bis{' '}
            {t(temps.length ? Math.max(...temps) : null)} {tText}
          </dd>
        </div>
        <div>
          <dt>Niederschlag</dt>
          <dd>{formatNumber(nass.length ? nass.reduce((a, b) => a + b, 0) : null, 1)} mm</dd>
        </div>
        <div>
          <dt>Stärkste Böe</dt>
          <dd>
            {w(boeen.length ? Math.max(...boeen) : null)} {wText}
          </dd>
        </div>
      </dl>
      <div className="tabelle-rahmen" tabIndex={0} aria-labelledby={`${id}-tabelle`}>
        <table className="gestern-tabelle">
          <caption id={`${id}-tabelle`}>
            Stündlich, Vorlauf {v.vorlaufTage} {v.vorlaufTage === 1 ? 'Tag' : 'Tage'}, Ortszeit
          </caption>
          <thead>
            <tr>
              <th scope="col">Zeit</th>
              <th scope="col">Temp. ({tText})</th>
              <th scope="col">Nieder&shy;schlag (mm)</th>
              <th scope="col">Wind ({wText})</th>
              <th scope="col">Böen ({wText})</th>
            </tr>
          </thead>
          <tbody>
            {stunden.map((s) => (
              <tr key={s.zeit} data-testid="gestern-stunde">
                <th scope="row">{uhrzeit(s.lokal)}</th>
                <td>{t(s.temperatur)}</td>
                <td>{formatNumber(s.niederschlag, 1)}</td>
                <td>{w(s.wind)}</td>
                <td>{w(s.boe)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
