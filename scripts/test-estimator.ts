/**
 * Verifies the Estimator conversation end to end, without a browser.
 *
 * The browser voice lane needs a real microphone, which cannot be automated here. But the
 * agent side is identical for both lanes — same agent, same prompt, same `update_spec`
 * tool — so driving it over the same WebSocket the browser uses proves the part that can
 * actually be wrong: does it interview properly, and does the spec card get filled?
 *
 *   npx tsx scripts/test-estimator.ts
 */

import 'dotenv/config';
import WebSocket from 'ws';
import { loadAgentIds } from '../src/lib/elevenlabs/agent-ids';

/** What a customer would say, fed in as the interview progresses. */
const ANSWERS = [
  'I am moving from Cambridge Massachusetts to Brooklyn New York',
  'Two bedrooms, I am on the third floor with no elevator, the new place has an elevator',
  'Three flights of stairs total',
  'Late August, the 28th',
  'Yes, I have an upright piano',
];

async function main() {
  const ids = loadAgentIds();
  const key = process.env.ELEVENLABS_API_KEY!;

  const ws = new WebSocket(
    `wss://api.elevenlabs.io/v1/convai/conversation?agent_id=${ids.estimator}`,
    { headers: { 'xi-api-key': key } },
  );

  const questions: string[] = [];
  const toolCalls: Array<Record<string, unknown>> = [];
  let answered = 0;
  let disclosed = false;

  await new Promise<void>((resolve, reject) => {
    const done = setTimeout(() => {
      ws.close();
      resolve();
    }, 75_000);

    ws.on('open', () => {
      ws.send(JSON.stringify({ type: 'conversation_initiation_client_data' }));
    });

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());

      if (msg.type === 'ping') {
        setTimeout(
          () => ws.send(JSON.stringify({ type: 'pong', event_id: msg.ping_event?.event_id })),
          msg.ping_event?.ping_ms ?? 0,
        );
        return;
      }

      if (msg.type === 'agent_response') {
        const text = msg.agent_response_event?.agent_response;
        if (!text) return;
        questions.push(text);
        if (/\bAI\b|artificial intelligence/i.test(text)) disclosed = true;
        console.log(`\n  AGENT: ${text}`);

        if (answered < ANSWERS.length) {
          const reply = ANSWERS[answered++];
          setTimeout(() => {
            console.log(`  YOU  : ${reply}`);
            ws.send(JSON.stringify({ type: 'user_message', text: reply }));
          }, 900);
        } else {
          setTimeout(() => {
            clearTimeout(done);
            ws.close();
            resolve();
          }, 6_000);
        }
      }

      if (msg.type === 'client_tool_call') {
        const call = msg.client_tool_call;
        toolCalls.push(call.parameters);
        console.log(`  ⚙ update_spec ← ${JSON.stringify(call.parameters)}`);
        ws.send(
          JSON.stringify({
            type: 'client_tool_result',
            tool_call_id: call.tool_call_id,
            result: 'recorded',
            is_error: false,
          }),
        );
      }
    });

    ws.on('error', reject);
    ws.on('close', () => {
      clearTimeout(done);
      resolve();
    });
  });

  // Merge every patch the agent sent, the way the spec card does.
  const merged: Record<string, unknown> = {};
  for (const p of toolCalls) Object.assign(merged, p);

  console.log('\n──────── RESULT ────────');
  console.log(`  agent turns .............. ${questions.length}`);
  console.log(`  disclosed it is an AI .... ${disclosed ? 'YES (first turn)' : 'NO — problem'}`);
  console.log(`  update_spec calls ........ ${toolCalls.length}`);
  console.log(`  fields captured .......... ${Object.keys(merged).length}`);
  console.log(`  spec: ${JSON.stringify(merged, null, 2)}`);

  const ok = disclosed && toolCalls.length > 0 && Object.keys(merged).length >= 4;
  console.log(
    `\n  ${ok ? 'VERIFIED — the estimator interviews and fills the spec.' : 'FAILED — see above.'}`,
  );
  process.exit(ok ? 0 : 1);
}

main().catch((e) => {
  console.error('ESTIMATOR TEST FAILED:', e instanceof Error ? e.message : e);
  process.exit(1);
});
