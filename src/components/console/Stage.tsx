'use client';

import { useEffect, useState } from 'react';
import { Scene } from '@/components/characters/Scene';
import { castFor } from '@/components/characters';
import type { StoryCall, StoryTurn } from '@/lib/report/story';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * The stage, rebuilt after actually looking at the reference.
 *
 * One drawn scene carries the whole call: our agent's study on the left, the company's
 * office on the right, the price hanging over the tear between them. The current line
 * sits ON the art in a dark caption strip — the Pudding device — and when idle the only
 * thing to do is one round red seal that says play. Nobody asks where to click.
 */
export function Stage({
  call,
  currentTime,
  playing,
  onPlay,
}: {
  call: StoryCall;
  currentTime: number;
  playing: boolean;
  onPlay: () => void;
}) {
  const member = castFor(call.companyId);

  const [frame, setFrame] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);

  useEffect(() => {
    if (!playing || reduced) return;
    const t = setInterval(() => setFrame((f) => !f), 180);
    return () => clearInterval(t);
  }, [playing, reduced]);

  const activeTurn: StoryTurn | null = call.turns.reduce<StoryTurn | null>(
    (best, t) => (t.at_s <= currentTime + 0.35 ? t : best),
    null,
  );
  const speaker = playing ? (activeTurn?.speaker ?? null) : null;

  // The price on the tag tracks the call: opening until the drop actually happens.
  const droppedSoFar = call.movements.filter((m) => m.to < m.from && m.at_s <= currentTime);
  const tagCurrent = playing
    ? droppedSoFar.length
      ? droppedSoFar[droppedSoFar.length - 1].to
      : call.opening
    : call.final;

  return (
    <figure className="relative overflow-hidden border-2 border-ink bg-paper">
      <Scene
        companyId={call.companyId}
        speaker={speaker}
        frame={frame}
        opening={call.opening}
        current={tagCurrent}
        playing={playing}
      />

      {/* the caption strip, on the art */}
      <figcaption className={`pointer-events-none absolute inset-x-0 bottom-0 justify-center pb-3 sm:pb-5 ${playing ? 'flex' : 'hidden sm:flex'}`}>
        <div className="pointer-events-auto max-w-[85%] bg-ink/[0.92] px-5 py-3 sm:max-w-[70%]">
          {playing && activeTurn ? (
            <p className="text-center font-sans text-[13px] leading-relaxed text-paper sm:text-[15px]">
              <span className="mr-2 font-mono text-[10px] uppercase tracking-wider text-paper/60">
                {activeTurn.speaker === 'negotiator' ? 'our agent' : (member?.person ?? call.companyName)}{' '}
                · {clock(activeTurn.at_s)}
              </span>
              {activeTurn.text}
            </p>
          ) : (
            <p className="text-center font-sans text-[13px] leading-relaxed text-paper sm:text-[15px]">
              {member?.person ?? call.companyName} answers the phone. Our agent has two rival
              quotes pinned to the board.
            </p>
          )}
        </div>
      </figcaption>

      {/* the seal — the one and only "where do I click" */}
      {!playing && (
        <button
          type="button"
          onClick={onPlay}
          aria-label={`Play the call with ${call.companyName}, ${call.peaks ? Math.round(call.peaks.dur) : ''} seconds`}
          className="group absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-ink bg-accent shadow-[0_5px_0_rgba(34,30,26,0.85)] transition-transform group-hover:scale-105 group-active:translate-y-1 group-active:shadow-[0_2px_0_rgba(34,30,26,0.85)] sm:h-28 sm:w-28">
            <svg viewBox="0 0 24 24" className="ml-1 h-7 w-7 sm:h-12 sm:w-12" fill="#FBF9F4" aria-hidden>
              <path d="M7 4 L20 12 L7 20 Z" />
            </svg>
          </span>
          <span className="mt-2 block bg-ink px-3 py-1 text-center font-sans text-[11px] uppercase tracking-[0.14em] text-paper">
            play the call{call.peaks ? ` · ${Math.round(call.peaks.dur)}s` : ''}
          </span>
        </button>
      )}
    </figure>
  );
}
