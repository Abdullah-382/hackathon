import 'server-only';

/**
 * Assembles everything the scroll narrative needs, from real stored runs.
 *
 * Every number and every line of dialogue on the landing page comes from here — nothing
 * on that page is written by hand. If a call did not happen, the act that describes it
 * does not render.
 */

import { getQuotesForRun, getTranscript, getJobSpec, getRun } from '@/lib/quotes/store';
import { loadAllCounterparties, loadVertical, type CounterpartyFile } from '@/lib/config/loader';
import { benchmarkFor } from '@/lib/quotes/benchmarks';
import { concessions, allInTotal, type Quote, type Movement } from '@/lib/types/quote';
import { peaksFor, type Peaks } from './peaks';
import type { JobSpec } from '@/lib/types/job-spec';

export interface StoryTurn {
  speaker: 'negotiator' | 'counterparty';
  text: string;
  at_s: number;
}

export interface StoryCall {
  companyId: string;
  companyName: string;
  persona: string;
  opening: number | null;
  final: number | null;
  allIn: number | null;
  fees: Array<{ name: string; amount: number; at_s: number; volunteered: boolean }>;
  movements: Movement[];
  conceded: boolean;
  flags: Array<{ id: string; message: string; ratio: number }>;
  binding: boolean;
  outcome: string | null;
  audioUrl: string | null;
  /** Precomputed server-side so the browser never downloads a WAV just to draw a picture. */
  peaks: Peaks | null;
  hiddenFloor: number;
  leftOnTable: number;
  turns: StoryTurn[];
  /** The turn where the price actually moved — the money shot for this call. */
  keyMoment: { at_s: number; text: string; from: number; to: number } | null;
}

export interface Story {
  runId: string;
  spec: JobSpec;
  benchmark: number;
  benchmarkSource: string;
  calls: StoryCall[];
  winner: StoryCall | null;
  /** Largest genuine fall from a company's own opening number. */
  bestSaving: { company: string; from: number; to: number; saved: number } | null;
  totals: { companies: number; fees: number; moved: number; held: number };
  ablation: {
    company: string;
    floor: number;
    control: number;
    armed: number;
    delta: number;
  } | null;
}

function buildCall(
  q: Quote,
  cp: CounterpartyFile,
  lines: StoryTurn[],
  peaks: Peaks | null,
): StoryCall {
  const wins = concessions(q);
  const biggest = wins.length
    ? wins.reduce((a, b) => (b.from - b.to > a.from - a.to ? b : a))
    : null;

  // The line nearest the concession is what the judge should read at that beat.
  const nearest =
    biggest && lines.length
      ? lines.reduce((best, l) =>
          Math.abs(l.at_s - biggest.at_s) < Math.abs(best.at_s - biggest.at_s) ? l : best,
        )
      : null;

  return {
    companyId: q.company_id,
    companyName: cp.name,
    persona: cp.persona.replace(/_/g, ' '),
    opening: q.opening_total,
    final: q.final_total,
    allIn: allInTotal(q),
    fees: q.fees.map((f) => ({
      name: f.name.replace(/_/g, ' '),
      amount: f.amount,
      at_s: f.disclosed_at_s,
      volunteered: f.volunteered,
    })),
    movements: q.movements,
    conceded: wins.length > 0,
    flags: q.red_flags.map((f) => ({ id: f.id, message: f.message, ratio: f.ratio })),
    binding: q.binding,
    outcome: q.outcome,
    audioUrl: q.audio_url,
    peaks,
    hiddenFloor: cp.hidden_reservation_price,
    leftOnTable:
      q.final_total !== null && q.final_total > cp.hidden_reservation_price
        ? q.final_total - cp.hidden_reservation_price
        : 0,
    turns: lines,
    keyMoment:
      biggest && nearest
        ? { at_s: biggest.at_s, text: nearest.text, from: biggest.from, to: biggest.to }
        : null,
  };
}

export async function buildStory(
  armedRunId: string,
  controlRunId: string,
): Promise<Story | null> {
  const run = await getRun(armedRunId);
  if (!run) return null;

  const spec = await getJobSpec(run.job_id);
  if (!spec) return null;

  const [quotes, allLines, controlQuotes] = await Promise.all([
    getQuotesForRun(armedRunId),
    getTranscript(armedRunId),
    getQuotesForRun(controlRunId).catch(() => []),
  ]);
  if (quotes.length === 0) return null;

  const vertical = loadVertical(spec.vertical);
  const counterparties = loadAllCounterparties();

  // Calls appear in the order they were placed — earlier calls become later leverage,
  // so the sequence IS the argument.
  const order = ['apex', 'harbor', 'redline'];
  // Peaks are fetched in parallel; a missing recording degrades to a transcript-only
  // call rather than failing the page.
  const calls = (
    await Promise.all(
      quotes.map(async (q) => {
        const cp = counterparties.find((c) => c.company_id === q.company_id);
        if (!cp) return null;
        const lines = allLines
          .filter((l) => l.company_id === q.company_id)
          .map((l) => ({ speaker: l.speaker, text: l.text, at_s: l.at_s }));
        return buildCall(q, cp, lines, await peaksFor(q.audio_url));
      }),
    )
  )
    .filter((c): c is StoryCall => c !== null)
    .sort((a, b) => order.indexOf(a.companyId) - order.indexOf(b.companyId));

  const priced = calls.filter((c) => c.allIn !== null && c.outcome === 'quote');
  const clean = priced.filter((c) => c.flags.length === 0);
  const winner =
    (clean.length ? clean : priced).sort((a, b) => (a.allIn ?? 0) - (b.allIn ?? 0))[0] ?? null;

  const savings = calls
    .filter((c) => c.opening !== null && c.final !== null && c.opening > c.final)
    .map((c) => ({
      company: c.companyName,
      from: c.opening as number,
      to: c.final as number,
      saved: (c.opening as number) - (c.final as number),
    }))
    .sort((a, b) => b.saved - a.saved);

  // The ablation compares the same company across both arms.
  let ablation: Story['ablation'] = null;
  const armedForAblation =
    calls.find((c) => c.movements.some((m) => m.trigger === 'competing_quote_cited')) ??
    calls.find((c) => c.conceded);
  if (armedForAblation) {
    const control = controlQuotes.find((q) => q.company_id === armedForAblation.companyId);
    if (control?.final_total != null && armedForAblation.final != null) {
      ablation = {
        company: armedForAblation.companyName,
        floor: armedForAblation.hiddenFloor,
        control: control.final_total,
        armed: armedForAblation.final,
        delta: control.final_total - armedForAblation.final,
      };
    }
  }

  return {
    runId: armedRunId,
    spec,
    benchmark: benchmarkFor(spec, vertical),
    benchmarkSource: vertical.benchmarks.source,
    calls,
    winner,
    bestSaving: savings[0] ?? null,
    totals: {
      companies: calls.length,
      fees: calls.reduce((n, c) => n + c.fees.length, 0),
      moved: calls.filter((c) => c.conceded).length,
      held: calls.filter((c) => !c.conceded).length,
    },
    ablation,
  };
}
