import { useEffect, useId, useState } from 'react';
import {
  imModellgebiet,
  modellInfo,
  modellName,
  STANDARD_EINSTELLUNGEN,
  type Einstellungen,
} from '../../core/einstellungen';
import { formatNumber } from '../../core/format';
import { fetchObservations, type IstWetter } from '../../core/istWetter';
import {
  AMPEL_TEXT,
  ampelFuer,
  differenzIn,
  einheitText,
  formatAbweichung,
  GROESSEN_NAME,
  kennzahlenFuer,
  klartext,
  stellen,
  vergleichsStunden,
  wertIn,
  type RueckblickStunde,
} from '../../core/rueckblick';
import { snapshotsFuerTag, snapshotZeitreihe, type Snapshot } from '../../core/snapshots';
import type { Standort } from '../../core/standort';
import {
  dailySummary,
  lokalesDatum,
  niederschlagKategorien,
  type Gegenueberstellung,
} from '../../core/vergleich';
import { himmelsrichtung, standText, tagesname, uhrzeit } from '../../core/vorhersage';
import {
  erlaubteTage,
  fetchPastForecast,
  STANDARD_VORLAUF,
  type VergangeneVorhersage,
} from '../../core/vorhersageVonGestern';
import { GROESSEN, type Groesse, type Windrichtung } from '../../core/zeitreihe';
import type { Dienste } from '../dienste';
import { IstQuelle } from './IstQuelle';
import { RueckblickDiagramm } from './RueckblickDiagramm';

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

type Ansicht = 'stunden' | 'tag';

/** MW-18: Im Rückblick nur gestern und vorgestern, immer mit 24 Stunden Vorlauf. */
const RUECKBLICK_TAGE = 2;

function geraeteZeitzone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function tagText(datum: string, heute: string): string {
  if (datum === heute) return 'Heute (bis jetzt)';
  if (datum === erlaubteTage(heute)[1]) return 'Gestern';
  if (datum === erlaubteTage(heute)[2]) return 'Vorgestern';
  return tagesname(datum, heute);
}

/** „Gestern“, „Heute“ oder „Am 10.12.“ als Satzanfang. */
function tagImSatz(datum: string, heute: string): string {
  if (datum === heute) return 'Heute';
  if (datum === erlaubteTage(heute)[1]) return 'Gestern';
  const [, m, d] = datum.split('-');
  return `Am ${Number(d)}.${Number(m)}.`;
}

/**
 * Rückblick (MW-10): die Vorhersage von gestern (MW-07) neben dem Ist-Wetter (MW-08),
 * mit stündlicher Abweichung, Kennzahlen (MW-09) und Tageszusammenfassung.
 */
