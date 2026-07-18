/**
 * Creates the five ElevenLabs agents from version-controlled config and writes their IDs
 * to config/agent-ids.json.
 *
 * Idempotent: re-running updates existing agents (matched by tag) rather than creating
 * duplicates. Safe to run repeatedly while tuning personas.
 *
 *   npm run provision           update existing, create missing
 *   npm run provision -- --fresh   delete ours first, then create
 */

import 'dotenv/config';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { loadVertical, loadAllCounterparties } from '../src/lib/config/loader';
import {
  buildEstimatorAgent,
  buildNegotiatorAgent,
  buildCounterpartyAgent,
} from '../src/lib/elevenlabs/agents';
import { ESTIMATOR_TOOLS, NEGOTIATOR_TOOLS } from '../src/lib/elevenlabs/tools';
import { type AgentIds } from '../src/lib/elevenlabs/agent-ids';
import {
  createAgent,
  updateAgent,
  deleteAgent,
  listAgents,
  getSubscription,
} from '../src/lib/elevenlabs/client';

const IDS_PATH = path.resolve(process.cwd(), 'config', 'agent-ids.json');
const VERTICAL = process.env.VERTICAL ?? 'movers';

/** Inject client tools into a payload's prompt block. */
function withTools(payload: ReturnType<typeof buildEstimatorAgent>, tools: unknown[]) {
  const cc = payload.conversation_config as Record<string, any>;
  cc.agent.prompt.tools = tools;
  return payload;
}

async function upsert(
  existing: Map<string, string>,
  key: string,
  payload: unknown,
  label: string,
): Promise<string> {
  const found = existing.get(key);
  if (found) {
    await updateAgent(found, payload);
    console.log(`  updated  ${label.padEnd(28)} ${found}`);
    return found;
  }
  const { agent_id } = await createAgent(payload);
  console.log(`  created  ${label.padEnd(28)} ${agent_id}`);
  return agent_id;
}

async function main() {
  const fresh = process.argv.includes('--fresh');

  const before = await getSubscription();
  console.log(
    `ElevenLabs: tier=${before.tier} used=${before.character_count}/${before.character_limit}\n`,
  );

  const vertical = loadVertical(VERTICAL);
  const counterparties = loadAllCounterparties();
  console.log(
    `Provisioning for vertical "${vertical.vertical}" with ${counterparties.length} counterparties\n`,
  );

  const ours = (await listAgents()).filter((a) => a.tags?.includes('negotiator'));

  if (fresh && ours.length > 0) {
    console.log(`--fresh: deleting ${ours.length} existing agents`);
    for (const a of ours) await deleteAgent(a.agent_id);
    ours.length = 0;
  }

  // Match on our own tags rather than names, so renaming an agent never orphans it.
  const existing = new Map<string, string>();
  for (const a of ours) {
    const tags = a.tags ?? [];
    if (tags.includes('estimator')) existing.set('estimator', a.agent_id);
    else if (tags.includes('caller')) existing.set('negotiator', a.agent_id);
    else {
      const cp = counterparties.find((c) => tags.includes(c.company_id));
      if (cp) existing.set(cp.company_id, a.agent_id);
    }
  }

  const estimatorId = await upsert(
    existing,
    'estimator',
    withTools(buildEstimatorAgent(vertical), ESTIMATOR_TOOLS),
    'Estimator',
  );

  const negotiatorId = await upsert(
    existing,
    'negotiator',
    withTools(buildNegotiatorAgent(vertical, []), NEGOTIATOR_TOOLS),
    'Negotiator',
  );

  const cpIds: Record<string, string> = {};
  for (const cp of counterparties) {
    cpIds[cp.company_id] = await upsert(
      existing,
      cp.company_id,
      buildCounterpartyAgent(cp),
      `${cp.name} (${cp.persona})`,
    );
  }

  const ids: AgentIds = {
    vertical: vertical.vertical,
    estimator: estimatorId,
    negotiator: negotiatorId,
    counterparties: cpIds,
    provisioned_at: new Date().toISOString(),
  };
  writeFileSync(IDS_PATH, JSON.stringify(ids, null, 2) + '\n');

  const after = await getSubscription();
  console.log(`\nWrote ${path.relative(process.cwd(), IDS_PATH)}`);
  console.log(
    `Credits: ${after.character_count} used (provisioning cost ${after.character_count - before.character_count})`,
  );
}

main().catch((err) => {
  console.error('\nPROVISIONING FAILED');
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
