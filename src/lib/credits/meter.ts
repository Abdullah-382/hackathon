import 'server-only';

/**
 * Reads the live credit balance and turns it into a degradation stage.
 *
 * Cached briefly: a judge clicking around should not trigger a subscription lookup per
 * page render, but the value must not go stale enough to let a run start after the
 * budget is actually gone.
 */

import { getSubscription } from '@/lib/elevenlabs/client';
import { budgetFrom, type BudgetState } from './budget';
import { AUTONOMOUS_CEILING, type Bucket, type CreditSnapshot } from '@/lib/types/credits';
import { recordCredits } from '@/lib/quotes/store';

const CACHE_MS = 30_000;

let cached: { at: number; snapshot: CreditSnapshot } | null = null;

export async function snapshotCredits(force = false): Promise<CreditSnapshot> {
  if (!force && cached && Date.now() - cached.at < CACHE_MS) return cached.snapshot;

  const sub = await getSubscription();
  const snapshot: CreditSnapshot = {
    character_count: sub.character_count,
    character_limit: sub.character_limit,
    taken_at: new Date().toISOString(),
  };
  cached = { at: Date.now(), snapshot };
  return snapshot;
}

export async function currentBudget(force = false): Promise<BudgetState> {
  return budgetFrom(await snapshotCredits(force));
}

/**
 * Attribution is a required argument, never a default.
 *
 * Charging development burn to the judge bucket would make the reserve accounting
 * meaningless and trip the degradation ladder long before a judge ever arrived.
 */
export function defaultBucket(): Bucket {
  const env = process.env.CREDIT_BUCKET;
  return env === 'development' || env === 'eval' || env === 'demo' || env === 'judge'
    ? env
    : 'development';
}

/** Brackets a unit of work and records what it actually cost. */
export async function meter<T>(
  label: string,
  bucket: Bucket,
  runId: string | null,
  work: () => Promise<T>,
): Promise<T> {
  const before = await snapshotCredits(true);
  try {
    return await work();
  } finally {
    // Reporting lags the call by a few seconds; this is a floor, not an exact figure.
    const after = await snapshotCredits(true).catch(() => before);
    const delta = Math.max(0, after.character_count - before.character_count);
    await recordCredits({ bucket, label, delta, run_id: runId }).catch(() => undefined);
  }
}

/** Hard stop on autonomous spend. */
export async function overCeiling(): Promise<boolean> {
  const snap = await snapshotCredits();
  return snap.character_count >= AUTONOMOUS_CEILING;
}
