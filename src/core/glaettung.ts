/**
 * MW-38: Glatte Kurven durch Messpunkte (monotone kubische Hermite-Interpolation nach Steffen).
 *
 * Die Kurve geht exakt durch jeden Punkt und schießt zwischen zwei Punkten nie über sie hinaus:
 * Höchst- und Tiefstwerte der Kurve sind dieselben wie die der Daten, es entstehen keine
 * erfundenen Spitzen oder Dellen. Zwischen zwei gleich hohen Punkten bleibt die Kurve flach.
 */

export interface Punkt {
  x: number;
  y: number;
}

/** Steigung der Kurve an jedem Punkt (Steffen 1990). Erwartet streng steigende x-Werte. */
export function steigungen(p: readonly Punkt[]): number[] {
  const n = p.length;
  if (n < 2) return n === 1 ? [0] : [];
  const h: number[] = [];
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    h.push(p[i + 1]!.x - p[i]!.x);
    d.push((p[i + 1]!.y - p[i]!.y) / h[i]!);
  }
  const m = new Array<number>(n);
  m[0] = d[0]!;
  m[n - 1] = d[n - 2]!;
  for (let i = 1; i < n - 1; i++) {
    const d0 = d[i - 1]!;
    const d1 = d[i]!;
    if (d0 * d1 <= 0) {
      // Hoch- oder Tiefpunkt bzw. Plateau: waagerecht, damit die Kurve nicht überschießt.
      m[i] = 0;
    } else {
      const mitte = (d0 * h[i]! + d1 * h[i - 1]!) / (h[i - 1]! + h[i]!);
      m[i] = Math.sign(d0) * Math.min(Math.abs(d0), Math.abs(d1), Math.abs(mitte) / 2) * 2;
    }
  }
  // Randsteigungen begrenzen, damit auch das erste und letzte Stück nicht überschießt.
  if (n > 2) {
    m[0] = rand(d[0]!, m[1]!);
    m[n - 1] = rand(d[n - 2]!, m[n - 2]!);
  }
  return m;
}

function rand(d: number, nachbar: number): number {
  if (d === 0) return 0;
  const m = (3 * d - nachbar) / 2;
  if (Math.sign(m) !== Math.sign(d)) return 0;
  return Math.abs(m) > 2 * Math.abs(d) ? 2 * d : m;
}

/** SVG-Pfad (M … C …) einer glatten Kurve durch die Punkte, auf eine Nachkommastelle gerundet. */
export function glatterPfad(p: readonly Punkt[]): string {
  if (p.length === 0) return '';
  const f = (v: number) => v.toFixed(1);
  const m = steigungen(p);
  let pfad = `M${f(p[0]!.x)},${f(p[0]!.y)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i]!;
    const b = p[i + 1]!;
    const dx = (b.x - a.x) / 3;
    pfad +=
      ` C${f(a.x + dx)},${f(a.y + m[i]! * dx)}` +
      ` ${f(b.x - dx)},${f(b.y - m[i + 1]! * dx)}` +
      ` ${f(b.x)},${f(b.y)}`;
  }
  return pfad;
}

/**
 * Wert der glatten Kurve an Stelle `x` (zwischen erstem und letztem Punkt, außerhalb begrenzt).
 * Liefert denselben Verlauf wie `glatterPfad`, z. B. für einen Punkt, der auf der Kurve liegen soll.
 */
export function glatterWert(p: readonly Punkt[], x: number): number | null {
  if (p.length === 0) return null;
  if (p.length === 1 || x <= p[0]!.x) return p[0]!.y;
  const letzter = p[p.length - 1]!;
  if (x >= letzter.x) return letzter.y;
  const m = steigungen(p);
  let i = 0;
  while (p[i + 1]!.x < x) i++;
  const a = p[i]!;
  const b = p[i + 1]!;
  const h = b.x - a.x;
  const t = (x - a.x) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * a.y +
    (t3 - 2 * t2 + t) * h * m[i]! +
    (-2 * t3 + 3 * t2) * b.y +
    (t3 - t2) * h * m[i + 1]!
  );
}
