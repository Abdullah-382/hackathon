/**
 * Reads the provisioned agent ids.
 *
 * Deliberately a separate module from scripts/provision-agents.ts: importing that script
 * for this function re-ran the whole provisioning routine as an import side effect, which
 * silently corrupted the first credit measurement.
 */

import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

export interface AgentIds {
  vertical: string;
  estimator: string;
  negotiator: string;
  counterparties: Record<string, string>;
  provisioned_at: string;
}

const IDS_PATH = path.resolve(process.cwd(), 'config', 'agent-ids.json');

export function agentIdsPath(): string {
  return IDS_PATH;
}

export function agentIdsExist(): boolean {
  return existsSync(IDS_PATH);
}

export function loadAgentIds(): AgentIds {
  if (!existsSync(IDS_PATH)) {
    throw new Error('config/agent-ids.json not found — run `npm run provision` first');
  }
  const ids = JSON.parse(readFileSync(IDS_PATH, 'utf8')) as AgentIds;

  if (!ids.negotiator || !ids.estimator) {
    throw new Error('config/agent-ids.json is missing estimator or negotiator');
  }
  if (Object.keys(ids.counterparties ?? {}).length === 0) {
    throw new Error('config/agent-ids.json has no counterparties');
  }
  return ids;
}
