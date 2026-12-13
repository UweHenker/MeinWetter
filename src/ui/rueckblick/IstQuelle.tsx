import { attribution, quellenText, unvollstaendigText, type IstWetter } from '../../core/istWetter';

/** Herkunft des Ist-Wetters (MW-08): Station mit Entfernung und Höhe oder Modellanalyse. */
export function IstQuelle({ ist }: { ist: IstWetter }) {
  const unvollstaendig = unvollstaendigText(ist.vollstaendigkeit);
  return (
    <div className="ist-quelle" data-testid="ist-quelle">
      <p>
        <strong>Ist-Wetter:</strong> {quellenText(ist)}
        {unvollstaendig && (
          <span className="marke marke-warnung" data-testid="ist-unvollstaendig">
            {' '}
            {unvollstaendig}
          </span>
        )}
      </p>
      {ist.hinweise.length > 0 && (
        <ul className="hinweise" role="note" data-testid="ist-hinweise">
          {ist.hinweise.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      )}
      <p className="quelle">{attribution(ist)}</p>
    </div>
  );
}
