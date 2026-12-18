import { achsenTeilung, type Achse } from '../../core/achse';
import {
  EINHEIT_TEXT,
  temperaturIn,
  type TemperaturEinheit,
  type WindEinheit,
} from '../../core/einstellungen';
import { formatNumber } from '../../core/format';
import { glatterPfad, glatterWert, type Punkt } from '../../core/glaettung';
import type { VorhersageStunde } from '../../core/vorhersage';

/**
 * Breite einer Stundenspalte in px (MW-20). Diagramm und Stundenkacheln nutzen dieselbe
 * Spaltenbreite (CSS-Variable `--spalte`), damit Stunde i im Diagramm genau über Kachel i steht.
 */
export const SPALTE = 62;
/** Breite der festen Y-Achsen links (Temperatur) und rechts (Niederschlag), MW-23. */
export const ACHSE = 46;
const HOEHE = 190;
const OBEN = 24;
const UNTEN = 10;
const INNEN = HOEHE - OBEN - UNTEN;

/** Mitte der Spalte von Stunde `i` in px; dort steht auch die Mitte der Kachel `i`. */
export function spaltenMitte(i: number): number {
  return i * SPALTE + SPALTE / 2;
}

/** Gemeinsame Skalen von Diagramm und Achsen (MW-23). */
export interface Skalen {
  temperatur: Achse;
  niederschlag: Achse;
  /** y-Position einer Temperatur (in der gewählten Einheit). */
  yT(t: number): number;
  /** y-Position der Oberkante eines Niederschlagsbalkens. */
  yN(mm: number): number;
  temp(s: VorhersageStunde): number | null;
  tMin: number;
  tMax: number;
}

export function skalen(
  stunden: readonly VorhersageStunde[],
  einheit: TemperaturEinheit,
): Skalen | null {
  const temp = (s: VorhersageStunde) => temperaturIn(s.temperatur, einheit);
  const temps = stunden.flatMap((s) => {
    const t = temp(s);
    return t === null ? [] : [t];
  });
  if (stunden.length < 2 || temps.length === 0) return null;
  const tMin = Math.min(...temps);
  const tMax = Math.max(...temps);
  const temperatur = achsenTeilung(tMin, tMax, 4);
  // Niederschlag immer ab 0, mindestens bis 1 mm/h.
  const nassMax = Math.max(1, ...stunden.map((s) => s.niederschlag ?? 0));
  const niederschlag = achsenTeilung(0, nassMax, 4);
  const unten = OBEN + INNEN;
  return {
    temperatur,
    niederschlag,
    yT: (t) => OBEN + (1 - (t - temperatur.von) / (temperatur.bis - temperatur.von)) * INNEN,
    yN: (mm) => unten - (mm / niederschlag.bis) * INNEN,
    temp,
    tMin,
    tMax,
  };
}

/**
 * MW-26: Position der aktuellen Uhrzeit auf der Temperaturkurve. Liegt `jetzt` zwischen der ersten
 * und zweiten Spalte, wird der Anteil linear aus den Zeitpunkten bestimmt (funktioniert auch im
 * 2- oder 3-Stunden-Raster). Die Temperatur kommt seit MW-38 von der geglätteten Kurve, damit der
 * Punkt auf der Linie liegt. Ohne Temperatur an der ersten Stelle: `null`.
 */
export function jetztPunkt(
  stunden: readonly VorhersageStunde[],
  jetzt: number,
  temp: (s: VorhersageStunde) => number | null,
): { x: number; t: number; anteil: number } | null {
  const a = stunden[0];
  const b = stunden[1];
  if (!a || !b) return null;
  const dauer = b.zeit - a.zeit;
  const anteil = dauer > 0 ? Math.min(1, Math.max(0, (jetzt - a.zeit) / dauer)) : 0;
  const ta = temp(a);
  const tb = temp(b);
  if (ta === null) return null;
  const t = tb === null ? ta : glatterWert(kurvenStueck(stunden, temp, 0), anteil)!;
  return { x: spaltenMitte(0) + anteil * SPALTE, t, anteil };
}

/**
 * Zusammenhängendes Stück der Temperaturkurve ab Spalte `start` bis zum ersten fehlenden Wert,
 * als Punkte (x = Spaltenindex, y = Temperatur).
 */
function kurvenStueck(
  stunden: readonly VorhersageStunde[],
  temp: (s: VorhersageStunde) => number | null,
  start: number,
): Punkt[] {
  const punkte: Punkt[] = [];
  for (let i = start; i < stunden.length; i++) {
    const t = temp(stunden[i]!);
    if (t === null) break;
    punkte.push({ x: i, y: t });
  }
  return punkte;
}

/**
 * Temperatur (Linie) und Niederschlag (Balken) der nächsten Stunden als SVG.
 * Eine Spalte je Stunde, gleich breit wie eine Stundenkachel; das Diagramm scrollt mit den Kacheln,
 * deren Uhrzeiten zugleich die Zeitachse sind. Die Y-Achsen stehen fest daneben (`DiagrammAchse`).
 */
