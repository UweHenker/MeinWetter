import { formatNumber } from '../../core/format';
import {
  differenzIn,
  einheitText,
  formatAbweichung,
  GROESSEN_NAME,
  stellen,
  wertIn,
  type RueckblickStunde,
} from '../../core/rueckblick';
import type { Einstellungen } from '../../core/einstellungen';
import { uhrzeit } from '../../core/vorhersage';
import type { Groesse } from '../../core/zeitreihe';

const BREITE = 480;
const HOEHE = 150;
const ABW_HOEHE = 90;
const OBEN = 14;
const UNTEN = 18;
const LINKS = 34;

type Wert = number | null;

/** Linienpfad; fehlende Werte unterbrechen die Linie statt als 0 zu zählen. */
function pfade(werte: Wert[], x: (i: number) => number, y: (v: number) => number): string[] {
  const out: string[] = [];
  let aktuell = '';
  werte.forEach((v, i) => {
    if (v === null) {
      if (aktuell) out.push(aktuell);
      aktuell = '';
    } else {
      aktuell += `${aktuell ? ' L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    }
  });
  if (aktuell) out.push(aktuell);
  return out;
}

/**
 * Rückblick-Diagramm (MW-10): oben Vorhersage und Ist (Linien, beim Niederschlag Balken),
 * darunter die Abweichung je Stunde als Balken nach oben (+, zu hoch) bzw. unten (−, zu niedrig).
 * Das Vorzeichen steht an der Achse, damit die Richtung nicht nur über die Farbe erkennbar ist.
 */
export function RueckblickDiagramm({
  stunden,
  groesse: g,
  einstellungen: e,
}: {
  stunden: readonly RueckblickStunde[];
  groesse: Groesse;
  einstellungen: Pick<Einstellungen, 'temperatur' | 'wind'>;
}) {
  const v = stunden.map((s) => wertIn(g, s.vorhersage[g], e));
  const i = stunden.map((s) => wertIn(g, s.ist[g], e));
  const d = stunden.map((s) =>
    s.vorhersage[g] !== null && s.ist[g] !== null
      ? differenzIn(g, s.vorhersage[g]! - s.ist[g]!, e)
      : null,
  );
  const alle = [...v, ...i].filter((x): x is number => x !== null);
  if (stunden.length < 2 || alle.length === 0) return null;
  const einheit = einheitText(g, e);
  const n = stellen(g, e);
  const balken = g === 'niederschlag';
  const min = balken ? 0 : Math.min(...alle);
  const max = Math.max(...alle, balken ? 1 : -Infinity);
  const spanne = Math.max(balken ? 0.1 : 1, max - min);
  const schritt = (BREITE - LINKS) / stunden.length;
  const innen = HOEHE - OBEN - UNTEN;
  const x = (k: number) => LINKS + k * schritt + schritt / 2;
  const y = (w: number) => OBEN + (1 - (w - min) / spanne) * innen;

  const dMax = Math.max(0.1, ...d.map((w) => Math.abs(w ?? 0)));
  const mitte = ABW_HOEHE / 2;
  const dh = (w: number) => (Math.abs(w) / dMax) * (mitte - 8);

  const beschreibung =
    `${GROESSEN_NAME[g]} gestern: Vorhersage und Ist zwischen ${formatNumber(min, n)} und ` +
    `${formatNumber(max, n)} ${einheit}. Größte Abweichung ${formatAbweichung(
      d.reduce<Wert>(
        (a, b) => (b !== null && (a === null || Math.abs(b) > Math.abs(a)) ? b : a),
        null,
      ),
      n,
    )} ${einheit}.`;

  const zeiten = stunden.map((s, k) =>
    k % 6 === 0 && k > 0 ? (
      <text key={`t${s.zeit}`} x={x(k)} y={HOEHE - 4} className="achse" textAnchor="middle">
        {uhrzeit(s.lokal)}
      </text>
    ) : null,
  );

  return (
    <figure className="diagramm rueckblick-diagramm" data-testid="rueckblick-diagramm">
      <svg viewBox={`0 0 ${BREITE} ${HOEHE}`} role="img" aria-label={beschreibung}>
        {balken ? (
          stunden.map((s, k) => (
            <g key={s.zeit}>
              {v[k] ? (
                <rect
                  className="balken-vorhersage"
                  x={x(k) - schritt * 0.4}
                  width={schritt * 0.38}
                  y={y(v[k]!)}
                  height={HOEHE - UNTEN - y(v[k]!)}
                />
              ) : null}
              {i[k] ? (
                <rect
                  className="balken-ist"
                  x={x(k) + schritt * 0.02}
                  width={schritt * 0.38}
                  y={y(i[k]!)}
                  height={HOEHE - UNTEN - y(i[k]!)}
                />
              ) : null}
            </g>
          ))
        ) : (
          <>
            {pfade(v, x, y).map((p) => (
              <path key={`v${p}`} d={p} className="linie-vorhersage" />
            ))}
            {pfade(i, x, y).map((p) => (
              <path key={`i${p}`} d={p} className="linie-ist" />
            ))}
          </>
        )}
        <text x={2} y={OBEN} className="achse">
          {formatNumber(max, n)}
        </text>
        <text x={2} y={HOEHE - UNTEN} className="achse">
          {formatNumber(min, n)}
        </text>
        {zeiten}
      </svg>
      <svg
        viewBox={`0 0 ${BREITE} ${ABW_HOEHE}`}
        role="img"
        aria-label={`Abweichung Vorhersage minus Ist je Stunde, bis ${formatNumber(dMax, n)} ${einheit}`}
        data-testid="abweichung-diagramm"
      >
        <line x1={LINKS} x2={BREITE} y1={mitte} y2={mitte} className="nulllinie" />
        <text x={2} y={14} className="achse">
          + zu hoch
        </text>
        <text x={2} y={ABW_HOEHE - 4} className="achse">
          − zu niedrig
        </text>
        {d.map((w, k) =>
          w === null || w === 0 ? null : (
            <rect
              key={stunden[k]!.zeit}
              className={w > 0 ? 'abw-plus' : 'abw-minus'}
              x={x(k) - schritt * 0.35}
              width={schritt * 0.7}
              y={w > 0 ? mitte - dh(w) : mitte}
              height={dh(w)}
            />
          ),
        )}
      </svg>
      <figcaption className="legende">
        {balken ? (
          <>
            <span className="legende-balken-vorhersage" aria-hidden="true" /> Vorhersage{' '}
            <span className="legende-balken-ist" aria-hidden="true" /> Ist
          </>
        ) : (
          <>
            <span className="legende-linie-vorhersage" aria-hidden="true" /> Vorhersage{' '}
            <span className="legende-linie-ist" aria-hidden="true" /> Ist
          </>
        )}{' '}
        ({einheit}) · Abweichung = Vorhersage − Ist
      </figcaption>
    </figure>
  );
}
