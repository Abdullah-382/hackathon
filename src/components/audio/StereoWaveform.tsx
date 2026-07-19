'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * The whole negotiation as a shape.
 *
 * Our recordings are stereo on purpose — our agent on the LEFT channel, the company on
 * the RIGHT — so drawing both channels mirrored around a centre line turns a call into
 * something you can read at a glance: who talked, for how long, who went quiet, and
 * exactly where the price moved.
 *
 * Peaks are decoded once from the real WAV via the Web Audio API, then drawn as static
 * SVG-like bars on a canvas. No animation loop, no library, and the picture is genuinely
 * the audio rather than a decorative stand-in.
 */

export interface Marker {
  at_s: number;
  label: string;
}

const BUCKETS = 240;

export function StereoWaveform({
  audioUrl,
  durationHint,
  markers = [],
  currentTime = null,
  onSeek,
  height = 92,
}: {
  audioUrl: string;
  durationHint?: number | null;
  /** Moments worth marking — a price movement, a fee disclosure. */
  markers?: Marker[];
  /** Playhead position in seconds, if something is playing. */
  currentTime?: number | null;
  onSeek?: (seconds: number) => void;
  height?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [peaks, setPeaks] = useState<{ left: number[]; right: number[] } | null>(null);
  const [duration, setDuration] = useState<number>(durationHint ?? 0);
  const [failed, setFailed] = useState(false);

  // Decode once. This is the only expensive step and it happens on mount, not per frame.
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const res = await fetch(audioUrl);
        const bytes = await res.arrayBuffer();
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) throw new Error('no AudioContext');

        const ctx = new Ctor();
        const buffer = await ctx.decodeAudioData(bytes);
        void ctx.close();
        if (cancelled) return;

        const chans = [0, 1].map((c) =>
          buffer.numberOfChannels > c ? buffer.getChannelData(c) : buffer.getChannelData(0),
        );
        const per = Math.floor(buffer.length / BUCKETS);

        const reduce = (data: Float32Array) => {
          const out: number[] = [];
          for (let b = 0; b < BUCKETS; b += 1) {
            let peak = 0;
            const start = b * per;
            for (let i = 0; i < per; i += 16) {
              const v = Math.abs(data[start + i] ?? 0);
              if (v > peak) peak = v;
            }
            out.push(Math.min(1, peak * 1.6));
          }
          return out;
        };

        setPeaks({ left: reduce(chans[0]), right: reduce(chans[1]) });
        setDuration(buffer.duration);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [audioUrl]);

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

    const mid = h / 2;
    const bw = w / BUCKETS;

    ctx.fillStyle = '#E0D9CC';
    ctx.fillRect(0, mid - 0.5, w, 1);

    // Our agent above the line, the company below. Two voices, one picture.
    peaks.left.forEach((v, i) => {
      const bar = v * (mid - 4);
      ctx.fillStyle = '#1A1815';
      ctx.fillRect(i * bw, mid - bar, Math.max(1, bw - 0.6), bar);
    });
    peaks.right.forEach((v, i) => {
      const bar = v * (mid - 4);
      ctx.fillStyle = '#A8352A';
      ctx.fillRect(i * bw, mid, Math.max(1, bw - 0.6), bar);
    });

    if (duration > 0) {
      for (const m of markers) {
        const x = (m.at_s / duration) * w;
        ctx.strokeStyle = '#A8352A';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (currentTime !== null) {
        const x = (currentTime / duration) * w;
        ctx.strokeStyle = '#1A1815';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
    }
  }, [peaks, duration, markers, currentTime, height]);

  if (failed) {
    return (
      <p className="font-sans text-[10px] text-faint">
        Waveform unavailable — the recording still plays below.
      </p>
    );
  }

  return (
    <div>
      <canvas
        ref={canvas}
        onClick={(e) => {
          if (!onSeek || !duration) return;
          const rect = e.currentTarget.getBoundingClientRect();
          onSeek(((e.clientX - rect.left) / rect.width) * duration);
        }}
        style={{ height, width: '100%', display: 'block', cursor: onSeek ? 'pointer' : 'default' }}
        role="img"
        aria-label={`Waveform of the call. Our agent above the centre line, the company below.${markers.length ? ` ${markers.length} marked moment${markers.length === 1 ? '' : 's'}.` : ''}`}
      />
      {!peaks && (
        <p className="mt-1 font-sans text-[10px] text-faint">Reading the recording…</p>
      )}
      {peaks && (
        <div className="mt-1 flex justify-between font-sans text-[10px] text-faint">
          <span>
            <span className="text-ink">▲ our agent</span> · <span className="text-accent">▼ the company</span>
          </span>
          {markers.length > 0 && <span className="text-accent">┆ price moved</span>}
        </div>
      )}
    </div>
  );
}
