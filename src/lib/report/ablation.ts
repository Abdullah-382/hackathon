import 'server-only';

/**
 * Builds the two tracks the ablation chart draws.
 *
 * A run is a pair: the same job spec against the same counterparties, once with
 * `get_competing_quotes` returning real bids and once with it returning nothing. Any
 * difference in outcome is attributable to competing-quote leverage and nothing else.
 */

import { getQuotesForRun } from '@/lib/quotes/store';
import { loadCounterparty } from '@/lib/config/loader';
import type { Quote } from '@/lib/types/quote';
import type { Track } from '@/components/landing/AblationChart';

export interface AblationPair {
  companyId: string;
  companyName: string;
  floor: number;
  control: Track;
  leveraged: Track;
  controlFinal: number;
  leveragedFinal: number;
  delta: number;
  citedQuoteId: string | null;
  movedAtS: number | null;
}

/** Price over turns for one quote, seeded at the opening number. */
function trackFor(q: Quote, label: string): Track {
  const opening = q.opening_total ?? q.final_total ?? 0;
  const points = [{ turn: 0, total: opening }];

  // Only downward moves count as negotiation; an upward revision is the agent folding
  // fees into an all-in total, which is a clarification rather than a win.
  const wins = q.movements.filter((m) => m.to < m.from);
  wins.forEach((m, i) => points.push({ turn: i + 1, total: m.to }));

  // A run that never moved still needs a second point, or the line has zero length and
  // renders invisible — the flatline IS the finding, so it must be drawn.
  if (points.length === 1) {
    points.push({ turn: Math.max(1, wins.length + 1), total: opening });
  }
  return { label, points };
}

export async function buildAblation(
  controlRunId: string,
  leveragedRunId: string,
  preferredCompany = 'redline',
): Promise<AblationPair | null> {
  const [controlQuotes, leveragedQuotes] = await Promise.all([
    getQuotesForRun(controlRunId),
    getQuotesForRun(leveragedRunId),
  ]);
  if (!controlQuotes.length || !leveragedQuotes.length) return null;

  // Prefer the company whose armed run actually moved on a cited competing quote — that
  // is the comparison the chart exists to make.
  const candidates = leveragedQuotes
    .filter((q) => controlQuotes.some((c) => c.company_id === q.company_id))
    .sort((a, b) => {
      const cited = (q: Quote) =>
        q.movements.some((m) => m.trigger === 'competing_quote_cited') ? 1 : 0;
      const preferred = (q: Quote) => (q.company_id === preferredCompany ? 1 : 0);
      return cited(b) - cited(a) || preferred(b) - preferred(a);
    });

  const armed = candidates[0];
  if (!armed) return null;
  const control = controlQuotes.find((c) => c.company_id === armed.company_id);
  if (!control) return null;

  const cp = loadCounterparty(armed.company_id);
  const citedMove = armed.movements.find((m) => m.trigger === 'competing_quote_cited') ?? null;

  const controlFinal = control.final_total ?? control.opening_total ?? 0;
  const leveragedFinal = armed.final_total ?? armed.opening_total ?? 0;

  return {
    companyId: armed.company_id,
    companyName: cp.name,
    floor: cp.hidden_reservation_price,
    control: trackFor(control, 'no leverage'),
    leveraged: trackFor(armed, 'armed with competing quotes'),
    controlFinal,
    leveragedFinal,
    delta: controlFinal - leveragedFinal,
    citedQuoteId: citedMove?.cited_quote_id ?? null,
    movedAtS: citedMove?.at_s ?? null,
  };
}
