/**
 * WMO-Wettercodes (Open-Meteo `weather_code`) → deutscher Text und Symbol (MW-05).
 * Quelle der Codes: WMO-Code-Tabelle 4677, wie von Open-Meteo dokumentiert.
 */
export interface Wetterbild {
  text: string;
  /** Emoji als einfaches, überall verfügbares Symbol. */
  symbol: string;
}

const CODES: Record<number, Wetterbild> = {
  0: { text: 'Klar', symbol: '☀️' },
  1: { text: 'Überwiegend klar', symbol: '🌤️' },
  2: { text: 'Teilweise bewölkt', symbol: '⛅' },
  3: { text: 'Bedeckt', symbol: '☁️' },
  45: { text: 'Nebel', symbol: '🌫️' },
  48: { text: 'Nebel mit Reifansatz', symbol: '🌫️' },
  51: { text: 'Leichter Nieselregen', symbol: '🌦️' },
  53: { text: 'Mäßiger Nieselregen', symbol: '🌦️' },
  55: { text: 'Starker Nieselregen', symbol: '🌧️' },
  56: { text: 'Leichter gefrierender Nieselregen', symbol: '🌧️' },
  57: { text: 'Starker gefrierender Nieselregen', symbol: '🌧️' },
  61: { text: 'Leichter Regen', symbol: '🌦️' },
  63: { text: 'Mäßiger Regen', symbol: '🌧️' },
  65: { text: 'Starker Regen', symbol: '🌧️' },
  66: { text: 'Leichter gefrierender Regen', symbol: '🌧️' },
  67: { text: 'Starker gefrierender Regen', symbol: '🌧️' },
  71: { text: 'Leichter Schneefall', symbol: '🌨️' },
  73: { text: 'Mäßiger Schneefall', symbol: '🌨️' },
  75: { text: 'Starker Schneefall', symbol: '❄️' },
  77: { text: 'Schneegriesel', symbol: '🌨️' },
  80: { text: 'Leichte Regenschauer', symbol: '🌦️' },
  81: { text: 'Mäßige Regenschauer', symbol: '🌧️' },
  82: { text: 'Heftige Regenschauer', symbol: '⛈️' },
  85: { text: 'Leichte Schneeschauer', symbol: '🌨️' },
  86: { text: 'Starke Schneeschauer', symbol: '❄️' },
  95: { text: 'Gewitter', symbol: '⛈️' },
  96: { text: 'Gewitter mit leichtem Hagel', symbol: '⛈️' },
  99: { text: 'Gewitter mit starkem Hagel', symbol: '⛈️' },
};

const UNBEKANNT: Wetterbild = { text: 'Unbekannt', symbol: '❔' };

/**
 * MW-30: Nachts gibt es keine Sonne. Codes, deren Symbol eine Sonne zeigt, bekommen nachts ein
 * Mond- bzw. Wolkensymbol; der Text bleibt gleich.
 */
const NACHT_SYMBOLE: Partial<Record<number, string>> = {
  0: '🌙',
  1: '🌙',
  2: '☁️',
  51: '🌧️',
  53: '🌧️',
  61: '🌧️',
  80: '🌧️',
};

/**
 * Text und Symbol zu einem WMO-Code. `nacht = true` wählt für Codes mit Sonne das Nachtsymbol;
 * ohne Angabe (z. B. Polartag, fehlende Sonnenzeiten) das Tagsymbol.
 */
export function wetterbild(code: number | null | undefined, nacht = false): Wetterbild {
  if (code === null || code === undefined) return UNBEKANNT;
  const bild = CODES[code];
  if (!bild) return UNBEKANNT;
  const nachtSymbol = nacht ? NACHT_SYMBOLE[code] : undefined;
  return nachtSymbol ? { ...bild, symbol: nachtSymbol } : bild;
}
