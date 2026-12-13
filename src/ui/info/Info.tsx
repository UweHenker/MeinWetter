import { useId } from 'react';

/** Version und Commit des Builds (MW-14); in Tests ohne Build „unbekannt“. */
export const VERSION: string = import.meta.env.VITE_VERSION ?? 'unbekannt';
export const COMMIT: string = import.meta.env.VITE_COMMIT ?? 'unbekannt';

/** Info-Seite (MW-14): Version, Datenquellen und Lizenzen, Datenschutz. */
export function Info() {
  const id = useId();
  return (
    <section aria-labelledby={`${id}-titel`} className="card info">
      <h2 id={`${id}-titel`}>Info</h2>
      <h3>Version</h3>
      <dl className="info-liste">
        <dt>Version</dt>
        <dd data-testid="version">{VERSION}</dd>
        <dt>Commit</dt>
        <dd>
          <code data-testid="commit" title={COMMIT}>
            {COMMIT.slice(0, 12)}
          </code>
        </dd>
      </dl>

      <h3>Datenquellen und Lizenzen</h3>
      <ul data-testid="quellen">
        <li>
          Vorhersagen, frühere Modellläufe, Modellanalyse und Ortssuche:{' '}
          <a href="https://open-meteo.com/">Open-Meteo.com</a>, Lizenz{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/deed.de">CC BY 4.0</a>. Die Modelle
          stammen von DWD, ECMWF, NOAA, Météo-France u. a.
        </li>
        <li>
          Messwerte: <a href="https://www.dwd.de/">Deutscher Wetterdienst</a> (DWD Open Data),
          abgerufen über <a href="https://brightsky.dev/">Bright Sky</a>. Die Werte werden für den
          Vergleich zu Stundenwerten zusammengeführt.
        </li>
      </ul>

      <h3>Datenschutz</h3>
      <ul data-testid="datenschutz">
        <li>Die App hat kein eigenes Backend und kein Benutzerkonto.</li>
        <li>
          Dein Standort, deine Favoriten, Einstellungen und gespeicherten Vorhersagen bleiben auf
          diesem Gerät (Browser-Speicher).
        </li>
        <li>
          Für Wetterdaten werden nur die Koordinaten (auf etwa 11 m gerundet) an Open-Meteo und
          Bright Sky gesendet; dabei sehen diese Dienste wie jede Webseite deine IP-Adresse.
        </li>
        <li>Es gibt keine Cookies, keine Werbung und kein Tracking.</li>
      </ul>
    </section>
  );
}
