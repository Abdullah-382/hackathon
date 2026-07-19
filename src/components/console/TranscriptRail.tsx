'use client';

import { useEffect, useRef, useState } from 'react';
import type { StoryTurn } from '@/lib/report/story';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * The transcript, tracking the playhead.
 *
 * Auto-follows while the call plays, then stops the instant the reader scrolls it
 * themselves — a rail that keeps yanking you back to "now" is unusable, and someone
 * scrolling is telling you they want to read, not watch.
 *
 * The current turn is marked with a left rule, not a colour change, so it survives
 * greyscale and colour-blindness.
 */
export function TranscriptRail({
  turns,
  currentTime,
  onSeek,
}: {
  turns: StoryTurn[];
  currentTime: number;
  onSeek: (s: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [following, setFollowing] = useState(true);

  const activeIndex = turns.reduce(
    (best, t, i) => (t.at_s <= currentTime + 0.35 ? i : best),
    -1,
  );

  useEffect(() => {
    if (!following || activeIndex < 0) return;
    const el = box.current?.querySelector<HTMLElement>(`[data-turn="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activeIndex, following]);

  if (turns.length === 0) {
    return (
      <p className="mt-6 font-sans text-xs text-faint">No transcript stored for this call.</p>
    );
  }

  return (
    <div className="mt-6">
      <div className="flex items-baseline justify-between">
        <p className="font-sans text-[10px] uppercase tracking-[0.18em] text-faint">
          What was said <span className="normal-case tracking-normal">· click any line to jump there</span>
        </p>
        {!following && (
          <button
            type="button"
            onClick={() => setFollowing(true)}
            className="font-sans text-[10px] uppercase tracking-wider text-accent underline"
          >
            follow the call
          </button>
        )}
      </div>

      <div
        ref={box}
        onWheel={() => setFollowing(false)}
        onTouchMove={() => setFollowing(false)}
        className="mt-3 max-h-[300px] space-y-4 overflow-y-auto pr-2"
      >
        {turns.map((t, i) => {
          const active = i === activeIndex;
          return (
            <button
              key={i}
              data-turn={i}
              type="button"
              onClick={() => onSeek(t.at_s)}
              className={`block w-full border-l-2 pl-3 text-left transition-colors ${
                active ? 'border-accent' : 'border-transparent'
              }`}
            >
              <span className="font-mono text-[10px] uppercase tracking-wider text-faint">
                {t.speaker === 'negotiator' ? 'our agent' : 'the company'} · {clock(t.at_s)}
              </span>
              <span
                className={`mt-0.5 block font-serif text-[17px] leading-[1.5] ${
                  active ? 'text-ink' : 'text-muted'
                }`}
              >
                {t.text}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
