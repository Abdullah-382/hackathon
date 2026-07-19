'use client';

import { useState } from 'react';
import { EvidencePlayer, type Citation } from './EvidencePlayer';
import { FeeBreakdown } from './FeeBreakdown';
import type { Quote } from '@/lib/types/quote';
import { concessions } from '@/lib/types/quote';

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/**
 * Turns the fee table and the price movements into clickable evidence.
 *
 * The brief asks the report to cite recordings AND transcripts. When a recording exists
 * every number becomes a play button; when it does not, the same click still surfaces the
 * transcript line at that second. The claim is never weaker than the evidence behind it.
 */
export interface TranscriptRef {
  at_s: number;
  text: string;
}

export function QuoteEvidence({
  quote,
  companyName,
  lines,
}: {
  quote: Quote;
  companyName: string;
  /**
   * Transcript for THIS company only, as plain data.
   *
   * Deliberately not a lookup function: a Server Component cannot pass a function to a
   * Client Component — Next throws at render time, and TypeScript will not catch it.
   */
  lines: TranscriptRef[];
}) {
  const [citation, setCitation] = useState<Citation | null>(null);
  const [noAudio, setNoAudio] = useState<{ label: string; text: string } | null>(null);

  /** Nearest transcript line to a cited second. */
  const lineAt = (atS: number): string | null => {
    if (lines.length === 0) return null;
    return lines.reduce((best, l) =>
      Math.abs(l.at_s - atS) < Math.abs(best.at_s - atS) ? l : best,
    ).text;
  };

  const cite = (atS: number, label: string) => {
    const line = lineAt(atS);
    if (quote.audio_url) {
      setNoAudio(null);
      setCitation({
        audioUrl: quote.audio_url,
        atS,
        label: `${companyName} · ${label}`,
        quote: line ?? undefined,
      });
    } else {
      setCitation(null);
      setNoAudio({
        label: `${companyName} · ${label} · ${clock(atS)}`,
        text: line ?? 'No transcript line was captured at that moment.',
      });
    }
  };

  const wins = concessions(quote);

  return (
    <>
      <div className="mt-5">
        <FeeBreakdown
          quote={quote}
          onCite={(_companyId, atS) => cite(atS, 'fee disclosed')}
        />
      </div>

      <div className="mt-5 font-sans text-sm leading-relaxed">
        {wins.length > 0 ? (
          wins.map((m, i) => (
            <p key={i}>
              <span className="text-accent">Price moved</span>{' '}
              <span className="tnum line-through decoration-accent">{money(m.from)}</span> →{' '}
              <span className="tnum">{money(m.to)}</span>{' '}
              <button
                type="button"
                onClick={() => cite(m.at_s, 'the concession')}
                className="cite"
                aria-label={`Hear the moment ${companyName} came down to ${money(m.to)}`}
              >
                ▶ {clock(m.at_s)}
              </button>{' '}
              — trigger <code className="font-mono text-xs">{m.trigger}</code>
              {m.cited_quote_id && (
                <>
                  , citing <code className="font-mono text-xs">{m.cited_quote_id}</code>
                </>
              )}
              .
            </p>
          ))
        ) : (
          <p className="text-muted">
            <span className="text-accent underline">Held.</span> No movement across the whole
            call. We show this because a demo where every price drops is a screenplay, not a
            negotiation.
          </p>
        )}
      </div>

      {noAudio && (
        <div className="mt-4 border-l-2 border-accent py-2 pl-4">
          <p className="font-sans text-[10px] uppercase tracking-[0.16em] text-accent">
            {noAudio.label}
          </p>
          <blockquote className="mt-1 font-serif text-base italic leading-relaxed">
            “{noAudio.text}”
          </blockquote>
          <p className="mt-1 font-sans text-[10px] text-faint">
            No recording was captured for this call — the transcript is the citation.
          </p>
        </div>
      )}

      <EvidencePlayer citation={citation} />
    </>
  );
}
