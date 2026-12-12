import { formatNumber } from '../core/format';

export function App() {
  return (
    <div className="app">
      <header className="app-header">
        <h1>MeinWetter</h1>
        <p className="tagline">Vorhersage und Rückblick: Wie gut war die Vorhersage von gestern?</p>
      </header>
      <main>
        <section aria-labelledby="status-heading" className="card">
          <h2 id="status-heading">Im Aufbau</h2>
          <p>
            Version {formatNumber(0.1, 1)} · Vorhersage und Rückblick folgen in den nächsten
            Meilensteinen.
          </p>
        </section>
      </main>
    </div>
  );
}
