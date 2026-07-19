/**
 * The degradation ladder.
 *
 * The failure this exists to prevent: credits exhausted at hour 40, and every judge who
 * opens the link afterwards gets a dead product. That single event sinks the submission
 * regardless of how good the build is. So the experience degrades in stages instead of
 * failing, and every stage is labelled on screen.
 *
 * Stage 2 is the important one. A judge does not need to hear all three calls live — they
 * need to hear ONE price move. Keeping live intake plus one live negotiation preserves
 * everything that matters at roughly 40% of the cost.
 */

import type { DegradationStage } from '@/lib/types/run';
import { JUDGE_RESERVE, type CreditSnapshot } from '@/lib/types/credits';

export interface BudgetState {
  stage: DegradationStage;
  reservePct: number;
  remaining: number;
  liveCalls: number;
  label: string;
  /** Shown to the judge whenever anything is replayed rather than run live. */
  notice: string | null;
}

/**
 * Boundaries are inclusive-lower throughout: exactly 40 is stage 2, exactly 15 is stage 3.
 * The spec gave the bands with shared edges (40–75, 15–40) and did not disambiguate; this
 * is the convention, and the tests assert these exact values.
 */
export function degradationStageFromPct(pct: number): DegradationStage {
  if (pct > 75) return 1;
  if (pct >= 40) return 2;
  if (pct >= 15) return 3;
  return 4;
}

const STAGE_LIVE_CALLS: Record<DegradationStage, number> = { 1: 3, 2: 1, 3: 0, 4: 0 };

const STAGE_LABEL: Record<DegradationStage, string> = {
  1: 'Full — every call live',
  2: 'Focused — one call live, the rest replayed',
  3: 'Intake live, negotiations replayed',
  4: 'Recording-first',
};

const STAGE_NOTICE: Record<DegradationStage, string | null> = {
  1: null,
  2: 'Credits are limited, so one call runs live and the other two are replayed from an earlier run. The replayed calls are marked.',
  3: 'Credits are limited. You can still talk to the estimator live, but the negotiation shown is replayed from an earlier run.',
  4: 'Credits are exhausted for live calls. Everything shown here is a recording of a real earlier negotiation.',
};

export function budgetFrom(snapshot: CreditSnapshot): BudgetState {
  const remaining = Math.max(0, snapshot.character_limit - snapshot.character_count);
  const reservePct = Math.max(0, Math.min(100, (remaining / JUDGE_RESERVE) * 100));
  const stage = degradationStageFromPct(reservePct);

  return {
    stage,
    reservePct: Math.round(reservePct * 10) / 10,
    remaining,
    liveCalls: STAGE_LIVE_CALLS[stage],
    label: STAGE_LABEL[stage],
    notice: STAGE_NOTICE[stage],
  };
}
