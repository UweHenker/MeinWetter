import { useId } from 'react';
import { QUELLEN_TEXT, QUELLEN_WAHL, type QuellenWahl } from '../../core/istWetter';
import {
  EINHEIT_TEXT,
  MODELLE,
  modellBeschreibung,
  modellInfo,
  RASTER_TEXT,
  STUNDEN_RASTER,
  TEMPERATUR_EINHEITEN,
  WIND_EINHEITEN,
  type Einstellungen,
  type StundenRaster,
  type TemperaturEinheit,
  type WindEinheit,
} from '../../core/einstellungen';

interface Props {
  einstellungen: Einstellungen;
  onAendern: (e: Einstellungen) => void;
}

/** Wettermodell und Einheiten (MW-06). Die Werte werden lokal gespeichert. */
export function EinstellungenAuswahl({ einstellungen: e, onAendern }: Props) {
  const id = useId();
  const info = modellInfo(e.modell);

  return (
    <section aria-labelledby={`${id}-titel`} className="card einstellungen">
      <h2 id={`${id}-titel`}>Einstellungen</h2>
      <div className="einstellungen-felder">
        <label className="feld feld-modell">
          <span>Wettermodell</span>
          <select value={e.modell} onChange={(ev) => onAendern({ ...e, modell: ev.target.value })}>
            {MODELLE.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className="feld">
          <span>Temperatur</span>
          <select
            value={e.temperatur}
            onChange={(ev) => onAendern({ ...e, temperatur: ev.target.value as TemperaturEinheit })}
          >
            {TEMPERATUR_EINHEITEN.map((t) => (
              <option key={t} value={t}>
                {EINHEIT_TEXT[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="feld">
          <span>Wind</span>
          <select
            value={e.wind}
            onChange={(ev) => onAendern({ ...e, wind: ev.target.value as WindEinheit })}
          >
            {WIND_EINHEITEN.map((w) => (
              <option key={w} value={w}>
                {EINHEIT_TEXT[w]}
              </option>
            ))}
          </select>
        </label>
        <label className="feld">
          <span>Zeitraster</span>
          <select
            value={e.raster}
            onChange={(ev) => onAendern({ ...e, raster: Number(ev.target.value) as StundenRaster })}
          >
            {STUNDEN_RASTER.map((r) => (
              <option key={r} value={r}>
                {RASTER_TEXT[r]}
              </option>
            ))}
          </select>
        </label>
        <label className="feld">
          <span>Ist-Wetter</span>
          <select
            value={e.istQuelle}
            onChange={(ev) => onAendern({ ...e, istQuelle: ev.target.value as QuellenWahl })}
          >
            {QUELLEN_WAHL.map((q) => (
              <option key={q} value={q}>
                {QUELLEN_TEXT[q]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {info && (
        <p className="hinweis" data-testid="modell-info">
          {modellBeschreibung(info)} · Niederschlag in mm
        </p>
      )}
      <p className="hinweis" data-testid="ist-quelle-info">
        Ist-Wetter „Automatisch“: Messwerte der nächsten DWD-Station (bis 25 km, mindestens 20 von
        24 Stunden), sonst die Modellanalyse von Open-Meteo.
      </p>
    </section>
  );
}
