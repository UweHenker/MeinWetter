import { useCallback, useEffect, useState } from 'react';

/** Seiten der App. Die Pfade funktionieren auch als Direktaufruf (SPA-Fallback). */
export const SEITEN = {
  '/': 'Vorhersage',
  '/rueckblick': 'Rückblick',
  '/genauigkeit': 'Genauigkeit',
  '/info': 'Info',
} as const;

export type Pfad = keyof typeof SEITEN;

function normalisiere(pfad: string): Pfad {
  const p = pfad.replace(/\/+$/, '') || '/';
  return p in SEITEN ? (p as Pfad) : '/';
}

/** Minimaler Router über die History-API, ohne zusätzliche Abhängigkeit. */
export function usePfad(): [Pfad, (p: Pfad) => void] {
  const [pfad, setPfad] = useState<Pfad>(() => normalisiere(window.location.pathname));
  useEffect(() => {
    const zurueck = () => setPfad(normalisiere(window.location.pathname));
    window.addEventListener('popstate', zurueck);
    return () => window.removeEventListener('popstate', zurueck);
  }, []);
  const gehe = useCallback((p: Pfad) => {
    if (window.location.pathname !== p) window.history.pushState(null, '', p);
    setPfad(p);
  }, []);
  return [pfad, gehe];
}
