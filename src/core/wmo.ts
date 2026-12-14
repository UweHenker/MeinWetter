/** Symbolgruppen für Wettersymbole. */
export type WeatherIcon =
  'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'showers' | 'thunder';

const CODES: Record<number, [string, WeatherIcon]> = {
  0: ['Klar', 'clear'],
  1: ['Überwiegend klar', 'partly'],
  2: ['Teilweise bewölkt', 'partly'],
  3: ['Bedeckt', 'cloudy'],
  45: ['Nebel', 'fog'],
  48: ['Nebel mit Reif', 'fog'],
  51: ['Leichter Nieselregen', 'drizzle'],
  53: ['Nieselregen', 'drizzle'],
  55: ['Starker Nieselregen', 'drizzle'],
  56: ['Gefrierender Nieselregen', 'drizzle'],
  57: ['Starker gefrierender Nieselregen', 'drizzle'],
  61: ['Leichter Regen', 'rain'],
  63: ['Regen', 'rain'],
  65: ['Starker Regen', 'rain'],
  66: ['Gefrierender Regen', 'rain'],
  67: ['Starker gefrierender Regen', 'rain'],
  71: ['Leichter Schneefall', 'snow'],
  73: ['Schneefall', 'snow'],
  75: ['Starker Schneefall', 'snow'],
  77: ['Schneegriesel', 'snow'],
  80: ['Leichte Regenschauer', 'showers'],
  81: ['Regenschauer', 'showers'],
  82: ['Heftige Regenschauer', 'showers'],
  85: ['Leichte Schneeschauer', 'snow'],
  86: ['Schneeschauer', 'snow'],
  95: ['Gewitter', 'thunder'],
  96: ['Gewitter mit Hagel', 'thunder'],
  99: ['Schweres Gewitter mit Hagel', 'thunder'],
};

export function weatherText(code: number | null | undefined): string {
  if (code === null || code === undefined) return 'Unbekannt';
  return CODES[code]?.[0] ?? 'Unbekannt';
}

export function weatherIcon(code: number | null | undefined): WeatherIcon {
  if (code === null || code === undefined) return 'cloudy';
  return CODES[code]?.[1] ?? 'cloudy';
}

const DIRECTIONS = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];

/** Windrichtung in Grad → „SW“. */
export function windDirection(degrees: number | null | undefined): string {
  if (degrees === null || degrees === undefined || !Number.isFinite(degrees)) return '–';
  const i = Math.round((((degrees % 360) + 360) % 360) / 45) % 8;
  return DIRECTIONS[i] ?? '–';
}
