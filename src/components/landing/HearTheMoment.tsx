'use client';

import { useEffect, useState } from 'react';
import { createBrowserClient } from '@/lib/supabase/browser';

interface Line {
  speaker: string;
  text: string;
  at_s: number;
  company_id: string;
}

/**
 * The single biggest interactive element on the page.
 *
 * Zero audio loads until this is clicked — no <audio> element carries a src, which is
 * both the autoplay-policy-safe behaviour and the honest one. Until we have recordings
 * mirrored to storage it reveals the transcript of the moment instead, which carries the
 * evidence even with the sound off.
 */
export function HearTheMoment({ runId }: { runId: string }) {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<Line[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || lines) return;
    let cancelled = false;

    (async () => {
      try {
        const sb = createBrowserClient();
        const { data, error: err } = await sb
          .from('transcript_lines')
          .select('speaker, text, at_s, company_id')
          .eq('run_id', runId)
          .order('at_s', { ascending: true });
        if (err) throw err;
        if (!cancelled) setLines((data ?? []) as Line[]);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load the transcript');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, lines, runId]);

  // The turn where a price actually moved is the one worth surfacing.
  const moment = lines?.filter(
    (l) =>
      /\$|dollar|quote|beat|match|best/i.test(l.text) && l.speaker === 'negotiator',
  );

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full max-w-[420px] border-2 border-accent bg-surface px-6 py-4 text-left font-sans transition-colors hover:bg-accent hover:text-paper"
      >
        <span className="block text-base">▶ Hear the moment the price moved</span>
        <span className="mt-1 block text-xs opacity-70">
          the exact turn, with the transcript beside it
        </span>
      </button>
    );
  }

  return (
    <div className="border-l-2 border-accent bg-surface/60 py-2 pl-5">
      {error && <p className="font-sans text-sm text-accent">{error}</p>}
      {!lines && !error && <p className="font-sans text-sm text-muted">Loading the call…</p>}

      {lines && lines.length === 0 && (
        <p className="font-sans text-sm text-muted">
          No transcript stored for this run yet.
        </p>
      )}

      {moment && moment.length > 0 && (
        <>
          <p className="font-sans text-[10px] uppercase tracking-[0.16em] text-faint">
            {moment[0].company_id} · {Math.floor(moment[0].at_s / 60)}:
            {String(Math.round(moment[0].at_s % 60)).padStart(2, '0')}
          </p>
          <blockquote className="mt-2 font-serif text-lg italic leading-relaxed">
            “{moment[moment.length - 1].text}”
          </blockquote>
        </>
      )}

      {lines && lines.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer font-sans text-xs text-muted">
            Show the full transcript ({lines.length} turns)
          </summary>
          <div className="mt-3 max-h-80 space-y-3 overflow-y-auto pr-2">
            {lines.map((l, i) => (
              <p key={i} className="font-sans text-sm leading-relaxed">
                <span className="text-[10px] uppercase tracking-wider text-faint">
                  {l.company_id}/{l.speaker} · {l.at_s}s
                </span>
                <br />
                <span className={l.speaker === 'negotiator' ? 'text-ink' : 'text-muted'}>
                  {l.text}
                </span>
              </p>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
