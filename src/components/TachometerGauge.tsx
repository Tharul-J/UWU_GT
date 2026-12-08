import { Flame } from 'lucide-react';

interface TachometerGaugeProps {
  speedKmh: number;
  rpm: number; // 0..1
  gear: string;
  boostAmount: number; // 0..100
  isBoosting: boolean;
}

const START_ANGLE = -215; // degrees (0 RPM)
const SWEEP_ANGLE = 250; // degrees (up to 9,000 RPM)
const TOTAL_SEGMENTS = 12;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y}`;
}

export function TachometerGauge({
  speedKmh,
  rpm,
  gear,
  boostAmount,
  isBoosting,
}: TachometerGaugeProps) {
  const clampedRpm = Math.max(0, Math.min(1, rpm));
  const needleAngle = START_ANGLE + clampedRpm * SWEEP_ANGLE;
  const activeEndAngle = START_ANGLE + Math.max(0.02, clampedRpm) * SWEEP_ANGLE;
  const litSegments = Math.round((Math.max(0, Math.min(100, boostAmount)) / 100) * TOTAL_SEGMENTS);

  const ticks = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

  return (
    <div className="hud-panel rounded-2xl p-3 sm:p-3.5 shadow-xl flex flex-col items-center w-[166px] sm:w-[192px]">
      {/* Circular RPM Tachometer + Speedometer */}
      <div className="relative h-[136px] w-[136px] sm:h-[156px] sm:w-[156px]">
        <svg viewBox="0 0 160 160" className="h-full w-full overflow-visible">
          <defs>
            <linearGradient id="rpmArcGrad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
          </defs>

          {/* Outer Dial Backing Ring */}
          <circle
            cx="80"
            cy="80"
            r="72"
            fill="rgba(7, 10, 18, 0.72)"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth="1.5"
          />

          {/* Track Arc */}
          <path
            d={describeArc(80, 80, 62, START_ANGLE, START_ANGLE + SWEEP_ANGLE)}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="7"
            strokeLinecap="round"
          />

          {/* Redline Zone Arc (7..9k RPM) */}
          <path
            d={describeArc(
              80,
              80,
              62,
              START_ANGLE + (7 / 9) * SWEEP_ANGLE,
              START_ANGLE + SWEEP_ANGLE,
            )}
            fill="none"
            stroke="rgba(239, 68, 68, 0.45)"
            strokeWidth="7"
            strokeLinecap="round"
          />

          {/* Active Sweeping RPM Arc */}
          <path
            d={describeArc(80, 80, 62, START_ANGLE, activeEndAngle)}
            fill="none"
            stroke="url(#rpmArcGrad)"
            strokeWidth="7"
            strokeLinecap="round"
          />

          {/* Tick Marks & RPM Labels */}
          {ticks.map((t) => {
            const frac = t / 9;
            const ang = START_ANGLE + frac * SWEEP_ANGLE;
            const outer = polarToCartesian(80, 80, 56, ang);
            const inner = polarToCartesian(80, 80, 49, ang);
            const labelPos = polarToCartesian(80, 80, 40, ang);
            const isRedline = t >= 7;
            return (
              <g key={t}>
                <line
                  x1={inner.x}
                  y1={inner.y}
                  x2={outer.x}
                  y2={outer.y}
                  stroke={isRedline ? '#f87171' : 'rgba(255,255,255,0.65)'}
                  strokeWidth={isRedline ? '2' : '1.5'}
                />
                <text
                  x={labelPos.x}
                  y={labelPos.y + 3}
                  textAnchor="middle"
                  fill={isRedline ? '#fca5a5' : '#cbd5e1'}
                  fontSize="8.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {t}
                </text>
              </g>
            );
          })}

          {/* Sweeping RPM Needle */}
          <g transform={`rotate(${needleAngle} 80 80)`}>
            <polygon points="78.2,82 81.8,82 80.5,24 79.5,24" fill="#ff4d28" />
            <circle cx="80" cy="80" r="5.5" fill="#1e293b" stroke="#ff7a2f" strokeWidth="1.5" />
          </g>
        </svg>

        {/* Center Gear + Digital Speed Readout */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end pb-2">
          <div className="flex items-center gap-1.5 mb-0.5">
            <span className="text-[9px] font-semibold tracking-wider text-slate-400">
              GEAR
            </span>
            <span
              className={`font-[family-name:var(--font-display)] text-sm font-bold leading-none ${
                isBoosting ? 'text-cyan-300' : 'text-amber-400'
              }`}
            >
              {gear}
            </span>
          </div>
          <div className="font-[family-name:var(--font-display)] text-3xl sm:text-[34px] font-bold italic leading-none text-white tabular-nums">
            {speedKmh}
          </div>
          <div className="text-[9px] font-semibold tracking-widest text-slate-400 mt-0.5">
            KM/H
          </div>
        </div>
      </div>

      {/* Segmented Glowing Nitro Bar */}
      <div className="mt-2 w-full">
        <div className="mb-1 flex items-center justify-between text-[10px] font-semibold">
          <span className="flex items-center gap-1 text-cyan-300">
            <Flame className={`h-3 w-3 ${isBoosting ? 'text-cyan-300' : 'text-amber-400'}`} />
            <span>NITRO</span>
          </span>
          <span className="font-[family-name:var(--font-mono)] text-slate-300 tabular-nums">
            {Math.round(boostAmount)}%
          </span>
        </div>
        <div className="grid grid-cols-12 gap-0.5">
          {Array.from({ length: TOTAL_SEGMENTS }).map((_, idx) => {
            const active = idx < litSegments;
            const segColor = !active
              ? 'bg-slate-800/80'
              : isBoosting
                ? 'bg-cyan-300 shadow-[0_0_8px_rgba(34,211,238,0.85)]'
                : idx < 4
                  ? 'bg-orange-500'
                  : idx < 8
                    ? 'bg-amber-400'
                    : 'bg-cyan-400';
            return (
              <div
                key={idx}
                className={`h-2 rounded-[2px] transition-colors duration-75 ${segColor}`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
