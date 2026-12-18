// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHttpClient } from '../../core/http/client';
import type { Standort } from '../../core/standort';
import { STANDARD_EINSTELLUNGEN } from '../../core/einstellungen';
import type { Dienste } from '../dienste';
import { jetztPunkt, SPALTE, spaltenMitte } from './Diagramm';
import { AKTUALISIERUNG_MS, VorhersageAnsicht } from './VorhersageAnsicht';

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

  it('TC-20.1: Diagramm und Stundenkacheln zeigen dieselben Stunden in denselben Spalten', async () => {
    const { d } = dienste(new Response(fixture));
    render(<VorhersageAnsicht dienste={d} standort={BERLIN} />);
    const kacheln = await screen.findAllByTestId('stunde');
    const svg = screen.getByRole('img', { name: /Temperatur zwischen/ });
    // Eine Spalte je Kachel.
    expect(svg.getAttribute('width')).toBe(String(kacheln.length * SPALTE));
    const balken = screen.getAllByTestId('balken');
    expect(balken.length).toBeGreaterThan(0);
    const mitRegen = kacheln.flatMap((k, i) =>
      /^0,0 mm$/.test(k.querySelector('.nass')!.textContent!) ? [] : [i],
    );
    // Jeder Balken steht über der Kachel derselben Stunde, und jede Kachel mit Regen hat einen Balken.
    expect(balken.map((b) => Number(b.dataset.stunde))).toEqual(mitRegen);
    for (const b of balken) {
      const i = Number(b.dataset.stunde);
      const mitte = Number(b.getAttribute('x')) + Number(b.getAttribute('width')) / 2;
      expect(mitte).toBeCloseTo(spaltenMitte(i), 5);
    }
    // Fixture: Regen 15:00–17:00 Ortszeit, die erste Kachel ist 15:00.
    expect(kacheln[0]).toHaveTextContent('15:00');
    expect(mitRegen.slice(0, 3)).toEqual([0, 1, 2]);
    expect(kacheln[1]).toHaveTextContent('0,4 mm');
  });

  it('TC-23.3: Y-Achsen für Temperatur (links) und Niederschlag (rechts) passen zu Linie und Balken', async () => {
    const { d } = dienste(new Response(fixture));
    render(<VorhersageAnsicht dienste={d} standort={BERLIN} />);
    const kacheln = await screen.findAllByTestId('stunde');
    const links = screen.getByTestId('achse-temperatur');
    const rechts = screen.getByTestId('achse-niederschlag');
    expect(links).toHaveTextContent('°C');
    expect(rechts).toHaveTextContent('mm/h');
    // Reihenfolge im Rahmen: linke Achse, Scrollbereich, rechte Achse.
    const rahmen = links.parentElement!;
    expect([...rahmen.children].map((c) => c.getAttribute('data-testid'))).toEqual([
      'achse-temperatur',
      'stundenbereich',
      'achse-niederschlag',
    ]);
    const ticks = (achse: Element) =>
      [...achse.querySelectorAll('[data-testid="tick"]')].map((g) => ({
        wert: Number(g.textContent!.replace(',', '.')),
        y: Number(g.querySelector('line')!.getAttribute('y1')),
      }));
    const n = ticks(rechts);
    expect(n[0]!.wert).toBe(0);
    const oben = n[n.length - 1]!;
    // Balkenhöhe entspricht dem Wert auf der rechten Achse.
    for (const b of screen.getAllByTestId('balken')) {
      const i = Number(b.dataset.stunde);
      const mm = Number(
        kacheln[i]!.querySelector('.nass')!.textContent!.replace(' mm', '').replace(',', '.'),
      );
      const hoehe = Number(b.getAttribute('height'));
      expect(hoehe / (n[0]!.y - oben.y)).toBeCloseTo(mm / oben.wert, 1);
    }
    // Temperatur-Teilstriche umfassen alle Werte, Hilfslinien liegen auf ihrer Höhe.
    const t = ticks(links);
    expect(t.length).toBeGreaterThanOrEqual(2);
    const gitter = [...document.querySelectorAll('svg.diagramm line.gitter')].map((l) =>
      Number(l.getAttribute('y1')),
    );
    expect(gitter).toEqual(t.map((x) => x.y));
  });

  it('TC-24.3: Raster „alle 3 Stunden“ – Grafik und Kacheln zeigen dieselben 16 Zeitpunkte', async () => {
    const { d } = dienste(new Response(fixture));
    render(
      <VorhersageAnsicht
        dienste={d}
        standort={BERLIN}
        einstellungen={{ ...STANDARD_EINSTELLUNGEN, raster: 3 }}
      />,
    );
    const kacheln = await screen.findAllByTestId('stunde');
    expect(kacheln.map((k) => k.querySelector('.zeit')!.textContent).slice(0, 4)).toEqual([
      '15:00',
      '18:00',
      '21:00',
      '00:00',
    ]);
    expect(kacheln).toHaveLength(16);
    expect(screen.getByRole('heading', { name: /Nächste 48 Stunden/ })).toHaveTextContent(
      'alle 3 Stunden',
    );
    const svg = screen.getByRole('img', { name: /Temperatur zwischen/ });
    expect(svg.getAttribute('width')).toBe(String(16 * SPALTE));
    // Balken nur bei Kacheln mit Niederschlag, in derselben Spalte.
    const mitRegen = kacheln.flatMap((k, i) =>
      /^0,0 mm$/.test(k.querySelector('.nass')!.textContent!) ? [] : [i],
    );
    expect(screen.queryAllByTestId('balken').map((b) => Number(b.dataset.stunde))).toEqual(
      mitRegen,
    );
    // Die Jetzt-Anzeige bleibt bei der aktuellen Stunde.
    expect(screen.getByTestId('jetzt')).toHaveTextContent('15:00 Uhr Ortszeit');
  });

  it('TC-26.1: Punkt auf der Temperaturkurve an der aktuellen Uhrzeit (15:30 → halb zwischen 15 und 16 Uhr)', async () => {
    const { d } = dienste(new Response(fixture));
    render(<VorhersageAnsicht dienste={d} standort={BERLIN} />);
    await screen.findAllByTestId('stunde');
    const punkt = screen.getByTestId('jetzt-punkt');
    const kreis = punkt.querySelector('circle')!;
    expect(Number(kreis.getAttribute('cx'))).toBeCloseTo(spaltenMitte(0) + SPALTE / 2, 5);
    expect(punkt).toHaveTextContent(/^Jetzt -?\d+,\d °C$/);
    // Der Punkt liegt auf der (seit MW-38 glatten) Linie: y zwischen den y-Werten der ersten
    // beiden Stundenpunkte (Anfang M und Ende des ersten C-Stücks).
    const d0 = document.querySelector('svg.diagramm path.linie')!.getAttribute('d')!;
    const zahlen = d0
      .split(/[MC ]+/)
      .filter(Boolean)
      .map((p) => Number(p.split(',')[1]));
    const [p0, p1] = [zahlen[0]!, zahlen[3]!];
    const cy = Number(kreis.getAttribute('cy'));
    expect(cy).toBeGreaterThanOrEqual(Math.min(p0, p1) - 0.1);
    expect(cy).toBeLessThanOrEqual(Math.max(p0, p1) + 0.1);
  });

  it('TC-30.4: Kacheln nach Sonnenuntergang zeigen kein Sonnensymbol (Fixture: 19–23 Uhr klar bis teils bewölkt)', async () => {
    const { d } = dienste(new Response(fixture));
    render(<VorhersageAnsicht dienste={d} standort={BERLIN} />);
    const kacheln = await screen.findAllByTestId('stunde');
    const symbol = (zeit: string) => {
      const k = kacheln.find((x) => x.querySelector('.zeit')?.textContent === zeit)!;
      return k.querySelector('.symbol')!;
    };
    // 15:00 vor Sonnenuntergang (15:52): Tagsymbol.
    expect(symbol('15:00')).toHaveTextContent('🌦️');
    expect(symbol('19:00')).toHaveTextContent('☁️');
    expect(symbol('19:00')).toHaveAccessibleName('Teilweise bewölkt');
    expect(symbol('21:00')).toHaveTextContent('🌙');
    expect(symbol('23:00')).toHaveTextContent('🌙');
  });

  it('TC-28.1: jede Stundenkachel zeigt Windstärke und Richtungspfeil', async () => {
    const { d } = dienste(new Response(fixture));
    render(<VorhersageAnsicht dienste={d} standort={BERLIN} />);
    const kacheln = await screen.findAllByTestId('stunde');
    expect(kacheln).toHaveLength(48);
    for (const k of kacheln) expect(within(k).getByTestId('wind')).toBeInTheDocument();
    // Fixture 15:00: 16,6 km/h aus 265° (W).
    const wind = within(kacheln[0]!).getByTestId('wind');
    expect(wind).toHaveAccessibleName('Wind 17 km/h aus W');
    expect(wind).toHaveTextContent('17 W');
    const pfeil = within(wind).getByTestId('windpfeil');
    expect(pfeil).toHaveStyle({ transform: 'rotate(265deg)' });
    expect(
      screen.getByText(/Wind in km\/h, der Pfeil zeigt, wohin der Wind weht/),
    ).toBeInTheDocument();
  });

  it('TC-33.3: Tagesband unter den Kacheln mit Wochentag, Breite passend zu den Kacheln', async () => {
    const { d } = dienste(new Response(fixture));
    render(<VorhersageAnsicht dienste={d} standort={BERLIN} />);
    const kacheln = await screen.findAllByTestId('stunde');
    const tage = screen.getAllByTestId('tagesabschnitt');
    // Fixture ab Sa. 12.12. 15:00, 48 Stunden: Samstag (9), Sonntag (24), Montag (15).
    expect(tage.map((t) => t.textContent)).toEqual(['Samstag', 'Sonntag', 'Montag']);
    expect(tage.map((t) => Number(t.dataset.anzahl))).toEqual([9, 24, 15]);
    expect(tage.reduce((n, t) => n + Number(t.dataset.anzahl), 0)).toBe(kacheln.length);
    expect(tage[1]).toHaveStyle({ width: `${24 * SPALTE - 4}px` });
    // Erster Abschnitt beginnt mit der ersten Kachel des Tages.
    expect(kacheln[Number(tage[1]!.dataset.start)]).toHaveTextContent(/^00:00/);
    expect(screen.getByRole('list', { name: 'Tage der Stundenvorhersage' })).toBeInTheDocument();
  });

  it('TC-26.2: jetztPunkt – Rand, Raster und fehlende Werte', () => {
    const h = 3_600_000;
    const s = (i: number, t: number | null) =>
      ({ zeit: i * h, temperatur: t }) as unknown as Parameters<typeof jetztPunkt>[0][number];
    const temp = (x: { temperatur: number | null }) => x.temperatur;
    // Raster 3 h: 1 h nach Beginn = ein Drittel der Spalte.
    const r3 = jetztPunkt([s(0, 0), s(3, 3)], h, temp)!;
    expect(r3.anteil).toBeCloseTo(1 / 3, 9);
    expect(r3.t).toBeCloseTo(1, 9);
    expect(r3.x).toBeCloseTo(spaltenMitte(0) + SPALTE / 3, 9);
    // Vor Beginn bzw. nach der zweiten Spalte wird begrenzt.
    expect(jetztPunkt([s(0, 1), s(1, 2)], -h, temp)!.anteil).toBe(0);
    expect(jetztPunkt([s(0, 1), s(1, 2)], 5 * h, temp)!.anteil).toBe(1);
    // Fehlende Werte: ohne erste Temperatur kein Punkt, ohne zweite die erste.
    expect(jetztPunkt([s(0, null), s(1, 2)], h / 2, temp)).toBeNull();
    expect(jetztPunkt([s(0, 4), s(1, null)], h / 2, temp)!.t).toBe(4);
    expect(jetztPunkt([s(0, 4)], 0, temp)).toBeNull();
  });

  describe('MW-22: automatische Aktualisierung', () => {
    beforeEach(() => {
      vi.useFakeTimers({
        toFake: ['Date', 'setInterval', 'clearInterval'],
        now: Date.UTC(2026, 11, 12, 14, 30),
      });
    });
    afterEach(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    });

    it('TC-22.1: lädt alle 5 Minuten neu, ohne die Daten auszublenden', async () => {
      const { d, fetch } = dienste(new Response(fixture), new Response(fixture));
      render(<VorhersageAnsicht dienste={d} standort={BERLIN} />);
      expect(await screen.findAllByTestId('stunde')).toHaveLength(48);
      expect(screen.getByTestId('aktualisiert')).toHaveTextContent(
        'Aktualisiert 15:30 Uhr · automatisch alle 5 Minuten',
      );
      expect(fetch).toHaveBeenCalledTimes(1);
      act(() => vi.advanceTimersByTime(AKTUALISIERUNG_MS - 1000));
      await new Promise((r) => setTimeout(r, 20));
      expect(fetch).toHaveBeenCalledTimes(1);
      act(() => vi.advanceTimersByTime(1000));
      await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
      // Kein Ladeindikator, die Kacheln bleiben stehen.
      expect(screen.queryByTestId('laden')).not.toBeInTheDocument();
      expect(screen.getAllByTestId('stunde')).toHaveLength(48);
      expect(await screen.findByText(/Aktualisiert 15:35 Uhr/)).toBeInTheDocument();
    });

    it('TC-22.2: im Hintergrund kein Abruf, beim Zurückkehren sofort', async () => {
      const { d, fetch } = dienste(new Response(fixture), new Response(fixture));
      render(<VorhersageAnsicht dienste={d} standort={BERLIN} />);
      await screen.findAllByTestId('stunde');
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      act(() => vi.advanceTimersByTime(3 * AKTUALISIERUNG_MS));
      await new Promise((r) => setTimeout(r, 20));
      expect(fetch).toHaveBeenCalledTimes(1);
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    });

    it('TC-22.3: Fehler bei der Aktualisierung lässt die angezeigten Daten stehen', async () => {
      const { d, fetch } = dienste(
        new Response(fixture),
        new Response(JSON.stringify({ error: true, reason: 'Kaputt' }), { status: 400 }),
      );
      render(<VorhersageAnsicht dienste={d} standort={BERLIN} />);
      await screen.findAllByTestId('stunde');
      act(() => vi.advanceTimersByTime(AKTUALISIERUNG_MS));
      await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
      await act(async () => {
        await new Promise((r) => setTimeout(r, 50));
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getAllByTestId('stunde')).toHaveLength(48);
    });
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
    render(
      <VorhersageAnsicht
        dienste={d}
        standort={BERLIN}
        einstellungen={{ ...STANDARD_EINSTELLUNGEN, modell: 'icon_d2' }}
      />,
    );
    expect(
      await screen.findByText('Für diesen Ort liegen keine Vorhersagedaten vor.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('modell')).toHaveTextContent('DWD ICON-D2');
  });
});

