/**
 * Standort-Modell und Koordinatenprüfung (MW-03). Framework-frei.
 */

export type StandortQuelle = 'gps' | 'suche' | 'manuell';

export interface Standort {
  breite: number;
  laenge: number;
  /** Ortsname, bei GPS oder manueller Eingabe `null`. */
  name: string | null;
  region: string | null;
  land: string | null;
  quelle: StandortQuelle;
}

export type KoordinatenErgebnis = { ok: true; wert: number } | { ok: false; fehler: string };

const GRENZEN = {
  breite: { max: 90, bezeichnung: 'Breite', bereich: '−90 bis 90' },
  laenge: { max: 180, bezeichnung: 'Länge', bereich: '−180 bis 180' },
} as const;

/**
 * Prüft eine eingegebene Koordinate. Akzeptiert Dezimalpunkt und -komma.
 * Leere Eingaben, Text und Werte außerhalb des Bereichs sind ungültig.
 */
export function parseKoordinate(
  eingabe: string | number,
  art: 'breite' | 'laenge',
): KoordinatenErgebnis {
  const g = GRENZEN[art];
  const text = String(eingabe).trim().replace(',', '.').replace('−', '-');
  if (text === '' || !/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(text)) {
    return { ok: false, fehler: `${g.bezeichnung}: bitte eine Zahl eingeben.` };
  }
  const wert = Number(text);
  if (Math.abs(wert) > g.max) {
    return { ok: false, fehler: `${g.bezeichnung} muss zwischen ${g.bereich} liegen.` };
  }
  return { ok: true, wert };
}

/** Koordinaten mit 4 Nachkommastellen und Dezimalkomma, z. B. „52,5200, 13,4050“. */
export function formatKoordinaten(breite: number, laenge: number): string {
  const f = (v: number) => v.toFixed(4).replace('.', ',');
  return `${f(breite)}, ${f(laenge)}`;
}

/** Anzeigename: „München, Bayern, Deutschland“ oder die Koordinaten. */
export function standortTitel(s: Standort): string {
  if (!s.name) return formatKoordinaten(s.breite, s.laenge);
  const zusatz = [s.region, s.land].filter((t): t is string => !!t && t !== s.name);
  return [s.name, ...zusatz].join(', ');
}

/** Zwei Standorte gelten als gleich, wenn sie auf 4 Nachkommastellen übereinstimmen. */
export function gleicherOrt(a: Standort, b: Standort): boolean {
  return (
    Math.round(a.breite * 1e4) === Math.round(b.breite * 1e4) &&
    Math.round(a.laenge * 1e4) === Math.round(b.laenge * 1e4)
  );
}

/** Typprüfung für gespeicherte oder fremde Daten. */
export function istStandort(x: unknown): x is Standort {
  if (typeof x !== 'object' || x === null) return false;
  const s = x as Record<string, unknown>;
  const textOderNull = (v: unknown) => v === null || typeof v === 'string';
  return (
    typeof s.breite === 'number' &&
    typeof s.laenge === 'number' &&
    Math.abs(s.breite) <= 90 &&
    Math.abs(s.laenge) <= 180 &&
    textOderNull(s.name) &&
    textOderNull(s.region) &&
    textOderNull(s.land) &&
    (s.quelle === 'gps' || s.quelle === 'suche' || s.quelle === 'manuell')
  );
}
