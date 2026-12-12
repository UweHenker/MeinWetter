import { createHttpClient, type HttpClient } from '../core/http/client';
import type { SchluesselWertSpeicher } from '../core/standort';
import type { GeolocationLike } from '../core/standort';

/** Browser-Anbindungen der Kernlogik. Eine Instanz pro App, damit Cache und Drosselung greifen. */
export interface Dienste {
  http: HttpClient;
  speicher: SchluesselWertSpeicher;
  geolocation: GeolocationLike | null;
}

/** Fällt auf einen flüchtigen Speicher zurück, wenn `localStorage` gesperrt ist (z. B. privater Modus). */
function browserSpeicher(): SchluesselWertSpeicher {
  try {
    const probe = '__meinwetter_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    const daten = new Map<string, string>();
    return { getItem: (k) => daten.get(k) ?? null, setItem: (k, v) => void daten.set(k, v) };
  }
}

export function browserDienste(): Dienste {
  return {
    http: createHttpClient({ fetch: (url, init) => window.fetch(url, init) }),
    speicher: browserSpeicher(),
    geolocation: 'geolocation' in navigator ? navigator.geolocation : null,
  };
}
