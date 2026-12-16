import { EINHEIT_TEXT, WIND_STELLEN, windIn, type WindEinheit } from '../core/einstellungen';
import { himmelsrichtung } from '../core/vorhersage';
import { formatNumber } from '../core/format';

interface Props {
  /** Windgeschwindigkeit in km/h, fehlend = `null`. */
  kmh: number | null;
  /** Richtung in Grad, aus der der Wind kommt; fehlend = `null`. */
  grad: number | null;
  einheit: WindEinheit;
  /** Einheit hinter der Zahl anzeigen (Kacheln: nein, Tabelle: ja). */
  mitEinheit?: boolean;
}

/** Text für Screenreader und Tooltip, z. B. „Wind 12 km/h aus SW“. */
export function windText(kmh: number | null, grad: number | null, einheit: WindEinheit): string {
  const richtung = himmelsrichtung(grad);
  const wert = formatNumber(windIn(kmh, einheit), WIND_STELLEN[einheit]);
  return `Wind ${wert} ${EINHEIT_TEXT[einheit]}${richtung ? ` aus ${richtung}` : ''}`;
}

/**
 * Windstärke mit Richtungspfeil. Der Pfeil zeigt, wohin der Wind weht
 * (meteorologische Richtung = woher er kommt, daher zeigt „↓“ ungedreht bei Nordwind nach Süden).
 */
export function WindAnzeige({ kmh, grad, einheit, mitEinheit = false }: Props) {
  const richtung = himmelsrichtung(grad);
  const wert = formatNumber(windIn(kmh, einheit), WIND_STELLEN[einheit]);
  const text = windText(kmh, grad, einheit);
  return (
    <span className="wind" data-testid="wind" role="img" aria-label={text} title={text}>
      {richtung !== null && grad !== null ? (
        <span
          className="windpfeil"
          data-testid="windpfeil"
          data-grad={Math.round(grad)}
          style={{ transform: `rotate(${grad}deg)` }}
          aria-hidden="true"
        >
          ↓
        </span>
      ) : null}
      <span aria-hidden="true">
        {wert}
        {mitEinheit ? ` ${EINHEIT_TEXT[einheit]}` : ''}
        {richtung ? ` ${richtung}` : ''}
      </span>
    </span>
  );
}
