'use client';

import { useEffect, useRef, useState } from 'react';
import { createBrowserClient } from '@/lib/supabase/browser';

/**
 * The single biggest interactive element on the landing page.
 *
 * Zero audio loads until this is clicked — no `<audio>` element carries a `src` until a
 * gesture. That is autoplay-policy-safe without a workaround, and it means the page never
 * quietly downloads a WAV nobody asked for.
 *
 * Plays with 1.5s of pre-roll and hard-stops shortly after. A citation that starts
 * mid-answer sounds cherry-picked; a citation that runs on is no longer a citation.
 */

const PRE_ROLL_S = 1.5;
const TAIL_S = 3.5;

interface Moment {
  audioUrl: string | null;
  atS: number;
  company: string;
  from: number;
  to: number;
  line: string | null;
}

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

export function HearTheMoment({ runId }: { runId: string }) {
  const [open, setOpen] = useState(false);
  const [moment, setMoment] = useState<Moment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!open || moment) return;
    let cancelled = false;

    void (async () => {
      try {
        const sb = createBrowserClient();
        const { data: quotes, error: qErr } = await sb
          .from('quotes')
          .select('company_id, movements, audio_url')
          .eq('run_id', runId);
        if (qErr) throw qErr;

        // The moment worth playing is the largest concession won by citing a rival bid.
        let best: Moment | null = null;
        for (const q of quotes ?? []) {
          const moves = (q.movements ?? []) as Array<{
            from: number;
            to: number;
            at_s: number;
            trigger: string;
          }>;
          for (const m of moves) {
            if (m.to >= m.from) continue; // upward revisions are clarifications, not wins
            const saved = m.from - m.to;
            if (!best || saved > best.from - best.to) {
              best = {
                audioUrl: q.audio_url as string | null,
                atS: m.at_s,
                company: q.company_id as string,
                from: m.from,
                to: m.to,
                line: null,
              };
            }
          }
        }

        if (!best) {
          if (!cancelled) setError('No price movement was recorded on this run.');
          return;
        }

        const { data: lines } = await sb
          .from('transcript_lines')
          .select('text, at_s, speaker')
          .eq('run_id', runId)
          .eq('company_id', best.company)
          .order('at_s');

        const nearest = (lines ?? []).reduce<{ text: string; at_s: number } | null>(
          (acc, l) =>
            !acc || Math.abs(l.at_s - best!.atS) < Math.abs(acc.at_s - best!.atS)
              ? (l as { text: string; at_s: number })
              : acc,
          null,
        );

        if (!cancelled) setMoment({ ...best, line: nearest?.text ?? null });
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load the call.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, moment, runId]);

  useEffect(() => {
    const el = audio.current;
    if (!el || !moment?.audioUrl) return;

    const start = Math.max(0, moment.atS - PRE_ROLL_S);

    /**
     * The auto-stop applies to the FIRST, automatic playback only.
     *
     * An earlier version kept the handler armed forever, so pressing play to hear the
     * rest of the call fought the listener — it paused itself every few seconds and the
     * only way to hear the whole thing was to download the file. Once the listener takes
     * control, the clip is theirs.
     */
    let citationPlayback = true;
    const releaseControl = () => {
      citationPlayback = false;
    };

    const onLoaded = () => {
      el.currentTime = start;
      void el.play().catch(() => undefined);
    };
    const onTime = () => {
      if (citationPlayback && el.currentTime >= moment.atS + TAIL_S) {
        el.pause();
        citationPlayback = false; // one stop, then hands off
      }
    };

    el.addEventListener('loadedmetadata', onLoaded);
    el.addEventListener('timeupdate', onTime);
    // Any deliberate interaction hands control over permanently.
    el.addEventListener('seeking', releaseControl);
    el.addEventListener('play', () => {
      if (el.currentTime > moment.atS + TAIL_S - 0.1) releaseControl();
    });

    el.src = moment.audioUrl;
    el.load();

    return () => {
      el.removeEventListener('loadedmetadata', onLoaded);
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('seeking', releaseControl);
      el.pause();
    };
  }, [moment]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full max-w-[440px] border-2 border-accent bg-surface px-6 py-4 text-left font-sans transition-colors hover:bg-accent hover:text-paper"
      >
        <span className="block text-base">▶ Hear the moment the price moved</span>
        <span className="mt-1 block text-xs opacity-70">
          the exact turn, with the transcript beside it
        </span>
      </button>
    );
  }

  return (
    <div className="max-w-[560px] border-l-2 border-accent bg-surface/60 py-3 pl-5">
      {error && <p className="font-sans text-sm text-accent">{error}</p>}
      {!moment && !error && <p className="font-sans text-sm text-muted">Loading the call…</p>}

      {moment && (
        <>
          <p className="font-sans text-[10px] uppercase tracking-[0.16em] text-faint">
            {moment.company} · {clock(moment.atS)} ·{' '}
            <span className="tnum line-through decoration-accent">{money(moment.from)}</span>{' '}
            → <span className="tnum text-accent">{money(moment.to)}</span>
          </p>

          {moment.line && (
            <blockquote className="mt-2 font-serif text-lg italic leading-relaxed">
              “{moment.line}”
            </blockquote>
          )}

          {moment.audioUrl ? (
            <>
              {/* Stereo: our negotiator left, the company right. Pan to isolate a voice. */}
              <audio ref={audio} controls preload="none" className="mt-3 w-full" />
              <p className="mt-1 font-sans text-[10px] text-faint">
                Starts {PRE_ROLL_S}s early so you hear the run-up, not a clipped answer.
                Negotiator on the left channel, the company on the right.
              </p>
            </>
          ) : (
            <p className="mt-2 font-sans text-[10px] text-faint">
              No recording was captured for this call — the transcript above is the citation.
            </p>
          )}
        </>
      )}
    </div>
  );
}
