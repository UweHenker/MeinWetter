import { EINHEIT_TEXT, temperaturIn, type TemperaturEinheit } from '../../core/einstellungen';
import { formatNumber } from '../../core/format';
import { uhrzeit, type VorhersageStunde } from '../../core/vorhersage';

/**
 * Breite einer Stundenspalte in px (MW-20). Diagramm und Stundenkacheln nutzen dieselbe
 * Spaltenbreite (CSS-Variable `--spalte`), damit Stunde i im Diagramm genau über Kachel i steht.
 */
export const SPALTE = 62;
const HOEHE = 170;
const OBEN = 18;
const UNTEN = 18;

/** Obergrenze der Niederschlagsachse in mm/h (mindestens 1). */
export function niederschlagSkala(stunden: readonly VorhersageStunde[]): number {
  return Math.max(1, ...stunden.map((s) => s.niederschlag ?? 0));
}

/** Mitte der Spalte von Stunde `i` in px; dort steht auch die Mitte der Kachel `i`. */
export function spaltenMitte(i: number): number {
  return i * SPALTE + SPALTE / 2;
}

/**
 * Temperatur (Linie) und Niederschlag (Balken) der nächsten Stunden als SVG.
 * Eine Spalte je Stunde, gleich breit wie eine Stundenkachel; das Diagramm scrollt mit den Kacheln,
 * deren Uhrzeiten zugleich die Zeitachse sind.
 */
export function Diagramm({
  stunden,
  einheit = 'C',
}: {
  stunden: readonly VorhersageStunde[];
  einheit?: TemperaturEinheit;
}) {
  const tEinheit = EINHEIT_TEXT[einheit];
  const temp = (s: VorhersageStunde) => temperaturIn(s.temperatur, einheit);
  const temps = stunden.flatMap((s) => {
    const t = temp(s);
    return t === null ? [] : [t];
  });
  if (stunden.length < 2 || temps.length === 0) return null;
  const tMin = Math.min(...temps);
  const tMax = Math.max(...temps);
  const spanne = Math.max(1, tMax - tMin);
  const nassMax = niederschlagSkala(stunden);
  const summe = stunden.reduce((a, s) => a + (s.niederschlag ?? 0), 0);
  const breite = stunden.length * SPALTE;
  const innen = HOEHE - OBEN - UNTEN;

  const iMax = stunden.findIndex((s) => temp(s) === tMax);
  const iMin = stunden.findIndex((s) => temp(s) === tMin);
  const x = spaltenMitte;
  const y = (t: number) => OBEN + (1 - (t - tMin) / spanne) * innen;

  // Fehlende Werte unterbrechen die Linie statt als 0 zu zählen.
  const segmente: string[] = [];
  let aktuell = '';
  stunden.forEach((s, i) => {
    const t = temp(s);
    if (t === null) {
      if (aktuell) segmente.push(aktuell);
      aktuell = '';
    } else {
      aktuell += `${aktuell ? ' L' : 'M'}${x(i).toFixed(1)},${y(t).toFixed(1)}`;
    }
  });
  if (aktuell) segmente.push(aktuell);

  const beschreibung =
    `Temperatur zwischen ${formatNumber(tMin, 1)} und ${formatNumber(tMax, 1)} ${tEinheit}, ` +
    `Niederschlag insgesamt ${formatNumber(summe, 1)} mm in ${stunden.length} Stunden.`;

  return (
    <svg
      className="diagramm"
      width={breite}
      height={HOEHE}
      viewBox={`0 0 ${breite} ${HOEHE}`}
      role="img"
      aria-label={beschreibung}
    >
      {stunden.map((s, i) =>
        // Tageswechsel als dünne Linie zwischen 23:00 und 00:00.
        i > 0 && uhrzeit(s.lokal) === '00:00' ? (
          <line
            key={`d${s.zeit}`}
            className="tageswechsel"
            x1={i * SPALTE}
            x2={i * SPALTE}
            y1={0}
            y2={HOEHE - UNTEN}
          />
        ) : null,
      )}
      {stunden.map((s, i) =>
        s.niederschlag ? (
          <rect
            key={`n${s.zeit}`}
            className="balken"
            data-testid="balken"
            data-stunde={i}
            x={x(i) - SPALTE * 0.3}
            width={SPALTE * 0.6}
            y={HOEHE - UNTEN - (s.niederschlag / nassMax) * innen * 0.6}
            height={(s.niederschlag / nassMax) * innen * 0.6}
          />
        ) : null,
      )}
      {segmente.map((d) => (
        <path key={d} d={d} className="linie" />
      ))}
      {[iMax, iMin].map((i, n) => {
        const t = temp(stunden[i]!);
        // Höchst- und Tiefstwert direkt an der Linie (beim ersten Auftreten).
        if (t === null || (n === 1 && iMin === iMax)) return null;
        return (
          <text
            key={`w${n}`}
            x={x(i)}
            y={n === 0 ? y(t) - 6 : y(t) + 14}
            className="achse wert"
            textAnchor="middle"
          >
            {formatNumber(t, 1)} {tEinheit}
          </text>
        );
      })}
    </svg>
  );
}

/** Legende zum Diagramm; steht außerhalb des scrollbaren Bereichs. */
export function DiagrammLegende({ stunden }: { stunden: readonly VorhersageStunde[] }) {
  return (
    <p className="legende">
      <span className="legende-linie" aria-hidden="true" /> Temperatur{' '}
      <span className="legende-balken" aria-hidden="true" /> Niederschlag (bis{' '}
      {formatNumber(niederschlagSkala(stunden), 1)} mm/h)
    </p>
  );
}
