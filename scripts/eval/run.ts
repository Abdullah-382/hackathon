/**
 * Eval harness.
 *
 * Runs paired negotiations (armed + control) and scores them against the ground truth we
 * authored, then writes config/eval-results.json for the README and the report page.
 *
 *   npx tsx scripts/eval/run.ts               score whatever runs already exist
 *   npx tsx scripts/eval/run.ts --pairs 2     run 2 more armed/control pairs first
 *   npx tsx scripts/eval/run.ts --stub        pairs on the stub transport, no credits
 *
 * Run count is sized to the REMAINING credit budget at execution time, never a hardcoded
 * number — an eval that exhausts the account before judging is worse than a smaller one.
 */

import 'dotenv/config';
import { writeFileSync } from 'node:fs';
import { loadAllCounterparties } from '../../src/lib/config/loader';
import { runNegotiation, StubTransport, orderCounterparties } from '../../src/lib/bridge/index';
import { getSubscription } from '../../src/lib/elevenlabs/client';
import { AUTONOMOUS_CEILING } from '../../src/lib/types/credits';
import { demoSpec } from '../demo-spec';
import { scoreRuns, renderScorecard } from './score';
import {
  saveJobSpec,
  createRun,
  setRunStatus,
  saveQuote,
  appendTranscript,
} from '../../src/lib/quotes/store';
import { db } from '../../src/lib/quotes/store';

/** Roughly what one 3-call run costs, from config/credit-burn.json observations. */
const CREDITS_PER_RUN = 2400;

function arg(flag: string, fallback: number): number {
  const i = process.argv.indexOf(flag);
  return i !== -1 ? Number(process.argv[i + 1] ?? fallback) : fallback;
}

/**
 * Runs made before the negotiator prompt gained its mandatory PHASE 2.
 *
 * Those runs gathered quotes and hung up without ever calling `get_competing_quotes`, so
 * including them would drag the armed mean down and understate what the agent does now.
 * Excluding them is the honest choice, but it must be VISIBLE — the scorecard reports how
 * many were dropped and why, rather than quietly filtering.
 */
const PRE_FIX_RUNS = new Set(['run_demo_armed', 'run_measure', 'run_stub_check']);

async function existingRunIds(): Promise<{ ids: string[]; dropped: string[] }> {
  const { data } = await db()
    .from('runs')
    .select('run_id')
    .eq('status', 'complete')
    .order('started_at', { ascending: false })
    .limit(40);

  const all = (data ?? []).map((r: { run_id: string }) => r.run_id);
  return {
    ids: all.filter((id: string) => !PRE_FIX_RUNS.has(id)),
    dropped: all.filter((id: string) => PRE_FIX_RUNS.has(id)),
  };
}

async function runPair(index: number, stub: boolean): Promise<string[]> {
  const counterparties = orderCounterparties(loadAllCounterparties());
  const spec = demoSpec(`job_eval_${index}`);
  await saveJobSpec(spec);

  const ids: string[] = [];

  for (const armed of [true, false]) {
    const runId = `run_eval${index}_${armed ? 'armed' : 'control'}`;
    await createRun({
      run_id: runId,
      job_id: spec.job_id,
      mode: stub ? 'replay' : 'live',
      degradation_stage: 1,
      calls: counterparties.map((cp) => ({
        company_id: cp.company_id,
        company_name: cp.name,
        persona: cp.persona,
        status: 'waiting' as const,
        current_total: null,
        quote_id: null,
      })),
    });
    await setRunStatus(runId, 'calling');

    process.stdout.write(`  pair ${index} ${armed ? 'armed  ' : 'control'} `);

    await runNegotiation({
      runId,
      spec,
      counterparties,
      leverageArmed: armed,
      transport: stub ? new StubTransport() : undefined,
      onEvent: (companyId, e) => {
        if (e.type === 'transcript' && e.speaker && e.text) {
          void appendTranscript({
            run_id: runId,
            company_id: companyId,
            speaker: e.speaker,
            text: e.text,
            at_s: e.at_s,
          }).catch(() => undefined);
        }
      },
      onQuote: async (q) => {
        await saveQuote(q);
        process.stdout.write(q.movements.some((m) => m.to < m.from) ? '↓' : '·');
      },
    });

    await setRunStatus(runId, 'complete', true);
    ids.push(runId);
    process.stdout.write('\n');
  }

  return ids;
}

async function main() {
  const stub = process.argv.includes('--stub');
  let pairs = arg('--pairs', 0);

  if (pairs > 0 && !stub) {
    const sub = await getSubscription();
    const budget = AUTONOMOUS_CEILING - sub.character_count;
    const affordable = Math.max(0, Math.floor(budget / (CREDITS_PER_RUN * 2)));

    if (affordable < pairs) {
      console.log(
        `Budget allows ${affordable} pair(s), not ${pairs}. ` +
          `${budget} credits left under the ${AUTONOMOUS_CEILING} ceiling. ` +
          `Running ${affordable} — reporting what was dropped rather than silently truncating.`,
      );
      pairs = affordable;
    }
    console.log(`credits: ${sub.character_count}/${sub.character_limit}, running ${pairs} pair(s)\n`);
  }

  for (let i = 1; i <= pairs; i += 1) await runPair(i, stub);

  const { ids, dropped } = await existingRunIds();
  const { scores, card } = await scoreRuns(ids);

  console.log('\n' + renderScorecard(card) + '\n');
  if (dropped.length > 0) {
    console.log(
      `Excluded ${dropped.length} run(s) made before the negotiator prompt required a\n` +
        `negotiation phase — they never called get_competing_quotes: ${dropped.join(', ')}\n`,
    );
  }

  writeFileSync(
    'config/eval-results.json',
    JSON.stringify({ generated_at: new Date().toISOString(), card, scores }, null, 2) + '\n',
  );
  console.log('Wrote config/eval-results.json');
}

main().catch((e) => {
  console.error('EVAL FAILED:', e instanceof Error ? e.message : e);
  process.exit(1);
});
