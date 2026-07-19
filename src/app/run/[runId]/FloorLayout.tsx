'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createBrowserClient } from '@/lib/supabase/browser';
import { InterjectInput } from '@/components/floor/InterjectInput';
import { ListenLive } from '@/components/audio/ListenLive';
import { SIMULATED_TAG } from '@/components/common/constants';
import type { CallState, Run, TranscriptLine } from '@/lib/types/run';

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

/**
 * The negotiation floor.
 *
 * ONE call is on air at a time, large, with the others as compact tickers. One voice at a
 * time is guaranteed BY LAYOUT rather than by a mute rule — which deletes an entire
 * developer-day of ducking, crossfades, broadcast delay and jitter buffering that would
 * otherwise be needed to make three simultaneous streams listenable.
 *
 * Transcript streams from OUR bridge via Supabase Realtime, not ElevenLabs' /monitor
 * endpoint — that one is enterprise-gated, text-only, caches 100 events and delivers them
 * out of chronological order.
 */
export function FloorLayout({ runId, initialRun }: { runId: string; initialRun: Run | null }) {
  const [run, setRun] = useState<Run | null>(initialRun);
  const [lines, setLines] = useState<TranscriptLine[]>([]);

  useEffect(() => {
    const sb = createBrowserClient();
    let alive = true;

    void (async () => {
      const [{ data: r }, { data: t }] = await Promise.all([
        sb.from('runs').select('*').eq('run_id', runId).maybeSingle(),
        sb.from('transcript_lines').select('*').eq('run_id', runId).order('at_s'),
      ]);
      if (!alive) return;
      if (r) setRun(r as Run);
      if (t) setLines(t as TranscriptLine[]);
    })();

    const channel = sb
      .channel(`floor:${runId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'runs', filter: `run_id=eq.${runId}` },
        (payload) => setRun(payload.new as Run),
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'transcript_lines', filter: `run_id=eq.${runId}` },
        (payload) => setLines((prev) => [...prev, payload.new as TranscriptLine]),
      )
      .subscribe();

    return () => {
      alive = false;
      void sb.removeChannel(channel);
    };
  }, [runId]);

  if (!run) {
    return (
      <p className="font-sans text-sm text-muted">
        No run found with id <code className="font-mono text-xs">{runId}</code>.
      </p>
    );
  }

  const calls: CallState[] = run.calls ?? [];
  const onAir = calls.find((c) => c.status === 'on_air') ?? calls.find((c) => c.status !== 'done');
  const others = calls.filter((c) => c.company_id !== onAir?.company_id);
  const onAirLines = lines.filter((l) => l.company_id === onAir?.company_id);
  const live = run.status === 'calling';

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="font-sans text-[10px] uppercase tracking-[0.2em] text-accent">
            {live ? '● On air' : run.status === 'complete' ? 'Run complete' : run.status}
          </p>
          <h1 className="mt-2 font-serif text-3xl tracking-tight">
            {onAir ? onAir.company_name : 'The negotiation floor'}
          </h1>
          {onAir && (
            <p className="mt-1 font-sans text-[10px] uppercase tracking-[0.14em] text-faint">
              {SIMULATED_TAG} · {onAir.persona.replace(/_/g, ' ')}
            </p>
          )}
        </div>

        {onAir?.current_total != null && (
          <div className="text-right">
            <p className="font-sans text-[10px] uppercase tracking-wider text-faint">
              current quote
            </p>
            <p className="font-serif text-4xl tnum">{money(onAir.current_total)}</p>
          </div>
        )}
      </div>

      <div className="mt-8 grid gap-8 md:grid-cols-[1fr_260px]">
        <section>
          <div className="max-h-[460px] space-y-4 overflow-y-auto border-t border-rule pt-4 pr-2">
            {onAirLines.length === 0 && (
              <p className="font-sans text-sm text-faint">
                {live ? 'Waiting for the first turn…' : 'No transcript recorded for this call.'}
              </p>
            )}
            {onAirLines.map((l) => (
              <p key={l.id} className="font-sans text-sm leading-relaxed">
                <span className="text-[10px] uppercase tracking-wider text-faint">
                  {l.speaker} · {l.at_s}s
                </span>
                <br />
                <span className={l.speaker === 'negotiator' ? 'text-ink' : 'text-muted'}>
                  {l.text}
                </span>
              </p>
            ))}
          </div>

          {live && (
            <div className="mt-6 space-y-6">
              {/* The negotiation is audible AS IT HAPPENS, not only once it is recorded. */}
              <ListenLive runId={runId} live={live} />
              <InterjectInput runId={runId} />
            </div>
          )}
        </section>

        <aside className="space-y-3">
          <h2 className="font-sans text-[10px] uppercase tracking-[0.16em] text-faint">
            The other calls
          </h2>
          {others.map((c) => (
            <div key={c.company_id} className="border border-rule bg-surface p-3">
              <p className="font-sans text-sm">{c.company_name}</p>
              <p className="mt-0.5 font-sans text-[10px] uppercase tracking-wider text-faint">
                {c.persona.replace(/_/g, ' ')} · {c.status.replace(/_/g, ' ')}
              </p>
              <p className="mt-2 font-serif text-xl tnum">
                {c.current_total != null ? money(c.current_total) : '— — —'}
              </p>
            </div>
          ))}

          {run.status === 'complete' && (
            <Link
              href={`/report/${runId}`}
              className="mt-2 block border-2 border-ink px-4 py-3 text-center font-sans text-sm transition-colors hover:bg-ink hover:text-paper"
            >
              Read the ranked report →
            </Link>
          )}
        </aside>
      </div>
    </>
  );
}
