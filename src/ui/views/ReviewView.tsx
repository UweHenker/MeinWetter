import { useState } from 'react';
import type { ObservationMode } from '../../core/beobachtung';
import { addDays, MAX_REVIEW_DAYS, relativeDayLabel, timeOf, todayIn } from '../../core/dates';
import { formatNumber } from '../../core/format';
import { modelById } from '../../core/models';
import type { LeadDays } from '../../core/openmeteo';
import { loadReview, type ReviewData } from '../../core/rueckblick';
import { UNITS, VARIABLE_LABELS, type GeoLocation, type Variable } from '../../core/types';
import {
  dailySummary,
  hourlyDeviation,
  metrics,
  precipitationCategories,
  rate,
  summarySentence,
  type Rating,
} from '../../core/vergleich';
import { ComparisonChart } from '../components/charts';
import { useAsync } from '../hooks';
import { services } from '../services';
import { ErrorBox, Loading, locKey, Segmented } from './common';

const signed = (v: number | null, digits = 1) =>
  v === null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : '±'}${formatNumber(Math.abs(v), digits)}`;

const RATING_TEXT: Record<Rating, string> = {
  gut: 'Gut getroffen',
  mittel: 'Mäßig getroffen',
  schlecht: 'Deutlich daneben',
};

function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin';
  } catch {
    return 'Europe/Berlin';
  }
}

export function ReviewView({
  loc,
  model,
  obsMode,
}: {
  loc: GeoLocation;
  model: string;
  obsMode: ObservationMode;
}) {
  const today = todayIn(loc.timezone ?? deviceTimeZone());
  const [date, setDate] = useState(addDays(today, -1));
  const [lead, setLead] = useState<LeadDays>(1);
  const [variable, setVariable] = useState<Variable>('temperature');
  const [mode, setMode] = useState<'stunden' | 'tag'>('stunden');

  const state = useAsync(
    () => loadReview(services, loc, date, lead, model, obsMode),
    `${locKey(loc)}|${date}|${lead}|${model}|${obsMode}`,
  );

  const dates = Array.from({ length: MAX_REVIEW_DAYS }, (_, i) => addDays(today, -(i + 1)));

  return (
    <>
      <section className="card controls" aria-label="Auswahl">
        <label className="field">
          <span>Tag</span>
          <select value={date} onChange={(e) => setDate(e.target.value)}>
            {dates.map((d) => (
              <option key={d} value={d}>
                {relativeDayLabel(d, today, true)}
              </option>
            ))}
          </select>
        </label>
        <div className="field">
          <span>Vorhersage von</span>
          <Segmented
            label="Vorlauf der Vorhersage"
            value={lead}
            onChange={setLead}
            options={[
              { value: 1, label: '1 Tag vorher' },
              { value: 2, label: '2 Tage' },
              { value: 3, label: '3 Tage' },
            ]}
          />
        </div>
        <div className="field">
          <span>Größe</span>
          <Segmented
            label="Wettergröße"
            value={variable}
            onChange={setVariable}
            options={(['temperature', 'precipitation', 'wind'] as const).map((v) => ({
              value: v,
              label: VARIABLE_LABELS[v],
            }))}
          />
        </div>
      </section>

      {state.status === 'error' ? (
        <ErrorBox error={state.error} onRetry={state.reload} />
      ) : state.status === 'loading' || !state.data ? (
        <Loading text="Vorhersage von damals und Messwerte werden geladen …" />
      ) : (
        <ReviewContent
          data={state.data}
          variable={variable}
          mode={mode}
          setMode={setMode}
          dayLabel={relativeDayLabel(date, today, true)}
        />
      )}
    </>
  );
}

function ReviewContent({
  data,
  variable,
  mode,
  setMode,
  dayLabel,
}: {
  data: ReviewData;
  variable: Variable;
  mode: 'stunden' | 'tag';
  setMode: (m: 'stunden' | 'tag') => void;
  dayLabel: string;
}) {
  const unit = UNITS[variable];
  const devs = hourlyDeviation(data.forecast[variable], data.observation.series[variable]);
  const m = metrics(devs);
  const summary = dailySummary(data.forecast, data.observation.series);
  const cats = variable === 'precipitation' ? precipitationCategories(devs) : null;
  const rating = m ? rate(variable, m.mae) : null;
  const obs = data.observation;
  const incomplete = obs.hoursWithData < data.hoursExpected;
  const forecastMissing = data.forecast[variable].values.every((v) => v === null);

  return (
    <>
      <section className={`verdict ${rating ?? 'none'}`} aria-live="polite">
        <p className="verdict-head">
          <span className="dot" aria-hidden="true" />
          {rating ? RATING_TEXT[rating] : 'Keine Daten'}
          <span className="verdict-var">{VARIABLE_LABELS[variable]}</span>
        </p>
        <p className="verdict-text">{summarySentence(variable, m, dayLabel, summary)}</p>
        {m && (
          <dl className="kpis">
            <div>
              <dt>Mittlere Abweichung</dt>
              <dd data-testid="mae">
                {formatNumber(m.mae)} {unit}
              </dd>
            </div>
            <div>
              <dt>Tendenz</dt>
              <dd data-testid="bias">
                {signed(m.bias)} {unit}
              </dd>
            </div>
            <div>
              <dt>Größte Abweichung</dt>
              <dd>
                {signed(m.maxAbs.value)} {unit}
                <small> um {timeOf(m.maxAbs.time)}</small>
              </dd>
            </div>
            {cats && cats.accuracy !== null && (
              <div>
                <dt>Nass/trocken richtig</dt>
                <dd>{formatNumber(cats.accuracy * 100, 0)} %</dd>
              </div>
            )}
          </dl>
        )}
      </section>

      {forecastMissing && (
        <p className="notice" role="status">
          Für {modelById(data.model).name} gibt es keine Vorhersage mit {data.lead} Tagen Vorlauf –
          das Modell rechnet nicht so weit voraus. Bitte kürzeren Vorlauf oder anderes Modell
          wählen.
        </p>
      )}
      {incomplete && (
        <p className="notice" role="status">
          Ist-Werte unvollständig: {obs.hoursWithData} von {data.hoursExpected} Stunden vorhanden.
        </p>
      )}
      {obs.notice && <p className="notice">{obs.notice}</p>}

      <section className="card">
        <Segmented
          label="Ansicht"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'stunden', label: 'Stündlich' },
            { value: 'tag', label: 'Tageswerte' },
          ]}
        />
        {mode === 'stunden' ? (
          <>
            <p className="legend">
              <span className="key key-fc" /> Vorhersage <span className="key key-obs" /> Ist
              <span className="key key-pos" /> zu hoch <span className="key key-neg" /> zu niedrig
            </p>
            <ComparisonChart devs={devs} variable={variable} unit={unit} />
            <div className="scroll">
              <table className="table" aria-label="Stündlicher Vergleich">
                <thead>
                  <tr>
                    <th>Uhrzeit</th>
                    <th>Vorhersage</th>
                    <th>Ist</th>
                    <th>Abweichung</th>
                  </tr>
                </thead>
                <tbody>
                  {devs.map((d) => (
                    <tr key={d.time}>
                      <td>{timeOf(d.time)}</td>
                      <td>{formatNumber(d.forecast)}</td>
                      <td>{formatNumber(d.observed)}</td>
                      <td
                        className={
                          d.deviation === null
                            ? ''
                            : d.deviation > 0
                              ? 'pos'
                              : d.deviation < 0
                                ? 'neg'
                                : ''
                        }
                      >
                        {signed(d.deviation)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="hint">
              Werte in {unit}. Niederschlag: Menge der jeweils vorangegangenen Stunde.
            </p>
          </>
        ) : (
          <div className="scroll">
            <table className="table" aria-label="Tageszusammenfassung">
              <thead>
                <tr>
                  <th>Größe</th>
                  <th>Vorhersage</th>
                  <th>Ist</th>
                  <th>Abweichung</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((r) => (
                  <tr key={r.key}>
                    <td>{r.label}</td>
                    <td>
                      {formatNumber(r.forecast)} {UNITS[r.variable]}
                    </td>
                    <td>
                      {formatNumber(r.observed)} {UNITS[r.variable]}
                    </td>
                    <td
                      className={
                        r.diff === null ? '' : r.diff > 0 ? 'pos' : r.diff < 0 ? 'neg' : ''
                      }
                    >
                      {signed(r.diff)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card sources">
        <h2>Datenquellen</h2>
        <p>
          <strong>Vorhersage:</strong> {modelById(data.model).name}, Modelllauf etwa{' '}
          {data.lead === 1 ? 'einen Tag' : `${data.lead} Tage`} vor der jeweiligen Stunde
          (Open-Meteo Previous Runs).
        </p>
        <p>
          <strong>Ist-Wetter:</strong>{' '}
          {obs.kind === 'station' && obs.station ? (
            <>
              Messstation {obs.station.name} ({formatNumber(obs.station.distanceKm)} km entfernt
              {obs.station.heightM !== null
                ? `, ${formatNumber(obs.station.heightM, 0)} m Höhe`
                : ''}
              ), Daten über Bright Sky (Quelle: Deutscher Wetterdienst bzw. SYNOP).
            </>
          ) : (
            <>Modellanalyse von Open-Meteo. Das ist eine Berechnung, keine Messung.</>
          )}
        </p>
        <details>
          <summary>So wird gerechnet</summary>
          <p>
            Abweichung = Vorhersage − Ist. Ein positiver Wert heißt, die Vorhersage war zu hoch (zu
            warm, zu nass, zu windig). „Mittlere Abweichung“ ist der Durchschnitt der Beträge (MAE),
            „Tendenz“ der Durchschnitt mit Vorzeichen (Bias). Stunden ohne Wert werden ausgelassen,
            nie als 0 gezählt. Ein Modellwert gilt für eine Gitterzelle, eine Messung für einen
            Punkt – kleine Unterschiede sind deshalb normal.
          </p>
        </details>
      </section>
    </>
  );
}
