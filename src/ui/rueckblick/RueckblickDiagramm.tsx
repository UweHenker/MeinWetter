import { useEffect, useState } from 'react';
import { achsenTeilung, type Achse } from '../../core/achse';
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
import { tagesAbschnitte, uhrzeit, wochentag } from '../../core/vorhersage';
import type { Groesse } from '../../core/zeitreihe';

/** Standardbreite ohne Messung (Tests, erster Render). */
const STANDARD_BREITE = 480;
const HOEHE = 190;
const ABW_HOEHE = 120;
const OBEN = 22;
const UNTEN = 20;
/** MW-27: Platz für die beschrifteten Y-Achsen links und rechts. */
const LINKS = 46;
const RECHTS = 46;

/**
 * MW-27: misst die verfügbare Breite, damit das Diagramm in echten Pixeln gezeichnet wird
 * (Schrift bleibt 11 px, statt mit der Fensterbreite zu wachsen oder zu schrumpfen).
 */
function useBreite(): [(el: HTMLElement | null) => void, number] {
  const [breite, setBreite] = useState(STANDARD_BREITE);
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([eintrag]) => {
      const b = Math.round(eintrag?.contentRect.width ?? 0);
      if (b > 0) setBreite(Math.max(280, b));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, breite];
}

/** Y-Achse mit Teilstrichen und Einheit oben (links oder rechts), MW-27. */
function YAchse({
  achse,
  y,
  x,
  seite,
  titel,
  stellen: st,
  vorzeichen = false,
  testId,
}: {
  achse: Achse;
  y: (w: number) => number;
  x: number;
  seite: 'links' | 'rechts';
  titel: string;
  stellen: number;
  vorzeichen?: boolean;
  testId: string;
}) {
  const links = seite === 'links';
  const text = (w: number) =>
    vorzeichen && w !== 0 ? formatAbweichung(w, st) : formatNumber(w, st);
  return (
    <g className="y-achse" data-testid={testId}>
      <text
        x={links ? x - 6 : x + 6}
        y={11}
        className="achse titel"
        textAnchor={links ? 'end' : 'start'}
      >
        {titel}
      </text>
      <line className="achsenlinie" x1={x} x2={x} y1={y(achse.bis)} y2={y(achse.von)} />
      {achse.ticks.map((w) => (
        <g key={w} data-testid="tick">
          <line
            className="achsenlinie"
            x1={links ? x - 4 : x}
            x2={links ? x : x + 4}
            y1={y(w)}
            y2={y(w)}
          />
          <text
            x={links ? x - 7 : x + 7}
            y={y(w) + 4}
            className="achse"
            textAnchor={links ? 'end' : 'start'}
          >
            {text(w)}
          </text>
        </g>
      ))}
    </g>
  );
}

