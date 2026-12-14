import { formatNumber } from '../../core/format';
import type { HourDeviation } from '../../core/vergleich';
import type { Variable } from '../../core/types';
import type { HourlyPoint } from '../../core/openmeteo';
import { timeOf } from '../../core/dates';
import { useWidth } from '../hooks';

/** SVG-Pfad, der bei fehlenden Werten unterbrochen wird (null ≠ 0). */
function linePath(values: (number | null)[], x: (i: number) => number, y: (v: number) => number) {
  let d = '';
  let pen = false;
  values.forEach((v, i) => {
    if (v === null) {
      pen = false;
      return;
    }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    pen = true;
  });
  return d;
}

function extent(values: (number | null)[]): [number, number] | null {
  const v = values.filter((n): n is number => n !== null);
  if (!v.length) return null;
  return [Math.min(...v), Math.max(...v)];
}

function niceStep(range: number): number {
  const raw = range / 4;
  const pow = 10 ** Math.floor(Math.log10(raw || 1));
  return ([1, 2, 2.5, 5, 10].find((m) => m * pow >= raw) ?? 10) * pow;
}

function ticks(min: number, max: number): number[] {
  const step = niceStep(max - min);
  const out: number[] = [];
  for (let t = Math.ceil(min / step) * step; t <= max + 1e-9; t += step) out.push(+t.toFixed(6));
  return out;
}

const PAD = { l: 38, r: 10 };

/** Vorhersage vs. Ist (oben) und Abweichung je Stunde (unten). */
export function ComparisonChart({
  devs,
  variable,
  unit,
}: {
  devs: HourDeviation[];
  variable: Variable;
  unit: string;
}) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const n = devs.length;
  const topH = 170;
  const devH = 96;
  const gap = 28;
  const H = topH + gap + devH + 22;
  const inner = Math.max(w - PAD.l - PAD.r, 10);
  const slot = inner / Math.max(n, 1);
  const cx = (i: number) => PAD.l + slot * (i + 0.5);

  const isPrecip = variable === 'precipitation';
  const ext = extent(devs.flatMap((d) => [d.forecast, d.observed]));
  let [lo, hi] = ext ?? [0, 1];
  if (isPrecip) {
    lo = 0;
    hi = Math.max(hi, 0.5);
  } else {
    const pad = Math.max((hi - lo) * 0.12, 0.5);
    lo -= pad;
    hi += pad;
  }
  const yTop = (v: number) => 8 + (topH - 16) * (1 - (v - lo) / (hi - lo || 1));
  const devMax = Math.max(
    ...devs.map((d) => Math.abs(d.deviation ?? 0)),
    isPrecip ? 0.2 : variable === 'wind' ? 2 : 0.5,
  );
  const y0 = topH + gap + devH / 2;
  const yDev = (v: number) => y0 - (v / devMax) * (devH / 2 - 4);
  const labelEvery = w < 420 ? 6 : 3;

  return (
    <div className="chart" ref={ref}>
      {w > 0 && (
        <svg
          width={w}
          height={H}
          role="img"
          aria-label={`Diagramm: Vorhersage und Ist-Wert je Stunde sowie die Abweichung in ${unit}`}
        >
          {ticks(lo, hi).map((t) => (
            <g key={t} className="grid">
              <line x1={PAD.l} x2={w - PAD.r} y1={yTop(t)} y2={yTop(t)} />
              <text x={PAD.l - 6} y={yTop(t) + 4} textAnchor="end">
                {formatNumber(t, Number.isInteger(t) ? 0 : 1)}
              </text>
            </g>
          ))}
          {isPrecip ? (
            devs.map((d, i) => (
              <g key={d.time}>
                {d.forecast !== null && (
                  <rect
                    className="bar-fc"
                    x={cx(i) - slot * 0.4}
                    width={slot * 0.38}
                    y={yTop(d.forecast)}
                    height={Math.max(yTop(0) - yTop(d.forecast), 0)}
                  />
                )}
                {d.observed !== null && (
                  <rect
                    className="bar-obs"
                    x={cx(i) + slot * 0.02}
                    width={slot * 0.38}
                    y={yTop(d.observed)}
                    height={Math.max(yTop(0) - yTop(d.observed), 0)}
                  />
                )}
              </g>
            ))
          ) : (
            <>
              <path
                className="line-fc"
                d={linePath(
                  devs.map((d) => d.forecast),
                  cx,
                  yTop,
                )}
              />
              <path
                className="line-obs"
                d={linePath(
                  devs.map((d) => d.observed),
                  cx,
                  yTop,
                )}
              />
            </>
          )}

          <text className="axis-title" x={PAD.l} y={topH + gap - 8}>
            Abweichung (Vorhersage − Ist)
          </text>
          <line className="zero" x1={PAD.l} x2={w - PAD.r} y1={y0} y2={y0} />
          <text className="tick" x={PAD.l - 6} y={yDev(devMax) + 8} textAnchor="end">
            +{formatNumber(devMax, devMax < 10 ? 1 : 0)}
          </text>
          <text className="tick" x={PAD.l - 6} y={yDev(-devMax)} textAnchor="end">
            −{formatNumber(devMax, devMax < 10 ? 1 : 0)}
          </text>
          {devs.map((d, i) =>
            d.deviation === null ? (
              <text key={d.time} className="missing" x={cx(i)} y={y0 + 4} textAnchor="middle">
                ·
              </text>
            ) : (
              <rect
                key={d.time}
                className={d.deviation >= 0 ? 'dev-pos' : 'dev-neg'}
                x={cx(i) - slot * 0.35}
                width={slot * 0.7}
                y={Math.min(yDev(d.deviation), y0)}
                height={Math.max(Math.abs(yDev(d.deviation) - y0), 1)}
              >
                <title>{`${timeOf(d.time)} Uhr: ${d.deviation > 0 ? '+' : ''}${formatNumber(d.deviation)} ${unit}`}</title>
              </rect>
            ),
          )}
          {devs.map((d, i) =>
            i % labelEvery === 0 ? (
              <text key={d.time} className="tick" x={cx(i)} y={H - 4} textAnchor="middle">
                {timeOf(d.time).slice(0, 2)}
              </text>
            ) : null,
          )}
        </svg>
      )}
    </div>
  );
}

