// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STANDARD_EINSTELLUNGEN } from '../../core/einstellungen';
import { createHttpClient } from '../../core/http/client';
import type { Standort } from '../../core/standort';
import type { Dienste } from '../dienste';
import { Rueckblick, StundenTabelle } from './Rueckblick';

const fixture = (name: string, ordner = 'open-meteo') =>
  readFileSync(join(import.meta.dirname, '../../../tests/fixtures', ordner, name), 'utf8');
const BERLIN: Standort = {
  breite: 52.52,
  laenge: 13.405,
  name: 'Berlin',
  region: null,
  land: null,
  quelle: 'suche',
};
const TOKIO: Standort = { ...BERLIN, breite: 35.6895, laenge: 139.6917, name: 'Tokio' };
/** 12.12.2026 mittags: „gestern“ ist der 11.12. (Fixture). */
const JETZT = Date.UTC(2026, 11, 12, 11);

function dienste(...antworten: Response[]) {
  const fetch = vi.fn(async (url: string) => {
    if (url.includes('api.brightsky.dev')) {
      return new Response(fixture('weather-berlin-2026-12-11.json', 'brightsky'));
    }
    if (url.includes('historical-forecast-api')) {
      return new Response(fixture('historical-forecast-berlin-2026-12-11.json'));
    }
    return antworten.shift() ?? new Response(fixture('previous-runs-berlin-2026-12-11.json'));
  });
  /** Nur die Aufrufe der Previous Runs API. */
  const vorhersagen = () =>
    fetch.mock.calls.map((c) => String(c[0])).filter((u) => u.includes('previous-runs'));
  const d: Dienste = {
    http: createHttpClient({ fetch, maxRetries: 0 }),
    speicher: { getItem: () => null, setItem: () => {} },
    geolocation: null,
  };
  return { d, fetch, vorhersagen };
}

afterEach(cleanup);

