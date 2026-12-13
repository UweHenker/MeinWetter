import { describe, expect, it } from 'vitest';
import type { SchluesselWertSpeicher } from '../standort/speicher';
import type { Vorhersage } from './client';
import {
  ladeLetzteVorhersage,
  SCHLUESSEL_LETZTE_VORHERSAGE,
  speichereLetzteVorhersage,
  standText,
} from './offline';

function speicher(): SchluesselWertSpeicher & { daten: Map<string, string> } {
  const daten = new Map<string, string>();
  return { daten, getItem: (k) => daten.get(k) ?? null, setItem: (k, v) => void daten.set(k, v) };
}

const V: Vorhersage = {
  breite: 52.52,
  laenge: 13.4,
  hoehe: 38,
  zeitzone: 'Europe/Berlin',
  zeitzoneKuerzel: 'CET',
  stunden: [],
  tage: [],
};
const BERLIN = { breite: 52.52, laenge: 13.405 };
const STAND = Date.UTC(2026, 11, 12, 14, 30);

describe('Letzte Vorhersage (MW-13)', () => {
  it('speichert und lädt für denselben Ort und dasselbe Modell', () => {
    const s = speicher();
    expect(speichereLetzteVorhersage(s, BERLIN, 'best_match', V, STAND)).toBe(true);
    const g = ladeLetzteVorhersage(s, { breite: 52.52001, laenge: 13.40501 }, 'best_match');
    expect(g?.stand).toBe(STAND);
    expect(g?.vorhersage).toEqual(V);
  });

  it('anderer Ort, anderes Modell oder kaputte Daten → null', () => {
    const s = speicher();
    speichereLetzteVorhersage(s, BERLIN, 'best_match', V, STAND);
    expect(ladeLetzteVorhersage(s, { breite: 48.1, laenge: 11.6 }, 'best_match')).toBeNull();
    expect(ladeLetzteVorhersage(s, BERLIN, 'icon_d2')).toBeNull();
    s.daten.set(SCHLUESSEL_LETZTE_VORHERSAGE, '{kaputt');
    expect(ladeLetzteVorhersage(s, BERLIN, 'best_match')).toBeNull();
    s.daten.set(SCHLUESSEL_LETZTE_VORHERSAGE, '42');
    expect(ladeLetzteVorhersage(s, BERLIN, 'best_match')).toBeNull();
    s.daten.set(
      SCHLUESSEL_LETZTE_VORHERSAGE,
      JSON.stringify({
        breite: 52.52,
        laenge: 13.405,
        stand: 1,
        modell: 'best_match',
        vorhersage: { stunden: 'x' },
      }),
    );
    expect(ladeLetzteVorhersage(s, BERLIN, 'best_match')).toBeNull();
    expect(ladeLetzteVorhersage(speicher(), BERLIN, 'best_match')).toBeNull();
  });

  it('gesperrter Speicher: kein Absturz', () => {
    const gesperrt: SchluesselWertSpeicher = {
      getItem: () => {
        throw new Error('gesperrt');
      },
      setItem: () => {
        throw new Error('voll');
      },
    };
    expect(speichereLetzteVorhersage(gesperrt, BERLIN, 'best_match', V, STAND)).toBe(false);
    expect(ladeLetzteVorhersage(gesperrt, BERLIN, 'best_match')).toBeNull();
  });

  it('Stand-Text in Ortszeit', () => {
    expect(standText(STAND, 'Europe/Berlin')).toBe('Stand: 12.12., 15:30 Uhr');
  });
});
