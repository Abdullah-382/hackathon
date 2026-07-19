/**
 * Verifies INTERJECT against a live call.
 *
 * The design spec flagged this as the least-certain mechanism in the whole build: does a
 * contextual update actually reach a mid-turn agent and get used in its NEXT turn, rather
 * than being dropped or surfacing three turns later?
 *
 * This answers it empirically instead of assuming. It starts one real negotiation, waits
 * for the conversation to be underway, injects something the agent could not possibly
 * have been scripted with, and reports how many turns passed before it was used.
 *
 *   npx tsx scripts/test-interject.ts
 */

import 'dotenv/config';
import { loadCounterparty } from '../src/lib/config/loader';
import { loadAgentIds } from '../src/lib/elevenlabs/agent-ids';
import { WebSocketTransport } from '../src/lib/bridge/websocket';
import { interject } from '../src/lib/bridge/sessions';
import { demoSpec } from './demo-spec';

/** Deliberately specific and unguessable — a scripted agent could not produce this. */
const PROBE = 'ask whether they are insured for an antique grandfather clock';
const PROBE_WORDS = ['grandfather', 'clock', 'antique'];

const RUN_ID = 'run_interject_test';
const FIRE_AFTER_MS = 18_000;

async function main() {
  const ids = loadAgentIds();
  const cp = loadCounterparty('redline');

  const transport = new WebSocketTransport({
    negotiatorAgentId: ids.negotiator,
    counterpartyAgentIds: ids.counterparties,
    maxCallMs: 95_000,
  });

  let firedAtTurn: number | null = null;
  let usedAtTurn: number | null = null;
  let turns = 0;
  let fired = false;

  const timer = setTimeout(() => {
    const result = interject(RUN_ID, PROBE);
    fired = true;
    firedAtTurn = turns;
    console.log(
      `\n  ⟶ INTERJECTED after turn ${turns}: "${PROBE}"  ` +
        `(${result.ok ? `accepted, ${result.remaining} left` : `REJECTED: ${result.reason}`})\n`,
    );
  }, FIRE_AFTER_MS);

  console.log(`Calling ${cp.name}. Interjecting at ${FIRE_AFTER_MS / 1000}s.\n`);

  await transport.runCall(
    {
      run_id: RUN_ID,
      spec: demoSpec('job_interject_test'),
      counterparty: cp,
      leverage_armed: false,
      competing_quote_ids: [],
    },
    (e) => {
      if (e.type === 'transcript' && e.text) {
        turns += 1;
        const lower = e.text.toLowerCase();
        const usesProbe = PROBE_WORDS.some((w) => lower.includes(w));

        if (fired && usesProbe && usedAtTurn === null && e.speaker === 'negotiator') {
          usedAtTurn = turns;
          console.log(`  ★ NEGOTIATOR USED IT (turn ${turns}, ${turns - (firedAtTurn ?? 0)} turns later)`);
        }
        console.log(`  [${String(e.at_s).padStart(5)}s] ${e.speaker}: ${e.text.slice(0, 150)}`);
      } else if (e.type === 'status' || e.type === 'error') {
        console.log(`  [${String(e.at_s).padStart(5)}s] ${e.type}: ${e.text}`);
      } else if (e.type === 'tool') {
        console.log(`  [${String(e.at_s).padStart(5)}s] tool: ${e.text}`);
      }
    },
  );

  clearTimeout(timer);

  console.log('\n──────── RESULT ────────');
  if (usedAtTurn !== null) {
    const lag = usedAtTurn - (firedAtTurn ?? 0);
    console.log(`  VERIFIED. The agent used the interjection ${lag} turn(s) after it was sent.`);
    console.log(
      lag <= 2
        ? '  Free-text INTERJECT is reliable. Ship it as designed.'
        : '  Landed late. Usable, but warn the judge it takes a couple of turns.',
    );
  } else {
    console.log('  NOT USED. The agent never mentioned the probe.');
    console.log('  Fall back to the preset chip row through the same mechanism.');
  }
}

main().catch((e) => {
  console.error('INTERJECT TEST FAILED:', e instanceof Error ? e.message : e);
  process.exit(1);
});
