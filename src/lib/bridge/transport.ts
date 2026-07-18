/**
 * The transport boundary.
 *
 * StubTransport ships first so the report UI, eval harness, dashboard and config swap are
 * not blocked behind the riskiest component. WebSocketTransport swaps in with no other
 * change — this interface is the whole reason the integration cliff never happens.
 */

import type { JobSpec } from '@/lib/types/job-spec';
import type { CounterpartyConfig } from '@/lib/types/config';
import type { Quote } from '@/lib/types/quote';

export interface CallContext {
  run_id: string;
  spec: JobSpec;
  counterparty: CounterpartyConfig;
  /**
   * The ablation switch. When false, `get_competing_quotes` returns an EMPTY list, so the
   * negotiator genuinely has no leverage — that is what makes the control arm a control
   * rather than a relabelled copy of the treatment.
   */
  leverage_armed: boolean;
  competing_quote_ids: string[];
}

export interface CallEvent {
  type: 'transcript' | 'status' | 'movement' | 'outcome' | 'error' | 'tool';
  speaker?: 'negotiator' | 'counterparty';
  text?: string;
  at_s: number;
  payload?: unknown;
}

export interface CallTransport {
  readonly name: 'stub' | 'websocket';
  runCall(ctx: CallContext, onEvent: (e: CallEvent) => void): Promise<Quote>;
}

export function newQuoteId(runId: string, companyId: string): string {
  return `q_${runId.replace(/^run_/, '')}_${companyId}`;
}

/** Skeleton quote every transport starts from, so field defaults live in one place. */
export function blankQuote(ctx: CallContext): Quote {
  return {
    quote_id: newQuoteId(ctx.run_id, ctx.counterparty.company_id),
    job_id: ctx.spec.job_id,
    run_id: ctx.run_id,
    company_id: ctx.counterparty.company_id,
    opening_total: null,
    final_total: null,
    binding: false,
    fees: [],
    outcome: null,
    outcome_detail: null,
    red_flags: [],
    movements: [],
    leverage_armed: ctx.leverage_armed,
    transcript_url: null,
    audio_url: null,
    duration_s: null,
    credits_used: null,
  };
}
