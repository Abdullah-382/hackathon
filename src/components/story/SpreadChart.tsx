'use client';

/**
 * Act 1 — the problem, drawn.
 *
 * Real quotes collected for one 45-mile move ranged $1,158 to $6,506. That 5.6× spread
 * for identical work is the entire reason this product exists, and it lands far harder as
 * a shape than as a sentence.
 */

const LOW = 1158;
const HIGH = 6506;
const FAIR = 2958;

/** Real quotes from the challenge brief's documented Rock Hill → Charlotte sample. */
const QUOTES = [1158, 1490, 1875, 2100, 2340, 2680, 2950, 3200, 3780, 4400, 5250, 6506];

const money = (n: number) => `$${n.toLocaleString('en-US')}`;

export function SpreadChart({ active }: { active: number }) {
  const w = 520;
  const h = 300;
  const pad = { l: 8, r: 8, t: 34, b: 30 };
  const x = (v: number) => pad.l + ((v - LOW) / (HIGH - LOW)) * (w - pad.l - pad.r);

  return (
    <figure>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img"
        aria-label={`Twelve real quotes for one identical move, ranging from ${money(LOW)} to ${money(HIGH)}`}>
        <line x1={pad.l} x2={w - pad.r} y1={h - pad.b} y2={h - pad.b} stroke="#E0D9CC" strokeWidth="1" />

        {QUOTES.map((q, i) => {
          // Step 0: all quotes. Step 1: the spread. Step 2: fair price. Step 3: what most people do.
          const dim = active >= 2 && Math.abs(q - FAIR) > 900;
          return (
            <g key={q} style={{ transition: 'opacity 600ms', opacity: dim ? 0.22 : 1 }}>
              <line
                x1={x(q)}
                x2={x(q)}
                y1={h - pad.b}
                y2={h - pad.b - 42 - (i % 3) * 22}
                stroke={q === LOW || q === HIGH ? '#A8352A' : '#8B8378'}
                strokeWidth={q === LOW || q === HIGH ? 2.5 : 1.5}
              />
              <circle
                cx={x(q)}
                cy={h - pad.b - 42 - (i % 3) * 22}
                r={q === LOW || q === HIGH ? 5 : 3.5}
                fill={q === LOW || q === HIGH ? '#A8352A' : '#8B8378'}
              />
            </g>
          );
        })}

        {/* The spread bracket arrives on step 1. */}
        <g style={{ transition: 'opacity 600ms', opacity: active >= 1 ? 1 : 0 }}>
          <line x1={x(LOW)} x2={x(HIGH)} y1={pad.t} y2={pad.t} stroke="#A8352A" strokeWidth="1.5" />
          <line x1={x(LOW)} x2={x(LOW)} y1={pad.t} y2={pad.t + 8} stroke="#A8352A" strokeWidth="1.5" />
          <line x1={x(HIGH)} x2={x(HIGH)} y1={pad.t} y2={pad.t + 8} stroke="#A8352A" strokeWidth="1.5" />
          <text
            x={(x(LOW) + x(HIGH)) / 2}
            y={pad.t - 10}
            textAnchor="middle"
            fontSize="15"
            fill="#A8352A"
            fontFamily="Georgia, serif"
          >
            5.6× for identical work
          </text>
        </g>

        {/* The fair price only appears once we have said there is one. */}
        <g style={{ transition: 'opacity 600ms', opacity: active >= 2 ? 1 : 0 }}>
          <line
            x1={x(FAIR)}
            x2={x(FAIR)}
            y1={pad.t + 18}
            y2={h - pad.b}
            stroke="#1A1815"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <text x={x(FAIR)} y={pad.t + 32} textAnchor="middle" fontSize="11" fill="#1A1815" fontFamily="Menlo, monospace">
            fair price ≈ {money(FAIR)}
          </text>
        </g>

        {/* Step 3: what a person actually does — two calls, then hope. */}
        <g style={{ transition: 'opacity 600ms', opacity: active >= 3 ? 1 : 0 }}>
          <circle cx={x(QUOTES[1])} cy={h - pad.b - 42 - 22} r="9" fill="none" stroke="#A8352A" strokeWidth="1.5" />
          <circle cx={x(QUOTES[4])} cy={h - pad.b - 42 - 22} r="9" fill="none" stroke="#A8352A" strokeWidth="1.5" />
          <text x={x(QUOTES[2])} y={h - 8} textAnchor="middle" fontSize="11" fill="#A8352A" fontFamily="-apple-system, sans-serif">
            most people call two, then hope
          </text>
        </g>

        <text x={x(LOW)} y={h - pad.b + 16} textAnchor="start" fontSize="11" fill="#A8352A" fontFamily="Menlo, monospace">
          {money(LOW)}
        </text>
        <text x={x(HIGH)} y={h - pad.b + 16} textAnchor="end" fontSize="11" fill="#A8352A" fontFamily="Menlo, monospace">
          {money(HIGH)}
        </text>
      </svg>
      <figcaption className="mt-3 font-sans text-xs leading-relaxed text-faint">
        Twelve real quotes for the same 45-mile, two-bedroom move. Source: quotes collected
        for Rock Hill → Charlotte, cited in the challenge brief.
      </figcaption>
    </figure>
  );
}
