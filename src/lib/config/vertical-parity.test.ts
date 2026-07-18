import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { loadVertical, listVerticals } from './loader';
import { buildEstimatorPrompt, buildNegotiatorPrompt } from '@/lib/elevenlabs/agents';
import { benchmarkFor, redFlagsFor } from '@/lib/quotes/benchmarks';
import { emptyJobSpec } from '@/lib/types/job-spec';
import type { Quote } from '@/lib/types/quote';

/**
 * Proves the config-not-code requirement rather than asserting it.
 *
 * Challenge brief p3: "switching your system from movers to auto body shops should mean
 * swapping a config file, not rewriting your agents."
 */

const VERTICALS = listVerticals();

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return walk(full);
    return /\.(ts|tsx)$/.test(full) && !/\.test\.tsx?$/.test(full) ? [full] : [];
  });
}

describe('both verticals load and validate', () => {
  it('ships more than one vertical, or the swap claim is empty', () => {
    expect(VERTICALS.length).toBeGreaterThanOrEqual(2);
    expect(VERTICALS).toContain('movers');
    expect(VERTICALS).toContain('auto-repair');
  });

  it.each(VERTICALS)('%s produces a valid config', (name) => {
    const cfg = loadVertical(name);
    expect(cfg.vertical).toBe(name);
    expect(cfg.interview_questions.length).toBeGreaterThanOrEqual(3);
    expect(cfg.fee_taxonomy.length).toBeGreaterThan(0);
    expect(cfg.red_flags.length).toBeGreaterThan(0);
    expect(cfg.negotiation_levers).toContain('cite_competing_quote');
    for (const f of cfg.required_fields) expect(cfg.job_spec_fields).toContain(f);
  });

  it.each(VERTICALS)('%s builds working agent prompts', (name) => {
    const cfg = loadVertical(name);

    const estimator = buildEstimatorPrompt(cfg);
    for (const q of cfg.interview_questions) expect(estimator).toContain(q);
    expect(estimator).toContain(cfg.job_noun);

    const negotiator = buildNegotiatorPrompt(cfg);
    expect(negotiator).toContain(cfg.counterparty_noun);
    for (const fee of cfg.fee_taxonomy) expect(negotiator).toContain(fee);
    // The honesty constraint must survive every vertical.
    expect(negotiator).toMatch(/NEVER state a competitor price that this tool did not return/);
  });

  it.each(VERTICALS)('%s prices a job and evaluates its own red flags', (name) => {
    const cfg = loadVertical(name);
    const spec = emptyJobSpec('job_parity', name);
    spec.distance_mi = 40;
    spec.bedrooms = 2;

    const benchmark = benchmarkFor(spec, cfg);
    expect(benchmark).toBeGreaterThan(0);

    const lowball: Quote = {
      quote_id: 'q_parity',
      job_id: 'job_parity',
      run_id: 'run_parity',
      company_id: 'x',
      opening_total: Math.round(benchmark * 0.4),
      final_total: Math.round(benchmark * 0.4),
      binding: false,
      fees: [],
      outcome: 'quote',
      outcome_detail: null,
      red_flags: [],
      movements: [],
      leverage_armed: true,
      transcript_url: null,
      audio_url: null,
      duration_s: 60,
      credits_used: null,
    };

    const flags = redFlagsFor(lowball, spec, cfg);
    expect(flags.map((f) => f.id)).toContain('lowball');
  });
});

describe('no vertical-specific logic leaked into code', () => {
  const sources = walk(path.resolve(process.cwd(), 'src'));

  it('no source file branches on a vertical name', () => {
    const offenders: string[] = [];
    for (const file of sources) {
      const text = readFileSync(file, 'utf8');
      // A conditional keyed on a vertical name is exactly what the brief forbids.
      if (/(===|!==)\s*['"](movers|auto-repair)['"]/.test(text)) {
        offenders.push(path.relative(process.cwd(), file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it('vertical-specific vocabulary lives in YAML, not in src', () => {
    // Deliberately excludes the canonical JobSpec field names, which the shared contract
    // pins and which cannot move into config.
    const forbidden = [
      'piano_handling',
      'RepairPal',
      'moveBuddha',
      'diagnostic_fee',
      'shop_supplies',
      'blend_panel',
      'hazardous_waste',
    ];
    const offenders: string[] = [];

    for (const file of sources) {
      const text = readFileSync(file, 'utf8');
      for (const word of forbidden) {
        if (text.includes(word)) offenders.push(`${path.relative(process.cwd(), file)} → ${word}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
