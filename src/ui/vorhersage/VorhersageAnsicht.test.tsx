// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHttpClient } from '../../core/http/client';
import type { Standort } from '../../core/standort';
import type { Dienste } from '../dienste';
import { VorhersageAnsicht } from './VorhersageAnsicht';

const fixture = readFileSync(
  join(import.meta.dirname, '../../../tests/fixtures/open-meteo/forecast-berlin-7d.json'),
  'utf8',
);
const BERLIN: Standort = {
  breite: 52.52,
  laenge: 13.405,
  name: 'Berlin',
  region: null,
  land: null,
  quelle: 'suche',
};

function dienste(...antworten: Response[]) {
  const fetch = vi.fn(async () => antworten.shift() ?? new Response(fixture));
  const d: Dienste = {
    http: createHttpClient({ fetch, maxRetries: 0 }),
    speicher: { getItem: () => null, setItem: () => {} },
    geolocation: null,
  };
  return { d, fetch };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 12, 14, 30) });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Vorhersage-Ansicht', () => {
  it('ohne Standort: Hinweis und kein Abruf', () => {
    const { d, fetch } = dienste();
    render(<VorhersageAnsicht dienste={d} standort={null} />);
    expect(screen.getByText('Bitte zuerst einen Standort wählen.')).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('zeigt Laden, dann Jetzt, 48 Stunden, 7 Tage und die Quellenangabe', async () => {
    const { d } = dienste(new Response(fixture));
    render(<VorhersageAnsicht dienste={d} standort={BERLIN} />);
    expect(screen.getByRole('status')).toHaveTextContent('Vorhersage wird geladen');
    expect(await screen.findAllByTestId('stunde')).toHaveLength(48);
    expect(screen.getAllByTestId('tag')).toHaveLength(7);
    const jetzt = screen.getByTestId('jetzt');
    expect(jetzt).toHaveTextContent('15:00 Uhr Ortszeit');
    expect(jetzt).toHaveTextContent(/\d+,\d °C/);
    expect(screen.getAllByTestId('tag')[0]).toHaveTextContent('Heute');
    // Tmin −0,4 °C erscheint als 0°, nicht als „-0°“.
    expect(screen.getAllByTestId('tag')[0]).not.toHaveTextContent('-0°');
    expect(screen.getByText(/Wetterdaten:/)).toHaveTextContent(
      'Wetterdaten: Open-Meteo.com (CC BY 4.0)',
    );
    expect(screen.getByTestId('modell')).toHaveTextContent('Best Match');
    expect(screen.getByRole('img', { name: /Temperatur zwischen/ })).toBeInTheDocument();
  });

  it('Fehler: Meldung und „Erneut versuchen“ lädt neu', async () => {
    const { d, fetch } = dienste(
      new Response(JSON.stringify({ error: true, reason: 'Kaputt' }), { status: 400 }),
      new Response(fixture),
    );
    render(<VorhersageAnsicht dienste={d} standort={BERLIN} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Kaputt');
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findAllByTestId('stunde')).toHaveLength(48);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('leere Daten: Hinweis', async () => {
    const leer = JSON.stringify({
      latitude: 1,
      longitude: 2,
      utc_offset_seconds: 0,
      timezone: 'GMT',
      hourly: { time: [] },
    });
    const { d } = dienste(new Response(leer));
    render(<VorhersageAnsicht dienste={d} standort={BERLIN} modell="icon_d2" />);
    expect(
      await screen.findByText('Für diesen Ort liegen keine Vorhersagedaten vor.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('modell')).toHaveTextContent('icon_d2');
  });
});
