// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHttpClient } from '../../core/http/client';
import { SCHLUESSEL_FAVORITEN, type GeolocationLike } from '../../core/standort';
import { App } from '../App';
import type { Dienste } from '../dienste';

function dienste(opts: { geo?: GeolocationLike | null; antwort?: unknown } = {}) {
  const daten = new Map<string, string>();
  const fetch = vi.fn(
    async () => new Response(JSON.stringify(opts.antwort ?? { results: [] }), { status: 200 }),
  );
  const d: Dienste = {
    http: createHttpClient({ fetch }),
    speicher: { getItem: (k) => daten.get(k) ?? null, setItem: (k, v) => void daten.set(k, v) },
    geolocation: opts.geo === undefined ? null : opts.geo,
  };
  return { d, fetch, daten };
}

afterEach(cleanup);

const aktiv = () => screen.getByTestId('aktiver-standort');

describe('Standortauswahl', () => {
  it('ungültige Koordinaten: Fehlermeldung und kein API-Aufruf', () => {
    const { d, fetch } = dienste();
    render(<App dienste={d} />);
    fireEvent.change(screen.getByLabelText('Breite'), { target: { value: '91' } });
    fireEvent.change(screen.getByLabelText('Länge'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
    const alarm = screen.getByRole('alert');
    expect(alarm).toHaveTextContent('Breite muss zwischen');
    expect(alarm).toHaveTextContent('Länge: bitte eine Zahl eingeben.');
    expect(aktiv()).toHaveTextContent('Noch kein Standort gewählt.');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('gültige Koordinaten werden übernommen und gespeichert', () => {
    const { d, daten } = dienste();
    render(<App dienste={d} />);
    fireEvent.change(screen.getByLabelText('Breite'), { target: { value: '52,52' } });
    fireEvent.change(screen.getByLabelText('Länge'), { target: { value: '13.405' } });
    fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
    expect(aktiv()).toHaveTextContent('52,5200, 13,4050');
    expect(daten.get('meinwetter.standort.letzter')).toContain('52.52');
  });

  it('GPS verweigert: Meldung und Fokus im Suchfeld', async () => {
    const geo: GeolocationLike = { getCurrentPosition: (_ok, err) => err({ code: 1 }) };
    const { d } = dienste({ geo });
    render(<App dienste={d} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Mein Standort' }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('verweigert');
    expect(screen.getByLabelText('Ort suchen')).toHaveFocus();
  });

  it('ohne Geolocation-Unterstützung erscheint eine Meldung', async () => {
    const { d } = dienste({ geo: null });
    render(<App dienste={d} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Mein Standort' }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('unterstützt keine');
  });

  it('GPS-Erfolg setzt den Standort; Favorit speichern und entfernen', async () => {
    const geo: GeolocationLike = {
      getCurrentPosition: (ok) => ok({ coords: { latitude: 52.52, longitude: 13.405 } }),
    };
    const { d, daten } = dienste({ geo });
    render(<App dienste={d} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Mein Standort' }));
    });
    expect(aktiv()).toHaveTextContent('52,5200, 13,4050');

    fireEvent.click(screen.getByRole('button', { name: 'Als Favorit speichern' }));
    expect(screen.getByRole('status')).toHaveTextContent('Als Favorit gespeichert.');
    expect(screen.getByRole('button', { name: 'Ist Favorit' })).toBeDisabled();
    const liste = screen.getByRole('list', { name: 'Favoriten' });
    expect(within(liste).getAllByRole('listitem')).toHaveLength(1);
    expect(JSON.parse(daten.get(SCHLUESSEL_FAVORITEN)!)).toHaveLength(1);

    fireEvent.click(within(liste).getByRole('button', { name: /entfernen/ }));
    expect(screen.queryByRole('list', { name: 'Favoriten' })).toBeNull();
  });

  it('Ortssuche zeigt Treffer mit Region und Land; Klick setzt den Standort', async () => {
    vi.useFakeTimers();
    try {
      const { d, fetch } = dienste({
        antwort: {
          results: [
            {
              name: 'München',
              admin1: 'Bayern',
              country: 'Deutschland',
              latitude: 48.13743,
              longitude: 11.57549,
            },
          ],
        },
      });
      render(<App dienste={d} />);
      fireEvent.change(screen.getByLabelText('Ort suchen'), { target: { value: 'Münch' } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(400);
      });
      expect(fetch).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole('button', { name: 'München, Bayern, Deutschland' }));
      expect(aktiv()).toHaveTextContent('München, Bayern, Deutschland');
      expect(aktiv()).toHaveTextContent('48,1374, 11,5755');
      expect(screen.getByLabelText('Ort suchen')).toHaveValue('');
    } finally {
      vi.useRealTimers();
    }
  });

  it('Ortssuche ohne Treffer und mit Fehler', async () => {
    vi.useFakeTimers();
    try {
      const { d, fetch } = dienste();
      render(<App dienste={d} />);
      fireEvent.change(screen.getByLabelText('Ort suchen'), { target: { value: 'Xyzzy' } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(400);
      });
      expect(screen.getByText('Kein Ort gefunden.')).toBeInTheDocument();

      fetch.mockRejectedValueOnce(new TypeError('offline'));
      fireEvent.change(screen.getByLabelText('Ort suchen'), { target: { value: 'Berlin' } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(400);
      });
      expect(screen.getByRole('alert')).toHaveTextContent('Internetverbindung');
    } finally {
      vi.useRealTimers();
    }
  });
});
