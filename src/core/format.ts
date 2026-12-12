/**
 * Formatiert eine Zahl nach deutschem Muster (Dezimalkomma).
 * Fehlende Werte (null/undefined/NaN) werden als Gedankenstrich dargestellt, niemals als 0.
 */
export function formatNumber(
  value: number | null | undefined,
  fractionDigits = 1,
  locale = 'de-DE',
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '–';
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}
