import { DataStateMark } from '../ui/DataStateMark';

export interface ApplianceEnergyDatum {
  name: string;
  base: number;
  low: number;
  high: number;
}

export interface ApplianceEnergyChartProps {
  title?: string;
  caption?: string;
  data?: readonly ApplianceEnergyDatum[];
  maxAxis?: number;
}

const DEFAULT_DATA: readonly ApplianceEnergyDatum[] = [
  { name: 'Air conditioner', base: 2.7, low: 1.62, high: 2.7 },
  { name: 'Refrigerator', base: 1.26, low: 1.08, high: 1.62 },
  { name: 'Fans', base: 1.2, low: 1.2, high: 1.2 },
  { name: 'Television', base: 0.5, low: 0.5, high: 0.5 },
  { name: 'LED lamps', base: 0.36, low: 0.36, high: 0.36 },
];

export function ApplianceEnergyChart({
  title = 'Daily energy by appliance',
  caption = 'kWh per day · Estimated from user inputs · Illustrative, Appendix A example',
  data = DEFAULT_DATA,
  maxAxis = 3,
}: ApplianceEnergyChartProps) {
  const L = 128;
  const R = 40;
  const T = 14;
  const pitch = 40;
  const bh = 20;
  const W = 640;
  const pw = W - L - R;
  const sc = pw / maxAxis;
  const bottom = T + data.length * pitch;
  const totalBase = data.reduce((sum, item) => sum + item.base, 0);
  const ticks = Array.from({ length: maxAxis + 1 }, (_, i) => i);

  return (
    <div className="chart">
      <h4>{title}</h4>
      <p className="cap">{caption}</p>
      <div className="svgwrap">
        <svg
          viewBox={`0 0 ${W} ${bottom + 48}`}
          role="img"
          aria-label="Horizontal bars of daily energy by appliance with low to high ranges. Air conditioner 2.70 kWh, refrigerator 1.26, fans 1.20, television 0.50, LED lamps 0.36."
        >
          <defs>
            <pattern
              id="enerwise-hatch"
              width={6}
              height={6}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width={6} height={6} className="hb" />
              <line x1={0} y1={0} x2={0} y2={6} className="hl" strokeWidth={2.5} />
            </pattern>
          </defs>

          {ticks.map((g) => {
            const x = L + g * sc;
            return (
              <g key={g}>
                <line x1={x} y1={T - 4} x2={x} y2={bottom} className="grid-l" />
                <text x={x} y={bottom + 16} textAnchor="middle">
                  {String(g)}
                </text>
              </g>
            );
          })}

          <text x={L + pw / 2} y={bottom + 36} textAnchor="middle">
            kWh per day
          </text>

          {data.map((row, i) => {
            const y = T + i * pitch + (pitch - bh) / 2;
            const cy = y + bh / 2;
            const endx = L + Math.max(row.base, row.high) * sc;
            const hasWhisker = row.low !== row.high;
            const xl = L + row.low * sc;
            const xh = L + row.high * sc;

            return (
              <g key={row.name}>
                <text x={L - 10} y={cy + 4} textAnchor="end">
                  {row.name}
                </text>
                <rect
                  x={L}
                  y={y}
                  width={row.base * sc}
                  height={bh}
                  fill="url(#enerwise-hatch)"
                  stroke="var(--primary)"
                  strokeDasharray="4 3"
                  strokeWidth={1.2}
                />
                {hasWhisker ? (
                  <>
                    <line x1={xl} y1={cy} x2={xh} y2={cy} stroke="var(--ink)" strokeWidth={1.5} />
                    <line
                      x1={xl}
                      y1={cy - 6}
                      x2={xl}
                      y2={cy + 6}
                      stroke="var(--ink)"
                      strokeWidth={1.5}
                    />
                    <line
                      x1={xh}
                      y1={cy - 6}
                      x2={xh}
                      y2={cy + 6}
                      stroke="var(--ink)"
                      strokeWidth={1.5}
                    />
                  </>
                ) : null}
                <text x={endx + 8} y={cy + 4} className="v">
                  {row.base.toFixed(2)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="legend">
        <span>
          <DataStateMark variant="estimated" />
          Estimated value
        </span>
        <span>
          <svg width={34} height={12} aria-hidden="true">
            <line x1={2} y1={6} x2={32} y2={6} stroke="currentColor" strokeWidth={1.5} />
            <line x1={2} y1={1} x2={2} y2={11} stroke="currentColor" strokeWidth={1.5} />
            <line x1={32} y1={1} x2={32} y2={11} stroke="currentColor" strokeWidth={1.5} />
          </svg>
          Low to high range
        </span>
        <span>{`Total base ${totalBase.toFixed(2)} kWh/day`}</span>
      </div>
    </div>
  );
}
