'use client';

import { useEffect, useRef } from 'react';
import type { Peaks } from '@/lib/report/peaks';

export interface LedgerMarker {
  at_s: number;
  label: string;
  detail: string;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * The call as a shape you can read.
 *
 * Our agent's peaks above the axis, the company's below, from the real stereo recording.
 * You can see who talked, who went quiet, and where the price moved — with the sound off.
 *
 * Markers were originally tiny glyphs floating over the canvas, and the owner's verdict
 * was blunt: nobody knows those are clickable. They are now a row of bordered chips
 * beneath the waveform — unambiguous buttons with times and labels — while the canvas
 * keeps dashed lines as the visual anchor at the true seconds.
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

    // Dashed anchors at the marked seconds; the buttons live below the canvas.
    if (duration > 0) {
      ctx.strokeStyle = '#A8352A';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      for (const m of markers) {
        const x = (m.at_s / duration) * w;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      if (currentTime > 0) {
        const x = Math.min(w, (currentTime / duration) * w);
        ctx.fillStyle = '#1A1815';
        ctx.fillRect(x - 0.75, 0, 1.5, h);
      }
    }
  }, [peaks, markers, currentTime, duration, height]);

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

  return (
    <div>
      <canvas
        ref={canvas}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          onSeek(((e.clientX - rect.left) / rect.width) * duration);
        }}
        style={{ height, width: '100%', display: 'block', cursor: 'pointer' }}
        role="img"
        aria-label={`Waveform of the call, ${Math.round(duration)} seconds. Our agent above the line, the company below. Click to scrub.`}
      />

      <div className="mt-1 flex justify-between font-mono text-[10px] text-faint">
        <span>
          <span className="text-ink">▲ our agent</span>{' '}
          <span className="text-accent">▼ the company</span>
        </span>
        <span>click anywhere on the timeline to scrub</span>
      </div>

      {/* the moments, as buttons nobody can mistake for decoration */}
      {markers.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {markers.map((m) => (
            <button
              key={m.at_s}
              type="button"
              onClick={() => onSeek(m.at_s)}
              aria-label={`Play ${clock(m.at_s)} — ${m.detail}`}
              className="border border-accent px-3 py-1.5 font-mono text-[11px] text-accent transition-colors hover:bg-accent hover:text-paper"
            >
              ▶ {clock(m.at_s)} · {m.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
