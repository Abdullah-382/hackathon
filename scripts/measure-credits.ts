/**
 * HOUR-1 TASK 1 — measure what a negotiation actually costs.
 *
 * Every credit-budget number in the spec is currently an estimate. This replaces them
 * with a measurement: read character_count, run one real short negotiation, read it
 * again.
 *
 *   npx tsx scripts/measure-credits.ts [companyId]
 */

import 'dotenv/config';
import { writeFileSync } from 'node:fs';
import { getSubscription } from '../src/lib/elevenlabs/client';
import { loadVertical, loadCounterparty } from '../src/lib/config/loader';
import { loadAgentIds } from '../src/lib/elevenlabs/agent-ids';
import { WebSocketTransport } from '../src/lib/bridge/websocket';
import { emptyJobSpec, type JobSpec } from '../src/lib/types/job-spec';
import { AUTONOMOUS_CEILING } from '../src/lib/types/credits';

function shortJob(): JobSpec {
  const s = emptyJobSpec('job_measure', 'movers');
  s.origin = { city: 'Cambridge', state: 'MA', floor: 3, elevator: false };
  s.destination = { city: 'Brooklyn', state: 'NY', floor: 1, elevator: true };
  s.distance_mi = 215;
  s.bedrooms = 2;
  s.stairs_flights = 3;
  s.long_carry_ft = 120;
  s.large_items = ['upright piano'];
  s.date = '2026-08-28';
  s.confirmed_by_user = true;
  return s;
}

async function main() {
  const companyId = process.argv[2] ?? 'redline';
  const ids = loadAgentIds();
  const vertical = loadVertical('movers');
  const cp = loadCounterparty(companyId);

  const before = await getSubscription();
  console.log(`BEFORE  used=${before.character_count} / ${before.character_limit}`);

  if (before.character_count >= AUTONOMOUS_CEILING) {
    console.error(`\nSTOP: at or past the ${AUTONOMOUS_CEILING} autonomous ceiling.`);
    process.exit(1);
  }

  const transport = new WebSocketTransport({
    negotiatorAgentId: ids.negotiator,
    counterpartyAgentIds: ids.counterparties,
    // Deliberately short: we want a cost-per-minute figure, not a full negotiation.
    maxCallMs: 75_000,
  });

  const t0 = Date.now();
  let lines = 0;

  const quote = await transport.runCall(
    {
      run_id: 'run_measure',
      spec: shortJob(),
      counterparty: cp,
      leverage_armed: false,
      competing_quote_ids: [],
    },
    (e) => {
      if (e.type === 'transcript') {
        lines += 1;
        console.log(`  [${String(e.at_s).padStart(5)}s] ${e.speaker}: ${e.text}`);
      } else if (e.type === 'tool') {
        console.log(`  [${String(e.at_s).padStart(5)}s] TOOL ${e.text}`);
      } else if (e.type === 'status' || e.type === 'error') {
        console.log(`  [${String(e.at_s).padStart(5)}s] ${e.type}: ${e.text}`);
      }
    },
  );

  const wallSeconds = (Date.now() - t0) / 1000;
  // Credit reporting lags the call by a few seconds.
  await new Promise((r) => setTimeout(r, 8_000));
  const after = await getSubscription();

  const spent = after.character_count - before.character_count;
  const perMinute = wallSeconds > 0 ? (spent / wallSeconds) * 60 : 0;
  const fullNegotiation = perMinute * 3;
  const threeCallRun = fullNegotiation * 3;

  const report = {
    measured_at: new Date().toISOString(),
    company_id: companyId,
    wall_seconds: Number(wallSeconds.toFixed(1)),
    transcript_lines: lines,
    credits_spent: spent,
    credits_per_minute: Math.round(perMinute),
    est_full_negotiation_3min: Math.round(fullNegotiation),
    est_three_call_run: Math.round(threeCallRun),
    balance_after: after.character_count,
    limit: after.character_limit,
    outcome: quote.outcome,
    final_total: quote.final_total,
    fees_found: quote.fees.length,
  };

  console.log('\n───────── CREDIT BURN ─────────');
  console.log(`  call length ............ ${report.wall_seconds}s (${lines} turns)`);
  console.log(`  credits spent .......... ${spent}`);
  console.log(`  per minute ............. ${report.credits_per_minute}`);
  console.log(`  est. 3-min negotiation . ${report.est_full_negotiation_3min}`);
  console.log(`  est. 3-call run ........ ${report.est_three_call_run}`);
  console.log(`  balance ................ ${after.character_count} / ${after.character_limit}`);
  if (report.est_three_call_run > 0) {
    console.log(
      `  runs left in 70k ceiling ${Math.floor((AUTONOMOUS_CEILING - after.character_count) / report.est_three_call_run)}`,
    );
  }
  console.log(`  outcome ................ ${quote.outcome} @ ${quote.final_total ?? 'n/a'}`);

  writeFileSync('config/credit-burn.json', JSON.stringify(report, null, 2) + '\n');
  console.log('\nWrote config/credit-burn.json');
}

main().catch((e) => {
  console.error('MEASUREMENT FAILED:', e instanceof Error ? e.message : e);
  process.exit(1);
});
