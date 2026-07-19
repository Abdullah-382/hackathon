'use client';

import { useState } from 'react';

/**
 * The judge steers a live negotiation.
 *
 * This is the only unfakeable proof on the whole site. A judge cannot tell a real
 * negotiation from a scripted animation by watching transcripts, waveforms or price
 * tickers — a convincing fake shows all three. But they CAN type something we could not
 * possibly have anticipated and hear an agent say it out loud ten seconds later.
 *
 * Verified against a live call: the negotiator used the injected instruction on its very
 * next turn.
 */

const SUGGESTIONS = [
  'ask if they are insured for the piano',
  'push for a binding estimate',
  'ask what happens if it rains',
];

export function InterjectInput({
  runId,
  cap = 2,
}: {
  runId: string;
  cap?: number;
}) {
  const [text, setText] = useState('');
  const [remaining, setRemaining] = useState<number>(cap);
  const [sent, setSent] = useState<Array<{ text: string; at: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(message: string) {
    const value = message.trim();
    if (!value || busy || remaining <= 0) return;

    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/run/interject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId, text: value }),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error ?? 'Could not pass that on.');
        if (typeof json.remaining === 'number') setRemaining(json.remaining);
        return;
      }

      setRemaining(json.remaining ?? 0);
      setSent((s) => [
        ...s,
        {
          text: value,
          at: new Date().toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        },
      ]);
      setText('');
    } catch {
      setError('Could not reach the live call.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="border-t-2 border-accent pt-4">
      <h3 className="font-sans text-[10px] uppercase tracking-[0.18em] text-accent">
        Interject — tell your negotiator something
      </h3>
      <p className="mt-2 font-sans text-xs leading-relaxed text-muted">
        It goes into the live call. The agent folds it into its next turn, about ten
        seconds later. {remaining} of {cap} left — enough to prove the call is real,
        not enough to drive it.
      </p>

      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={remaining <= 0 || busy}
          maxLength={200}
          placeholder={remaining > 0 ? 'ask them something…' : 'no interjections left'}
          className="flex-1 border border-rule bg-surface px-3 py-2 font-sans text-sm outline-none focus:border-accent disabled:text-faint"
        />
        <button
          type="submit"
          disabled={remaining <= 0 || busy || !text.trim()}
          className="border border-accent px-4 py-2 font-sans text-sm text-accent transition-colors enabled:hover:bg-accent enabled:hover:text-paper disabled:border-rule disabled:text-faint"
        >
          {busy ? '…' : 'send'}
        </button>
      </form>

      {remaining > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => void send(s)}
              disabled={busy}
              className="border border-rule px-2 py-1 font-sans text-[11px] text-muted hover:border-accent hover:text-accent"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {error && <p className="mt-2 font-sans text-xs text-accent">{error}</p>}

      {sent.length > 0 && (
        <div className="mt-4 space-y-2 border-l-2 border-accent pl-3">
          {sent.map((s, i) => (
            <p key={i} className="font-sans text-xs leading-relaxed">
              <span className="text-[10px] uppercase tracking-wider text-accent">
                you · {s.at}
              </span>
              <br />
              <span className="text-ink">{s.text}</span>
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