export function Rueckblick({ dienste, standort, einstellungen, jetzt: vorgabe }: Props) {
  const id = useId();
  const [jetzt] = useState(() => vorgabe ?? Date.now());
  const zeitzone = geraeteZeitzone();
  const heute = lokalesDatum(jetzt, zeitzone);
  const tage = erlaubteTage(heute).slice(1, 1 + RUECKBLICK_TAGE);
  const [datum, setDatum] = useState(tage[0]!);
  const vorlauf = STANDARD_VORLAUF;
  /** `lauf` = Previous Runs API, sonst die ID eines eigenen Snapshots (MW-11). */
  const [quelleWahl, setQuelleWahl] = useState('lauf');
  const [snapshots, setSnapshots] = useState<{ datum: string; liste: Snapshot[] }>({
    datum: '',
    liste: [],
  });
  const [groesse, setGroesse] = useState<Groesse>('temperatur');
  const [ansicht, setAnsicht] = useState<Ansicht>('stunden');
  const [versuch, setVersuch] = useState(0);
  const [ergebnis, setErgebnis] = useState<Ergebnis | null>(null);
  const e = einstellungen ?? STANDARD_EINSTELLUNGEN;
  const modell = e.modell;
  const istQuelle = e.istQuelle;
  const imGebiet = standort ? imModellgebiet(modell, standort) : true;

  const tagesSnapshots = snapshots.datum === datum ? snapshots.liste : [];
  const snapshot = tagesSnapshots.find((x) => x.id === quelleWahl) ?? null;

  // Eigene Snapshots für den Tag laden (MW-11); die Quelle wird nur angeboten, wenn es welche gibt.
  useEffect(() => {
    if (!standort || !dienste.snapshots) return;
    let aktuell = true;
    dienste.snapshots.alle().then(
      (alle) => {
        if (aktuell) setSnapshots({ datum, liste: snapshotsFuerTag(alle, standort, datum) });
      },
      () => {},
    );
    return () => {
      aktuell = false;
    };
  }, [standort, datum, dienste.snapshots]);

  const quelleSchluessel = snapshot ? `snapshot:${snapshot.id}` : `${modell},${vorlauf}`;
  const schluessel = standort
    ? `${standort.breite},${standort.laenge},${datum},${quelleSchluessel},${istQuelle}#${versuch}`
    : null;

  useEffect(() => {
    if (!standort || !schluessel || !imGebiet) return;
    let aktuell = true;
    // Erst die Vorhersage: Sie liefert Zeitzone und Höhe des Ortes für das Ist-Wetter.
    const laden = async () => {
      const v: VergangeneVorhersage = snapshot
        ? {
            breite: snapshot.breite,
            laenge: snapshot.laenge,
            hoehe: null,
            zeitzone: snapshot.zeitzone,
            datum,
            vorlaufTage: 0,
            modell: snapshot.modell,
            werte: snapshotZeitreihe(snapshot, datum),
          }
        : await fetchPastForecast(dienste.http, standort, datum, vorlauf, {
            modell,
            zeitzone,
            jetzt,
          });
      const ist = await fetchObservations(dienste.http, standort, datum, {
        wahl: istQuelle,
        zeitzone: v.zeitzone,
        hoeheOrt: v.hoehe,
        jetzt,
      }).then(
        (i): IstErgebnis => ({ art: 'daten', ist: i }),
        (f: unknown): IstErgebnis => ({
          art: 'fehler',
          meldung: f instanceof Error ? f.message : 'Das Ist-Wetter ist nicht verfügbar.',
        }),
      );
      return { v, ist };
    };
    laden().then(
      ({ v, ist }) => {
        if (aktuell) setErgebnis({ schluessel, art: 'daten', v, ist });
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
        <span className="kreisel" aria-hidden="true" /> Rückblick wird geladen …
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
      <Vergleich
        v={ergebnis.v}
        ist={ergebnis.ist}
        e={e}
        groesse={groesse}
        ansicht={ansicht}
        tag={tagImSatz(datum, heute)}
        id={id}
      />
    );
  }

  return (
    <section aria-labelledby={`${id}-titel`} className="card gestern rueckblick">
      <h2 id={`${id}-titel`}>Rückblick</h2>
      <p className="hinweis">Vorhersage von gestern vs. Realität: Wie gut lag das Modell?</p>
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
          <span>Größe</span>
          <select value={groesse} onChange={(ev) => setGroesse(ev.target.value as Groesse)}>
            {GROESSEN.map((g) => (
              <option key={g} value={g}>
                {GROESSEN_NAME[g]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {tagesSnapshots.length > 0 && (
        <label className="feld feld-quelle">
          <span>Vorhersage</span>
          <select
            value={snapshot ? snapshot.id : 'lauf'}
            onChange={(ev) => setQuelleWahl(ev.target.value)}
            data-testid="vorhersage-quelle"
          >
            <option value="lauf">Modell, 24 Stunden vorher (Open-Meteo)</option>
            {tagesSnapshots.map((x) => (
              <option key={x.id} value={x.id}>
                Meine gespeicherte Vorhersage vom {standText(x.abgerufen, x.zeitzone).slice(7)} (
                {modellName(x.modell)})
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="umschalter" role="group" aria-label="Ansicht">
        <button
          type="button"
          aria-pressed={ansicht === 'stunden'}
          onClick={() => setAnsicht('stunden')}
        >
          Stündlich
        </button>
        <button type="button" aria-pressed={ansicht === 'tag'} onClick={() => setAnsicht('tag')}>
          Tageszusammenfassung
        </button>
      </div>
      <p className="hinweis" data-testid="vorlauf-hilfe">
        Vorhersage: was das Modell 24 Stunden vor der jeweiligen Stunde vorhergesagt hat. Ist: der
        später gemessene Wert.
      </p>
      {inhalt}
      <p className="quelle">
        Vorhersage: <a href="https://open-meteo.com/">Open-Meteo.com</a> (
        <a href="https://creativecommons.org/licenses/by/4.0/deed.de">CC BY 4.0</a>), frühere
        Modellläufe · Modell: {modellName(modell)}
      </p>
    </section>
  );
}

function Vergleich({
  v,
  ist,
  e,
  groesse: g,
  ansicht,
  tag,
  id,
}: {
  v: VergangeneVorhersage;
  ist: IstErgebnis;
  e: Einstellungen;
  groesse: Groesse;
  ansicht: Ansicht;
  tag: string;
  id: string;
}) {
  const istWerte = ist.art === 'daten' ? ist.ist.werte : [];
  const stunden = vergleichsStunden(v.werte, istWerte);
  // MW-28: Windrichtung je Stunde für die Tabelle (Vorhersage und Ist).
  const richtung = {
    vorhersage: richtungsKarte(v.richtungen),
    ist: richtungsKarte(ist.art === 'daten' ? ist.ist.richtungen : undefined),
  };
  if (stunden.length === 0)
    return <p className="hinweis">Für diesen Tag liegen noch keine Stunden vor.</p>;
  return (
    <>
      <Kennzahlenkarte stunden={stunden} g={g} e={e} tag={tag} />
      {ist.art === 'daten' ? (
        <IstQuelle ist={ist.ist} />
      ) : (
        <p className="hinweis" role="note" data-testid="ist-fehler">
          Ist-Wetter nicht verfügbar: {ist.meldung}
        </p>
      )}
      {ansicht === 'stunden' ? (
        <>
          <RueckblickDiagramm stunden={stunden} groesse={g} einstellungen={e} />
          <StundenTabelle
            stunden={stunden}
            g={g}
            e={e}
            vorlauf={v.vorlaufTage}
            id={id}
            richtung={richtung}
          />
        </>
      ) : (
        <TagesTabelle stunden={stunden} zeitzone={v.zeitzone} e={e} id={id} />
      )}
    </>
  );
}

function Kennzahlenkarte({
  stunden,
  g,
  e,
  tag,
}: {
  stunden: readonly RueckblickStunde[];
  g: Groesse;
  e: Einstellungen;
  tag: string;
}) {
  const k = kennzahlenFuer(stunden, g);
  const farbe = ampelFuer(k, g);
  const einheit = einheitText(g, e);
  const n = stellen(g, e);
  const abw = (d: number) => `${formatAbweichung(differenzIn(g, d, e), n)} ${einheit}`;
  const regen =
    g === 'niederschlag'
      ? niederschlagKategorien(
          stunden.map((s) => s.vorhersage.niederschlag),
          stunden.map((s) => s.ist.niederschlag),
        )
      : null;
  return (
    <div className={`kennzahlen ampel-${farbe}`} data-testid="kennzahlen">
      <p className="ampel">
        <span className="ampel-punkt" aria-hidden="true" />
        <span data-testid="ampel">Bewertung: {AMPEL_TEXT[farbe]}</span>
      </p>
      <p className="klartext" data-testid="klartext">
        {klartext(k, g, tag, e)}
      </p>
      {k.status === 'ok' && (
        <dl className="jetzt-werte">
          <div>
            <dt>Mittlerer Fehler (MAE)</dt>
            <dd data-testid="mae">
              {formatNumber(differenzIn(g, k.mae, e), n)} {einheit}
            </dd>
          </div>
          <div>
            <dt>Bias</dt>
            <dd data-testid="bias">{abw(k.bias)}</dd>
          </div>
          <div>
            <dt>Größte Abweichung</dt>
            <dd data-testid="max-abweichung">
              {abw(k.maxAbweichung)} um {uhrzeit(stunden[k.maxIndex]!.lokal)}
            </dd>
          </div>
          <div>
            <dt>Verglichene Stunden</dt>
            <dd>
              {k.n}
              {k.fehlend > 0 ? ` (${k.fehlend} fehlen)` : ''}
            </dd>
          </div>
          {regen && regen.anteilRichtig !== null && (
            <div>
              <dt>Regen richtig</dt>
              <dd data-testid="regen-richtig">{formatNumber(regen.anteilRichtig * 100, 0)} %</dd>
            </div>
          )}
        </dl>
      )}
    </div>
  );
}

type RichtungsKarte = ReadonlyMap<number, number | null>;

function richtungsKarte(r: readonly Windrichtung[] | undefined): RichtungsKarte {
  return new Map((r ?? []).map((x) => [x.zeit, x.grad]));
}

/** MW-28: Richtung hinter dem Windwert, z. B. „↓ SW“; ohne Richtung nichts. */
function Richtung({ grad }: { grad: number | null | undefined }) {
  const h = himmelsrichtung(grad ?? null);
  if (h === null || grad === null || grad === undefined) return null;
  return (
    <span className="richtung" data-testid="richtung" aria-label={`aus ${h}`}>
      {' '}
      <span className="windpfeil" aria-hidden="true" style={{ transform: `rotate(${grad}deg)` }}>
        ↓
      </span>
      <span aria-hidden="true">{h}</span>
    </span>
  );
}

/** Exportiert für Tests (MW-36). */
export function StundenTabelle({
  stunden,
  g,
  e,
  vorlauf,
  id,
  richtung,
}: {
  stunden: readonly RueckblickStunde[];
  g: Groesse;
  e: Einstellungen;
  vorlauf: number;
  id: string;
  richtung: { vorhersage: RichtungsKarte; ist: RichtungsKarte };
}) {
  const einheit = einheitText(g, e);
  const n = stellen(g, e);
  // MW-35 (#74): Die stündliche Windrichtung gilt für den Wind, nicht für die maximale Böe der
  // vorangehenden Stunde; deshalb nur bei „Wind“ anzeigen.
  const mitRichtung = g === 'wind';
  return (
    <div className="tabelle-rahmen" tabIndex={0} aria-labelledby={`${id}-tabelle`}>
      <table className="gestern-tabelle">
        <caption id={`${id}-tabelle`}>
          {GROESSEN_NAME[g]} stündlich ({einheit}),{' '}
          {vorlauf === 0
            ? 'meine gespeicherte Vorhersage'
            : `Vorhersage ${vorlauf * 24} Stunden vorher`}
          , Ortszeit
        </caption>
        <thead>
          <tr>
            <th scope="col">Zeit</th>
            <th scope="col">
              {vorlauf === 0 ? 'Vorhersage' : `Vorhersage (${vorlauf * 24} h vorher)`}
            </th>
            <th scope="col">Ist (gemessen)</th>
            <th scope="col">Abweichung</th>
          </tr>
        </thead>
        <tbody>
          {stunden.map((s) => {
            const a = s.vorhersage[g];
            const b = s.ist[g];
            const d = a !== null && b !== null ? differenzIn(g, a - b, e) : null;
            return (
              <tr key={s.zeit} data-testid="gestern-stunde">
                <th scope="row">{uhrzeit(s.lokal)}</th>
                <td>
                  {formatNumber(wertIn(g, a, e), n)}
                  {mitRichtung && <Richtung grad={richtung.vorhersage.get(s.zeit)} />}
                </td>
                <td>
                  {formatNumber(wertIn(g, b, e), n)}
                  {mitRichtung && <Richtung grad={richtung.ist.get(s.zeit)} />}
                </td>
                <td className={d === null ? '' : d > 0 ? 'plus' : d < 0 ? 'minus' : ''}>
                  {formatAbweichung(d, n)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TagesTabelle({
  stunden,
  zeitzone,
  e,
  id,
}: {
  stunden: readonly RueckblickStunde[];
  zeitzone: string;
  e: Einstellungen;
  id: string;
}) {
  const [z] = dailySummary(stunden, zeitzone);
  if (!z) return null;
  const zeilen: Array<[string, Groesse, Gegenueberstellung]> = [
    ['Höchsttemperatur', 'temperatur', z.tmax],
    ['Tiefsttemperatur', 'temperatur', z.tmin],
    ['Mitteltemperatur', 'temperatur', z.tmittel],
    ['Niederschlag (Summe)', 'niederschlag', z.niederschlagSumme],
    ['Wind (max.)', 'wind', z.windMax],
    ['Böen (max.)', 'boe', z.boeMax],
  ];
  return (
    <div className="tabelle-rahmen" tabIndex={0} aria-labelledby={`${id}-tag`}>
      <table className="gestern-tabelle tages-tabelle" data-testid="tages-tabelle">
        <caption id={`${id}-tag`}>
          Tageszusammenfassung ({z.stundenMitDaten} von {z.stundenImTag} Stunden)
        </caption>
        <thead>
          <tr>
            <th scope="col">Größe</th>
            <th scope="col">Vorhersage</th>
            <th scope="col">Ist</th>
            <th scope="col">Abweichung</th>
          </tr>
        </thead>
        <tbody>
          {zeilen.map(([name, g, w]) => {
            const n = stellen(g, e);
            const einheit = einheitText(g, e);
            return (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>
                  {formatNumber(wertIn(g, w.vorhersage, e), n)} {einheit}
                </td>
                <td>
                  {formatNumber(wertIn(g, w.ist, e), n)} {einheit}
                </td>
                <td>
                  {formatAbweichung(differenzIn(g, w.differenz, e), n)} {einheit}
                  {w.fehlend > 0 ? ` (${w.fehlend} Std. fehlen)` : ''}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
