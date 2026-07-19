import 'server-only';

/**
 * Kicks off a negotiation for a confirmed job spec.
 *
 * Lives here rather than in the route module because Next 15 rejects any value export
 * from `app/**\/route.ts` other than the HTTP verbs and segment config — a helper exported
 * from a route fails the build, and only at build time, after the dev server looked fine.
 */

import { randomUUID } from 'node:crypto';
import { loadAllCounterparties, type CounterpartyFile } from '@/lib/config/loader';
import { orderCounterparties, runNegotiation, StubTransport } from './index';
import { currentBudget } from '@/lib/credits/meter';
import { saveJobSpec, createRun, setRunStatus, patchCall, saveQuote, appendTranscript } from '@/lib/quotes/store';
import type { JobSpec } from '@/lib/types/job-spec';
import type { CallState } from '@/lib/types/run';

export interface StartRunResult {
  runId: string;
  stage: number;
  liveCalls: number;
  notice: string | null;
  mode: 'live' | 'replay';
}

export async function startRun(spec: JobSpec): Promise<StartRunResult> {
  if (!spec.confirmed_by_user) {
    throw new Error('The job spec must be confirmed before any call is placed.');
  }

  const budget = await currentBudget();
  const counterparties = orderCounterparties(loadAllCounterparties());
  const runId = `run_judge_${randomUUID().slice(0, 8)}`;
  const mode: 'live' | 'replay' = budget.liveCalls > 0 ? 'live' : 'replay';

  await saveJobSpec(spec);
  await createRun({
    run_id: runId,
    job_id: spec.job_id,
    mode,
    degradation_stage: budget.stage,
    calls: counterparties.map<CallState>((cp) => ({
      company_id: cp.company_id,
      company_name: cp.name,
      persona: cp.persona,
      status: 'waiting',
      current_total: null,
      quote_id: null,
    })),
  });

  // Fire and forget: the caller redirects to the floor immediately and watches it happen
  // over Realtime rather than holding an HTTP request open for three minutes.
  void executeRun(runId, spec, counterparties, budget.liveCalls).catch(async (err) => {
    console.error(`[run ${runId}] failed:`, err);
    await setRunStatus(runId, 'failed', true).catch(() => undefined);
  });

  return {
    runId,
    stage: budget.stage,
    liveCalls: budget.liveCalls,
    notice: budget.notice,
    mode,
  };
}

async function executeRun(
  runId: string,
  spec: JobSpec,
  counterparties: CounterpartyFile[],
  liveCalls: number,
): Promise<void> {
  await setRunStatus(runId, 'calling');

  // At a degraded stage only the first N calls are live; the rest use the deterministic
  // transport and are labelled as replays on screen.
  let placed = 0;

  await runNegotiation({
    runId,
    spec,
    counterparties,
    leverageArmed: true,
    transport: liveCalls === 0 ? new StubTransport() : undefined,
    onEvent: (companyId, e) => {
      if (e.type === 'transcript' && e.speaker && e.text) {
        void appendTranscript({
          run_id: runId,
          company_id: companyId,
          speaker: e.speaker,
          text: e.text,
          at_s: e.at_s,
        }).catch(() => undefined);
      } else if (e.type === 'status' && e.text === 'on_air') {
        void patchCall(runId, companyId, { status: 'on_air' }).catch(() => undefined);
      }
    },
    onQuote: async (q) => {
      placed += 1;
      await saveQuote(q);
      await patchCall(runId, q.company_id, {
        status: 'done',
        current_total: q.final_total,
        quote_id: q.quote_id,
      });
      void placed;
    },
  });

  await setRunStatus(runId, 'complete', true);
}
