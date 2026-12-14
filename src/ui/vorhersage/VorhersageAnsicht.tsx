import { useEffect, useId, useState, type CSSProperties } from 'react';
import {
  abfrageTage,
  EINHEIT_TEXT,
  imModellgebiet,
  modellInfo,
  modellName,
  STANDARD_EINSTELLUNGEN,
  temperaturIn,
  WIND_STELLEN,
  windIn,
  type Einstellungen,
  type ModellInfo,
} from '../../core/einstellungen';
import { formatNumber } from '../../core/format';
import { ApiError, NetworkError } from '../../core/http/fehler';
import { speichereSnapshot } from '../../core/snapshots';
import type { Standort } from '../../core/standort';
import { lokalesDatum } from '../../core/vergleich';
import {
  bisDatenende,
  fetchForecast,
  hatDaten,
  himmelsrichtung,
  ladeLetzteVorhersage,
  speichereLetzteVorhersage,
  standText,
  stundenAbJetzt,
  tagHatDaten,
  tagesname,
  uhrzeit,
  type Vorhersage,
  type VorhersageStunde,
} from '../../core/vorhersage';
import { wetterbild } from '../../core/wettercode';
import type { Dienste } from '../dienste';
import { Diagramm, DiagrammLegende, SPALTE } from './Diagramm';

interface Props {
  dienste: Dienste;
  standort: Standort | null;
  /** Modell und Einheiten (MW-06); ohne Angabe automatische Modellwahl, °C und km/h. */
  einstellungen?: Einstellungen;
}

type Ergebnis =
  | {
      schluessel: string;
      art: 'daten';
      vorhersage: Vorhersage;
      jetzt: number;
      /** Nur offline: Zeitpunkt der gespeicherten Vorhersage (MW-13). */
      offlineStand?: number;
    }
  | { schluessel: string; art: 'fehler'; meldung: string }
  | { schluessel: string; art: 'ausserhalb' };

/** So meldet Open-Meteo einen Ort außerhalb eines regionalen Modells (HTTP 400). */
const KEINE_DATEN_AM_ORT = 'No data is available for this location';

