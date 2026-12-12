import { gleicherOrt, istStandort, type Standort } from './standort';

/**
 * Lokale Ablage von letztem Standort und Favoriten. Der Speicher wird injiziert
 * (im Browser `localStorage`), damit `src/core` keine Browser-APIs nutzt.
 * Standortdaten verlassen das Gerät nicht.
 */
export interface SchluesselWertSpeicher {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const SCHLUESSEL_LETZTER = 'meinwetter.standort.letzter';
export const SCHLUESSEL_FAVORITEN = 'meinwetter.standort.favoriten';
export const MAX_FAVORITEN = 10;

function lese(speicher: SchluesselWertSpeicher, key: string): unknown {
  try {
    const roh = speicher.getItem(key);
    return roh === null ? null : (JSON.parse(roh) as unknown);
  } catch {
    return null;
  }
}

function schreibe(speicher: SchluesselWertSpeicher, key: string, wert: unknown): boolean {
  try {
    speicher.setItem(key, JSON.stringify(wert));
    return true;
  } catch {
    // z. B. privater Modus in Safari oder Speicher voll: App funktioniert trotzdem.
    return false;
  }
}

export function ladeLetztenStandort(speicher: SchluesselWertSpeicher): Standort | null {
  const wert = lese(speicher, SCHLUESSEL_LETZTER);
  return istStandort(wert) ? wert : null;
}

export function speichereLetztenStandort(speicher: SchluesselWertSpeicher, s: Standort): boolean {
  return schreibe(speicher, SCHLUESSEL_LETZTER, s);
}

export function ladeFavoriten(speicher: SchluesselWertSpeicher): Standort[] {
  const wert = lese(speicher, SCHLUESSEL_FAVORITEN);
  if (!Array.isArray(wert)) return [];
  return wert.filter(istStandort).slice(0, MAX_FAVORITEN);
}

export type FavoritErgebnis =
  | { ok: true; favoriten: Standort[] }
  | { ok: false; grund: 'limit' | 'doppelt'; meldung: string; favoriten: Standort[] };

export function fuegeFavoritHinzu(speicher: SchluesselWertSpeicher, s: Standort): FavoritErgebnis {
  const favoriten = ladeFavoriten(speicher);
  if (favoriten.some((f) => gleicherOrt(f, s))) {
    return {
      ok: false,
      grund: 'doppelt',
      meldung: 'Dieser Ort ist bereits ein Favorit.',
      favoriten,
    };
  }
  if (favoriten.length >= MAX_FAVORITEN) {
    return {
      ok: false,
      grund: 'limit',
      meldung: `Es sind höchstens ${MAX_FAVORITEN} Favoriten möglich. Bitte zuerst einen entfernen.`,
      favoriten,
    };
  }
  const neu = [...favoriten, s];
  schreibe(speicher, SCHLUESSEL_FAVORITEN, neu);
  return { ok: true, favoriten: neu };
}

export function entferneFavorit(speicher: SchluesselWertSpeicher, s: Standort): Standort[] {
  const neu = ladeFavoriten(speicher).filter((f) => !gleicherOrt(f, s));
  schreibe(speicher, SCHLUESSEL_FAVORITEN, neu);
  return neu;
}