export function Diagramm({
  stunden,
  einheit = 'C',
  jetzt,
}: {
  stunden: readonly VorhersageStunde[];
  einheit?: TemperaturEinheit;
  /** Aktuelle Zeit (ms); markiert als Punkt auf der Temperaturkurve (MW-26). */
  jetzt?: number;
}) {
  const sk = skalen(stunden, einheit);
  if (!sk) return null;
  const tEinheit = EINHEIT_TEXT[einheit];
  const summe = stunden.reduce((a, s) => a + (s.niederschlag ?? 0), 0);
  const breite = stunden.length * SPALTE;
  const x = spaltenMitte;
  const punkt = jetzt === undefined ? null : jetztPunkt(stunden, jetzt, sk.temp);

  // Fehlende Werte unterbrechen die Linie statt als 0 zu zählen. MW-38: Jedes Stück wird als glatte
  // Kurve gezeichnet, die durch alle Stundenwerte geht und nicht über sie hinausschießt.
  const segmente: string[] = [];
  let aktuell: Punkt[] = [];
  stunden.forEach((s, i) => {
    const t = sk.temp(s);
    if (t === null) {
      if (aktuell.length) segmente.push(glatterPfad(aktuell));
      aktuell = [];
    } else {
      aktuell.push({ x: x(i), y: sk.yT(t) });
    }
  });
  if (aktuell.length) segmente.push(glatterPfad(aktuell));

  const beschreibung =
    `Temperatur zwischen ${formatNumber(sk.tMin, 1)} und ${formatNumber(sk.tMax, 1)} ${tEinheit}, ` +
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
      {/* Hilfslinien auf Höhe der Temperatur-Teilstriche */}
      {sk.temperatur.ticks.map((t) => (
        <line key={`g${t}`} className="gitter" x1={0} x2={breite} y1={sk.yT(t)} y2={sk.yT(t)} />
      ))}
      {stunden.map((s, i) =>
        // Tageswechsel als dünne Linie vor der ersten Spalte eines neuen Tages (MW-33: in jedem
        // Raster, nicht nur bei 00:00).
        i > 0 && s.lokal.slice(0, 10) !== stunden[i - 1]!.lokal.slice(0, 10) ? (
          <line
            key={`d${s.zeit}`}
            className="tageswechsel"
            x1={i * SPALTE}
            x2={i * SPALTE}
            y1={0}
            y2={OBEN + INNEN}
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
            y={sk.yN(s.niederschlag)}
            height={OBEN + INNEN - sk.yN(s.niederschlag)}
          />
        ) : null,
      )}
      {segmente.map((d) => (
        <path key={d} d={d} className="linie" />
      ))}
      {punkt && (
        <g className="jetzt-punkt" data-testid="jetzt-punkt">
          <line className="jetzt-linie" x1={punkt.x} x2={punkt.x} y1={OBEN} y2={OBEN + INNEN} />
          <circle cx={punkt.x} cy={sk.yT(punkt.t)} r={6} />
          <text
            x={punkt.x}
            y={Math.max(11, sk.yT(punkt.t) - 11)}
            className="achse jetzt-text"
            textAnchor={punkt.anteil > 0.5 ? 'middle' : 'start'}
          >
            Jetzt {formatNumber(punkt.t, 1)} {tEinheit}
          </text>
        </g>
      )}
    </svg>
  );
}

/**
 * Feste Y-Achse neben dem scrollenden Diagramm (MW-23): links Temperatur, rechts Niederschlag.
 * Gleiche Höhe und Skala wie das Diagramm, damit die Teilstriche auf Höhe der Werte stehen.
 */
export function DiagrammAchse({
  stunden,
  einheit = 'C',
  seite,
}: {
  stunden: readonly VorhersageStunde[];
  einheit?: TemperaturEinheit;
  seite: 'temperatur' | 'niederschlag';
}) {
  const sk = skalen(stunden, einheit);
  if (!sk) return null;
  const links = seite === 'temperatur';
  const achse = links ? sk.temperatur : sk.niederschlag;
  const y = links ? sk.yT : sk.yN;
  const titel = links ? EINHEIT_TEXT[einheit] : 'mm/h';
  const stellen = achse.schritt >= 1 ? 0 : achse.schritt >= 0.5 ? 1 : 2;
  const strich = links ? ACHSE - 1 : 1;
  return (
    <svg
      className={`diagramm-achse ${seite}`}
      data-testid={`achse-${seite}`}
      width={ACHSE}
      height={HOEHE}
      viewBox={`0 0 ${ACHSE} ${HOEHE}`}
      aria-hidden="true"
    >
      <text
        x={links ? ACHSE - 6 : 6}
        y={11}
        className="achse titel"
        textAnchor={links ? 'end' : 'start'}
      >
        {titel}
      </text>
      <line className="achsenlinie" x1={strich} x2={strich} y1={OBEN} y2={OBEN + INNEN} />
      {achse.ticks.map((w) => (
        <g key={w} data-testid="tick">
          <line
            className="achsenlinie"
            x1={links ? ACHSE - 5 : 1}
            x2={links ? ACHSE - 1 : 5}
            y1={y(w)}
            y2={y(w)}
          />
          <text
            x={links ? ACHSE - 8 : 8}
            y={y(w) + 4}
            className="achse"
            textAnchor={links ? 'end' : 'start'}
          >
            {formatNumber(w, stellen)}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** Legende zum Diagramm; steht außerhalb des scrollbaren Bereichs. */
export function DiagrammLegende({
  einheit = 'C',
  wind = 'kmh',
}: {
  einheit?: TemperaturEinheit;
  wind?: WindEinheit;
}) {
  return (
    <p className="legende">
      <span className="legende-linie" aria-hidden="true" /> Temperatur in {EINHEIT_TEXT[einheit]}{' '}
      (linke Achse) <span className="legende-balken" aria-hidden="true" /> Niederschlag in mm/h
      (rechte Achse) · <span aria-hidden="true">↓</span> Wind in {EINHEIT_TEXT[wind]}, der Pfeil
      zeigt, wohin der Wind weht
    </p>
  );
}
