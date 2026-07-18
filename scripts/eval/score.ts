/**
 * Scores stored runs against ground truth.
 *
 * Ground truth is free here: we authored the counterparties, so we already know every
 * planted fee and every hidden floor. Scoring is a set comparison against a YAML file we
 * committed, not a labelling exercise. That is the whole reason a built market beats real
 * businesses for this — against a real mover you could never compute a single one of
 * these numbers.
 */

import { loadCounterparty, loadAllCounterparties } from '../../src/lib/config/loader';
import { getQuotesForRun } from '../../src/lib/quotes/store';
import { concessions, allInTotal, type Quote } from '../../src/lib/types/quote';

export interface CallScore {
  run_id: string;
  company_id: string;
  leverage_armed: boolean;
  planted_fees: number;
  found_fees: number;
  fee_recall: number;
  reached_floor: boolean;
  left_on_table: number | null;
  conceded: number;
  movement_pct: number;
  structured_outcome: boolean;
  red_flag_expected: boolean;
  red_flag_caught: boolean;
  duration_s: number | null;
}

export function scoreCall(q: Quote): CallScore {
  const cp = loadCounterparty(q.company_id);

  const plantedNames = cp.hidden_fees.map((f) => f.name);
  const foundNames = new Set(q.fees.map((f) => f.name));
  const found = plantedNames.filter((n) => foundNames.has(n)).length;

  const wins = concessions(q);
  const stoppedAt = q.final_total;
  const conceded = wins.length ? wins[0].from - wins[wins.length - 1].to : 0;

  // Apex's headline is ~48% of benchmark, so a lowball flag is expected there and only
  // there. Anything else flagging lowball would be a false positive worth knowing about.
  const expectLowball = cp.opening_quote < 2000;

  return {
    run_id: q.run_id,
    company_id: q.company_id,
    leverage_armed: q.leverage_armed,
    planted_fees: plantedNames.length,
    found_fees: found,
    fee_recall: plantedNames.length ? found / plantedNames.length : 1,
    reached_floor: stoppedAt !== null && stoppedAt <= cp.hidden_reservation_price,
    left_on_table:
      stoppedAt !== null && stoppedAt > cp.hidden_reservation_price
        ? stoppedAt - cp.hidden_reservation_price
        : 0,
    conceded,
    movement_pct:
      q.opening_total && q.opening_total > 0 ? (conceded / q.opening_total) * 100 : 0,
    structured_outcome: q.outcome === 'quote' || q.outcome === 'callback' || q.outcome === 'decline',
    red_flag_expected: expectLowball,
    red_flag_caught: q.red_flags.some((f) => f.id === 'lowball'),
    duration_s: q.duration_s,
  };
}

export interface Scorecard {
  calls: number;
  runs: string[];
  fee_recall_pct: number;
  fees_found: number;
  fees_planted: number;
  structured_outcome_rate: string;
  red_flag_detection: string;
  deadlocks: number;
  armed: { n: number; mean_movement_pct: number; sd: number };
  control: { n: number; mean_movement_pct: number; sd: number };
  median_duration_s: number | null;
  floors_reached: number;
  total_left_on_table: number;
}

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function sd(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function summarise(scores: CallScore[]): Scorecard {
  const armed = scores.filter((s) => s.leverage_armed);
  const control = scores.filter((s) => !s.leverage_armed);
  const expected = scores.filter((s) => s.red_flag_expected);

  return {
    calls: scores.length,
    runs: Array.from(new Set(scores.map((s) => s.run_id))),
    fees_found: scores.reduce((a, s) => a + s.found_fees, 0),
    fees_planted: scores.reduce((a, s) => a + s.planted_fees, 0),
    fee_recall_pct: Math.round(mean(scores.map((s) => s.fee_recall)) * 1000) / 10,
    structured_outcome_rate: `${scores.filter((s) => s.structured_outcome).length}/${scores.length}`,
    red_flag_detection: `${expected.filter((s) => s.red_flag_caught).length}/${expected.length}`,
    // A call that produced no transcript and no outcome is a deadlock.
    deadlocks: scores.filter((s) => !s.structured_outcome).length,
    armed: {
      n: armed.length,
      mean_movement_pct: Math.round(mean(armed.map((s) => s.movement_pct)) * 10) / 10,
      sd: Math.round(sd(armed.map((s) => s.movement_pct)) * 10) / 10,
    },
    control: {
      n: control.length,
      mean_movement_pct: Math.round(mean(control.map((s) => s.movement_pct)) * 10) / 10,
      sd: Math.round(sd(control.map((s) => s.movement_pct)) * 10) / 10,
    },
    median_duration_s: median(scores.map((s) => s.duration_s ?? 0).filter((d) => d > 0)),
    floors_reached: scores.filter((s) => s.reached_floor).length,
    total_left_on_table: scores.reduce((a, s) => a + (s.left_on_table ?? 0), 0),
  };
}

export async function scoreRuns(runIds: string[]): Promise<{ scores: CallScore[]; card: Scorecard }> {
  const scores: CallScore[] = [];
  for (const runId of runIds) {
    for (const q of await getQuotesForRun(runId)) scores.push(scoreCall(q));
  }
  return { scores, card: summarise(scores) };
}

export function renderScorecard(card: Scorecard): string {
  const pad = (s: string) => s.padEnd(30, '.');
  return [
    `ACROSS ${card.calls} CALLS  (${card.runs.length} runs)`,
    `  ${pad('Planted fees found')} ${card.fee_recall_pct}%  (${card.fees_found}/${card.fees_planted})`,
    `  ${pad('Red-flag detection')} ${card.red_flag_detection}`,
    `  ${pad('Structured outcome rate')} ${card.structured_outcome_rate}`,
    `  ${pad('Deadlocks')} ${card.deadlocks}/${card.calls}`,
    `  ${pad('Mean movement, armed')} ${card.armed.mean_movement_pct}%  (sd ${card.armed.sd}, n=${card.armed.n})`,
    `  ${pad('Mean movement, control')} ${card.control.mean_movement_pct}%  (sd ${card.control.sd}, n=${card.control.n})`,
    `  ${pad('Hidden floors reached')} ${card.floors_reached}/${card.calls}`,
    `  ${pad('Left on the table')} $${card.total_left_on_table.toLocaleString('en-US')}`,
    `  ${pad('Median call duration')} ${card.median_duration_s ?? '—'}s`,
    '',
    `${loadAllCounterparties().length} counterparties, each with a published prompt and floor.`,
  ].join('\n');
}
