'use client';

import { useEffect, useRef } from 'react';
import type { Peaks } from '@/lib/report/peaks';

export interface LedgerMarker {
  at_s: number;
  label: string;
  detail: string;
}

/**
 * The call as a shape you can read.
 *
 * Our agent's peaks above the axis, the company's below, from the real stereo recording.
 * You can see who talked, who went quiet, and where the price moved without hearing a
 * thing — which matters because a judge may have no headphones.
 *
 * Markers are real DOM buttons positioned over the canvas rather than drawn into it, so
 * they get focus rings, 24px hit targets and screen-reader labels for free. A
 * canvas-drawn marker is a picture of a button, not a button.
 */
export function Ledger({
  peaks,
  markers,
  currentTime,
  duration,
  onSeek,
  height = 128,
}: {
  peaks: Peaks | null;
  markers: LedgerMarker[];
  currentTime: number;
  duration: number;
  onSeek: (seconds: number) => void;
  height?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !peaks) return;
    const ctx = el.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = el.clientWidth;
    const h = height;
    el.width = w * dpr;
    el.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Never draw more columns than pixels — on a phone that is 400 invisible bars.
    const cols = Math.min(peaks.l.length, Math.floor(w / 3));
    const step = peaks.l.length / cols;
    const bw = w / cols;
    const mid = h / 2;

    ctx.fillStyle = '#E0D9CC';
    ctx.fillRect(0, mid - 0.5, w, 1);

    for (let i = 0; i < cols; i += 1) {
      const src = Math.floor(i * step);
      const x = i * bw;
      const barW = Math.max(1, bw - 1);

      const up = peaks.l[src] * (mid - 6);
      ctx.fillStyle = '#1A1815';
      ctx.fillRect(x, mid - up, barW, up);

      const down = peaks.r[src] * (mid - 6);
      ctx.fillStyle = '#A8352A';
      ctx.fillRect(x, mid, barW, down);
    }

    if (duration > 0 && currentTime > 0) {
      const x = Math.min(w, (currentTime / duration) * w);
      ctx.fillStyle = '#1A1815';
      ctx.fillRect(x - 0.5, 0, 1.5, h);
    }
  }, [peaks, currentTime, duration, height]);

  if (!peaks) {
    return (
      <div
        className="flex items-center justify-center border border-dashed border-rule"
        style={{ height }}
      >
        <p className="font-sans text-xs text-faint">
          No recording for this call — the transcript below is the record.
        </p>
      </div>
    );
  }

  const pct = (s: number) => `${Math.max(0, Math.min(100, (s / duration) * 100))}%`;

  return (
    <div>
      <div className="relative" style={{ height }}>
        <canvas
          ref={canvas}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            onSeek(((e.clientX - rect.left) / rect.width) * duration);
          }}
          style={{ height, width: '100%', display: 'block', cursor: 'pointer' }}
          role="img"
          aria-label={`Waveform of the call, ${Math.round(duration)} seconds. Our agent above the line, the company below.`}
        />

        {markers.map((m) => (
          <button
            key={m.at_s}
            type="button"
            onClick={() => onSeek(m.at_s)}
            aria-label={`Play ${Math.floor(m.at_s / 60)}:${String(Math.round(m.at_s % 60)).padStart(2, '0')} — ${m.detail}`}
            className="absolute -top-1 flex h-[calc(100%+8px)] w-6 -translate-x-1/2 flex-col items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            style={{ left: pct(m.at_s) }}
          >
            <span className="block h-full w-px border-l border-dashed border-accent" />
            <span className="absolute -bottom-5 whitespace-nowrap font-mono text-[9px] uppercase tracking-wider text-accent">
              ▼ {m.label}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-6 flex justify-between font-mono text-[10px] text-faint">
        <span>
          <span className="text-ink">▲ our agent</span>{' '}
          <span className="text-accent">▼ the company</span>
        </span>
        <span>{Math.round(duration)}s · real recording</span>
      </div>
    </div>
  );
}
