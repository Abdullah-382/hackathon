/**
 * Credit accounting. The account is `creator` tier with a finite balance shared between
 * development, evals, the demo video, and every judge who tests the live agent after
 * submission.
 *
 * The failure this exists to prevent: credits exhausted at hour 40, and every judge who
 * opens the link afterwards gets a dead product.
 */

export type Bucket = 'development' | 'eval' | 'demo' | 'judge';

export interface CreditSnapshot {
  character_count: number;
  character_limit: number;
  /** ISO datetime */
  taken_at: string;
}

export interface CreditLedgerEntry {
  /** Contract A3: TEXT, not bigint. */
  id: string;
  bucket: Bucket;
  label: string;
  delta: number;
  run_id: string | null;
  created_at: string;
}

/** Credits held back for judges, enforced in code. Never spent by dev or eval work. */
export const JUDGE_RESERVE = 60_000;

/**
 * Hard ceiling on autonomous spend, authorised by the user for the overnight build.
 * Once total consumption reaches this, live calls stop and the transport falls back
 * to stubs.
 */
export const AUTONOMOUS_CEILING = 70_000;

export function remaining(snapshot: CreditSnapshot): number {
  return Math.max(0, snapshot.character_limit - snapshot.character_count);
}

/** Percentage of the judge reserve still intact. Drives the degradation ladder. */
export function reservePctRemaining(snapshot: CreditSnapshot): number {
  const left = remaining(snapshot);
  return Math.max(0, Math.min(100, (left / JUDGE_RESERVE) * 100));
}
