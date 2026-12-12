import type { Standort } from './standort';

/**
 * GPS-Abfrage über eine injizierte Geolocation-Schnittstelle (im Browser
 * `navigator.geolocation`), damit `src/core` keine Browser-Globals nutzt.
 */
export interface GeolocationLike {
  getCurrentPosition(
    erfolg: (pos: { coords: { latitude: number; longitude: number } }) => void,
    fehler: (err: { code: number; message?: string }) => void,
    optionen?: { timeout?: number; maximumAge?: number; enableHighAccuracy?: boolean },
  ): void;
}

export const GPS_TIMEOUT_MS = 10_000;

export type GpsFehlerArt = 'verweigert' | 'nicht-verfuegbar' | 'zeitueberschreitung' | 'fehlt';

export class GpsFehler extends Error {
  override readonly name = 'GpsFehler';
  constructor(readonly art: GpsFehlerArt) {
    super(GPS_MELDUNGEN[art]);
  }
}

const GPS_MELDUNGEN: Record<GpsFehlerArt, string> = {
  verweigert:
    'Der Zugriff auf den Standort wurde verweigert. Bitte einen Ort suchen oder Koordinaten eingeben.',
  'nicht-verfuegbar':
    'Der Standort konnte nicht bestimmt werden. Bitte einen Ort suchen oder Koordinaten eingeben.',
  zeitueberschreitung:
    'Die Standortbestimmung hat zu lange gedauert. Bitte einen Ort suchen oder Koordinaten eingeben.',
  fehlt:
    'Dieses Gerät unterstützt keine Standortbestimmung. Bitte einen Ort suchen oder Koordinaten eingeben.',
};

/** Fehlercodes laut Geolocation-Spezifikation: 1 verweigert, 2 nicht verfügbar, 3 Timeout. */
function artAusCode(code: number): GpsFehlerArt {
  if (code === 1) return 'verweigert';
  if (code === 3) return 'zeitueberschreitung';
  return 'nicht-verfuegbar';
}

export function holeGpsStandort(
  geo: GeolocationLike | null | undefined,
  timeoutMs = GPS_TIMEOUT_MS,
): Promise<Standort> {
  return new Promise((resolve, reject) => {
    if (!geo) {
      reject(new GpsFehler('fehlt'));
      return;
    }
    geo.getCurrentPosition(
      (pos) =>
        resolve({
          breite: pos.coords.latitude,
          laenge: pos.coords.longitude,
          name: null,
          region: null,
          land: null,
          quelle: 'gps',
        }),
      (err) => reject(new GpsFehler(artAusCode(err.code))),
      { timeout: timeoutMs, maximumAge: 5 * 60_000, enableHighAccuracy: false },
    );
  });
}
