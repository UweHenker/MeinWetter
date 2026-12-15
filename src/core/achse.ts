/**
 * MW-23: „Schöne“ Achsenteilung für Diagramme (1, 2, 2,5, 5 × 10^n). Framework-frei.
 */
export interface Achse {
  /** Untere Grenze (Vielfaches von `schritt`). */
  von: number;
  /** Obere Grenze (Vielfaches von `schritt`, > `von`). */
  bis: number;
  schritt: number;
  /** Beschriftete Werte von `von` bis `bis` einschließlich. */
  ticks: number[];
}

const FAKTOREN = [1, 2, 2.5, 5, 10] as const;

/** Kleinster schöner Schritt, mit dem `spanne` in höchstens `maxIntervalle` Teile passt. */
export function schoenerSchritt(spanne: number, maxIntervalle: number): number {
  // Winzige Spannen (Rundungsrauschen) wie 0 behandeln.
  if (!(spanne > 1e-6) || !Number.isFinite(spanne)) return 1;
  const roh = spanne / Math.max(1, maxIntervalle);
  const basis = 10 ** Math.floor(Math.log10(roh));
  const f = FAKTOREN.find((k) => k * basis >= roh - 1e-12) ?? 10;
  return f * basis;
}

/** Gegen Gleitkomma-Reste wie 0,30000000000000004. */
function rund(x: number): number {
  return Math.round(x * 1e9) / 1e9 + 0;
}

/**
 * Achse, die `min` bis `max` umfasst, mit höchstens `maxIntervalle` Intervallen.
 * Sind `min` und `max` gleich, wird um einen Schritt erweitert.
 */
export function achsenTeilung(min: number, max: number, maxIntervalle = 4): Achse {
  if (!Number.isFinite(min) || !Number.isFinite(max))
    throw new RangeError('Grenzen müssen endlich sein');
  if (min > max) [min, max] = [max, min];
  let schritt = schoenerSchritt(max - min, maxIntervalle);
  let von = Math.floor(min / schritt + 1e-12) * schritt;
  let bis = Math.ceil(max / schritt - 1e-12) * schritt;
  // Durch das Runden nach außen können es mehr Intervalle werden: dann den nächsten Schritt nehmen.
  while (Math.round((bis - von) / schritt) > maxIntervalle) {
    schritt = schoenerSchritt(schritt * 1.0001 * maxIntervalle, maxIntervalle);
    von = Math.floor(min / schritt + 1e-12) * schritt;
    bis = Math.ceil(max / schritt - 1e-12) * schritt;
  }
  if (bis === von) bis = von + schritt;
  const n = Math.round((bis - von) / schritt);
  const ticks = Array.from({ length: n + 1 }, (_, i) => rund(von + i * schritt));
  return { von: rund(von), bis: rund(bis), schritt: rund(schritt), ticks };
}
