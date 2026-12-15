// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SCHLUESSEL_EINSTELLUNGEN } from '../core/einstellungen';
import { createHttpClient } from '../core/http/client';
import { App } from './App';
import type { Dienste } from './dienste';

afterEach(cleanup);

function dienste(): { d: Dienste; daten: Map<string, string> } {
  const daten = new Map<string, string>();
  return {
    daten,
    d: {
      http: createHttpClient({ fetch: vi.fn(async () => new Response('{}')), maxRetries: 0 }),
      speicher: { getItem: (k) => daten.get(k) ?? null, setItem: (k, v) => void daten.set(k, v) },
      geolocation: null,
    },
  };
}

describe('App', () => {
  it('zeigt den Titel MeinWetter', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'MeinWetter' })).toBeInTheDocument();
  });

  it('Einstellungen werden gespeichert und beim nächsten Start geladen', () => {
    const { d, daten } = dienste();
    render(<App dienste={d} />);
    const bereich = screen.getByRole('region', { name: 'Einstellungen' });
    fireEvent.change(within(bereich).getByLabelText('Wettermodell'), {
      target: { value: 'icon_eu' },
    });
    fireEvent.change(within(bereich).getByLabelText('Temperatur'), { target: { value: 'F' } });
    fireEvent.change(within(bereich).getByLabelText('Wind'), { target: { value: 'ms' } });
    // TC-24.2: Zeitraster wird gespeichert.
    fireEvent.change(within(bereich).getByLabelText('Zeitraster'), { target: { value: '2' } });
    expect(JSON.parse(daten.get(SCHLUESSEL_EINSTELLUNGEN)!)).toEqual({
      modell: 'icon_eu',
      temperatur: 'F',
      wind: 'ms',
      istQuelle: 'automatisch',
      raster: 2,
    });
    expect(within(bereich).getByTestId('modell-info')).toHaveTextContent('7 km · Europa');
    expect(screen.getByTestId('modell')).toHaveTextContent('DWD ICON-EU');

    cleanup();
    render(<App dienste={d} />);
    expect(screen.getByLabelText('Wettermodell')).toHaveValue('icon_eu');
    expect(screen.getByLabelText('Temperatur')).toHaveValue('F');
    expect(screen.getByLabelText('Zeitraster')).toHaveValue('2');
    expect(screen.getByLabelText('Wind')).toHaveValue('ms');
  });
});
