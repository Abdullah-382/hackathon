'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

/**
 * The answer to "where can I interact with it".
 *
 * Fixed to the bottom of the viewport, so it is present at 100% of scroll depths and at
 * every breakpoint. Every previous version put the entry point in a region that scrolled
 * away — which meant a judge three screens in had no visible control, which is exactly
 * the original complaint reappearing further down the page.
 *
 * Exactly ONE filled accent element exists on the whole page and it lives here. If a
 * third call-to-action ever appears, the design has failed again: three CTAs is zero CTAs.
 */
export function DoorBar({
  stats,
  onPlay,
  playing,
}: {
  stats: { companies: number; fees: number; moved: number; held: number };
  onPlay: () => void;
  playing: boolean;
}) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Skips the interview entirely.
   *
   * A judge on a 60-second budget will not answer eleven questions to see the product.
   * This posts a spec that is already confirmed, so the negotiation starts on the first
   * click. The full interview is still there for anyone who wants it.
   */
  async function runLive() {
    setStarting(true);
    setError(null);
    try {
      const res = await fetch('/api/run/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preset: true }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Could not start a run.');
      router.push(`/run/${json.runId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start a run.');
      setStarting(false);
    }
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t-2 border-ink bg-paper">
      {error && (
        <p className="border-b border-rule px-5 py-2 text-center font-sans text-xs text-accent">
          {error}
        </p>
      )}

      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Stats read as a receipt, not a headline — they are context for the buttons. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
          <span>{stats.companies} called</span>
          <span className="text-rule">·</span>
          <span>{stats.fees} charges uncovered</span>
          <span className="text-rule">·</span>
          <span>{stats.moved} moved</span>
          <span className="text-rule">·</span>
          {/* The failure is stated in the permanent furniture, not hidden. */}
          <span className="text-accent">{stats.held} refused</span>
          <span className="text-rule">·</span>
          {/* The conversational door — a judge who wants to actually TALK to it. */}
          <a href="/intake" className="cite normal-case tracking-normal">
            ☎ call the agent yourself — a real voice call, or type →
          </a>
        </div>

        <div className="flex items-stretch gap-2">
          <button
            type="button"
            onClick={onPlay}
            className="flex-1 border-2 border-accent bg-accent px-5 py-3 text-left font-sans text-[15px] text-paper transition-opacity hover:opacity-90 sm:flex-none"
          >
            <span className="block">{playing ? '❚❚ Pause' : '▶ Play the negotiation'}</span>
            <span className="mt-0.5 block text-[11px] opacity-80">
              40 seconds · sound optional
            </span>
          </button>

          <button
            type="button"
            onClick={() => void runLive()}
            disabled={starting}
            className="flex-1 border-2 border-ink px-5 py-3 text-left font-sans text-[15px] transition-colors hover:bg-ink hover:text-paper disabled:cursor-wait disabled:border-rule disabled:text-faint sm:flex-none"
          >
            <span className="block">{starting ? 'Starting…' : 'Run a live one →'}</span>
            <span className="mt-0.5 block text-[11px] opacity-70">
              pre-filled job · no microphone
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
