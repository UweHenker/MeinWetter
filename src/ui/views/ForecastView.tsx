import { nowIn, relativeDayLabel, timeOf, todayIn } from '../../core/dates';
import { formatNumber } from '../../core/format';
import { modelById } from '../../core/models';
import type { Forecast } from '../../core/openmeteo';
import type { GeoLocation } from '../../core/types';
import { weatherIcon, weatherText, windDirection } from '../../core/wmo';
import { ForecastChart } from '../components/charts';
import { WeatherIcon } from '../components/WeatherIcon';
import { useAsync } from '../hooks';
import { services } from '../services';
import { KEYS, load, save } from '../storage';
import { ErrorBox, Loading, locKey } from './common';

interface Stored {
  key: string;
  at: number;
  data: Forecast;
}

const f0 = (v: number | null) => formatNumber(v, 0);

export function ForecastView({ loc, model }: { loc: GeoLocation; model: string }) {
  const key = `${locKey(loc)}|${model}`;
  const state = useAsync(async () => {
    const data = await services.openMeteo.forecast(loc, { model });
    save(KEYS.lastForecast, { key, at: Date.now(), data } satisfies Stored);
    return data;
  }, key);

  let data = state.data;
  let staleAt: number | null = null;
  if (state.status === 'error' && !data) {
    const stored = load<Stored | null>(KEYS.lastForecast, null);
    if (stored?.key === key) {
      data = stored.data;
      staleAt = stored.at;
    }
  }

  if (!data) {
    if (state.status === 'error') return <ErrorBox error={state.error} onRetry={state.reload} />;
    return <Loading text="Vorhersage wird geladen …" />;
  }
  return (
    <>
      {staleAt !== null && state.status === 'error' && (
        <p className="notice" role="status">
          Offline – angezeigt wird die zuletzt geladene Vorhersage. Stand:{' '}
          {new Date(staleAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}{' '}
          <button className="link" onClick={state.reload}>
            Erneut versuchen
          </button>
        </p>
      )}
      <ForecastContent data={data} model={model} />
    </>
  );
}

function ForecastContent({ data, model }: { data: Forecast; model: string }) {
  const now = nowIn(data.timezone);
  const hourStart = `${now.slice(0, 13)}:00`;
  const next = data.hourly.filter((h) => h.time >= hourStart).slice(0, 48);
  const today = todayIn(data.timezone);
  const c = data.current;
  const todayRow = data.daily.find((d) => d.date === today);
  const missingModel = data.hourly.length > 0 && next.every((h) => h.temperature === null);
  const weekMin = Math.min(...data.daily.map((d) => d.tempMin ?? Infinity));
  const weekMax = Math.max(...data.daily.map((d) => d.tempMax ?? -Infinity));
  const span = weekMax - weekMin || 1;

  return (
    <>
      {c && (
        <section className="hero" aria-label="Aktuelles Wetter">
          <WeatherIcon icon={weatherIcon(c.weatherCode)} day={c.isDay} size={96} />
          <div>
            <p className="hero-temp">{f0(c.temperature)}°</p>
            <p className="hero-text">{weatherText(c.weatherCode)}</p>
            {todayRow && (
              <p className="hero-sub">
                H {f0(todayRow.tempMax)}° · T {f0(todayRow.tempMin)}°
              </p>
            )}
          </div>
          <dl className="facts">
            <div>
              <dt>Gefühlt</dt>
              <dd>{f0(c.apparentTemperature)}°</dd>
            </div>
            <div>
              <dt>Wind</dt>
              <dd>
                {f0(c.windSpeed)} km/h {windDirection(c.windDirection)}
              </dd>
            </div>
            <div>
              <dt>Luftfeuchte</dt>
              <dd>{f0(c.humidity)} %</dd>
            </div>
            <div>
              <dt>Niederschlag</dt>
              <dd>{formatNumber(c.precipitation)} mm</dd>
            </div>
          </dl>
        </section>
      )}

      {missingModel && (
        <p className="notice">
          Für dieses Modell gibt es hier keine Daten (Reichweite oder Region).
        </p>
      )}

      <section className="card">
        <h2>Nächste 48 Stunden</h2>
        <ol className="hours" aria-label="Stündliche Vorhersage">
          {next.map((h) => (
            <li key={h.time} className="hour">
              <span className="hour-time">{timeOf(h.time)}</span>
              <WeatherIcon
                icon={weatherIcon(h.weatherCode)}
                day={h.isDay}
                size={34}
                label={weatherText(h.weatherCode)}
              />
              <strong>{f0(h.temperature)}°</strong>
              <span className="hour-rain">
                {h.precipitationProbability !== null ? `${f0(h.precipitationProbability)} %` : '–'}
              </span>
              <span className="hour-mm">
                {h.precipitation ? `${formatNumber(h.precipitation)} mm` : ''}
              </span>
            </li>
          ))}
        </ol>
        <ForecastChart points={next} />
        <p className="legend">
          <span className="key key-fc" /> Temperatur <span className="key key-obs" /> Niederschlag
        </p>
      </section>

      <section className="card">
        <h2>{data.daily.length} Tage</h2>
        <ul className="days">
          {data.daily.map((d) => {
            const left = (((d.tempMin ?? weekMin) - weekMin) / span) * 100;
            const width = (((d.tempMax ?? weekMax) - (d.tempMin ?? weekMin)) / span) * 100;
            return (
              <li key={d.date} className="day">
                <span className="day-name">{relativeDayLabel(d.date, today)}</span>
                <WeatherIcon
                  icon={weatherIcon(d.weatherCode)}
                  size={32}
                  label={weatherText(d.weatherCode)}
                />
                <span className="day-rain">
                  {d.precipitationSum ? `${formatNumber(d.precipitationSum)} mm` : ''}
                  {d.precipitationProbability ? ` · ${f0(d.precipitationProbability)} %` : ''}
                </span>
                <span className="day-min">{f0(d.tempMin)}°</span>
                <span className="range" aria-hidden="true">
                  <span style={{ left: `${left}%`, width: `${Math.max(width, 4)}%` }} />
                </span>
                <span className="day-max">{f0(d.tempMax)}°</span>
              </li>
            );
          })}
        </ul>
      </section>

      <p className="source">
        Wetterdaten: <a href="https://open-meteo.com/">Open-Meteo.com</a> (CC BY 4.0) · Modell:{' '}
        {modelById(model).name} · Zeitzone {data.timezone}
      </p>
    </>
  );
}
