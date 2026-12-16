import type { Wert } from './vergleich/kennzahlen';

/**
 * Normalisierte stündliche Zeitreihe, gemeinsam für die Vorhersage von gestern (MW-07)
 * und das Ist-Wetter (MW-08). Ein Eintrag je Stunde und Größe („langes“ Format).
 */
export type Groesse = 'temperatur' | 'niederschlag' | 'wind' | 'boe';

export const GROESSEN: readonly Groesse[] = ['temperatur', 'niederschlag', 'wind', 'boe'];

/** Interne Einheiten aller Quellen. Die Anzeige rechnet erst in der Oberfläche um (MW-06). */
export const EINHEITEN: Record<Groesse, string> = {
  temperatur: '°C',
  niederschlag: 'mm',
  wind: 'km/h',
  boe: 'km/h',
};

/**
 * MW-28: Windrichtung einer Stunde in Grad (woher der Wind kommt, 0 = Nord). Getrennt von der
 * Zeitreihe, weil eine Richtung keine Abweichung im Sinne von Vorhersage − Ist hat.
 */
export interface Windrichtung {
  /** Zeitstempel der Stunde als UTC in Millisekunden. */
  zeit: number;
  /** Fehlende Werte bleiben `null`. */
  grad: Wert;
}

export interface ZeitreihenWert {
  /** Zeitstempel der Stunde als UTC in Millisekunden. */
  zeit: number;
  /** Dieselbe Stunde in Ortszeit des Standorts, `JJJJ-MM-TTTHH:MM`. */
  lokal: string;
  variable: Groesse;
  /** Fehlende Werte bleiben `null`, nie 0. */
  wert: Wert;
  einheit: string;
}
