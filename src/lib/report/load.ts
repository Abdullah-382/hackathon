import 'server-only';

/**
 * Assembles everything the report and landing pages render.
 *
 * Reads only from Supabase, so these pages keep working if the bridge process is down —
 * a judge can still see every quote, fee, movement and transcript. Only the live-run
 * button degrades.
 */

import { getJobSpec, getQuotesForRun, getTranscript, getRun } from '@/lib/quotes/store';
import { loadVertical, loadAllCounterparties, type CounterpartyFile } from '@/lib/config/loader';
import { benchmarkFor } from '@/lib/quotes/benchmarks';
import { allInTotal, movementPct, type Quote } from '@/lib/types/quote';
import type { JobSpec } from '@/lib/types/job-spec';
import type { TranscriptLine } from '@/lib/types/run';

export interface RankedQuote {
  quote: Quote;
  counterparty: CounterpartyFile;
  rank: number;
  allIn: number | null;
  movementPct: number | null;
  /** Positive means the counterparty's true floor was below where we stopped. */
  leftOnTable: number | null;
  recommended: boolean;
}

export interface ReportBundle {
  jobId: string;
  runId: string;
  spec: JobSpec;
  benchmark: number;
  /** Where the benchmark came from — read from vertical config, never hardcoded in a page. */
  benchmarkSource: string;
  ranked: RankedQuote[];
  lines: TranscriptLine[];
  headline: {
    companiesCalled: number;
    openingTotal: number | null;
    closedTotal: number | null;
    saved: number | null;
    refusals: number;
    feesUncovered: number;
  };
}

function rankOf(a: RankedQuote, b: RankedQuote): number {
  // A quote we could not price ranks last regardless.
  if (a.allIn === null) return 1;
  if (b.allIn === null) return -1;
  return a.allIn - b.allIn;
}

/**
 * Recommendation is NOT simply the cheapest.
 *
 * The whole premise is that the lowest headline number is often bait — the brief calls a
 * 30%-below-market quote "a warning sign, not a win". So a flagged quote can win on price
 * and still lose the recommendation, and the report says why in plain language.
 */
function pickRecommended(ranked: RankedQuote[]): string | null {
  const clean = ranked.filter(
    (r) => r.quote.outcome === 'quote' && r.allIn !== null && r.quote.red_flags.length === 0,
  );
  if (clean.length > 0) {
    return clean.reduce((best, r) => (rankOf(r, best) < 0 ? r : best)).quote.quote_id;
  }
  const anyPriced = ranked.filter((r) => r.allIn !== null);
  return anyPriced.length > 0
    ? anyPriced.reduce((best, r) => (rankOf(r, best) < 0 ? r : best)).quote.quote_id
    : null;
}

export async function assembleReport(runId: string): Promise<ReportBundle | null> {
  const run = await getRun(runId);
  if (!run) return null;

  const spec = await getJobSpec(run.job_id);
  if (!spec) return null;

  const quotes = await getQuotesForRun(runId);
  const lines = await getTranscript(runId);
  const vertical = loadVertical(spec.vertical);
  const counterparties = loadAllCounterparties();
  const benchmark = benchmarkFor(spec, vertical);

  const ranked: RankedQuote[] = quotes
    .map((quote) => {
      const cp =
        counterparties.find((c) => c.company_id === quote.company_id) ?? counterparties[0];
      const stoppedAt = quote.final_total;
      return {
        quote,
        counterparty: cp,
        rank: 0,
        allIn: allInTotal(quote),
        movementPct: movementPct(quote),
        // Read back FROM CONFIG — never authored after the run to flatter the number.
        leftOnTable:
          stoppedAt !== null && stoppedAt > cp.hidden_reservation_price
            ? stoppedAt - cp.hidden_reservation_price
            : null,
        recommended: false,
      };
    })
    .sort(rankOf)
    .map((r, i) => ({ ...r, rank: i + 1 }));

  const recommendedId = pickRecommended(ranked);
  for (const r of ranked) r.recommended = r.quote.quote_id === recommendedId;

  const priced = ranked.filter((r) => r.quote.opening_total !== null);
  const openingTotal = priced.length
    ? Math.min(...priced.map((r) => r.quote.opening_total as number))
    : null;
  const recommended = ranked.find((r) => r.recommended) ?? null;

  return {
    jobId: run.job_id,
    runId,
    spec,
    benchmark,
    benchmarkSource: vertical.benchmarks.source,
    ranked,
    lines,
    headline: {
      companiesCalled: quotes.length,
      openingTotal,
      closedTotal: recommended?.allIn ?? null,
      saved:
        recommended && recommended.quote.opening_total !== null && recommended.allIn !== null
          ? recommended.quote.opening_total +
            recommended.quote.fees.reduce((s, f) => s + f.amount, 0) -
            recommended.allIn
          : null,
      refusals: ranked.filter(
        (r) => r.quote.outcome === 'decline' || r.quote.movements.length === 0,
      ).length,
      feesUncovered: ranked.reduce((sum, r) => sum + r.quote.fees.length, 0),
    },
  };
}

/** Most recent completed run for a job — what the landing page shows. */
export async function latestRunId(jobId: string, armed = true): Promise<string | null> {
  const { db } = await import('@/lib/quotes/store');
  const { data } = await db()
    .from('runs')
    .select('run_id')
    .eq('job_id', jobId)
    .eq('status', 'complete')
    .order('started_at', { ascending: false })
    .limit(10);

  if (!data?.length) return null;

  for (const row of data as Array<{ run_id: string }>) {
    const qs = await getQuotesForRun(row.run_id);
    if (qs.length > 0 && qs[0].leverage_armed === armed) return row.run_id;
  }
  return (data[0] as { run_id: string }).run_id;
}
