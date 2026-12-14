import { useEffect, useRef, useState } from 'react';
import type { ObservationMode } from '../../core/beobachtung';
import { formatCoordinates, parseCoordinate, validateCoordinates } from '../../core/coords';
import { modelById, MODELS } from '../../core/models';
import type { GeoLocation } from '../../core/types';
import { services } from '../services';
import { locKey } from './common';

export const MAX_FAVORITES = 10;

export interface Settings {
  model: string;
  obsMode: ObservationMode;
}

export function placeName(loc: GeoLocation): string {
  return loc.name ?? formatCoordinates(loc.latitude, loc.longitude);
}

function placeDetail(loc: GeoLocation): string {
  return [loc.region, loc.country].filter(Boolean).join(', ');
}

export type GpsState = { status: 'idle' | 'busy' } | { status: 'error'; message: string };

/** Fragt den GPS-Standort ab (Timeout 10 s). */
export function locate(): Promise<GeoLocation> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Dieses Gerät unterstützt keine Standortabfrage. Bitte Ort suchen.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: +pos.coords.latitude.toFixed(4),
          longitude: +pos.coords.longitude.toFixed(4),
          name: 'Mein Standort',
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? 'Standortzugriff wurde nicht erlaubt. Du kannst den Ort auch suchen oder in den iPhone-Einstellungen (Datenschutz → Ortungsdienste) freigeben.'
              : 'Der Standort konnte nicht bestimmt werden. Bitte Ort suchen.',
          ),
        ),
      { timeout: 10_000, maximumAge: 10 * 60_000, enableHighAccuracy: false },
    );
  });
}

