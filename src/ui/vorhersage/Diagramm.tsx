import { EINHEIT_TEXT, temperaturIn, type TemperaturEinheit } from '../../core/einstellungen';
import { formatNumber } from '../../core/format';
import { uhrzeit, type VorhersageStunde } from '../../core/vorhersage';

const BREITE = 480;
const HOEHE = 160;
const OBEN = 14;
const UNTEN = 18;

/** Temperatur (Linie) und Niederschlag (Balken) der nächsten Stunden als SVG. */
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
  const nassMax = Math.max(1, ...stunden.map((s) => s.niederschlag ?? 0));
  const summe = stunden.reduce((a, s) => a + (s.niederschlag ?? 0), 0);
  const schritt = BREITE / stunden.length;
  const innen = HOEHE - OBEN - UNTEN;

  const x = (i: number) => i * schritt + schritt / 2;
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
    <figure className="diagramm">
      <svg viewBox={`0 0 ${BREITE} ${HOEHE}`} role="img" aria-label={beschreibung}>
        {stunden.map((s, i) =>
          s.niederschlag ? (
            <rect
              key={`n${s.zeit}`}
              className="balken"
              x={x(i) - schritt * 0.35}
              width={schritt * 0.7}
              y={HOEHE - UNTEN - (s.niederschlag / nassMax) * innen * 0.6}
              height={(s.niederschlag / nassMax) * innen * 0.6}
            />
          ) : null,
        )}
        {segmente.map((d) => (
          <path key={d} d={d} className="linie" />
        ))}
        <text x={2} y={OBEN - 3} className="achse">
          {formatNumber(tMax, 0)} {tEinheit}
        </text>
        <text x={2} y={HOEHE - UNTEN - 3} className="achse">
          {formatNumber(tMin, 0)} {tEinheit}
        </text>
        {stunden.map((s, i) =>
          i % 6 === 0 && i > 0 ? (
            <text key={`t${s.zeit}`} x={x(i)} y={HOEHE - 4} className="achse" textAnchor="middle">
              {uhrzeit(s.lokal)}
            </text>
          ) : null,
        )}
      </svg>
      <figcaption className="legende">
        <span className="legende-linie" aria-hidden="true" /> Temperatur{' '}
        <span className="legende-balken" aria-hidden="true" /> Niederschlag (bis{' '}
        {formatNumber(nassMax, 1)} mm/h)
      </figcaption>
    </figure>
  );
}
