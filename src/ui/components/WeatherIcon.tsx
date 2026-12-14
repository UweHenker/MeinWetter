import type { WeatherIcon as Icon } from '../../core/wmo';

const SUN = (
  <g className="wi-sun">
    <circle cx="24" cy="24" r="8" />
    {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
      <line key={a} x1="24" y1="9" x2="24" y2="5" transform={`rotate(${a} 24 24)`} />
    ))}
  </g>
);
const MOON = <path className="wi-moon" d="M28 10a12 12 0 1 0 10 18 10 10 0 0 1-10-18z" />;
const CLOUD = (y = 0) => (
  <path
    className="wi-cloud"
    d={`M14 ${36 + y}h22a7 7 0 0 0 0-14 10 10 0 0 0-19-2 8 8 0 0 0-3 16z`}
  />
);
const DROPS = (n: number) => (
  <g className="wi-rain">
    {Array.from({ length: n }, (_, i) => (
      <line key={i} x1={17 + i * 7} y1="40" x2={15 + i * 7} y2="45" />
    ))}
  </g>
);

/** Kleine, eigene Wettersymbole (SVG, funktionieren offline). */
export function WeatherIcon({
  icon,
  day = true,
  size = 40,
  label,
}: {
  icon: Icon;
  day?: boolean;
  size?: number;
  label?: string;
}) {
  const sky = day ? SUN : MOON;
  let body: React.ReactNode;
  switch (icon) {
    case 'clear':
      body = sky;
      break;
    case 'partly':
      body = (
        <>
          <g transform="translate(-6 -6) scale(.85)">{sky}</g>
          {CLOUD(2)}
        </>
      );
      break;
    case 'cloudy':
      body = CLOUD();
      break;
    case 'fog':
      body = (
        <>
          {CLOUD(-4)}
          <g className="wi-fog">
            <line x1="10" y1="38" x2="38" y2="38" />
            <line x1="14" y1="43" x2="34" y2="43" />
          </g>
        </>
      );
      break;
    case 'drizzle':
      body = (
        <>
          {CLOUD(-4)}
          {DROPS(2)}
        </>
      );
      break;
    case 'rain':
    case 'showers':
      body = (
        <>
          {icon === 'showers' && <g transform="translate(-6 -8) scale(.8)">{sky}</g>}
          {CLOUD(-4)}
          {DROPS(3)}
        </>
      );
      break;
    case 'snow':
      body = (
        <>
          {CLOUD(-4)}
          <g className="wi-snow">
            {[17, 24, 31].map((x) => (
              <circle key={x} cx={x} cy={42} r="1.8" />
            ))}
          </g>
        </>
      );
      break;
    case 'thunder':
      body = (
        <>
          {CLOUD(-4)}
          <path className="wi-bolt" d="M25 33l-5 8h5l-3 7 8-10h-5l3-5z" />
        </>
      );
      break;
  }
  return (
    <svg
      className="wi"
      viewBox="0 0 48 48"
      width={size}
      height={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {body}
    </svg>
  );
}