/** Vorhersage-Ansicht (MW-05): Jetzt, 48 Stunden mit Diagramm, 7 Tage, Quellenangabe. */
export function VorhersageAnsicht({ dienste, standort, einstellungen }: Props) {
  const id = useId();
  const [versuch, setVersuch] = useState(0);
  const [ergebnis, setErgebnis] = useState<Ergebnis | null>(null);
  const e = einstellungen ?? STANDARD_EINSTELLUNGEN;
  const modell = e.modell;
  const imGebiet = standort ? imModellgebiet(modell, standort) : true;

  const schluessel = standort ? `${standort.breite},${standort.laenge},${modell}#${versuch}` : null;

  useEffect(() => {
    // Außerhalb des Modellgebiets gibt es keine Daten; das spart auch eine Anfrage.
    if (!standort || !schluessel || !imGebiet) return;
    let aktuell = true;
    fetchForecast(dienste.http, standort, { modell, tage: abfrageTage(modell) }).then(
      (vorhersage) => {
        const jetzt = Date.now();
        speichereLetzteVorhersage(dienste.speicher, standort, modell, vorhersage, jetzt);
        // MW-11: eigener Snapshot, höchstens einmal pro Stunde je Ort und Modell.
        if (dienste.snapshots) {
          void speichereSnapshot(dienste.snapshots, standort, modell, vorhersage, jetzt);
        }
        if (aktuell) setErgebnis({ schluessel, art: 'daten', vorhersage, jetzt });
      },
      (fehler: unknown) => {
        if (!aktuell) return;
        // Offline (MW-13): die zuletzt gespeicherte Vorhersage mit „Stand“ zeigen.
        const letzte =
          fehler instanceof NetworkError
            ? ladeLetzteVorhersage(dienste.speicher, standort, modell)
            : null;
        if (letzte) {
          setErgebnis({
            schluessel,
            art: 'daten',
            vorhersage: letzte.vorhersage,
            jetzt: Date.now(),
            offlineStand: letzte.stand,
          });
          return;
        }
        if (fehler instanceof ApiError && fehler.reason === KEINE_DATEN_AM_ORT) {
          setErgebnis({ schluessel, art: 'ausserhalb' });
          return;
        }
        const meldung =
          fehler instanceof Error ? fehler.message : 'Die Vorhersage ist nicht verfügbar.';
        setErgebnis({ schluessel, art: 'fehler', meldung });
      },
    );
    return () => {
      aktuell = false;
    };
    // `standort` steckt vollständig im Schlüssel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schluessel, imGebiet, dienste.http]);

  const titel = <h2 id={`${id}-titel`}>Vorhersage</h2>;

  let inhalt;
  if (!standort) {
    inhalt = <p className="hinweis">Bitte zuerst einen Standort wählen.</p>;
  } else if (!imGebiet || (ergebnis?.schluessel === schluessel && ergebnis.art === 'ausserhalb')) {
    inhalt = <Ausserhalb info={modellInfo(modell)} />;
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
  } else if (ergebnis.art === 'daten') {
    inhalt = (
      <>
        {ergebnis.offlineStand !== undefined && (
          <div className="offline-hinweis" role="status" data-testid="offline-hinweis">
            <p>
              <strong>Offline:</strong> Keine Verbindung zum Wetterdienst. Angezeigt wird die letzte
              gespeicherte Vorhersage.{' '}
              <span data-testid="stand">
                {standText(ergebnis.offlineStand, ergebnis.vorhersage.zeitzone)}
              </span>
            </p>
            <button type="button" className="knopf" onClick={() => setVersuch((n) => n + 1)}>
              Erneut versuchen
            </button>
          </div>
        )}
        <Daten
          v={ergebnis.vorhersage}
          jetzt={ergebnis.jetzt}
          id={id}
          e={e}
          info={modellInfo(modell)}
        />
      </>
    );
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

function Ausserhalb({ info }: { info: ModellInfo | undefined }) {
  return (
    <p className="hinweis" role="note" data-testid="keine-daten">
      Keine Daten für dieses Modell: Der Ort liegt außerhalb des Gebiets von{' '}
      {info?.name ?? 'diesem Modell'}
      {info ? ` (${info.region})` : ''}. Bitte in den Einstellungen ein anderes Modell wählen, zum
      Beispiel „Automatisch“.
    </p>
  );
}

/** Hinweis, wenn die Reihe vor dem Ende der Ansicht abbricht (Modellreichweite). */
function Reichweite({ ab, info }: { ab: string; info: ModellInfo | undefined }) {
  const reichweite = info
    ? ` (Reichweite von ${info.name}: etwa ${info.reichweiteStunden} Stunden)`
    : '';
  return (
    <p className="hinweis reichweite" role="note" data-testid="keine-daten">
      Keine Daten für dieses Modell ab {ab}
      {reichweite}.
    </p>
  );
}

interface DatenProps {
  v: Vorhersage;
  jetzt: number;
  id: string;
  e: Einstellungen;
  info: ModellInfo | undefined;
}

function Daten({ v, jetzt, id, e, info }: DatenProps) {
  // Stunden und Tage ohne Modelldaten am Ende werden weggelassen, nicht als leer oder 0 gezeigt.
  const { eintraege: stunden, luecke } = bisDatenende(stundenAbJetzt(v, jetzt, 48), hatDaten);
  const { eintraege: tage, luecke: tagLuecke } = bisDatenende(v.tage, tagHatDaten);
  const jetztStunde = stunden[0];
  if (!jetztStunde)
    return <p className="hinweis">Für diesen Ort liegen keine Vorhersagedaten vor.</p>;
  const heute = lokalesDatum(jetzt, v.zeitzone);
  const t = (c: number | null) => temperaturIn(c, e.temperatur);
  const tText = EINHEIT_TEXT[e.temperatur];

  return (
    <>
      <Jetzt s={jetztStunde} e={e} />

      <h3 id={`${id}-stunden`}>
        {stunden.length < 48 ? `Nächste ${stunden.length} Stunden` : 'Nächste 48 Stunden'}
      </h3>
      {/* MW-20: Diagramm und Kacheln in einem Scrollbereich mit gleicher Spaltenbreite. */}
      <div
        className="stundenbereich"
        data-testid="stundenbereich"
        style={{ '--spalte': `${SPALTE}px` } as CSSProperties}
        tabIndex={0}
        role="group"
        aria-labelledby={`${id}-stunden`}
      >
        <Diagramm stunden={stunden} einheit={e.temperatur} />
        <ol className="stundenleiste" aria-labelledby={`${id}-stunden`}>
          {stunden.map((s) => {
            const bild = wetterbild(s.wettercode);
            return (
              <li key={s.zeit} className="stunde" data-testid="stunde">
                <span className="zeit">{uhrzeit(s.lokal)}</span>
                <span className="symbol" role="img" aria-label={bild.text}>
                  {bild.symbol}
                </span>
                <span className="temp">{grad(t(s.temperatur))}°</span>
                <span className="nass">{formatNumber(s.niederschlag, 1)} mm</span>
                <span className="wkt">{formatNumber(s.niederschlagWahrscheinlichkeit, 0)} %</span>
              </li>
            );
          })}
        </ol>
      </div>
      <DiagrammLegende stunden={stunden} />
      {luecke && (
        <Reichweite
          ab={`${tagesname(luecke.lokal.slice(0, 10), heute)}, ${uhrzeit(luecke.lokal)} Uhr`}
          info={info}
        />
      )}

      <h3 id={`${id}-tage`}>{tage.length === 1 ? '1 Tag' : `${tage.length} Tage`}</h3>
      <ul className="tagesliste" aria-labelledby={`${id}-tage`}>
        {tage.map((tag) => {
          const bild = wetterbild(tag.wettercode);
          return (
            <li key={tag.datum} className="tag" data-testid="tag">
              <span className="tagname">{tagesname(tag.datum, heute)}</span>
              <span className="symbol" role="img" aria-label={bild.text}>
                {bild.symbol}
              </span>
              <span className="temps">
                <span className="tmax" aria-label={`Höchsttemperatur in ${tText}`}>
                  {grad(t(tag.tmax))}°
                </span>{' '}
                <span className="tmin" aria-label={`Tiefsttemperatur in ${tText}`}>
                  {grad(t(tag.tmin))}°
                </span>
              </span>
              <span className="nass">
                {formatNumber(tag.niederschlagSumme, 1)} mm ·{' '}
                {formatNumber(tag.niederschlagWahrscheinlichkeit, 0)} %
              </span>
            </li>
          );
        })}
      </ul>
      {tagLuecke && <Reichweite ab={tagesname(tagLuecke.datum, heute)} info={info} />}
    </>
  );
}

function Jetzt({ s, e }: { s: VorhersageStunde; e: Einstellungen }) {
  const bild = wetterbild(s.wettercode);
  const richtung = himmelsrichtung(s.windrichtung);
  const tText = EINHEIT_TEXT[e.temperatur];
  const wText = EINHEIT_TEXT[e.wind];
  const stellen = WIND_STELLEN[e.wind];
  return (
    <div className="jetzt" data-testid="jetzt">
      <span className="jetzt-symbol" role="img" aria-label={bild.text}>
        {bild.symbol}
      </span>
      <div>
        <p className="jetzt-temp">
          {formatNumber(temperaturIn(s.temperatur, e.temperatur), 1)} {tText}
        </p>
        <p className="jetzt-text">{bild.text}</p>
      </div>
      <dl className="jetzt-werte">
        <div>
          <dt>Wind</dt>
          <dd>
            {formatNumber(windIn(s.wind, e.wind), stellen)} {wText}
            {richtung ? ` aus ${richtung}` : ''}, Böen{' '}
            {formatNumber(windIn(s.boeen, e.wind), stellen)} {wText}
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
