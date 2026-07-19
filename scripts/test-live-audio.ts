/**
 * Proves the live audio stream actually carries the negotiation.
 *
 * Starts a real call, subscribes to the same broadcast channel the browser SSE endpoint
 * reads from, and reports how many frames and how many seconds of audio arrive from each
 * side WHILE the call is in progress. If this is silent, the browser is silent.
 *
 *   npx tsx scripts/test-live-audio.ts
 */

import 'dotenv/config';
import { loadCounterparty } from '../src/lib/config/loader';
import { loadAgentIds } from '../src/lib/elevenlabs/agent-ids';
import { WebSocketTransport } from '../src/lib/bridge/websocket';
import { subscribe } from '../src/lib/bridge/broadcast';
import { demoSpec } from './demo-spec';

const RUN_ID = 'run_live_audio_test';

async function main() {
  const ids = loadAgentIds();
  const cp = loadCounterparty('redline');

  const frames = { negotiator: 0, counterparty: 0 };
  const bytes = { negotiator: 0, counterparty: 0 };
  let first: number | null = null;

  // Exactly what the SSE route does.
  const unsubscribe = subscribe(RUN_ID, (frame) => {
    frames[frame.side] += 1;
    bytes[frame.side] += Buffer.from(frame.audio, 'base64').length;
    if (first === null) {
      first = Date.now();
      console.log(`  first frame at ${frame.at_s}s from ${frame.side}`);
    }
  });

  const transport = new WebSocketTransport({
    negotiatorAgentId: ids.negotiator,
    counterpartyAgentIds: ids.counterparties,
    maxCallMs: 55_000,
  });

  console.log(`Calling ${cp.name}, listening on the broadcast channel…\n`);

  await transport.runCall(
    {
      run_id: RUN_ID,
      spec: demoSpec('job_live_audio_test'),
      counterparty: cp,
      leverage_armed: false,
      competing_quote_ids: [],
    },
    (e) => {
      if (e.type === 'transcript' && e.text) {
        console.log(`  [${String(e.at_s).padStart(5)}s] ${e.speaker}: ${e.text.slice(0, 90)}`);
      }
    },
  );

  unsubscribe();

  const secs = (b: number) => (b / 2 / 16_000).toFixed(1);

  console.log('\n──────── LIVE STREAM ────────');
  console.log(`  negotiator ..... ${frames.negotiator} frames, ${secs(bytes.negotiator)}s audio`);
  console.log(`  counterparty ... ${frames.counterparty} frames, ${secs(bytes.counterparty)}s audio`);

  const ok = frames.negotiator > 0 && frames.counterparty > 0;
  console.log(
    ok
      ? '\n  VERIFIED — both sides stream live. The browser will hear the negotiation.'
      : '\n  FAILED — one or both sides produced no live frames.',
  );
  process.exit(ok ? 0 : 1);
}

main().catch((e) => {
  console.error('LIVE AUDIO TEST FAILED:', e instanceof Error ? e.message : e);
  process.exit(1);
});
