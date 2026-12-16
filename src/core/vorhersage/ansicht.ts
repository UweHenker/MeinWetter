import type { Vorhersage, VorhersageStunde, VorhersageTag } from './client';

/**
 * Hilfen für die Vorhersage-Ansicht (MW-05). Framework-frei; alle Zeiten kommen
 * aus der Ortszeit des Standorts (`lokal`), nie aus der Gerätezeit.
 */

/** Index der Stunde, in die `jetztMs` fällt; vor Beginn der Reihe 0, ohne Stunden `null`. */
export function aktuellerIndex(
  stunden: readonly VorhersageStunde[],
  jetztMs: number,
): number | null {
  if (stunden.length === 0) return null;
  let index = 0;
  for (let i = 0; i < stunden.length; i++) {
    if (stunden[i]!.zeit <= jetztMs) index = i;
    else break;
  }
  return index;
}

/** Die aktuelle Stunde und die folgenden, insgesamt höchstens `anzahl` (Standard 48). */
export function stundenAbJetzt(v: Vorhersage, jetztMs: number, anzahl = 48): VorhersageStunde[] {
  const start = aktuellerIndex(v.stunden, jetztMs);
  return start === null ? [] : v.stunden.slice(start, start + anzahl);
}

/** `2026-12-12T15:00` → `15:00`. */
export function uhrzeit(lokal: string): string {
  return lokal.slice(11, 16);
}

/** Eigene Kürzel, weil ICU-Versionen „Mo“ bzw. „Mo.“ liefern. */
const WOCHENTAGE = ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'] as const;

function alsUtcMittag(datum: string): Date {
  const [y, m, d] = datum.slice(0, 10).split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d, 12));
}

/** Tagesbeschriftung: „Heute“, „Morgen“ oder z. B. „Mo., 14.12.“ (Datum in Ortszeit). */
export function tagesname(datum: string, heute: string): string {
  if (datum === heute) return 'Heute';
  const morgen = alsUtcMittag(heute);
  morgen.setUTCDate(morgen.getUTCDate() + 1);
  if (datum === morgen.toISOString().slice(0, 10)) return 'Morgen';
  const t = alsUtcMittag(datum);
  return `${WOCHENTAGE[t.getUTCDay()]}, ${t.getUTCDate()}.${t.getUTCMonth() + 1}.`;
}

const WOCHENTAGE_LANG = [
  'Sonntag',
  'Montag',
  'Dienstag',
  'Mittwoch',
  'Donnerstag',
  'Freitag',
  'Samstag',
] as const;

/** MW-33: Wochentag eines Datums `JJJJ-MM-TT`, lang („Mittwoch“) oder kurz („Mi.“). */
export function wochentag(datum: string, kurz = false): string {
  const t = alsUtcMittag(datum).getUTCDay();
  return kurz ? WOCHENTAGE[t]! : WOCHENTAGE_LANG[t]!;
}

export interface TagesAbschnitt {
  /** Kalenderdatum `JJJJ-MM-TT` in Ortszeit. */
  datum: string;
  /** Index der ersten Stunde des Tages in der Liste. */
  start: number;
  /** Anzahl aufeinanderfolgender Stunden dieses Tages. */
  anzahl: number;
}

/**
 * MW-33: Teilt die angezeigten Stunden in zusammenhängende Tage (Ortszeit). Funktioniert in jedem
 * Raster, weil nur das Datum der Einträge zählt, nicht die Uhrzeit 00:00.
 */
export function tagesAbschnitte(stunden: readonly { lokal: string }[]): TagesAbschnitt[] {
  const r: TagesAbschnitt[] = [];
  stunden.forEach((s, i) => {
    const datum = s.lokal.slice(0, 10);
    const letzter = r.at(-1);
    if (letzter && letzter.datum === datum) letzter.anzahl++;
    else r.push({ datum, start: i, anzahl: 1 });
  });
  return r;
}

const RICHTUNGEN = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'] as const;

/** Windrichtung in Grad → Himmelsrichtung (aus der der Wind kommt). */
export function himmelsrichtung(grad: number | null): string | null {
  if (grad === null || !Number.isFinite(grad)) return null;
  const i = Math.round((((grad % 360) + 360) % 360) / 45) % 8;
  return RICHTUNGEN[i]!;
}

/** Hat die Stunde Modelldaten? Nach dem Ende der Modellreichweite liefert Open-Meteo nur `null`. */
export function hatDaten(s: VorhersageStunde): boolean {
  return s.temperatur !== null || s.wettercode !== null;
}

export interface Abgeschnitten<T> {
  /** Einträge bis zum letzten mit Daten. */
  eintraege: T[];
  /** Erster weggelassener Eintrag (Beginn der Lücke), sonst `null`. */
  luecke: T | null;
}

/**
 * Schneidet Einträge ohne Daten am Ende ab, statt sie leer oder als 0 zu zeigen
 * (z. B. ICON-D2 nach etwa 48 Stunden).
 */
export function bisDatenende<T>(
  eintraege: readonly T[],
  mitDaten: (e: T) => boolean,
): Abgeschnitten<T> {
  let ende = eintraege.length;
  while (ende > 0 && !mitDaten(eintraege[ende - 1]!)) ende--;
  return { eintraege: eintraege.slice(0, ende), luecke: eintraege[ende] ?? null };
}

/** Hat der Tag Modelldaten? */
export function tagHatDaten(t: VorhersageTag): boolean {
  return t.tmax !== null || t.tmin !== null || t.wettercode !== null;
}

/**
 * MW-24: Jede `n`-te Stunde ab der ersten (n = 1, 2 oder 3). Grafik und Kacheln zeigen dieselbe
 * Auswahl; die Werte sind die der jeweiligen Stunde, nicht gemittelt oder summiert.
 */
export function imRaster<T>(eintraege: readonly T[], n: number): T[] {
  const schritt = Number.isInteger(n) && n >= 1 ? n : 1;
  return eintraege.filter((_, i) => i % schritt === 0);
}

/**
 * MW-30: Liegt die Stunde nachts, also vor Sonnenaufgang oder ab Sonnenuntergang ihres Tages?
 * Verglichen wird in Ortszeit des Standorts (`lokal`). Ohne passenden Tag oder ohne Sonnenzeiten
 * (Polartag/-nacht, alte gespeicherte Daten) `false`, dann bleibt das Tagsymbol.
 */
export function istNacht(
  s: Pick<VorhersageStunde, 'lokal'>,
  tage: readonly Pick<VorhersageTag, 'datum' | 'sonnenaufgang' | 'sonnenuntergang'>[],
): boolean {
  const tag = tage.find((t) => t.datum === s.lokal.slice(0, 10));
  const auf = tag?.sonnenaufgang?.lokal;
  const unter = tag?.sonnenuntergang?.lokal;
  if (!auf || !unter) return false;
  return s.lokal < auf || s.lokal >= unter;
}