export function PlaceView({
  loc,
  onSelect,
  favorites,
  setFavorites,
  settings,
  setSettings,
  gps,
  onGps,
}: {
  loc: GeoLocation | null;
  onSelect: (l: GeoLocation) => void;
  favorites: GeoLocation[];
  setFavorites: (f: GeoLocation[]) => void;
  settings: Settings;
  setSettings: (s: Settings) => void;
  gps: GpsState;
  onGps: () => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeoLocation[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  const [coordError, setCoordError] = useState<string | null>(null);
  const [favNote, setFavNote] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (gps.status === 'error') searchRef.current?.focus();
  }, [gps.status]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let alive = true;
    const t = setTimeout(() => {
      services.openMeteo.search(q).then(
        (r) => {
          if (!alive) return;
          setResults(r);
          setSearchError(null);
        },
        (e: Error) => alive && setSearchError(e.message),
      );
    }, 350);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query]);

  const isFav = loc ? favorites.some((f) => locKey(f) === locKey(loc)) : false;

  function addFavorite() {
    if (!loc || isFav) return;
    if (favorites.length >= MAX_FAVORITES) {
      setFavNote(`Höchstens ${MAX_FAVORITES} Favoriten. Bitte zuerst einen entfernen.`);
      return;
    }
    setFavNote(null);
    setFavorites([...favorites, loc]);
  }

  function submitCoords(e: React.FormEvent) {
    e.preventDefault();
    const la = parseCoordinate(lat);
    const lo = parseCoordinate(lon);
    const check = validateCoordinates(la, lo);
    if (!check.ok) {
      setCoordError(check.error);
      return;
    }
    setCoordError(null);
    onSelect({ latitude: la as number, longitude: lo as number });
  }

  return (
    <>
      <section className="card">
        <h2>Standort</h2>
        {loc && (
          <p className="current-place">
            <strong>{placeName(loc)}</strong>
            {placeDetail(loc) && <span> · {placeDetail(loc)}</span>}
            <br />
            <span className="coords" data-testid="coords">
              {formatCoordinates(loc.latitude, loc.longitude)}
            </span>
          </p>
        )}
        <button className="btn primary" onClick={onGps} disabled={gps.status === 'busy'}>
          {gps.status === 'busy' ? 'Standort wird bestimmt …' : 'Meinen Standort verwenden'}
        </button>
        {gps.status === 'error' && (
          <p className="error-text" role="alert">
            {gps.message}
          </p>
        )}

        <label className="field">
          <span>Ort suchen</span>
          <input
            ref={searchRef}
            type="search"
            inputMode="search"
            placeholder="z. B. München"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
          />
        </label>
        {searchError && <p className="error-text">{searchError}</p>}
        {query.trim().length >= 2 && results && (
          <ul className="results" aria-label="Suchergebnisse">
            {results.length === 0 && <li className="empty">Kein Ort gefunden.</li>}
            {results.map((r) => (
              <li key={locKey(r)}>
                <button
                  onClick={() => {
                    onSelect(r);
                    setQuery('');
                    setResults(null);
                  }}
                >
                  <strong>{r.name}</strong>
                  <span>{placeDetail(r)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <details className="coords-form">
          <summary>Koordinaten eingeben</summary>
          <form onSubmit={submitCoords} noValidate>
            <label className="field">
              <span>Breite</span>
              <input
                inputMode="decimal"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                placeholder="52,5200"
              />
            </label>
            <label className="field">
              <span>Länge</span>
              <input
                inputMode="decimal"
                value={lon}
                onChange={(e) => setLon(e.target.value)}
                placeholder="13,4050"
              />
            </label>
            <button className="btn" type="submit">
              Übernehmen
            </button>
            {coordError && (
              <p className="error-text" role="alert">
                {coordError}
              </p>
            )}
          </form>
        </details>
      </section>

      <section className="card">
        <h2>Favoriten</h2>
        {favorites.length === 0 && <p className="hint">Noch keine Favoriten.</p>}
        <ul className="favs">
          {favorites.map((f) => (
            <li key={locKey(f)}>
              <button className="fav-pick" onClick={() => onSelect(f)}>
                {placeName(f)}
                <span>{placeDetail(f)}</span>
              </button>
              <button
                className="fav-del"
                aria-label={`${placeName(f)} entfernen`}
                onClick={() => {
                  setFavNote(null);
                  setFavorites(favorites.filter((x) => locKey(x) !== locKey(f)));
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        {loc && !isFav && (
          <button className="btn" onClick={addFavorite}>
            Aktuellen Ort merken
          </button>
        )}
        {favNote && (
          <p className="error-text" role="status">
            {favNote}
          </p>
        )}
      </section>

      <section className="card">
        <h2>Einstellungen</h2>
        <label className="field">
          <span>Wettermodell</span>
          <select
            value={settings.model}
            onChange={(e) => setSettings({ ...settings, model: e.target.value })}
          >
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <p className="hint">{modelById(settings.model).info}</p>
        <label className="field">
          <span>Ist-Wetter im Rückblick</span>
          <select
            value={settings.obsMode}
            onChange={(e) =>
              setSettings({ ...settings, obsMode: e.target.value as ObservationMode })
            }
          >
            <option value="auto">Automatisch</option>
            <option value="station">Immer Messstation</option>
            <option value="analyse">Immer Modellanalyse</option>
          </select>
        </label>
        <p className="hint">
          {settings.obsMode === 'auto'
            ? 'Messstation, wenn eine bis 25 km entfernt ist – sonst die Modellanalyse von Open-Meteo.'
            : settings.obsMode === 'station'
              ? 'Immer die nächste Messstation, auch wenn sie weit entfernt ist.'
              : 'Immer die Modellanalyse von Open-Meteo (Berechnung, keine Messung).'}
        </p>
      </section>

      <section className="card about">
        <h2>Über MeinWetter</h2>
        <p>
          Vorhersagen: <a href="https://open-meteo.com/">Open-Meteo.com</a> (CC BY 4.0). Messwerte:
          Deutscher Wetterdienst über <a href="https://brightsky.dev/">Bright Sky</a>.
        </p>
        <p>
          Datenschutz: Dein Standort bleibt auf diesem Gerät. Nur die Koordinaten werden an die
          Wetterdienste geschickt, um die Daten abzurufen.
        </p>
        <p className="hint">Version {__APP_VERSION__}</p>
      </section>
    </>
  );
}
