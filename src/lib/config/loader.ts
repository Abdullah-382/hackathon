/**
 * YAML config loader.
 *
 * Deliberately does NOT import `server-only` (contract A4 exemption): scripts/eval/* runs
 * this under tsx, outside the react-server export condition, where the real package
 * throws.
 */

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import type { VerticalConfig, CounterpartyConfig } from '@/lib/types/config';

const CONFIG_ROOT = path.resolve(process.cwd(), 'config');

/** Counterparty YAML carries a persona prompt that never appears in the typed shape. */
export interface CounterpartyFile extends CounterpartyConfig {
  persona_prompt: string;
}

function readYaml<T>(...segments: string[]): T {
  const file = path.join(CONFIG_ROOT, ...segments);
  return YAML.parse(readFileSync(file, 'utf8')) as T;
}

const REQUIRED_VERTICAL_KEYS = [
  'vertical',
  'job_noun',
  'counterparty_noun',
  'job_spec_fields',
  'required_fields',
  'benchmarks',
  'red_flags',
  'negotiation_levers',
  'fee_taxonomy',
  'interview_questions',
] as const;

export function loadVertical(vertical: string): VerticalConfig {
  const cfg = readYaml<VerticalConfig>('verticals', `${vertical}.yaml`);

  const missing = REQUIRED_VERTICAL_KEYS.filter((k) => cfg[k] === undefined);
  if (missing.length > 0) {
    throw new Error(`verticals/${vertical}.yaml is missing: ${missing.join(', ')}`);
  }
  if (cfg.vertical !== vertical) {
    throw new Error(
      `verticals/${vertical}.yaml declares vertical "${cfg.vertical}" — filename and field must agree`,
    );
  }
  const unknownRequired = cfg.required_fields.filter((f) => !cfg.job_spec_fields.includes(f));
  if (unknownRequired.length > 0) {
    throw new Error(
      `verticals/${vertical}.yaml: required_fields not present in job_spec_fields: ${unknownRequired.join(', ')}`,
    );
  }
  return cfg;
}

export function listVerticals(): string[] {
  return readdirSync(path.join(CONFIG_ROOT, 'verticals'))
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => f.replace(/\.yaml$/, ''))
    .sort();
}

export function loadCounterparty(companyId: string): CounterpartyFile {
  const cfg = readYaml<CounterpartyFile>('counterparties', `${companyId}.yaml`);

  if (cfg.company_id !== companyId) {
    throw new Error(
      `counterparties/${companyId}.yaml declares company_id "${cfg.company_id}" — filename and field must agree`,
    );
  }
  if (!cfg.persona_prompt || cfg.persona_prompt.trim().length < 50) {
    throw new Error(`counterparties/${companyId}.yaml has no usable persona_prompt`);
  }
  if (cfg.hidden_reservation_price > cfg.opening_quote) {
    throw new Error(
      `counterparties/${companyId}.yaml: reservation price ${cfg.hidden_reservation_price} exceeds opening ${cfg.opening_quote}`,
    );
  }
  return cfg;
}

export function listCounterpartyIds(): string[] {
  return readdirSync(path.join(CONFIG_ROOT, 'counterparties'))
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => f.replace(/\.yaml$/, ''))
    .sort();
}

export function loadAllCounterparties(): CounterpartyFile[] {
  return listCounterpartyIds().map(loadCounterparty);
}
