import { useEffect, useId, useState } from 'react';
import { differenzIn, einheitText, formatAbweichung } from '../../core/rueckblick';
import { modellName, STANDARD_EINSTELLUNGEN, type Einstellungen } from '../../core/einstellungen';
import { formatNumber } from '../../core/format';
import {
  ladeGenauigkeit,
  ZEITRAEUME,
  type GenauigkeitsErgebnis,
  type ModellErgebnis,
  type Zeitraum,
} from '../../core/genauigkeit';
import type { Standort } from '../../core/standort';
import type { Dienste } from '../dienste';

interface Props {
  dienste: Dienste;
  standort: Standort | null;
  einstellungen?: Einstellungen;
  jetzt?: number;
}

type Ergebnis =
  | { schluessel: string; art: 'daten'; e: GenauigkeitsErgebnis }
  | { schluessel: string; art: 'fehler'; meldung: string };

function kurzDatum(d: string): string {
  const [, m, t] = d.split('-');
  return `${Number(t)}.${Number(m)}.`;
}

/** Genauigkeit über 7/30 Tage und Modellvergleich (MW-12). */
export function Genauigkeit({ dienste, standort, einstellungen, jetzt: vorgabe }: Props) {
  const id = useId();
  const [jetzt] = useState(() => vorgabe ?? Date.now());
  const [zeitraum, setZeitraum] = useState<Zeitraum>(7);
  const [versuch, setVersuch] = useState(0);
  const [ergebnis, setErgebnis] = useState<Ergebnis | null>(null);
  const e = einstellungen ?? STANDARD_EINSTELLUNGEN;
  const zeitzone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const schluessel = standort
    ? `${standort.breite},${standort.laenge},${zeitraum},${e.istQuelle}#${versuch}`
    : null;

  useEffect(() => {
    if (!standort || !schluessel) return;
    let aktuell = true;
    ladeGenauigkeit(dienste.http, standort, {
      zeitraum,
      wahl: e.istQuelle,
      zeitzone,
      jetzt,
      speicher: dienste.speicher,
    }).then(
      (g) => aktuell && setErgebnis({ schluessel, art: 'daten', e: g }),
      (f: unknown) =>
        aktuell &&
        setErgebnis({
          schluessel,
          art: 'fehler',
          meldung: f instanceof Error ? f.message : 'Die Genauigkeit ist nicht verfügbar.',
        }),
    );
    return () => {
      aktuell = false;
    };
    // Alle Eingaben stecken im Schlüssel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schluessel, dienste.http]);

  let inhalt;
  if (!standort) {
    inhalt = <p className="hinweis">Bitte zuerst einen Standort wählen.</p>;
  } else if (!ergebnis || ergebnis.schluessel !== schluessel) {
    inhalt = (
      <p role="status" className="laden" data-testid="genauigkeit-laden">
        <span className="kreisel" aria-hidden="true" /> Genauigkeit wird berechnet …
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
    inhalt = <Auswertung g={ergebnis.e} e={e} gewaehlt={e.modell} id={id} />;
  }

  return (
    <section aria-labelledby={`${id}-titel`} className="card genauigkeit">
      <h2 id={`${id}-titel`}>Genauigkeit</h2>
      <p className="hinweis">
        Wie gut war die Vorhersage von gestern (Vorlauf 1 Tag) an diesem Ort, und welches Modell
        passt am besten?
      </p>
      <div className="einstellungen-felder">
        <label className="feld">
          <span>Zeitraum</span>
          <select
            value={zeitraum}
            onChange={(ev) => setZeitraum(Number(ev.target.value) as Zeitraum)}
          >
            {ZEITRAEUME.map((z) => (
              <option key={z} value={z}>
                Letzte {z} Tage
              </option>
            ))}
          </select>
        </label>
      </div>
      {inhalt}
      <p className="quelle">
        Vorhersagen: <a href="https://open-meteo.com/">Open-Meteo.com</a> (
        <a href="https://creativecommons.org/licenses/by/4.0/deed.de">CC BY 4.0</a>) · Messwerte:
        Deutscher Wetterdienst, über Bright Sky
      </p>
    </section>
  );
}

function Auswertung({
  g,
  e,
  gewaehlt,
  id,
}: {
  g: GenauigkeitsErgebnis;
  e: Einstellungen;
  gewaehlt: string;
  id: string;
}) {
  const tEinheit = einheitText('temperatur', e);
  const t = (v: number | null) => formatNumber(differenzIn('temperatur', v, e), 1);
  const [auswahl, setAuswahl] = useState(
    g.rangliste.some((m) => m.modell === gewaehlt) ? gewaehlt : (g.rangliste[0]?.modell ?? ''),
  );
  const modell = g.rangliste.find((m) => m.modell === auswahl) ?? g.rangliste[0];
  return (
    <>
      {g.ohneIst.length > 0 && (
        <p className="hinweis" role="note" data-testid="ohne-ist">
          Ohne Ist-Daten ausgelassen: {g.ohneIst.map(kurzDatum).join(', ')} ({g.ohneIst.length}{' '}
          {g.ohneIst.length === 1 ? 'Tag' : 'Tage'}).
        </p>
      )}
      {g.mitModellanalyse.length > 0 && (
        <p className="hinweis" role="note" data-testid="mit-modellanalyse">
          An {g.mitModellanalyse.length} {g.mitModellanalyse.length === 1 ? 'Tag' : 'Tagen'} ist das
          Ist-Wetter eine Modellanalyse (keine Messung).
        </p>
      )}
      <div className="tabelle-rahmen" tabIndex={0} aria-labelledby={`${id}-rangliste`}>
        <table className="gestern-tabelle rangliste" data-testid="rangliste">
          <caption id={`${id}-rangliste`}>Rangliste nach Temperatur-MAE</caption>
          <thead>
            <tr>
              <th scope="col">Platz</th>
              <th scope="col">Modell</th>
              <th scope="col">MAE ({tEinheit})</th>
              <th scope="col">Bias ({tEinheit})</th>
              <th scope="col">Regen richtig</th>
              <th scope="col">n (Tage/Std.)</th>
            </tr>
          </thead>
          <tbody>
            {g.rangliste.map((m, i) => (
              <tr
                key={m.modell}
                data-testid="rang"
                aria-current={m.modell === gewaehlt || undefined}
              >
                <td>{m.mae === null ? '–' : `${i + 1}.`}</td>
                <th scope="row">
                  {modellName(m.modell)}
                  {m.modell === gewaehlt ? ' (gewählt)' : ''}
                </th>
                <td>{t(m.mae)}</td>
                <td>{formatAbweichung(differenzIn('temperatur', m.bias, e), 1)}</td>
                <td>
                  {m.anteilRichtig === null ? '–' : `${formatNumber(m.anteilRichtig * 100, 0)} %`}
                </td>
                <td>
                  {m.tage}/{m.n}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {modell && (
        <>
          <label className="feld feld-quelle">
            <span>Verlauf für</span>
            <select value={modell.modell} onChange={(ev) => setAuswahl(ev.target.value)}>
              {g.rangliste.map((m) => (
                <option key={m.modell} value={m.modell}>
                  {modellName(m.modell)}
                </option>
              ))}
            </select>
          </label>
          <Verlauf m={modell} e={e} />
        </>
      )}
    </>
  );
}

const BREITE = 480;
const HOEHE = 120;

function Verlauf({ m, e }: { m: ModellErgebnis; e: Einstellungen }) {
  const werte = m.verlauf.map((v) => differenzIn('temperatur', v.mae, e));
  const zahlen = werte.filter((v): v is number => v !== null);
  if (zahlen.length === 0) return <p className="hinweis">Keine Tageswerte.</p>;
  const max = Math.max(1, ...zahlen);
  const schritt = (BREITE - 30) / werte.length;
  const einheit = einheitText('temperatur', e);
  return (
    <figure className="diagramm" data-testid="verlauf">
      <svg
        viewBox={`0 0 ${BREITE} ${HOEHE}`}
        role="img"
        aria-label={`Temperatur-MAE je Tag für ${modellName(m.modell)}, höchstens ${formatNumber(max, 1)} ${einheit}`}
      >
        {werte.map((v, i) =>
          v === null ? null : (
            <rect
              key={m.verlauf[i]!.datum}
              className="balken"
              x={30 + i * schritt + schritt * 0.15}
              width={schritt * 0.7}
              y={HOEHE - 16 - (v / max) * (HOEHE - 30)}
              height={(v / max) * (HOEHE - 30)}
            />
          ),
        )}
        <text x={0} y={14} className="achse">
          {formatNumber(max, 1)}
        </text>
        <text x={0} y={HOEHE - 16} className="achse">
          0
        </text>
        <text x={30} y={HOEHE - 2} className="achse">
          {kurzDatum(m.verlauf[0]!.datum)}
        </text>
        <text x={BREITE} y={HOEHE - 2} className="achse" textAnchor="end">
          {kurzDatum(m.verlauf.at(-1)!.datum)}
        </text>
      </svg>
      <figcaption className="legende">
        Mittlerer Fehler der Temperatur je Tag ({einheit}) · Summe: MAE{' '}
        {formatNumber(differenzIn('temperatur', m.mae, e), 1)} {einheit} über {m.tage} Tage
      </figcaption>
    </figure>
  );
}
