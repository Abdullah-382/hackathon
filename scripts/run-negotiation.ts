/**
 * Runs one full negotiation — three calls in sequence — and persists everything.
 *
 *   npx tsx scripts/run-negotiation.ts                 live, leverage armed
 *   npx tsx scripts/run-negotiation.ts --control       live, control arm (no leverage)
 *   npx tsx scripts/run-negotiation.ts --stub          stub transport, no credits
 *   npx tsx scripts/run-negotiation.ts --run-id run_x  fixed id
 */

import 'dotenv/config';
import { loadVertical, loadAllCounterparties } from '../src/lib/config/loader';
import { runNegotiation, StubTransport, orderCounterparties } from '../src/lib/bridge/index';
import { emptyJobSpec, type JobSpec } from '../src/lib/types/job-spec';
import { getSubscription } from '../src/lib/elevenlabs/client';
import { AUTONOMOUS_CEILING } from '../src/lib/types/credits';
import {
  saveJobSpec,
  createRun,
  setRunStatus,
  patchCall,
  saveQuote,
  appendTranscript,
  recordCredits,
} from '../src/lib/quotes/store';

const DEMO_JOB_ID = 'job_cambridge_brooklyn';

export function demoSpec(jobId = DEMO_JOB_ID): JobSpec {
  const s = emptyJobSpec(jobId, 'movers');
  s.origin = { city: 'Cambridge', state: 'MA', floor: 3, elevator: false };
  s.destination = { city: 'Brooklyn', state: 'NY', floor: 1, elevator: true };
  s.distance_mi = 215;
  s.bedrooms = 2;
  s.stairs_flights = 3;
  s.long_carry_ft = 120;
  s.large_items = ['upright piano'];
  s.parking = 'street, no permit';
  s.date = '2026-08-28';
  s.walk_away_ceiling = 3200;
  s.field_provenance = {
    origin: 'speech',
    destination: 'speech',
    bedrooms: 'speech',
    stairs_flights: 'speech',
    large_items: 'speech',
    distance_mi: 'document',
    long_carry_ft: 'document',
    parking: 'document',
    date: 'speech',
  };
  s.confirmed_by_user = true;
  s.confirmed_at = new Date().toISOString();
  return s;
}

function arg(flag: string): string | null {
  const i = process.argv.indexOf(flag);
  return i !== -1 ? (process.argv[i + 1] ?? null) : null;
}

async function main() {
  const control = process.argv.includes('--control');
  const stub = process.argv.includes('--stub');
  const armed = !control;

  const runId = arg('--run-id') ?? `run_${control ? 'control' : 'armed'}_${Date.now().toString(36)}`;
  const vertical = loadVertical('movers');
  const counterparties = orderCounterparties(loadAllCounterparties());
  const spec = demoSpec();

  let before = 0;
  if (!stub) {
    const sub = await getSubscription();
    before = sub.character_count;
    if (before >= AUTONOMOUS_CEILING) {
      console.error(`STOP: ${before} is at or past the ${AUTONOMOUS_CEILING} ceiling.`);
      process.exit(1);
    }
    console.log(`credits before: ${before} / ${sub.character_limit}`);
  }

  console.log(
    `\nRUN ${runId}  [${armed ? 'LEVERAGE ARMED' : 'CONTROL — no leverage'}]  ${stub ? 'stub' : 'live'}`,
  );
  console.log(`vertical=${vertical.vertical}  order=${counterparties.map((c) => c.company_id).join(' → ')}\n`);

  await saveJobSpec(spec);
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

  const pending: Promise<unknown>[] = [];

  const result = await runNegotiation({
    runId,
    spec,
    counterparties,
    leverageArmed: armed,
    transport: stub ? new StubTransport() : undefined,
    onEvent: (companyId, e) => {
      if (e.type === 'transcript' && e.speaker && e.text) {
        console.log(`  [${String(e.at_s).padStart(6)}s] ${companyId}/${e.speaker}: ${e.text}`);
        pending.push(
          appendTranscript({
            run_id: runId,
            company_id: companyId,
            speaker: e.speaker,
            text: e.text,
            at_s: e.at_s,
          }).catch(() => undefined),
        );
      } else if (e.type === 'movement') {
        const m = e.payload as { from: number; to: number; trigger: string };
        console.log(`  [${String(e.at_s).padStart(6)}s] ${companyId}  PRICE MOVED ${m.from} → ${m.to}  (${m.trigger})`);
      } else if (e.type === 'tool') {
        console.log(`  [${String(e.at_s).padStart(6)}s] ${companyId}  tool:${e.text}`);
      } else if (e.type === 'status' || e.type === 'error') {
        console.log(`  [${String(e.at_s).padStart(6)}s] ${companyId}  ${e.type}: ${e.text}`);
        if (e.text === 'on_air') {
          pending.push(patchCall(runId, companyId, { status: 'on_air' }).catch(() => undefined));
        }
      }
    },
    onQuote: async (q) => {
      await saveQuote(q);
      await patchCall(runId, q.company_id, {
        status: 'done',
        current_total: q.final_total,
        quote_id: q.quote_id,
      });
      console.log(
        `  ✓ ${q.company_id}: ${q.outcome} @ ${q.final_total ?? 'n/a'}  fees=${q.fees.length}  movements=${q.movements.length}  flags=${q.red_flags.length}\n`,
      );
    },
  });

  await Promise.allSettled(pending);
  await setRunStatus(runId, 'complete', true);

  if (!stub) {
    await new Promise((r) => setTimeout(r, 10_000));
    const sub = await getSubscription();
    const spent = sub.character_count - before;
    await recordCredits({
      bucket: 'development',
      label: `run ${runId}`,
      delta: spent,
      run_id: runId,
    }).catch(() => undefined);
    console.log(`credits after: ${sub.character_count} (this run: ~${spent})`);
  }

  console.log('\n─── SUMMARY ───');
  for (const q of result.quotes) {
    const moved = q.movements.length > 0 ? `${q.opening_total} → ${q.final_total}` : 'no movement';
    console.log(
      `  ${q.company_id.padEnd(9)} ${String(q.outcome).padEnd(9)} ${moved.padEnd(18)} fees=${q.fees.length} flags=${q.red_flags.map((f) => f.id).join(',') || '-'}`,
    );
  }
  console.log(`\nrun_id: ${runId}`);
}

main().catch((e) => {
  console.error('RUN FAILED:', e instanceof Error ? e.message : e);
  process.exit(1);
});