describe('Vorhersage von gestern', () => {
  it('ohne Standort: Hinweis und kein Abruf', () => {
    const { d, fetch } = dienste();
    render(<Rueckblick dienste={d} standort={null} jetzt={JETZT} />);
    expect(screen.getByText('Bitte zuerst einen Standort wählen.')).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('TC-27.1: Diagramm und Abweichung haben beschriftete Y-Achsen links und rechts', async () => {
    const { d } = dienste();
    render(<Rueckblick dienste={d} standort={BERLIN} jetzt={JETZT} />);
    const zeilen = await screen.findAllByTestId('gestern-stunde');
    const zahl = (t: string) => Number(t.replace('−', '-').replace('+', '').replace(',', '.'));
    const ticks = (id: string) =>
      [...screen.getByTestId(id).querySelectorAll('[data-testid="tick"]')].map((g) =>
        zahl(g.textContent!),
      );
    for (const id of ['achse-wert-links', 'achse-wert-rechts']) {
      expect(screen.getByTestId(id)).toHaveTextContent('°C');
    }
    // Die Wertachse umfasst alle Vorhersage- und Ist-Werte der Tabelle.
    const werte = zeilen.flatMap((z) =>
      [...z.querySelectorAll('td')].slice(0, 2).map((td) => zahl(td.textContent!)),
    );
    const w = ticks('achse-wert-links');
    expect(w.length).toBeGreaterThanOrEqual(2);
    expect(Math.min(...w)).toBeLessThanOrEqual(Math.min(...werte));
    expect(Math.max(...w)).toBeGreaterThanOrEqual(Math.max(...werte));
    expect(ticks('achse-wert-rechts')).toEqual(w);
    // Abweichungsachse: symmetrisch um 0, mit Vorzeichen.
    const a = ticks('achse-abweichung-links');
    expect(a).toContain(0);
    expect(Math.min(...a)).toBe(-Math.max(...a));
    expect(screen.getByTestId('achse-abweichung-links')).toHaveTextContent('± °C');
    expect(screen.getByTestId('achse-abweichung-rechts').textContent).toMatch(/\+\d/);
  });

  it('TC-28.2/TC-35.1: Wind zeigt die Richtung von Vorhersage und Ist, Böen und Temperatur nicht', async () => {
    const pr = JSON.parse(fixture('previous-runs-berlin-2026-12-11.json')) as {
      hourly: Record<string, unknown[]>;
    };
    pr.hourly.wind_direction_10m_previous_day1 = pr.hourly.time!.map(() => 225);
    const { d, vorhersagen } = dienste(new Response(JSON.stringify(pr)));
    render(<Rueckblick dienste={d} standort={BERLIN} jetzt={JETZT} />);
    await screen.findAllByTestId('gestern-stunde');
    expect(screen.queryAllByTestId('richtung')).toHaveLength(0);
    expect(vorhersagen()[0]).toContain('wind_direction_10m_previous_day1');
    fireEvent.change(screen.getByLabelText('Größe'), { target: { value: 'wind' } });
    const zeile = screen.getAllByTestId('gestern-stunde')[0]!;
    const [vorhersage, ist] = within(zeile).getAllByTestId('richtung');
    expect(vorhersage).toHaveAccessibleName('aus SW');
    expect(vorhersage!.querySelector('.windpfeil')).toHaveStyle({ transform: 'rotate(225deg)' });
    expect(ist).toHaveAccessibleName('aus N');
    // Böen: Werte ja, aber kein Pfeil, keine Himmelsrichtung, kein Richtungstext.
    fireEvent.change(screen.getByLabelText('Größe'), { target: { value: 'boe' } });
    const boe = screen.getAllByTestId('gestern-stunde')[0]!;
    expect(within(boe).queryAllByTestId('richtung')).toHaveLength(0);
    expect(boe.querySelector('.windpfeil')).toBeNull();
    expect(boe).not.toHaveTextContent(/\b(N|NO|O|SO|S|SW|W|NW)\b/);
    expect(boe.querySelectorAll('td')[0]!.textContent).toMatch(/^\d+$/);
    // Nur ein Abruf je Quelle, auch nach dem Wechsel der Größe.
    expect(vorhersagen()).toHaveLength(1);
  });

  it('TC-34.1: Tagesband mit Wochentag unter dem Wertediagramm', async () => {
    const { d } = dienste();
    render(<Rueckblick dienste={d} standort={BERLIN} jetzt={JETZT} />);
    await screen.findAllByTestId('gestern-stunde');
    const band = screen.getByRole('list', { name: 'Tage im Rückblick' });
    const tage = within(band).getAllByTestId('tagesabschnitt');
    // Gestern = Fr. 11.12.2026, alle 24 Stunden in einem Abschnitt.
    expect(tage.map((t) => t.textContent)).toEqual(['Freitag']);
    expect(tage[0]!.dataset.anzahl).toBe('24');
    // Das Band steht zwischen Werte- und Abweichungsdiagramm.
    const wert = screen.getByTestId('wert-diagramm');
    const abw = screen.getByTestId('abweichung-diagramm');
    expect(wert.compareDocumentPosition(band) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(band.compareDocumentPosition(abw) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('TC-36.1: Spaltenüberschrift und Beschriftung nennen denselben Vorlauf (0, 24, 48, 72 h)', () => {
    const stunde = {
      zeit: Date.UTC(2026, 11, 10, 23),
      lokal: '2026-12-11T00:00',
      vorhersage: { temperatur: 2.9, niederschlag: 0, wind: 10, boe: 20 },
      ist: { temperatur: 3.8, niederschlag: 0, wind: 12, boe: 25 },
    } as unknown as Parameters<typeof StundenTabelle>[0]['stunden'][number];
    const leer = { vorhersage: new Map(), ist: new Map() };
    for (const [vorlauf, stunden] of [
      [1, 24],
      [2, 48],
      [3, 72],
    ] as const) {
      render(
        <StundenTabelle
          stunden={[stunde]}
          g="temperatur"
          e={STANDARD_EINSTELLUNGEN}
          vorlauf={vorlauf}
          id={`t${vorlauf}`}
          richtung={leer}
        />,
      );
      expect(screen.getByRole('table')).toHaveAccessibleName(
        new RegExp(`Vorhersage ${stunden} Stunden vorher`),
      );
      expect(
        screen.getByRole('columnheader', { name: `Vorhersage (${stunden} h vorher)` }),
      ).toBeInTheDocument();
      cleanup();
    }
    render(
      <StundenTabelle
        stunden={[stunde]}
        g="temperatur"
        e={STANDARD_EINSTELLUNGEN}
        vorlauf={0}
        id="t0"
        richtung={leer}
      />,
    );
    expect(screen.getByRole('table')).toHaveAccessibleName(/meine gespeicherte Vorhersage/);
    expect(screen.getByRole('columnheader', { name: 'Vorhersage' })).toBeInTheDocument();
    expect(screen.queryByText(/h vorher/)).toBeNull();
  });

  it('zeigt für gestern mit 24 h Vorlauf alle 24 Stunden und eine Zusammenfassung', async () => {
    const { d, vorhersagen } = dienste();
    render(<Rueckblick dienste={d} standort={BERLIN} jetzt={JETZT} />);
    expect(screen.getByLabelText('Tag')).toHaveValue('2026-12-11');
    expect(screen.getByLabelText('Tag')).toHaveDisplayValue('Gestern');
    // TC-18.2: keine Vorlauf-Auswahl mehr
    expect(screen.queryByLabelText('Vorlauf')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('wird geladen');
    const zeilen = await screen.findAllByTestId('gestern-stunde');
    expect(zeilen).toHaveLength(24);
    // Zeit | Vorhersage | Ist (DWD) | Abweichung = Vorhersage − Ist
    expect(zeilen[0]).toHaveTextContent('00:002,93,8−0,9');
    const url = vorhersagen()[0]!;
    expect(url).toContain('start_date=2026-12-11&end_date=2026-12-11');
    expect(url).toContain('temperature_2m_previous_day1');
    expect(screen.getByTestId('kennzahlen')).toBeInTheDocument();
    expect(screen.getByTestId('klartext')).toHaveTextContent(/^Gestern /);
    expect(screen.getByTestId('rueckblick-diagramm')).toBeInTheDocument();
    // Ist-Wetter (MW-08): DWD-Station mit Entfernung und Höhenunterschied zum Gitterpunkt.
    expect(screen.getByTestId('ist-quelle')).toHaveTextContent(
      'DWD-Station Berlin-Friedrichshain/Spree (1,9 km entfernt, −2 m Höhenunterschied)',
    );
    expect(screen.getByTestId('ist-quelle')).toHaveTextContent('Deutscher Wetterdienst');
  });

  it('Ist-Quelle „Modellanalyse“: Hinweis statt Station', async () => {
    const { d, fetch } = dienste();
    const e = { ...STANDARD_EINSTELLUNGEN, istQuelle: 'modellanalyse' as const };
    render(<Rueckblick dienste={d} standort={BERLIN} einstellungen={e} jetzt={JETZT} />);
    expect(await screen.findByTestId('ist-hinweise')).toHaveTextContent('keine Messung');
    expect(fetch.mock.calls.some((c) => String(c[0]).includes('brightsky'))).toBe(false);
  });

  it('TC-18.2/TC-18.3: nur Gestern und Vorgestern, immer *_previous_day1', async () => {
    const { d, vorhersagen } = dienste();
    render(<Rueckblick dienste={d} standort={BERLIN} jetzt={JETZT} />);
    const tage = within(screen.getByLabelText('Tag')).getAllByRole('option');
    expect(tage.map((t) => t.textContent)).toEqual(['Gestern', 'Vorgestern']);
    expect(tage[1]).toHaveValue('2026-12-10');
    await screen.findAllByTestId('gestern-stunde');
    fireEvent.change(screen.getByLabelText('Tag'), { target: { value: '2026-12-10' } });
    await waitFor(() => expect(vorhersagen()).toHaveLength(2));
    expect(vorhersagen()[1]).toContain('start_date=2026-12-10&end_date=2026-12-10');
    expect(vorhersagen()[1]).toContain('temperature_2m_previous_day1');
  });

  it('TC-18.4: Spalten Vorhersage (24 h vorher), Ist (gemessen), Abweichung; Erklärung', async () => {
    const { d } = dienste();
    render(<Rueckblick dienste={d} standort={BERLIN} jetzt={JETZT} />);
    await screen.findAllByTestId('gestern-stunde');
    expect(
      screen.getByRole('columnheader', { name: 'Vorhersage (24 h vorher)' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Ist (gemessen)' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Abweichung' })).toBeInTheDocument();
    expect(screen.getByRole('table')).toHaveAccessibleName(/Vorhersage 24 Stunden vorher/);
    expect(screen.getByTestId('vorlauf-hilfe')).toHaveTextContent(/24 Stunden vor/);
  });

  it('Einheiten °F und m/s', async () => {
    const { d } = dienste();
    const e = { ...STANDARD_EINSTELLUNGEN, temperatur: 'F' as const, wind: 'ms' as const };
    render(<Rueckblick dienste={d} standort={BERLIN} einstellungen={e} jetzt={JETZT} />);
    const zeilen = await screen.findAllByTestId('gestern-stunde');
    // 2,9 °C → 37,2 °F; 3,8 °C → 38,8 °F; Differenz −0,9 K → −1,6 °F (ohne 32-°F-Versatz)
    expect(zeilen[0]).toHaveTextContent('00:0037,238,8−1,6');
    expect(screen.getByRole('table')).toHaveAccessibleName(/Temperatur stündlich \(°F\)/);
    fireEvent.change(screen.getByLabelText('Größe'), { target: { value: 'wind' } });
    expect(screen.getByRole('table')).toHaveAccessibleName(/Wind stündlich \(m\/s\)/);
    // MW-28: hinter dem Ist-Wert die gemessene Richtung (Bright Sky 340° → N).
    expect(screen.getAllByTestId('gestern-stunde')[0]).toHaveTextContent(/^00:005,28,8\s*↓N−3,6$/);
  });

  it('Fehler: Meldung und erneuter Versuch', async () => {
    const { d, vorhersagen } = dienste(
      new Response(fixture('fehler-429-tageslimit.json'), { status: 429 }),
    );
    render(<Rueckblick dienste={d} standort={BERLIN} jetzt={JETZT} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('aufgebraucht');
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findAllByTestId('gestern-stunde')).toHaveLength(24);
    expect(vorhersagen()).toHaveLength(2);
  });

  it('außerhalb des Modellgebiets: Hinweis ohne Abruf', () => {
    const { d, fetch } = dienste();
    const e = { ...STANDARD_EINSTELLUNGEN, modell: 'icon_d2' };
    render(<Rueckblick dienste={d} standort={TOKIO} einstellungen={e} jetzt={JETZT} />);
    expect(screen.getByTestId('gestern-keine-daten')).toHaveTextContent('außerhalb');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('unerwartete Zeitangaben → Fehlermeldung', async () => {
    const { d } = dienste(
      new Response(fixture('previous-runs-berlin-2026-12-11.json').replaceAll('2026-12-11', 'x')),
    );
    render(<Rueckblick dienste={d} standort={BERLIN} jetzt={JETZT} />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
