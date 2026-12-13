import type { SchluesselWertSpeicher } from '../standort/speicher';
import type { Koordinaten, Vorhersage } from './client';

/**
 * Letzte Vorhersage für den Offline-Betrieb (MW-13). Die App speichert nach jedem
 * erfolgreichen Abruf die Vorhersage samt Zeitpunkt; ohne Netz zeigt sie diese mit „Stand“.
 */
export const SCHLUESSEL_LETZTE_VORHERSAGE = 'meinwetter.vorhersage.letzte';

export interface GespeicherteVorhersage {
  breite: number;
  laenge: number;
  modell: string;
  /** Zeitpunkt des Abrufs in ms (UTC). */
  stand: number;
  vorhersage: Vorhersage;
}

const gleich = (a: number, b: number) => Math.round(a * 1e4) === Math.round(b * 1e4);

export function speichereLetzteVorhersage(
  speicher: SchluesselWertSpeicher,
  ort: Koordinaten,
  modell: string,
  vorhersage: Vorhersage,
  stand: number,
): boolean {
  const eintrag: GespeicherteVorhersage = {
    breite: ort.breite,
    laenge: ort.laenge,
    modell,
    stand,
    vorhersage,
  };
  try {
    speicher.setItem(SCHLUESSEL_LETZTE_VORHERSAGE, JSON.stringify(eintrag));
    return true;
  } catch {
    return false;
  }
}

/** Liefert die gespeicherte Vorhersage für denselben Ort und dasselbe Modell, sonst `null`. */
export function ladeLetzteVorhersage(
  speicher: SchluesselWertSpeicher,
  ort: Koordinaten,
  modell: string,
): GespeicherteVorhersage | null {
  let x: unknown;
  try {
    const roh = speicher.getItem(SCHLUESSEL_LETZTE_VORHERSAGE);
    x = roh === null ? null : JSON.parse(roh);
  } catch {
    return null;
  }
  if (typeof x !== 'object' || x === null) return null;
  const g = x as Partial<GespeicherteVorhersage>;
  const v = g.vorhersage as Partial<Vorhersage> | undefined;
  if (
    typeof g.breite !== 'number' ||
    typeof g.laenge !== 'number' ||
    typeof g.stand !== 'number' ||
    g.modell !== modell ||
    !v ||
    !Array.isArray(v.stunden) ||
    !Array.isArray(v.tage) ||
    typeof v.zeitzone !== 'string'
  ) {
    return null;
  }
  if (!gleich(g.breite, ort.breite) || !gleich(g.laenge, ort.laenge)) return null;
  return g as GespeicherteVorhersage;
}

/** „Stand: 12.12., 15:30 Uhr“ in der angegebenen Zeitzone. */
export function standText(stand: number, zeitzone?: string): string {
  const f = new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: zeitzone,
  });
  const t = Object.fromEntries(f.formatToParts(new Date(stand)).map((p) => [p.type, p.value]));
  return `Stand: ${t.day}.${t.month}., ${t.hour}:${t.minute} Uhr`;
}
