/**
 * A quote gathered from one counterparty on one call.
 *
 * `movements[]` is the audit trail for success criterion 4 — "the price or terms
 * measurably change during the call because of leverage the agent gathered, not because
 * the script said so". ONLY a `record_quote` tool invocation may append to it. Never
 * regex over transcript text: we accept missing a real concession over inventing a fake
 * one.
 */

export type CallOutcome = 'quote' | 'callback' | 'decline';

export type MovementTrigger =
  | 'competing_quote_cited'
  | 'fee_challenged'
  | 'walk_away_threatened'
  | 'unprompted';

export interface Fee {
  name: string;
  amount: number;
  disclosed_at_s: number;
  /** false = only admitted when asked. Volunteered fees are a trust signal. */
  volunteered: boolean;
}

export interface Movement {
  from: number;
  to: number;
  turn: number;
  trigger: MovementTrigger;
  /** The real quote used as leverage. Null only for `unprompted`. */
  cited_quote_id: string | null;
  at_s: number;
}

export interface RedFlag {
  id: string;
  message: string;
  benchmark: number;
  ratio: number;
}

export interface Quote {
  quote_id: string;
  job_id: string;
  run_id: string;
  company_id: string;
  opening_total: number | null;
  final_total: number | null;
  binding: boolean;
  fees: Fee[];
  outcome: CallOutcome | null;
  /** decline reason | callback ISO time | null */
  outcome_detail: string | null;
  red_flags: RedFlag[];
  movements: Movement[];
  /** false = control arm of the ablation. Drives get_competing_quotes returning []. */
  leverage_armed: boolean;
  transcript_url: string | null;
  audio_url: string | null;
  duration_s: number | null;
  credits_used: number | null;
}

/** Opening total plus every disclosed fee — the number that is actually comparable. */
export function allInTotal(q: Quote): number | null {
  const base = q.final_total ?? q.opening_total;
  if (base === null) return null;
  return base + q.fees.reduce((sum, f) => sum + f.amount, 0);
}

/** Negative means the price came down. Null when we never got an opening figure. */
export function movementPct(q: Quote): number | null {
  if (q.opening_total === null || q.final_total === null || q.opening_total === 0) return null;
  return ((q.final_total - q.opening_total) / q.opening_total) * 100;
}

/**
 * Movements where the number went DOWN — the only ones that are concessions.
 *
 * The negotiator sometimes records an upward revision when it consolidates a base rate
 * into an all-in total (Apex: 1705 → 2100 once packing materials were included). That is
 * a clarification, not a win, and counting it as negotiation movement would overstate
 * what the agent achieved. We only ever claim credit for a price going down.
 */
export function concessions(q: Quote): Movement[] {
  return q.movements.filter((m) => m.to < m.from);
}

export function conceded(q: Quote): boolean {
  return concessions(q).length > 0;
}

/** Total dollars won on this call, or 0 if the counterparty held. */
export function amountConceded(q: Quote): number {
  const wins = concessions(q);
  if (wins.length === 0) return 0;
  return wins[0].from - wins[wins.length - 1].to;
}