/** Temperaturverlauf und Niederschlag der nächsten Stunden. */
export function ForecastChart({ points }: { points: HourlyPoint[] }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const H = 190;
  const plotH = 130;
  const n = points.length;
  const inner = Math.max(w - PAD.l - PAD.r, 10);
  const slot = inner / Math.max(n, 1);
  const cx = (i: number) => PAD.l + slot * (i + 0.5);
  const ext = extent(points.map((p) => p.temperature)) ?? [0, 1];
  const pad = Math.max((ext[1] - ext[0]) * 0.15, 1);
  const lo = ext[0] - pad;
  const hi = ext[1] + pad;
  const y = (v: number) => 6 + (plotH - 12) * (1 - (v - lo) / (hi - lo));
  const pMax = Math.max(2, ...points.map((p) => p.precipitation ?? 0));
  const barBase = H - 20;
  const barH = 40;
  const labelEvery = w < 420 ? 6 : 3;
  return (
    <div className="chart" ref={ref}>
      {w > 0 && (
        <svg width={w} height={H} role="img" aria-label="Diagramm: Temperatur und Niederschlag">
          {ticks(lo, hi).map((t) => (
            <g key={t} className="grid">
              <line x1={PAD.l} x2={w - PAD.r} y1={y(t)} y2={y(t)} />
              <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end">
                {formatNumber(t, 0)}°
              </text>
            </g>
          ))}
          {points.map((p, i) =>
            p.precipitation ? (
              <rect
                key={p.time}
                className="bar-obs"
                x={cx(i) - slot * 0.35}
                width={slot * 0.7}
                y={barBase - (p.precipitation / pMax) * barH}
                height={(p.precipitation / pMax) * barH}
              />
            ) : null,
          )}
          <path
            className="line-fc"
            d={linePath(
              points.map((p) => p.temperature),
              cx,
              y,
            )}
          />
          {points.map((p, i) =>
            i % labelEvery === 0 ? (
              <text key={p.time} className="tick" x={cx(i)} y={H - 4} textAnchor="middle">
                {timeOf(p.time).slice(0, 2)}
              </text>
            ) : null,
          )}
        </svg>
      )}
    </div>
  );
}
