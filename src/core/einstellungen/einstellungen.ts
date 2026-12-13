import { QUELLEN_WAHL, type QuellenWahl } from '../istWetter/client';
import type { SchluesselWertSpeicher } from '../standort/speicher';
import {
  TEMPERATUR_EINHEITEN,
  WIND_EINHEITEN,
  type TemperaturEinheit,
  type WindEinheit,
} from './einheiten';
import { modellInfo, STANDARD_MODELL } from './modelle';

/** Nutzereinstellungen (MW-06). Niederschlag wird immer in mm angezeigt. */
export interface Einstellungen {
  modell: string;
  temperatur: TemperaturEinheit;
  wind: WindEinheit;
  /** Quelle des Ist-Wetters im Rückblick (MW-08). */
  istQuelle: QuellenWahl;
}

export const SCHLUESSEL_EINSTELLUNGEN = 'meinwetter.einstellungen';

export const STANDARD_EINSTELLUNGEN: Einstellungen = {
  modell: STANDARD_MODELL,
  temperatur: 'C',
  wind: 'kmh',
  istQuelle: 'automatisch',
};

/** Liest die Einstellungen; ungültige oder fehlende Felder fallen auf den Standard zurück. */
export function ladeEinstellungen(speicher: SchluesselWertSpeicher): Einstellungen {
  let roh: unknown;
  try {
    const text = speicher.getItem(SCHLUESSEL_EINSTELLUNGEN);
    roh = text === null ? null : (JSON.parse(text) as unknown);
  } catch {
    roh = null;
  }
  const o = (typeof roh === 'object' && roh !== null ? roh : {}) as Record<string, unknown>;
  const s = STANDARD_EINSTELLUNGEN;
  return {
    modell: typeof o.modell === 'string' && modellInfo(o.modell) ? o.modell : s.modell,
    temperatur: TEMPERATUR_EINHEITEN.includes(o.temperatur as TemperaturEinheit)
      ? (o.temperatur as TemperaturEinheit)
      : s.temperatur,
    wind: WIND_EINHEITEN.includes(o.wind as WindEinheit) ? (o.wind as WindEinheit) : s.wind,
    istQuelle: QUELLEN_WAHL.includes(o.istQuelle as QuellenWahl)
      ? (o.istQuelle as QuellenWahl)
      : s.istQuelle,
  };
}

/** Speichert die Einstellungen; `false`, wenn der Speicher gesperrt oder voll ist. */
export function speichereEinstellungen(
  speicher: SchluesselWertSpeicher,
  e: Einstellungen,
): boolean {
  try {
    speicher.setItem(SCHLUESSEL_EINSTELLUNGEN, JSON.stringify(e));
    return true;
  } catch {
    return false;
  }
}
