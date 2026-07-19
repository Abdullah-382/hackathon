'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useEstimator } from '@/components/intake/useEstimator';
import { SpecCard } from '@/components/intake/SpecCard';
import { DocUpload } from '@/components/intake/DocUpload';
import { AgentPortrait } from '@/components/characters';
import { LiveWaveform } from '@/components/audio/LiveWaveform';

const REQUIRED = ['origin', 'destination', 'bedrooms', 'date'];

const STATE_COPY: Record<string, string> = {
  connecting: 'connecting',
  listening: 'listening',
  thinking: 'thinking',
  speaking: 'speaking',
};

export default function IntakePage() {
  const jobId = 'job_live_' + (typeof window === 'undefined' ? 'ssr' : 'session');
  const est = useEstimator(jobId);
  const [draft, setDraft] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [docWarnings, setDocWarnings] = useState<string[]>([]);
  const [frame, setFrame] = useState(false);

  useEffect(() => {
    if (est.lane !== 'voice' || est.state !== 'speaking') return;
    const t = setInterval(() => setFrame((f) => !f), 180);
    return () => clearInterval(t);
  }, [est.lane, est.state]);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const router = useRouter();

  /**
   * Confirming is the gate: nothing calls anyone before this click. The spec is frozen,
   * persisted, and handed to the run — the same object every call then reads verbatim.
   */
  async function confirmAndStart() {
    setStarting(true);
    setStartError(null);

    const confirmedSpec = {
      ...est.spec,
      confirmed_by_user: true,
      confirmed_at: new Date().toISOString(),
    };
    est.setSpec(confirmedSpec);
    setConfirmed(true);

    try {
      await est.stop();
      const res = await fetch('/api/run/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ spec: confirmedSpec }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Could not start the run.');
      router.push(`/run/${json.runId}`);
    } catch (e) {
      setStartError(e instanceof Error ? e.message : 'Could not start the run.');
      setStarting(false);
    }
  }

  const missing = REQUIRED.filter((f) => {
    const v = est.spec[f as keyof typeof est.spec];
    return v === null || v === undefined || (Array.isArray(v) && v.length === 0);
  });

  return (
    <main className="mx-auto max-w-4xl px-5 pb-20 pt-10">
      <Link href="/" className="cite font-sans text-xs">
        ← back
      </Link>

      <h1 className="mt-6 font-serif text-4xl leading-tight tracking-tight">
        Call the estimator.
      </h1>
      <p className="mt-3 max-w-measure font-serif text-lg italic leading-relaxed text-muted">
        A real voice call — it talks, you talk back, it interrupts and gets interrupted,
        and the job spec fills itself as you speak. Then a negotiator calls movers and
        makes them bid against each other. No microphone? Type — same agent, same result.
      </p>

      {est.lane === 'idle' && (
        <div className="mt-8 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => est.start('voice')}
            className="flex items-center gap-3 border-2 border-accent bg-accent px-6 py-3 font-sans text-sm text-paper transition-opacity hover:opacity-90"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-paper text-lg">
              ☎
            </span>
            <span className="text-left">
              <span className="block text-[15px]">Start the call</span>
              <span className="block text-[11px] opacity-80">speak with the agent, live</span>
            </span>
          </button>
          {/* Co-equal, offered BEFORE any permission prompt — never a post-denial fallback. */}
          <button
            type="button"
            onClick={() => est.start('text')}
            className="border-2 border-ink px-6 py-3 font-sans text-sm transition-colors hover:bg-ink hover:text-paper"
          >
            ⌨ Type instead <span className="opacity-60">(no microphone needed)</span>
          </button>
        </div>
      )}

      {est.notice && (
        <p className="mt-5 border-l-2 border-accent bg-accent/[0.05] py-3 pl-4 font-sans text-sm">
          {est.notice}
        </p>
      )}

      {est.lane !== 'idle' && (
        <div className="mt-8 grid gap-8 md:grid-cols-[1fr_320px]">
          {/* conversation */}
          <section>
            {est.lane === 'voice' ? (
              <div className="border-2 border-ink bg-surface/70 px-4 py-3">
                <div className="flex items-center gap-4">
                  <div className="w-[64px] shrink-0">
                    <AgentPortrait talking={est.state === 'speaking'} frame={frame} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-sans text-[10px] uppercase tracking-[0.18em] text-accent">
                      ● on a call · {STATE_COPY[est.state]}
                    </p>
                    {/* Driven by the REAL mic signal — a flat line means it cannot hear you. */}
                    <LiveWaveform
                      stream={est.micStream}
                      speaker={est.state === 'speaking' ? 'agent' : 'you'}
                      height={40}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void est.stop()}
                    className="shrink-0 border-2 border-accent px-3 py-2 font-sans text-xs text-accent hover:bg-accent hover:text-paper"
                  >
                    hang up
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 border-b border-rule pb-2">
                <span className="inline-block h-2 w-2 rounded-full bg-muted" />
                <span className="font-sans text-[10px] uppercase tracking-[0.18em] text-faint">
                  text session
                </span>
                <button
                  type="button"
                  onClick={() => void est.stop()}
                  className="ml-auto font-sans text-xs text-muted underline"
                >
                  end
                </button>
              </div>
            )}

            <div className="mt-4 max-h-[380px] space-y-4 overflow-y-auto pr-2">
              {est.turns.length === 0 && (
                <p className="font-sans text-sm text-faint">
                  {est.lane === 'voice'
                    ? 'Say where you are moving from and to.'
                    : 'Type where you are moving from and to.'}
                </p>
              )}
              {est.turns.map((t, i) => (
                <p key={i} className="font-sans text-sm leading-relaxed">
                  <span className="text-[10px] uppercase tracking-wider text-faint">
                    {t.who === 'agent' ? 'estimator' : 'you'}
                  </span>
                  <br />
                  <span className={t.who === 'agent' ? 'text-ink' : 'text-muted'}>{t.text}</span>
                </p>
              ))}
            </div>

            <form
              className="mt-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                est.sendText(draft);
                setDraft('');
              }}
            >
              <input
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  est.typing();
                }}
                placeholder={est.lane === 'voice' ? 'or type…' : 'type your answer…'}
                className="flex-1 border border-rule bg-surface px-3 py-2 font-sans text-sm outline-none focus:border-accent"
              />
              <button
                type="submit"
                className="border border-ink px-4 py-2 font-sans text-sm hover:bg-ink hover:text-paper"
              >
                send
              </button>
            </form>
          </section>

          {/* live spec */}
          <aside className="space-y-4">
            <SpecCard spec={est.spec} justLanded={est.justLanded} required={REQUIRED} />

            {/* The second intake path, alongside the first rather than behind it. */}
            <DocUpload
              onParsed={(patch, summary, warnings) => {
                est.applyDocument(patch, summary);
                if (warnings.length) setDocWarnings(warnings);
              }}
            />

            {docWarnings.length > 0 && (
              <div className="border-l-2 border-accent py-2 pl-3">
                <p className="font-sans text-[10px] uppercase tracking-wider text-accent">
                  Check these before confirming
                </p>
                <ul className="mt-1 space-y-1">
                  {docWarnings.map((w, i) => (
                    <li key={i} className="font-sans text-xs leading-relaxed text-muted">
                      {w}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <button
              type="button"
              disabled={missing.length > 0 || confirmed || starting}
              onClick={() => void confirmAndStart()}
              className="mt-4 w-full border-2 border-ink px-4 py-3 font-sans text-sm transition-colors enabled:hover:bg-ink enabled:hover:text-paper disabled:cursor-not-allowed disabled:border-rule disabled:text-faint"
            >
              {starting
                ? 'Starting the calls…'
                : confirmed
                  ? '✓ Spec confirmed'
                  : 'Confirm and start calling'}
            </button>
            {/* Click-only. An irreversible action must never fire on an ASR misfire of "yeah". */}
            <p className="mt-2 font-sans text-[10px] leading-relaxed text-faint">
              Confirmation is a click, never a spoken word — nothing calls anyone until you
              press this.
            </p>

            {startError && (
              <p className="mt-3 border-l-2 border-accent py-2 pl-3 font-sans text-xs text-accent">
                {startError}
              </p>
            )}

            {confirmed && (
              <p className="mt-4 border-l-2 border-accent py-2 pl-3 font-sans text-xs leading-relaxed">
                Spec locked. Every call reads this exact object, word for word — that is what
                makes the quotes comparable.
              </p>
            )}
          </aside>
        </div>
      )}
    </main>
  );
}
