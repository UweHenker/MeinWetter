/**
 * Wettermodelle, die der Nutzer wählen kann (MW-06). Die Bezeichner sind die
 * `models=`-Werte der Open-Meteo-Forecast-API; am 13.12.2026 gegen die API geprüft
 * (alle sechs liefern HTTP 200 für Berlin).
 */

/** Rechteckiges Modellgebiet in Grad (Näherung der Open-Meteo-Doku). */
export interface Gebiet {
  sued: number;
  nord: number;
  west: number;
  ost: number;
}

export interface ModellInfo {
  /** Open-Meteo-Bezeichner für `models=`. */
  id: string;
  name: string;
  /** Gitterweite, z. B. „2 km“. */
  aufloesung: string;
  /** Abgedecktes Gebiet in Worten. */
  region: string;
  /** Rechteck des Gebiets; `null` bei globalen Modellen. */
  gebiet: Gebiet | null;
  /** Vorhersagereichweite eines Laufs in Stunden. */
  reichweiteStunden: number;
}

export const STANDARD_MODELL = 'best_match';

export const MODELLE: readonly ModellInfo[] = [
  {
    id: 'best_match',
    name: 'Automatisch (Open-Meteo Best Match)',
    aufloesung: 'je nach Ort 1–25 km',
    region: 'weltweit',
    gebiet: null,
    reichweiteStunden: 384,
  },
  {
    id: 'icon_d2',
    name: 'DWD ICON-D2',
    aufloesung: '2 km',
    region: 'Mitteleuropa (Deutschland und Nachbarländer)',
    gebiet: { sued: 43.18, nord: 58.08, west: -3.94, ost: 20.34 },
    reichweiteStunden: 48,
  },
  {
    id: 'icon_eu',
    name: 'DWD ICON-EU',
    aufloesung: '7 km',
    region: 'Europa',
    gebiet: { sued: 29.5, nord: 70.5, west: -23.5, ost: 62.5 },
    reichweiteStunden: 120,
  },
  {
    id: 'ecmwf_ifs025',
    name: 'ECMWF IFS',
    aufloesung: '25 km',
    region: 'weltweit',
    gebiet: null,
    reichweiteStunden: 360,
  },
  {
    id: 'gfs_seamless',
    name: 'NOAA GFS',
    aufloesung: '13–25 km',
    region: 'weltweit',
    gebiet: null,
    reichweiteStunden: 384,
  },
  {
    id: 'meteofrance_arome_france',
    name: 'Météo-France AROME',
    aufloesung: '2,5 km',
    region: 'Frankreich und Nachbarländer',
    gebiet: { sued: 37.5, nord: 55.4, west: -12, ost: 16 },
    reichweiteStunden: 42,
  },
];

export function modellInfo(id: string | null | undefined): ModellInfo | undefined {
  return MODELLE.find((m) => m.id === (id || STANDARD_MODELL));
}

/** Anzeigename; unbekannte Bezeichner erscheinen unverändert. */
export function modellName(id?: string | null): string {
  return modellInfo(id)?.name ?? String(id);
}

/** Liegt der Ort im Modellgebiet? Globale und unbekannte Modelle gelten als überall verfügbar. */
export function imModellgebiet(
  id: string | null | undefined,
  ort: { breite: number; laenge: number },
): boolean {
  const g = modellInfo(id)?.gebiet;
  if (!g) return true;
  return (
    ort.breite >= g.sued && ort.breite <= g.nord && ort.laenge >= g.west && ort.laenge <= g.ost
  );
}

/**
 * Wie viele Tage abgefragt werden: höchstens `maxTage`, bei kurzer Reichweite weniger.
 * Ein Tag mehr als die Reichweite, weil die Reihe um Mitternacht Ortszeit beginnt.
 */
export function abfrageTage(id: string | null | undefined, maxTage = 7): number {
  const stunden = modellInfo(id)?.reichweiteStunden ?? maxTage * 24;
  return Math.max(1, Math.min(maxTage, Math.ceil(stunden / 24) + 1));
}

/** Kurzbeschreibung, z. B. „2 km · Mitteleuropa (…) · bis 48 Stunden“. */
export function modellBeschreibung(m: ModellInfo): string {
  const reichweite =
    m.reichweiteStunden <= 120
      ? `bis ${m.reichweiteStunden} Stunden`
      : `bis ${Math.round(m.reichweiteStunden / 24)} Tage`;
  return `${m.aufloesung} · ${m.region} · ${reichweite}`;
}