/** Stellen für Achsenbeschriftung passend zum Teilstrich-Abstand. */
function achsenStellen(a: Achse): number {
  return a.schritt >= 1 ? 0 : a.schritt >= 0.5 ? 1 : 2;
}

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
 * MW-27: Beide Diagramme haben beschriftete Y-Achsen links und rechts (wie die Vorhersage).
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
  const [messen, breite] = useBreite();
  const alle = [...v, ...i].filter((x): x is number => x !== null);
  if (stunden.length < 2 || alle.length === 0) return null;
  const einheit = einheitText(g, e);
  const n = stellen(g, e);
  const balken = g === 'niederschlag';
  const min = balken ? 0 : Math.min(...alle);
  const max = Math.max(...alle, balken ? 1 : -Infinity);
  // MW-27: schöne Teilung statt nur Min/Max am Rand.
  const wAchse = achsenTeilung(min, max, 4);
  const innen = HOEHE - OBEN - UNTEN;
  const BREITE = breite;
  const schritt = (BREITE - LINKS - RECHTS) / stunden.length;
  const x = (k: number) => LINKS + k * schritt + schritt / 2;
  const y = (w: number) => OBEN + (1 - (w - wAchse.von) / (wAchse.bis - wAchse.von)) * innen;

  // Abweichung: symmetrische Achse um 0.
  const dMax = Math.max(0.1, ...d.map((w) => Math.abs(w ?? 0)));
  const dAchse = achsenTeilung(-dMax, dMax, 4);
  const dOben = 18;
  const dUnten = 10;
  const dInnen = ABW_HOEHE - dOben - dUnten;
  const dy = (w: number) => dOben + (1 - (w - dAchse.von) / (dAchse.bis - dAchse.von)) * dInnen;
  const null0 = dy(0);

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

  const gitter = (achse: Achse, yy: (w: number) => number, pre: string) =>
    achse.ticks.map((w) => (
      <line
        key={`${pre}${w}`}
        className={w === 0 && pre === 'd' ? 'nulllinie' : 'gitter'}
        x1={LINKS}
        x2={BREITE - RECHTS}
        y1={yy(w)}
        y2={yy(w)}
      />
    ));

  return (
    <figure className="diagramm rueckblick-diagramm" data-testid="rueckblick-diagramm" ref={messen}>
      <svg
        width={BREITE}
        height={HOEHE}
        viewBox={`0 0 ${BREITE} ${HOEHE}`}
        role="img"
        aria-label={beschreibung}
        data-testid="wert-diagramm"
      >
        {gitter(wAchse, y, 'w')}
        {balken ? (
          stunden.map((s, k) => (
            <g key={s.zeit}>
              {v[k] ? (
                <rect
                  className="balken-vorhersage"
                  x={x(k) - schritt * 0.4}
                  width={schritt * 0.38}
                  y={y(v[k]!)}
                  height={y(0) - y(v[k]!)}
                />
              ) : null}
              {i[k] ? (
                <rect
                  className="balken-ist"
                  x={x(k) + schritt * 0.02}
                  width={schritt * 0.38}
                  y={y(i[k]!)}
                  height={y(0) - y(i[k]!)}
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
        <YAchse
          achse={wAchse}
          y={y}
          x={LINKS}
          seite="links"
          titel={einheit}
          stellen={Math.max(achsenStellen(wAchse), 0)}
          testId="achse-wert-links"
        />
        <YAchse
          achse={wAchse}
          y={y}
          x={BREITE - RECHTS}
          seite="rechts"
          titel={einheit}
          stellen={Math.max(achsenStellen(wAchse), 0)}
          testId="achse-wert-rechts"
        />
        {zeiten}
      </svg>
      {/* MW-34: Tagesband wie in der Vorhersage, auf der Zeitachse des Diagramms. */}
      <ol className="tagesband" aria-label="Tage im Rückblick" style={{ marginLeft: `${LINKS}px` }}>
        {tagesAbschnitte(stunden).map((t, k) => (
          <li
            key={t.datum}
            className={`tagesabschnitt ${k % 2 ? 'ungerade' : 'gerade'}`}
            data-testid="tagesabschnitt"
            data-anzahl={t.anzahl}
            style={{ width: `${t.anzahl * schritt - 4}px` }}
            title={wochentag(t.datum)}
          >
            <span className="tagesname">
              {t.anzahl * schritt >= 100 ? wochentag(t.datum) : wochentag(t.datum, true)}
            </span>
          </li>
        ))}
      </ol>
      <svg
        width={BREITE}
        height={ABW_HOEHE}
        viewBox={`0 0 ${BREITE} ${ABW_HOEHE}`}
        role="img"
        aria-label={`Abweichung Vorhersage minus Ist je Stunde, bis ${formatNumber(dMax, n)} ${einheit}`}
        data-testid="abweichung-diagramm"
      >
        {gitter(dAchse, dy, 'd')}
        <YAchse
          achse={dAchse}
          y={dy}
          x={LINKS}
          seite="links"
          titel={`± ${einheit}`}
          stellen={achsenStellen(dAchse)}
          vorzeichen
          testId="achse-abweichung-links"
        />
        <YAchse
          achse={dAchse}
          y={dy}
          x={BREITE - RECHTS}
          seite="rechts"
          titel={`± ${einheit}`}
          stellen={achsenStellen(dAchse)}
          vorzeichen
          testId="achse-abweichung-rechts"
        />
        <text x={LINKS + 6} y={dOben + 10} className="achse hinweis-text">
          + zu hoch
        </text>
        <text x={LINKS + 6} y={ABW_HOEHE - dUnten - 3} className="achse hinweis-text">
          − zu niedrig
        </text>
        {d.map((w, k) =>
          w === null || w === 0 ? null : (
            <rect
              key={stunden[k]!.zeit}
              className={w > 0 ? 'abw-plus' : 'abw-minus'}
              x={x(k) - schritt * 0.35}
              width={schritt * 0.7}
              y={w > 0 ? dy(w) : null0}
              height={Math.abs(dy(w) - null0)}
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
