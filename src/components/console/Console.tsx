'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { DoorBar } from './DoorBar';
import { Ledger, type LedgerMarker } from './Ledger';
import { TranscriptRail } from './TranscriptRail';
import type { Story, StoryCall } from '@/lib/report/story';

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * The console.
 *
 * The negotiation is the page. There is no story to scroll through before reaching the
 * product, and no act structure to navigate — a judge lands on the result, the evidence
 * and both doors at once.
 *
 * The hero call is whichever one actually moved on a cited competing quote, because that
 * is the hardest thing this project claims and the thing worth putting first.
 */
export function Console({ story, archived }: { story: Story; archived: boolean }) {
  const hero =
    story.calls.find((c) => c.movements.some((m) => m.trigger === 'competing_quote_cited')) ??
    story.calls.find((c) => c.conceded) ??
    story.calls[0];

  const others = story.calls.filter((c) => c.companyId !== hero?.companyId);

  const audio = useRef<HTMLAudioElement>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [soundOn, setSoundOn] = useState(false);

  const duration = hero?.peaks?.dur ?? 0;

  const seek = useCallback(
    (s: number) => {
      setTime(s);
      const el = audio.current;
      if (el && soundOn) {
        el.currentTime = s;
        void el.play().catch(() => undefined);
        setPlaying(true);
      }
    },
    [soundOn],
  );

  /**
   * With sound off this is a silent playhead sweeping the ledger, so the page still
   * demonstrates the call for a judge with no headphones. With sound on, the audio
   * element becomes the clock instead — one source of truth, never two.
   */
  useEffect(() => {
    if (!playing || soundOn || duration === 0) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setTime((t) => {
        const next = t + dt;
        if (next >= duration) {
          setPlaying(false);
          return duration;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, soundOn, duration]);

  const togglePlay = useCallback(() => {
    const el = audio.current;
    if (soundOn && el) {
      if (playing) {
        el.pause();
        setPlaying(false);
      } else {
        el.currentTime = time >= duration - 0.2 ? 0 : time;
        void el.play().catch(() => undefined);
        setPlaying(true);
      }
      return;
    }
    if (time >= duration - 0.2) setTime(0);
    setPlaying((p) => !p);
  }, [soundOn, playing, time, duration]);

  const enableSound = useCallback(() => {
    const el = audio.current;
    if (!el || !hero?.audioUrl) return;
    setSoundOn(true);
    el.currentTime = time;
    void el.play().catch(() => undefined);
    setPlaying(true);
  }, [hero, time]);

  if (!hero) return null;

  const markers: LedgerMarker[] = [
    ...(hero.opening !== null
      ? [{ at_s: hero.turns[1]?.at_s ?? 2, label: `opens ${money(hero.opening)}`, detail: `${hero.companyName} opens at ${money(hero.opening)}` }]
      : []),
    ...hero.movements
      .filter((m) => m.to < m.from)
      .map((m) => ({
        at_s: m.at_s,
        label: `folds to ${money(m.to)}`,
        detail: `${hero.companyName} drops ${money(m.from)} to ${money(m.to)}`,
      })),
  ];

  return (
    <>
      <div className="mx-auto max-w-6xl px-5 pb-[132px]">
        {/* ── top bar ──────────────────────────────────────────── */}
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule py-3">
          <p className="font-serif text-[17px] tracking-[0.06em]">The Negotiator</p>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink">
            {archived ? 'Archived run' : 'Replay'} · {hero.companyName} · real call{' '}
            {clock(duration)}
          </p>
        </div>

        <div className="grid gap-8 py-6 lg:grid-cols-[1fr_300px]">
          {/* ── the negotiation ───────────────────────────────── */}
          <section>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-serif text-[30px] leading-tight tracking-tight">
                  {hero.companyName}
                </h1>
                <p className="mt-1 max-w-[46ch] font-sans text-xs leading-relaxed text-ink">
                  An AI counterparty we built · hidden floor {money(hero.hiddenFloor)} ·{' '}
                  <span className="text-accent">it never told our agent that</span>
                </p>
              </div>

              {hero.opening !== null && hero.final !== null && (
                <p className="font-mono text-[42px] leading-none tnum sm:text-[52px]">
                  <span className="text-faint line-through decoration-accent decoration-2">
                    {money(hero.opening)}
                  </span>
                  <span className="mx-2 text-faint">→</span>
                  <span>{money(hero.final)}</span>
                </p>
              )}
            </div>

            {/* ── the ablation, in the first screen ────────────── */}
            {story.ablation && (
              <div className="mt-5 border border-rule px-4 py-3">
                <p className="font-mono text-[12px] leading-relaxed sm:text-[13px]">
                  <span className="text-faint">NO RIVAL QUOTE CITED</span>{' '}
                  <span className="tnum">{money(story.ablation.control)}</span>
                  <span className="mx-2 text-rule">·</span>
                  <span className="text-accent">RIVAL QUOTE CITED</span>{' '}
                  <span className="tnum text-accent">{money(story.ablation.armed)}</span>
                  <span className="mx-2 text-rule">·</span>
                  <span className="tnum">Δ {money(story.ablation.delta)}</span>
                </p>
                <p className="mt-1 font-sans text-[10px] text-muted">
                  same company, same job, one variable changed (n=1)
                </p>
              </div>
            )}

            {/* ── the ledger ──────────────────────────────────── */}
            <div className="mt-8">
              <Ledger
                peaks={hero.peaks}
                markers={markers}
                currentTime={time}
                duration={duration}
                onSeek={seek}
              />
            </div>

            {/* ── transport ───────────────────────────────────── */}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={togglePlay}
                className="border border-ink px-3 py-1.5 font-sans text-xs hover:bg-ink hover:text-paper"
              >
                {playing ? '❚❚ pause' : '▶ play'}
              </button>
              {hero.audioUrl && !soundOn && (
                <button
                  type="button"
                  onClick={enableSound}
                  className="border border-ink px-3 py-1.5 font-sans text-xs hover:bg-ink hover:text-paper"
                >
                  ◉ sound on
                </button>
              )}
              <span className="font-mono text-xs tnum text-muted">
                {clock(time)} / {clock(duration)}
              </span>
              {!soundOn && (
                <span className="font-sans text-[10px] text-faint">
                  everything here reads with the sound off
                </span>
              )}
            </div>

            <audio
              ref={audio}
              preload="none"
              className="hidden"
              onTimeUpdate={(e) => soundOn && setTime(e.currentTarget.currentTime)}
              onEnded={() => setPlaying(false)}
            />

            <TranscriptRail turns={hero.turns} currentTime={time} onSeek={seek} />
          </section>

          {/* ── the other calls ───────────────────────────────── */}
          <aside className="space-y-4">
            <p className="font-sans text-[10px] uppercase tracking-[0.18em] text-faint">
              The other two calls
            </p>
            {others.map((c) => (
              <OtherCall key={c.companyId} call={c} />
            ))}

            <p className="border-t border-rule pt-4 font-sans text-[11px] leading-relaxed text-muted">
              interview → frozen spec → 3 calls → citation-locked leverage → ranked report
            </p>
            <Link href={`/report/${story.runId}`} className="cite block font-sans text-xs">
              Open the full evidence report →
            </Link>
            <Link href="/story" className="cite block font-sans text-xs">
              Read how it works, end to end →
            </Link>
          </aside>
        </div>
      </div>

      <DoorBar stats={story.totals} onPlay={togglePlay} playing={playing} />
    </>
  );
}

function OtherCall({ call }: { call: StoryCall }) {
  const flagged = call.flags.length > 0;
  return (
    <div className="border border-rule p-3">
      <p className="font-serif text-[15px] leading-tight">{call.companyName}</p>
      <p className="mt-1 font-mono text-[11px] tnum">
        {call.opening !== null && flagged && (
          <span className="text-faint line-through decoration-accent">{money(call.opening)}</span>
        )}
        {!flagged && call.allIn !== null && <span>{money(call.allIn)}</span>}
        {flagged && call.allIn !== null && <span className="ml-2">{money(call.allIn)} all-in</span>}
      </p>
      <p className="mt-1 font-sans text-[11px] leading-relaxed text-muted">
        {call.conceded ? (
          <>moved under pressure</>
        ) : (
          <>
            <span className="text-accent">✕ held firm</span> — we are showing you the call we
            lost
          </>
        )}
        {flagged && (
          <>
            {' · '}
            <span className="text-accent">
              +{money(call.fees.reduce((s, f) => s + f.amount, 0))} it did not volunteer
            </span>
          </>
        )}
      </p>
    </div>
  );
}