describe('Modellwahl und Einheiten (MW-06)', () => {
  const iconD2 = readFileSync(
    join(import.meta.dirname, '../../../tests/fixtures/open-meteo/forecast-berlin-icon-d2-7d.json'),
    'utf8',
  );

  it('TC-06.1/TC-06.2: ICON-D2 → models=icon_d2, Hinweis statt Werten nach der Reichweite', async () => {
    // Fixture beginnt am 13.12.2026; 01:30 Uhr Ortszeit
    vi.setSystemTime(Date.UTC(2026, 11, 13, 0, 30));
    const { d, fetch } = dienste(new Response(iconD2));
    render(
      <VorhersageAnsicht
        dienste={d}
        standort={BERLIN}
        einstellungen={{ ...STANDARD_EINSTELLUNGEN, modell: 'icon_d2' }}
      />,
    );
    // Daten bis 22:00 am 14.12.: 01:00 bis 22:00 des Folgetags = 46 Stunden
    expect(await screen.findAllByTestId('stunde')).toHaveLength(46);
    const url = new URL(String((fetch.mock.calls[0] as unknown[])[0]));
    expect(url.searchParams.get('models')).toBe('icon_d2');
    expect(url.searchParams.get('forecast_days')).toBe('3');
    expect(screen.getByText('Nächste 46 Stunden')).toBeInTheDocument();
    expect(screen.getAllByTestId('tag')).toHaveLength(1);
    const hinweise = screen.getAllByTestId('keine-daten');
    expect(hinweise[0]).toHaveTextContent('Keine Daten für dieses Modell ab Morgen, 23:00 Uhr');
    expect(hinweise[0]).toHaveTextContent('etwa 48 Stunden');
    expect(hinweise[1]).toHaveTextContent('Keine Daten für dieses Modell ab Morgen');
    // Keine Kachel zeigt erfundene Nullwerte oder Striche.
    for (const k of screen.getAllByTestId('stunde')) expect(k).not.toHaveTextContent('–');
    expect(screen.getByTestId('modell')).toHaveTextContent('DWD ICON-D2');
  });

  it('Ort außerhalb des Modellgebiets: Hinweis und keine Anfrage', () => {
    const { d, fetch } = dienste();
    const tokio: Standort = { ...BERLIN, breite: 35.69, laenge: 139.69, name: 'Tokio' };
    render(
      <VorhersageAnsicht
        dienste={d}
        standort={tokio}
        einstellungen={{ ...STANDARD_EINSTELLUNGEN, modell: 'icon_d2' }}
      />,
    );
    expect(screen.getByTestId('keine-daten')).toHaveTextContent(
      'Keine Daten für dieses Modell: Der Ort liegt außerhalb des Gebiets von DWD ICON-D2',
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it('API meldet „No data is available for this location“ → derselbe Hinweis', async () => {
    const tokioFehler = readFileSync(
      join(
        import.meta.dirname,
        '../../../tests/fixtures/open-meteo/fehler-icon-d2-ausserhalb-tokio.json',
      ),
      'utf8',
    );
    const { d } = dienste(new Response(tokioFehler, { status: 400 }));
    render(
      <VorhersageAnsicht
        dienste={d}
        standort={BERLIN}
        einstellungen={{ ...STANDARD_EINSTELLUNGEN, modell: 'icon_eu' }}
      />,
    );
    expect(await screen.findByTestId('keine-daten')).toHaveTextContent('DWD ICON-EU (Europa)');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('°F und m/s werden umgerechnet angezeigt', async () => {
    const { d } = dienste(new Response(fixture));
    render(
      <VorhersageAnsicht
        dienste={d}
        standort={BERLIN}
        einstellungen={{ ...STANDARD_EINSTELLUNGEN, temperatur: 'F', wind: 'ms' }}
      />,
    );
    const jetzt = await screen.findByTestId('jetzt');
    expect(jetzt).toHaveTextContent(/\d+,\d °F/);
    expect(jetzt).not.toHaveTextContent('°C');
    expect(jetzt).toHaveTextContent(/\d+,\d m\/s/);
    expect(jetzt).not.toHaveTextContent('km/h');
    expect(screen.getByRole('img', { name: /Temperatur zwischen .* °F/ })).toBeInTheDocument();
  });

  it('MW-13: ohne Netz → letzte gespeicherte Vorhersage mit „Stand“ und Offline-Hinweis', async () => {
    const daten = new Map<string, string>();
    let offline = false;
    const fetch = vi.fn(async () => {
      if (offline) throw new TypeError('Failed to fetch');
      return new Response(fixture);
    });
    const d: Dienste = {
      http: createHttpClient({ fetch, maxRetries: 0 }),
      speicher: { getItem: (k) => daten.get(k) ?? null, setItem: (k, v) => void daten.set(k, v) },
      geolocation: null,
    };
    render(<VorhersageAnsicht dienste={d} standort={BERLIN} />);
    expect(await screen.findByTestId('jetzt')).toBeInTheDocument();
    expect(screen.queryByTestId('offline-hinweis')).toBeNull();
    cleanup();

    offline = true;
    d.http.clearCache();
    render(<VorhersageAnsicht dienste={d} standort={BERLIN} />);
    expect(await screen.findByTestId('offline-hinweis')).toHaveTextContent(
      'Stand: 12.12., 15:30 Uhr',
    );
    expect(screen.getByTestId('jetzt')).toBeInTheDocument();
  });

  it('TC-18.1: keine gefühlte Temperatur', async () => {
    const { d } = dienste();
    render(<VorhersageAnsicht dienste={d} standort={BERLIN} />);
    expect(await screen.findByTestId('jetzt')).not.toHaveTextContent(/gefühlt/i);
  });
});
