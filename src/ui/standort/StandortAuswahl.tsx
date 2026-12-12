import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  entferneFavorit,
  formatKoordinaten,
  fuegeFavoritHinzu,
  gleicherOrt,
  holeGpsStandort,
  ladeFavoriten,
  MIN_SUCHLAENGE,
  parseKoordinate,
  standortTitel,
  sucheOrte,
  type Standort,
} from '../../core/standort';
import type { Dienste } from '../dienste';

interface Props {
  dienste: Dienste;
  aktiv: Standort | null;
  onWaehle: (s: Standort) => void;
  /** Verzögerung der Suche nach der letzten Eingabe. */
  suchVerzoegerungMs?: number;
}

export function StandortAuswahl({ dienste, aktiv, onWaehle, suchVerzoegerungMs = 300 }: Props) {
  const id = useId();
  const suchfeld = useRef<HTMLInputElement>(null);
  const [gpsLaeuft, setGpsLaeuft] = useState(false);
  const [gpsFehler, setGpsFehler] = useState<string | null>(null);

  const [suche, setSuche] = useState('');
  const [treffer, setTreffer] = useState<Standort[]>([]);
  const [sucheStatus, setSucheStatus] = useState<'leer' | 'laeuft' | 'fertig' | 'fehler'>('leer');
  const [sucheFehler, setSucheFehler] = useState<string | null>(null);

  const [breite, setBreite] = useState('');
  const [laenge, setLaenge] = useState('');
  const [koordFehler, setKoordFehler] = useState<string[]>([]);

  const [favoriten, setFavoriten] = useState<Standort[]>(() => ladeFavoriten(dienste.speicher));
  const [favHinweis, setFavHinweis] = useState<string | null>(null);

  // Ortssuche mit Verzögerung; veraltete Antworten werden verworfen.
  useEffect(() => {
    const begriff = suche.trim();
    if (begriff.length < MIN_SUCHLAENGE) return;
    let aktuell = true;
    const timer = setTimeout(() => {
      setSucheStatus('laeuft');
      sucheOrte(dienste.http, begriff).then(
        (orte) => {
          if (!aktuell) return;
          setTreffer(orte);
          setSucheStatus('fertig');
        },
        (e: unknown) => {
          if (!aktuell) return;
          setTreffer([]);
          setSucheFehler(e instanceof Error ? e.message : 'Die Suche ist fehlgeschlagen.');
          setSucheStatus('fehler');
        },
      );
    }, suchVerzoegerungMs);
    return () => {
      aktuell = false;
      clearTimeout(timer);
    };
  }, [suche, dienste.http, suchVerzoegerungMs]);

  function waehle(s: Standort) {
    setFavHinweis(null);
    onWaehle(s);
  }

  async function meinStandort() {
    setGpsFehler(null);
    setGpsLaeuft(true);
    try {
      waehle(await holeGpsStandort(dienste.geolocation));
    } catch (e) {
      setGpsFehler(e instanceof Error ? e.message : 'Der Standort ist nicht verfügbar.');
      suchfeld.current?.focus();
    } finally {
      setGpsLaeuft(false);
    }
  }

  function koordinatenUebernehmen(ev: FormEvent) {
    ev.preventDefault();
    const b = parseKoordinate(breite, 'breite');
    const l = parseKoordinate(laenge, 'laenge');
    const fehler = [b, l].flatMap((r) => (r.ok ? [] : [r.fehler]));
    setKoordFehler(fehler);
    if (!b.ok || !l.ok) return;
    waehle({
      breite: b.wert,
      laenge: l.wert,
      name: null,
      region: null,
      land: null,
      quelle: 'manuell',
    });
  }

  function alsFavorit() {
    if (!aktiv) return;
    const ergebnis = fuegeFavoritHinzu(dienste.speicher, aktiv);
    setFavoriten(ergebnis.favoriten);
    setFavHinweis(ergebnis.ok ? 'Als Favorit gespeichert.' : ergebnis.meldung);
  }

  function entfernen(s: Standort) {
    setFavoriten(entferneFavorit(dienste.speicher, s));
    setFavHinweis(null);
  }

  // Zu kurze Suchbegriffe: alte Treffer ausblenden, ohne den Zustand im Effekt zu ändern.
  const sucheAktiv = suche.trim().length >= MIN_SUCHLAENGE;
  const status = sucheAktiv ? sucheStatus : 'leer';
  const sichtbareTreffer = sucheAktiv ? treffer : [];

  const istFavorit = aktiv !== null && favoriten.some((f) => gleicherOrt(f, aktiv));

  return (
    <section aria-labelledby={`${id}-titel`} className="card standort">
      <h2 id={`${id}-titel`}>Standort</h2>

      <div className="aktiver-standort" aria-live="polite" data-testid="aktiver-standort">
        {aktiv ? (
          <>
            <strong>{standortTitel(aktiv)}</strong>
            {aktiv.name && (
              <span className="koordinaten">{formatKoordinaten(aktiv.breite, aktiv.laenge)}</span>
            )}
          </>
        ) : (
          <span>Noch kein Standort gewählt.</span>
        )}
      </div>

      <div className="zeile">
        <button type="button" onClick={meinStandort} disabled={gpsLaeuft}>
          {gpsLaeuft ? 'Standort wird bestimmt …' : 'Mein Standort'}
        </button>
        {aktiv && (
          <button type="button" onClick={alsFavorit} disabled={istFavorit}>
            {istFavorit ? 'Ist Favorit' : 'Als Favorit speichern'}
          </button>
        )}
      </div>
      {gpsFehler && (
        <p role="alert" className="fehler">
          {gpsFehler}
        </p>
      )}
      {favHinweis && (
        <p role="status" className="hinweis">
          {favHinweis}
        </p>
      )}

      <label htmlFor={`${id}-suche`}>Ort suchen</label>
      <input
        id={`${id}-suche`}
        ref={suchfeld}
        type="search"
        autoComplete="off"
        placeholder="z. B. München"
        value={suche}
        onChange={(e) => setSuche(e.target.value)}
      />
      {status === 'laeuft' && <p className="hinweis">Suche läuft …</p>}
      {status === 'fehler' && (
        <p role="alert" className="fehler">
          {sucheFehler}
        </p>
      )}
      {status === 'fertig' && sichtbareTreffer.length === 0 && (
        <p className="hinweis">Kein Ort gefunden.</p>
      )}
      {sichtbareTreffer.length > 0 && (
        <ul className="liste" aria-label="Suchergebnisse">
          {sichtbareTreffer.map((t) => (
            <li key={`${t.breite},${t.laenge}`}>
              <button
                type="button"
                className="link"
                onClick={() => {
                  waehle(t);
                  setSuche('');
                }}
              >
                {standortTitel(t)}
              </button>
            </li>
          ))}
        </ul>
      )}

      <details>
        <summary>Koordinaten eingeben</summary>
        <form onSubmit={koordinatenUebernehmen} noValidate className="koordinaten-form">
          <label htmlFor={`${id}-breite`}>Breite</label>
          <input
            id={`${id}-breite`}
            inputMode="decimal"
            placeholder="52,52"
            value={breite}
            onChange={(e) => setBreite(e.target.value)}
          />
          <label htmlFor={`${id}-laenge`}>Länge</label>
          <input
            id={`${id}-laenge`}
            inputMode="decimal"
            placeholder="13,405"
            value={laenge}
            onChange={(e) => setLaenge(e.target.value)}
          />
          <button type="submit">Übernehmen</button>
        </form>
        {koordFehler.length > 0 && (
          <div role="alert" className="fehler">
            {koordFehler.map((f) => (
              <p key={f}>{f}</p>
            ))}
          </div>
        )}
      </details>

      {favoriten.length > 0 && (
        <>
          <h3>Favoriten ({favoriten.length}/10)</h3>
          <ul className="liste" aria-label="Favoriten">
            {favoriten.map((f) => (
              <li key={`${f.breite},${f.laenge}`} className="favorit">
                <button type="button" className="link" onClick={() => waehle(f)}>
                  {standortTitel(f)}
                </button>
                <button
                  type="button"
                  className="entfernen"
                  aria-label={`${standortTitel(f)} entfernen`}
                  onClick={() => entfernen(f)}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="datenschutz">
        Standortdaten werden nur auf diesem Gerät gespeichert und nur an die Wetterdienste
        übertragen.
      </p>
    </section>
  );
}
