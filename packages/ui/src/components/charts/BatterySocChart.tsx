import { DataStateMark } from '../ui/DataStateMark';

export type SocPoint = readonly [hour: number, socPercent: number];

export interface BatterySocChartProps {
  title?: string;
  caption?: string;
  segmentA?: readonly SocPoint[];
  segmentB?: readonly SocPoint[];
  gapStartHour?: number;
  gapEndHour?: number;
  gapLabel?: string;
}

const DEFAULT_A: readonly SocPoint[] = [
  [6, 22],
  [6.5, 26],
  [7, 34],
  [7.5, 44],
  [8, 55],
  [8.5, 64],
  [9, 72],
  [9.5, 80],
  [10, 86],
];

const DEFAULT_B: readonly SocPoint[] = [
  [11.5, 93],
  [12, 96],
  [12.5, 97],
  [13, 98],
  [13.5, 97],
  [14, 95],
  [15, 90],
  [16, 82],
  [17, 70],
  [18, 58],
];

export function BatterySocChart({
  title = 'Battery state of charge',
  caption = '% · 06:00 to 18:00 Africa/Lagos · Measured, inverter API · Illustrative data',
  segmentA = DEFAULT_A,
  segmentB = DEFAULT_B,
  gapStartHour = 10,
  gapEndHour = 11.5,
  gapLabel = '10:00 to 11:30',
}: BatterySocChartProps) {
  const L = 44;
  const R = 16;
  const T = 14;
  const B = 34;
  const W = 640;
  const H = 236;
  const pw = W - L - R;
  const ph = H - T - B;

  const X = (h: number) => L + ((h - 6) / 12) * pw;
  const Y = (v: number) => T + ph - (v / 100) * ph;

  const toPath = (pts: readonly SocPoint[]) =>
    pts.map(([h, v], i) => `${i ? 'L' : 'M'}${X(h).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ');

  const gx = X(gapStartHour);
  const gw = X(gapEndHour) - X(gapStartHour);
  const last = segmentB[segmentB.length - 1];
  const yTicks = [0, 25, 50, 75, 100];
  const xHours = [6, 8, 10, 12, 14, 16, 18];

  return (
    <div className="chart">
      <h4>{title}</h4>
      <p className="cap">{caption}</p>
      <div className="svgwrap">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Line chart of battery state of charge rising from 22 percent to 98 percent, with a labelled gap with no data between 10:00 and 11:30."
        >
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={L} y1={Y(v)} x2={W - R} y2={Y(v)} className="grid-l" />
              <text x={L - 8} y={Y(v) + 4} textAnchor="end">
                {String(v)}
              </text>
            </g>
          ))}

          {xHours.map((h) => (
            <text key={h} x={X(h)} y={H - 12} textAnchor="middle">
              {`${h < 10 ? '0' : ''}${h}:00`}
            </text>
          ))}

          <rect
            x={gx}
            y={T}
            width={gw}
            height={ph}
            fill="none"
            stroke="var(--ink-2)"
            strokeWidth={1.5}
            strokeDasharray="2 4"
          />
          <text x={gx + gw / 2} y={T + ph / 2 - 4} textAnchor="middle">
            No data
          </text>
          <text x={gx + gw / 2} y={T + ph / 2 + 12} textAnchor="middle">
            {gapLabel}
          </text>

          <path
            d={toPath(segmentA)}
            fill="none"
            className="hl"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <path
            d={toPath(segmentB)}
            fill="none"
            className="hl"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {last ? (
            <>
              <circle
                cx={X(last[0])}
                cy={Y(last[1])}
                r={4.5}
                fill="var(--primary)"
                stroke="var(--surface)"
                strokeWidth={2}
              />
              <text x={X(last[0]) - 8} y={Y(last[1]) - 10} className="v" textAnchor="end">
                {`${last[1]} %`}
              </text>
            </>
          ) : null}
        </svg>
      </div>
      <div className="legend">
        <span>
          <svg width={34} height={12} aria-hidden="true">
            <line
              x1={2}
              y1={6}
              x2={32}
              y2={6}
              className="hl"
              style={{ stroke: 'var(--primary)', strokeWidth: 2.5 }}
            />
          </svg>
          Measured
        </span>
        <span>
          <DataStateMark variant="gap" />
          No data, not interpolated
        </span>
      </div>
    </div>
  );
}
