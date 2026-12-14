import { useState } from 'react';
import { DEFAULT_MODEL } from '../core/models';
import type { GeoLocation } from '../core/types';
import { useHashRoute } from './hooks';
import { KEYS, load, save } from './storage';
import { ForecastView } from './views/ForecastView';
import { locate, PlaceView, placeName, type GpsState, type Settings } from './views/PlaceView';
import { ReviewView } from './views/ReviewView';

const ROUTES = ['vorhersage', 'rueckblick', 'ort'] as const;
type Route = (typeof ROUTES)[number];

const TABS: { route: Route; label: string; icon: string }[] = [
  {
    route: 'vorhersage',
    label: 'Vorhersage',
    icon: 'M12 4a6 6 0 0 0-5.7 4.1A5 5 0 0 0 7 18h11a4 4 0 0 0 .6-8A6 6 0 0 0 12 4z',
  },
  { route: 'rueckblick', label: 'Rückblick', icon: 'M12 5a7 7 0 1 1-7 7M5 5v5h5M12 8v4l3 2' },
  {
    route: 'ort',
    label: 'Ort',
    icon: 'M12 21s-7-6.3-7-11a7 7 0 0 1 14 0c0 4.7-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  },
];

export function App() {
  const [loc, setLocState] = useState<GeoLocation | null>(() => load(KEYS.location, null));
  const [favorites, setFavState] = useState<GeoLocation[]>(() => load(KEYS.favorites, []));
  const [settings, setSettingsState] = useState<Settings>(() => ({
    model: DEFAULT_MODEL,
    obsMode: 'auto',
    ...load<Partial<Settings>>(KEYS.settings, {}),
  }));
  const [gps, setGps] = useState<GpsState>({ status: 'idle' });
  const [route, go] = useHashRoute(ROUTES, loc ? 'vorhersage' : 'ort');

  const setLoc = (l: GeoLocation) => {
    setLocState(l);
    save(KEYS.location, l);
  };
  const setFavorites = (f: GeoLocation[]) => {
    setFavState(f);
    save(KEYS.favorites, f);
  };
  const setSettings = (s: Settings) => {
    setSettingsState(s);
    save(KEYS.settings, s);
  };
  const selectAndShow = (l: GeoLocation) => {
    setLoc(l);
    go('vorhersage');
  };
  const useGps = () => {
    setGps({ status: 'busy' });
    locate().then(
      (l) => {
        setGps({ status: 'idle' });
        selectAndShow(l);
      },
      (e: Error) => {
        setGps({ status: 'error', message: e.message });
        go('ort');
      },
    );
  };

  const view: Route = loc ? route : 'ort';

  return (
    <div className="app">
      <header className="top">
        <div className="top-inner">
          <h1>MeinWetter</h1>
          {loc ? (
            <button
              className="place"
              onClick={() => go('ort')}
              aria-label={`Ort: ${placeName(loc)} – ändern`}
            >
              {placeName(loc)}
            </button>
          ) : (
            <p className="tagline">Wie gut war die Vorhersage von gestern?</p>
          )}
        </div>
      </header>

      <main className="content">
        {!loc && view === 'ort' && (
          <section className="welcome">
            <h2>Willkommen</h2>
            <p>
              MeinWetter zeigt dir die Vorhersage für deinen Ort und vergleicht, wie gut die
              Vorhersage von gestern mit dem tatsächlichen Wetter übereinstimmte. Wähle zuerst einen
              Ort.
            </p>
          </section>
        )}
        {view === 'vorhersage' && loc && <ForecastView loc={loc} model={settings.model} />}
        {view === 'rueckblick' && loc && (
          <ReviewView loc={loc} model={settings.model} obsMode={settings.obsMode} />
        )}
        {view === 'ort' && (
          <PlaceView
            loc={loc}
            onSelect={selectAndShow}
            favorites={favorites}
            setFavorites={setFavorites}
            settings={settings}
            setSettings={setSettings}
            gps={gps}
            onGps={useGps}
          />
        )}
      </main>

      <nav className="tabs" aria-label="Hauptnavigation">
        {TABS.map((t) => (
          <a
            key={t.route}
            href={`#${t.route}`}
            className={view === t.route ? 'on' : ''}
            aria-current={view === t.route ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              go(t.route);
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={t.icon} />
            </svg>
            {t.label}
          </a>
        ))}
      </nav>
    </div>
  );
}
