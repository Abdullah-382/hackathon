import { describe, it, expect } from 'vitest';
import { degradationStageFromPct, budgetFrom } from './budget';
import { JUDGE_RESERVE, type CreditSnapshot } from '@/lib/types/credits';

/** A snapshot with `left` credits remaining. */
function snap(left: number): CreditSnapshot {
  return {
    character_limit: 131_000,
    character_count: 131_000 - left,
    taken_at: '2026-07-19T04:00:00Z',
  };
}

describe('degradationStageFromPct — boundaries are inclusive-lower', () => {
  it('stage 1 above 75%', () => {
    expect(degradationStageFromPct(100)).toBe(1);
    expect(degradationStageFromPct(75.1)).toBe(1);
  });

  it('exactly 75 is stage 2, not stage 1', () => {
    expect(degradationStageFromPct(75)).toBe(2);
  });

  it('exactly 40 is stage 2, not stage 3', () => {
    // The spec gave the bands as 40-75 and 15-40 without disambiguating the shared edge.
    // This is the convention, asserted so it cannot drift.
    expect(degradationStageFromPct(40)).toBe(2);
    expect(degradationStageFromPct(39.9)).toBe(3);
  });

  it('exactly 15 is stage 3, not stage 4', () => {
    expect(degradationStageFromPct(15)).toBe(3);
    expect(degradationStageFromPct(14.9)).toBe(4);
  });

  it('stage 4 at zero', () => {
    expect(degradationStageFromPct(0)).toBe(4);
  });
});

describe('budgetFrom', () => {
  it('runs all three calls live while the reserve is healthy', () => {
    const b = budgetFrom(snap(JUDGE_RESERVE));
    expect(b.stage).toBe(1);
    expect(b.liveCalls).toBe(3);
    expect(b.notice).toBeNull();
  });

  it('stage 2 keeps exactly one call live — the leverage moment', () => {
    const b = budgetFrom(snap(Math.round(JUDGE_RESERVE * 0.5)));
    expect(b.stage).toBe(2);
    expect(b.liveCalls).toBe(1);
  });

  it('stage 3 stops placing live calls but keeps intake', () => {
    const b = budgetFrom(snap(Math.round(JUDGE_RESERVE * 0.2)));
    expect(b.stage).toBe(3);
    expect(b.liveCalls).toBe(0);
  });

  it('stage 4 goes recording-first', () => {
    const b = budgetFrom(snap(Math.round(JUDGE_RESERVE * 0.05)));
    expect(b.stage).toBe(4);
    expect(b.liveCalls).toBe(0);
  });

  it('every degraded stage tells the judge it is degraded', () => {
    // A judge who mistakes a replay for a live call has been misled by us, which is a
    // direct failure of the brief's honesty criterion.
    for (const pct of [0.5, 0.2, 0.05]) {
      const b = budgetFrom(snap(Math.round(JUDGE_RESERVE * pct)));
      expect(b.notice).toBeTruthy();
      expect(b.notice).toMatch(/replay|recording/i);
    }
  });

  it('never reports a negative remaining balance', () => {
    const over: CreditSnapshot = {
      character_limit: 131_000,
      character_count: 200_000,
      taken_at: '2026-07-19T04:00:00Z',
    };
    const b = budgetFrom(over);
    expect(b.remaining).toBe(0);
    expect(b.stage).toBe(4);
  });
});
