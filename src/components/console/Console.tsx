'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { DoorBar } from './DoorBar';
import { Ledger, type LedgerMarker } from './Ledger';
import { TranscriptRail } from './TranscriptRail';
import { Stage } from './Stage';
import { OtherCall } from './OtherCall';
import { TechStrip } from './TechStrip';
import { castFor } from '@/components/characters';
import { useTapePlayer } from '@/components/audio/useTapePlayer';
import type { Story, StoryCall } from '@/lib/report/story';

/** "Dana is the persona we wrote for Redline's agent" — honesty as a character card. */
function castLine(call: StoryCall): string {
  const member = castFor(call.companyId);
  return member
    ? `${member.person} is the persona we wrote for ${call.companyName}'s agent`
    : `${call.companyName} is an AI counterparty we built`;
}

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * The console. The negotiation is the page; the doors never scroll away.
 *
 * AUDIO RULE, learned the hard way: pressing play means HEARING the call. An earlier
 * version treated sound as an opt-in extra and defaulted the play button to a silent
 * sweep — and, separately, never assigned `src` to the audio element at all, so even
 * opting in produced nothing. A voice product whose play button is silent is broken,
 * whatever the autoplay policy says; the click IS the user gesture that policy wants.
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
  const [muted, setMuted] = useState(false);
  const [audioErr, setAudioErr] = useState<string | null>(null);

  /**
   * Playback preference order: tape > WAV > silent sweep.
   *
   * The tape is the exact frame sequence a live listener heard, replayed through the
   * same engine as the live listen-in — which is the version Paul described as "quite
   * good", against the reconstructed WAV's chewing. The WAV remains the fallback for
   * runs recorded before tapes existed, and the downloadable evidence artifact always.
   */
  const tapeUrl = hero?.audioUrl ? hero.audioUrl.replace(/\.wav$/, '.tape.json') : null;
  const tape = useTapePlayer(tapeUrl);

  const duration = tape.ready && tape.duration > 0 ? tape.duration : (hero?.peaks?.dur ?? 0);
  const soundAvailable = Boolean(hero?.audioUrl);
  const soundLive = soundAvailable && !muted;

  const shownTime = tape.playing || tape.ready ? tape.time : time;
  const shownPlaying = tape.available && tape.ready ? tape.playing : playing;

  /**
   * Lazily attach the source inside the gesture, then play from `startAt`.
   *
   * THE BUG THIS REPLACES: with `preload="none"`, assigning `el.src` does NOT begin
   * loading — so waiting for `loadedmetadata` without calling `el.load()` waits forever,
   * and clicking play did literally nothing. `el.load()` after setting src is mandatory;
   * `play()` is also called immediately (it implicitly loads), and the seek is applied
   * the moment metadata exists.
   */
  const playWithSound = useCallback(
    (startAt: number) => {
      const el = audio.current;
      if (!el || !hero?.audioUrl) return false;
      setAudioErr(null);

      if (!el.src) {
        el.src = hero.audioUrl;
        el.load();
      }

      const seekWhenReady = () => {
        if (Math.abs(el.currentTime - startAt) > 0.3) el.currentTime = startAt;
      };
      if (el.readyState >= 1) seekWhenReady();
      else el.addEventListener('loadedmetadata', seekWhenReady, { once: true });

      el.play().then(
        () => setPlaying(true),
        (err) => {
          setAudioErr(
            err?.name === 'NotAllowedError'
              ? 'The browser blocked audio — press play once more.'
              : 'Could not load the recording. The silent replay below still works.',
          );
          setPlaying(false);
        },
      );
      return true;
    },
    [hero],
  );

  const seek = useCallback(
    (s: number) => {
      if (tape.available) {
        void tape.seek(s);
        return;
      }
      setTime(s);
      if (soundLive) {
        playWithSound(s);
      } else {
        setPlaying(true); // silent sweep still shows the moment on the ledger
      }
    },
    [tape, soundLive, playWithSound],
  );

  const togglePlay = useCallback(() => {
    if (tape.available) {
      if (tape.playing) tape.pause();
      else void tape.play();
      return;
    }
    const el = audio.current;
    if (playing) {
      el?.pause();
      setPlaying(false);
      return;
    }
    const from = time >= duration - 0.2 ? 0 : time;
    setTime(from);
    if (soundLive && playWithSound(from)) return;
    setPlaying(true); // no recording or muted: the playhead still tells the story
  }, [tape, playing, time, duration, soundLive, playWithSound]);

  const toggleMute = useCallback(() => {
    if (tape.available) {
      tape.setMuted(!tape.muted);
      setMuted(!tape.muted);
      return;
    }
    const el = audio.current;
    if (!muted) {
      el?.pause(); // the silent rAF clock takes over below
      setMuted(true);
    } else {
      setMuted(false);
      if (playing) playWithSound(time);
    }
  }, [tape, muted, playing, time, playWithSound]);

  /** Silent playhead — only when the audio element is not the clock. */
  useEffect(() => {
    if (!playing || soundLive || duration === 0) return;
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
  }, [playing, soundLive, duration]);

  if (!hero) return null;

  const markers: LedgerMarker[] = [
    ...(hero.opening !== null
      ? [{
          at_s: hero.turns[1]?.at_s ?? 2,
          label: `opens ${money(hero.opening)}`,
          detail: `${hero.companyName} opens at ${money(hero.opening)}`,
        }]
      : []),
    ...hero.movements
      .filter((m) => m.to < m.from)
      .map((m) => ({
        at_s: m.at_s,
        label: `drops to ${money(m.to)}`,
        detail: `${hero.companyName} drops ${money(m.from)} to ${money(m.to)}`,
      })),
  ];

  return (
    <>
      <div className="mx-auto max-w-6xl px-5 pb-[150px]">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule py-3">
          <p className="font-serif text-[17px] tracking-[0.06em]">The Negotiator</p>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink">
            {archived ? 'Archived run' : 'Replay'} · {hero.companyName} · real call {clock(duration)}
          </p>
        </div>

        <div className="grid gap-8 py-6 lg:grid-cols-[1fr_300px]">
          <section>
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h1 className="font-serif text-2xl leading-tight tracking-tight sm:text-[28px]">
                Our AI talked {hero.companyName} down{' '}
                {hero.opening !== null && hero.final !== null && hero.opening > hero.final ? (
                  <span className="text-accent tnum">{money(hero.opening - hero.final)}</span>
                ) : (
                  'to a binding price'
                )}
                . Watch it happen.
              </h1>
              {hero.opening !== null && hero.final !== null && (
                <p className="font-mono text-xl tnum text-muted">
                  <span className="line-through decoration-accent">{money(hero.opening)}</span>
                  <span className="mx-1.5">→</span>
                  <span className="text-ink">{money(hero.final)}</span>
                </p>
              )}
            </div>

            {/* the art is the interface */}
            <div className="mt-4">
              <Stage call={hero} currentTime={shownTime} playing={shownPlaying} onPlay={togglePlay} />
            </div>
            <p className="mt-2 font-sans text-[11px] leading-relaxed text-muted">
              {castLine(hero)} · hidden floor {money(hero.hiddenFloor)}{' '}
              <span className="text-accent">— it never told our agent that</span> · both
              voices are AI · this is their real recording
            </p>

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

            <div className="mt-6">
              <Ledger
                peaks={hero.peaks}
                markers={markers}
                currentTime={shownTime}
                duration={duration}
                onSeek={seek}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={togglePlay}
                className="border border-ink px-3 py-1.5 font-sans text-xs hover:bg-ink hover:text-paper"
              >
                {shownPlaying ? '❚❚ pause' : '▶ play'}
              </button>
              {soundAvailable && (
                <button
                  type="button"
                  onClick={toggleMute}
                  className="border border-rule px-3 py-1.5 font-sans text-xs text-muted hover:border-ink hover:text-ink"
                >
                  {muted ? 'unmute' : 'mute'}
                </button>
              )}
              <span className="font-mono text-xs tnum text-muted">
                {clock(shownTime)} / {clock(duration)}
              </span>
              <span className="font-sans text-[10px] text-faint">
                {muted || !soundAvailable
                  ? 'silent replay — everything still reads'
                  : 'sound on · agent left ear, company right'}
              </span>
              {audioErr && <span className="font-sans text-xs text-accent">{audioErr}</span>}
            </div>

            <audio
              ref={audio}
              preload="none"
              className="hidden"
              onTimeUpdate={(e) => soundLive && setTime(e.currentTarget.currentTime)}
              onEnded={() => setPlaying(false)}
            />

            <TranscriptRail turns={hero.turns} currentTime={shownTime} onSeek={seek} />
          </section>

          <aside className="space-y-4">
            <p className="font-sans text-[10px] uppercase tracking-[0.18em] text-faint">
              The other two calls
            </p>
            {others.map((c) => (
              <OtherCall key={c.companyId} call={c} runId={story.runId} />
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

        <TechStrip runId={story.runId} />
      </div>

      <DoorBar stats={story.totals} onPlay={togglePlay} playing={shownPlaying} />
    </>
  );
}
