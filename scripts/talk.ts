/**
 * Talk to the Estimator from your terminal, back and forth.
 *
 * The browser voice lane needs a microphone; this needs only a keyboard. Same agent,
 * same questions, same `update_spec` tool — you type, it answers, and you watch the job
 * spec assemble on the right of your screen exactly as a judge would see the spec card
 * fill.
 *
 *   npx tsx scripts/talk.ts
 *
 * Type your answers. `spec` prints the collected fields, `quit` leaves.
 */

import 'dotenv/config';
import WebSocket from 'ws';
import { createInterface } from 'node:readline';
import { loadAgentIds } from '../src/lib/elevenlabs/agent-ids';

const ids = loadAgentIds();
const key = process.env.ELEVENLABS_API_KEY;
if (!key) throw new Error('ELEVENLABS_API_KEY is not set');

const rl = createInterface({ input: process.stdin, output: process.stdout });
const spec: Record<string, unknown> = {};

const ws = new WebSocket(
  `wss://api.elevenlabs.io/v1/convai/conversation?agent_id=${ids.estimator}`,
  { headers: { 'xi-api-key': key } },
);

let closed = false;

function prompt() {
  if (closed) return;
  rl.question('\x1b[2m  you › \x1b[0m', (line) => {
    const text = line.trim();
    if (!text) return prompt();
    if (text === 'quit' || text === 'exit') return shutdown();
    if (text === 'spec') {
      console.log('\x1b[36m%s\x1b[0m', JSON.stringify(spec, null, 2));
      return prompt();
    }
    ws.send(JSON.stringify({ type: 'user_message', text }));
  });
}

function shutdown() {
  if (closed) return;
  closed = true;
  console.log('\n\x1b[2m── collected spec ──\x1b[0m');
  console.log(JSON.stringify(spec, null, 2));
  ws.close();
  rl.close();
  process.exit(0);
}

ws.on('open', () => {
  console.log('\x1b[2mconnected — the estimator speaks first. Type to reply.\x1b[0m\n');
  ws.send(JSON.stringify({ type: 'conversation_initiation_client_data' }));
});

ws.on('message', (raw) => {
  const msg = JSON.parse(raw.toString());

  switch (msg.type) {
    case 'ping':
      setTimeout(
        () => ws.send(JSON.stringify({ type: 'pong', event_id: msg.ping_event?.event_id })),
        msg.ping_event?.ping_ms ?? 0,
      );
      break;

    case 'agent_response': {
      const text = msg.agent_response_event?.agent_response;
      if (text) {
        console.log(`\x1b[31m  agent ›\x1b[0m ${text}`);
        prompt();
      }
      break;
    }

    case 'client_tool_call': {
      const call = msg.client_tool_call;
      if (call.tool_name === 'update_spec') {
        Object.assign(spec, call.parameters);
        console.log(
          `\x1b[33m  ⚙ recorded:\x1b[0m ${Object.entries(call.parameters)
            .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
            .join('  ')}`,
        );
      }
      ws.send(
        JSON.stringify({
          type: 'client_tool_result',
          tool_call_id: call.tool_call_id,
          result: 'recorded',
          is_error: false,
        }),
      );
      break;
    }

    default:
      break;
  }
});

ws.on('close', shutdown);
ws.on('error', (e) => {
  console.error('connection error:', e.message);
  shutdown();
});

process.on('SIGINT', shutdown);
