'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Click a price, hear the second it was said.
 *
 * Two rules that are not negotiable:
 *
 * 1. PRE-ROLL. Seeking to exactly `at_s` drops you mid-sentence, which sounds like a
 *    cherry-picked clip. We start 1.5s early so the listener hears the run-up and can
 *    judge the context themselves.
 * 2. NO SRC UNTIL A GESTURE. The audio element carries no `src` attribute until the user
 *    clicks. That satisfies every autoplay policy without a workaround, and it means the
 *    page never quietly downloads a WAV nobody asked for.
 */

const PRE_ROLL_S = 1.5;
const TAIL_S = 0.8;

export interface Citation {
  audioUrl: string;
  atS: number;
  label: string;
  quote?: string;
}

export function EvidencePlayer({ citation }: { citation: Citation | null }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!citation) return;
    const el = audio.current;
    if (!el) return;

    setError(null);
    const start = Math.max(0, citation.atS - PRE_ROLL_S);

    const onLoaded = () => {
      el.currentTime = start;
      void el.play().then(
        () => setPlaying(true),
        () => setError('Your browser blocked playback. Press play.'),
      );
    };

    // Hard-stop shortly after the cited moment so a citation stays a citation rather
    // than turning into the rest of the call.
    const onTime = () => {
      if (el.currentTime >= citation.atS + TAIL_S) {
        el.pause();
        setPlaying(false);
      }
    };

    el.addEventListener('loadedmetadata', onLoaded);
    el.addEventListener('timeupdate', onTime);
    el.src = citation.audioUrl;
    el.load();

    return () => {
      el.removeEventListener('loadedmetadata', onLoaded);
      el.removeEventListener('timeupdate', onTime);
      el.pause();
    };
  }, [citation]);

  if (!citation) return null;

  const clock = (s: number) =>
    `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

  return (
    <aside className="sticky bottom-4 mt-6 border-l-2 border-accent bg-surface/95 py-3 pl-4 pr-3 shadow-sm">
      <p className="font-sans text-[10px] uppercase tracking-[0.16em] text-accent">
        {playing ? '◉ playing' : 'cited'} · {citation.label} · {clock(citation.atS)}
      </p>

      {citation.quote && (
        <blockquote className="mt-2 font-serif text-base italic leading-relaxed">
          “{citation.quote}”
        </blockquote>
      )}

      {/* Stereo: negotiator left, counterparty right — pan to isolate a speaker. */}
      <audio ref={audio} controls preload="none" className="mt-3 w-full" />

      <p className="mt-1 font-sans text-[10px] text-faint">
        Starts {PRE_ROLL_S}s early so you hear the run-up, not a clipped answer.
      </p>

      {error && <p className="mt-1 font-sans text-xs text-accent">{error}</p>}
    </aside>
  );
}
