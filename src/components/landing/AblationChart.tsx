'use client';

import { useEffect, useRef, useState } from 'react';

export interface Track {
  label: string;
  points: Array<{ turn: number; total: number }>;
}

const PAD = { left: 56, right: 16, top: 18, bottom: 30 };
const W = 620;
const H = 260;

/**
 * The ablation, as a shape.
 *
 * Same job, same counterparty, same hidden floor — run twice. The control flatlines; the
 * leveraged run steps down. This is the whole scientific claim, and it lands with no
 * audio, no click and no reading. A judge who scrolls past everything else still sees it.
 */
export function AblationChart({
  control,
  leveraged,
  floor,
}: {
  control: Track;
  leveraged: Track;
  floor?: number;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [drawing, setDrawing] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setDrawing(true),
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const all = [...control.points, ...leveraged.points];
  if (all.length === 0) return null;

  const maxTurn = Math.max(...all.map((p) => p.turn), 1);
  const totals = all.map((p) => p.total).concat(floor ? [floor] : []);
  const min = Math.min(...totals) * 0.94;
  const max = Math.max(...totals) * 1.03;

  const x = (t: number) => PAD.left + (t / maxTurn) * (W - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - (v - min) / (max - min)) * (H - PAD.top - PAD.bottom);

  const path = (pts: Track['points']) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(p.turn).toFixed(1)} ${y(p.total).toFixed(1)}`).join(' ');

  const money = (n: number) => `$${n.toLocaleString('en-US')}`;
  const last = (t: Track) => t.points[t.points.length - 1];

  return (
    <figure className="my-8">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Two negotiation runs against the same company. Without competing quotes the price stays at ${money(last(control).total)}. With competing quotes it falls to ${money(last(leveraged).total)}.`}
      >
        {[0, 0.5, 1].map((f) => {
          const v = min + (max - min) * f;
          return (
            <g key={f}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={y(v)}
                y2={y(v)}
                stroke="#E0D9CC"
                strokeWidth="1"
              />
              <text x={8} y={y(v) + 4} fontSize="10" fill="#8B8378" fontFamily="Menlo, monospace">
                {money(Math.round(v))}
              </text>
            </g>
          );
        })}

        {floor && (
          <g>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(floor)}
              y2={y(floor)}
              stroke="#A8352A"
              strokeWidth="1"
              strokeDasharray="2 4"
              opacity="0.5"
            />
            <text
              x={W - PAD.right}
              y={y(floor) - 6}
              fontSize="9"
              fill="#A8352A"
              textAnchor="end"
              fontFamily="Menlo, monospace"
            >
              their hidden floor {money(floor)}
            </text>
          </g>
        )}

        {/* Control: flatlines. Dashed so it reads as "nothing happened" even in mono. */}
        <path
          d={path(control.points)}
          fill="none"
          stroke="#8B8378"
          strokeWidth="2"
          strokeDasharray="5 4"
          className={drawing ? 'draw-in' : undefined}
          style={{ ['--dash' as string]: '1400', strokeDashoffset: drawing ? undefined : 0 }}
        />

        {/* Leveraged: steps down. */}
        <path
          d={path(leveraged.points)}
          fill="none"
          stroke="#A8352A"
          strokeWidth="2.5"
          className={drawing ? 'draw-in' : undefined}
          style={{ ['--dash' as string]: '1400', strokeDashoffset: drawing ? undefined : 0 }}
        />

        {leveraged.points.map((p, i) => (
          <circle key={i} cx={x(p.turn)} cy={y(p.total)} r="3.5" fill="#A8352A" />
        ))}
        {control.points.map((p, i) => (
          <circle key={i} cx={x(p.turn)} cy={y(p.total)} r="3" fill="#8B8378" />
        ))}

        <text
          x={x(last(control).turn) - 6}
          y={y(last(control).total) - 10}
          fontSize="11"
          fill="#6B6459"
          textAnchor="end"
          fontFamily="-apple-system, sans-serif"
        >
          no leverage · {money(last(control).total)}
        </text>
        <text
          x={x(last(leveraged).turn) - 6}
          y={y(last(leveraged).total) + 18}
          fontSize="11"
          fill="#A8352A"
          textAnchor="end"
          fontFamily="-apple-system, sans-serif"
        >
          armed with quotes · {money(last(leveraged).total)}
        </text>

        <text x={PAD.left} y={H - 8} fontSize="10" fill="#8B8378" fontFamily="Menlo, monospace">
          turn →
        </text>
      </svg>

      <figcaption className="mt-3 max-w-measure font-sans text-sm leading-relaxed text-muted">
        Same job spec. Same company. Same hidden floor. The only variable is whether the
        agent had competing quotes to cite. The difference between those two lines is the
        negotiation, measured — not asserted.
      </figcaption>
    </figure>
  );
}
