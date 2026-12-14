/** Wettermodelle, die über Open-Meteo abgefragt werden können. */
export interface WeatherModel {
  id: string;
  name: string;
  info: string;
  /** Vorhersagereichweite in Tagen. */
  maxDays: number;
}

export const MODELS: readonly WeatherModel[] = [
  {
    id: 'best_match',
    name: 'Automatisch',
    info: 'Open-Meteo wählt das beste Modell für den Ort',
    maxDays: 16,
  },
  { id: 'icon_d2', name: 'DWD ICON-D2', info: '2 km, Mitteleuropa, 2 Tage', maxDays: 2 },
  { id: 'icon_eu', name: 'DWD ICON-EU', info: '7 km, Europa, 5 Tage', maxDays: 5 },
  { id: 'ecmwf_ifs025', name: 'ECMWF IFS', info: '25 km, weltweit, 15 Tage', maxDays: 15 },
  { id: 'gfs_seamless', name: 'NOAA GFS', info: '13–25 km, weltweit, 16 Tage', maxDays: 16 },
  {
    id: 'meteofrance_seamless',
    name: 'Météo-France',
    info: 'AROME/ARPEGE, Europa, 4 Tage',
    maxDays: 4,
  },
];

export const DEFAULT_MODEL = 'best_match';

export function modelById(id: string): WeatherModel {
  return MODELS.find((m) => m.id === id) ?? (MODELS[0] as WeatherModel);
}
