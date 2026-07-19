'use client';

import { useEffect, useRef } from 'react';
import { useLiveAudio } from './useLiveAudio';

/**
 * "Listen in" on a negotiation that is happening right now.
 *
 * The bar is driven by the real level of the frames arriving, and it is coloured by which
 * agent is talking — so a judge can see the conversation alternating even with the sound
 * off, and can tell at a glance that this is live rather than a recording.
 */
export function ListenLive({ runId, live }: { runId: string; live: boolean }) {
  const { listening, speaker, level, error, start, stop } = useLiveAudio(live ? runId : null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const history = useRef<Array<{ v: number; side: string | null }>>([]);

  useEffect(() => {
    if (!listening) return;
    let raf = 0;

    const draw = () => {
      const el = canvas.current;
      if (el) {
        const ctx = el.getContext('2d');
        if (ctx) {
          const dpr = window.devicePixelRatio || 1;
          const w = el.clientWidth;
          const h = 44;
          if (el.width !== w * dpr || el.height !== h * dpr) {
            el.width = w * dpr;
            el.height = h * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          }

          history.current.push({ v: level, side: speaker });
          const cap = Math.ceil(w / 5);
          if (history.current.length > cap) history.current.shift();

          ctx.clearRect(0, 0, w, h);
          const mid = h / 2;
          ctx.fillStyle = '#E0D9CC';
          ctx.fillRect(0, mid - 0.5, w, 1);

          history.current.forEach((s, i) => {
            const x = w - (history.current.length - i) * 5;
            const bar = Math.max(2, s.v * (h - 8));
            // Our agent in ink, the company in accent — the turn-taking becomes visible.
            ctx.fillStyle = s.side === 'negotiator' ? '#1A1815' : s.side ? '#A8352A' : '#E0D9CC';
            ctx.fillRect(x, mid - bar / 2, 3, bar);
          });
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [listening, level, speaker]);

  if (!live) return null;

  const who =
    speaker === 'negotiator'
      ? 'Your negotiator is speaking'
      : speaker === 'counterparty'
        ? 'The company is speaking'
        : listening
          ? 'Listening…'
          : '';

  return (
    <div className="border border-accent bg-surface p-4">
      {!listening ? (
        <>
          <button
            type="button"
            onClick={start}
            className="w-full border-2 border-accent px-5 py-3 font-sans text-sm transition-colors hover:bg-accent hover:text-paper"
          >
            🔊 Listen in on this call, live
          </button>
          <p className="mt-2 font-sans text-[10px] leading-relaxed text-faint">
            Two AI agents negotiating in real time. Your agent pans left, the company right.
            Nothing plays until you press this.
          </p>
        </>
      ) : (
        <>
          <div className="flex items-baseline justify-between">
            <p className="font-sans text-[10px] uppercase tracking-[0.16em] text-accent">
              ◉ live
            </p>
            <button
              type="button"
              onClick={stop}
              className="font-sans text-[10px] uppercase tracking-wider text-muted underline"
            >
              stop
            </button>
          </div>
          <canvas ref={canvas} style={{ height: 44, width: '100%', display: 'block' }} className="mt-2" />
          <p className="mt-1 font-sans text-[10px] uppercase tracking-[0.14em] text-faint">
            {speaker === 'negotiator' ? '▮ ' : speaker === 'counterparty' ? '◉ ' : '· '}
            {who}
          </p>
        </>
      )}
      {error && <p className="mt-2 font-sans text-xs text-accent">{error}</p>}
    </div>
  );
}
