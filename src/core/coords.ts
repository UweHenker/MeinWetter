export type CoordinateCheck = { ok: true } | { ok: false; error: string };

/** Liest eine Koordinate; akzeptiert Dezimalpunkt und Dezimalkomma. */
export function parseCoordinate(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^[-+]?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

export function validateCoordinates(lat: number | null, lon: number | null): CoordinateCheck {
  if (lat === null || !Number.isFinite(lat)) return { ok: false, error: 'Breite ist keine Zahl.' };
  if (lon === null || !Number.isFinite(lon)) return { ok: false, error: 'Länge ist keine Zahl.' };
  if (lat < -90 || lat > 90) return { ok: false, error: 'Breite muss zwischen -90 und 90 liegen.' };
  if (lon < -180 || lon > 180)
    return { ok: false, error: 'Länge muss zwischen -180 und 180 liegen.' };
  return { ok: true };
}

/** Rundet auf 4 Nachkommastellen (ca. 11 m) und formatiert deutsch. */
export function formatCoordinates(lat: number, lon: number): string {
  const f = (v: number) =>
    v.toLocaleString('de-DE', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  return `${f(lat)}, ${f(lon)}`;
}
