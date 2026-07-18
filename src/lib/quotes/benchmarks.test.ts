import { describe, it, expect } from 'vitest';
import { benchmarkFor, evaluateRule, redFlagsFor } from './benchmarks';
import { loadVertical, loadCounterparty } from '@/lib/config/loader';
import { emptyJobSpec, type JobSpec } from '@/lib/types/job-spec';
import type { Quote } from '@/lib/types/quote';

const movers = loadVertical('movers');

function demoSpec(): JobSpec {
  const s = emptyJobSpec('job_demo', 'movers');
  s.origin = { city: 'Cambridge', state: 'MA', floor: 3, elevator: false };
  s.destination = { city: 'Brooklyn', state: 'NY', floor: 1, elevator: true };
  s.distance_mi = 215;
  s.bedrooms = 2;
  s.stairs_flights = 3;
  s.long_carry_ft = 120;
  s.large_items = ['upright piano'];
  s.date = '2026-08-28';
  return s;
}

function quote(over: Partial<Quote>): Quote {
  return {
    quote_id: 'q_1',
    job_id: 'job_demo',
    run_id: 'run_1',
    company_id: 'redline',
    opening_total: 2840,
    final_total: null,
    binding: true,
    fees: [],
    outcome: 'quote',
    outcome_detail: null,
    red_flags: [],
    movements: [],
    leverage_armed: true,
    transcript_url: null,
    audio_url: null,
    duration_s: 180,
    credits_used: null,
    ...over,
  };
}

describe('benchmarkFor', () => {
  it('prices the demo job from config params alone', () => {
    // 800 + 215*4.5 + 2*400 + 3*90 + 1.2*100 = 800 + 967.5 + 800 + 270 + 120 = 2957.5
    expect(benchmarkFor(demoSpec(), movers)).toBe(2958);
  });

  it('is monotonic in distance', () => {
    const near = demoSpec();
    const far = { ...demoSpec(), distance_mi: 400 };
    expect(benchmarkFor(far, movers)).toBeGreaterThan(benchmarkFor(near, movers));
  });

  it('treats missing optional fields as zero rather than NaN', () => {
    const sparse = emptyJobSpec('job_x', 'movers');
    const value = benchmarkFor(sparse, movers);
    expect(Number.isFinite(value)).toBe(true);
    expect(value).toBe(800);
  });

  it('rejects an unknown benchmark model instead of guessing', () => {
    const broken = { ...movers, benchmarks: { ...movers.benchmarks, model: 'vibes' } };
    expect(() => benchmarkFor(demoSpec(), broken)).toThrow(/Unknown benchmark model/);
  });
});

describe('evaluateRule', () => {
  const ctx = { quote: 1410, benchmark: 2958, binding: false, hidden_fee_count: 4 };

  it('handles the lowball product form', () => {
    expect(evaluateRule('quote < benchmark * 0.70', ctx)).toBe(true);
    expect(evaluateRule('quote < benchmark * 0.40', ctx)).toBe(false);
  });

  it('handles boolean comparison', () => {
    expect(evaluateRule('binding == false', ctx)).toBe(true);
    expect(evaluateRule('binding == true', ctx)).toBe(false);
  });

  it('handles numeric literal comparison', () => {
    expect(evaluateRule('hidden_fee_count >= 3', ctx)).toBe(true);
    expect(evaluateRule('hidden_fee_count >= 9', ctx)).toBe(false);
  });

  it('throws on an unparseable rule rather than silently passing', () => {
    expect(() => evaluateRule('quote is quite low', ctx)).toThrow(/Unparseable/);
  });

  it('throws on an unknown field rather than treating it as zero', () => {
    expect(() => evaluateRule('vibes < 10', ctx)).toThrow(/Unknown field/);
  });
});

describe('redFlagsFor — the rules that make a lowball legible', () => {
  it('flags Apex, whose headline price is bait', () => {
    const apex = loadCounterparty('apex');
    const flags = redFlagsFor(
      quote({ company_id: 'apex', opening_total: apex.opening_quote, binding: false }),
      demoSpec(),
      movers,
    );
    const ids = flags.map((f) => f.id);
    expect(ids).toContain('lowball');
    expect(ids).toContain('no_binding');
  });

  it('does not flag Redline, which is priced near market', () => {
    const redline = loadCounterparty('redline');
    const flags = redFlagsFor(
      quote({ opening_total: redline.opening_quote, binding: true }),
      demoSpec(),
      movers,
    );
    expect(flags.map((f) => f.id)).not.toContain('lowball');
  });

  it('does not flag Harbor Line, which is expensive rather than suspicious', () => {
    const harbor = loadCounterparty('harbor');
    const flags = redFlagsFor(
      quote({ company_id: 'harbor', opening_total: harbor.opening_quote, binding: true }),
      demoSpec(),
      movers,
    );
    expect(flags).toEqual([]);
  });

  it('flags fee opacity when three or more fees were withheld', () => {
    const withheld = [
      { name: 'stairs', amount: 175, disclosed_at_s: 100, volunteered: false },
      { name: 'long_carry', amount: 120, disclosed_at_s: 120, volunteered: false },
      { name: 'fuel_surcharge', amount: 195, disclosed_at_s: 140, volunteered: false },
    ];
    const flags = redFlagsFor(
      quote({ opening_total: 2840, fees: withheld }),
      demoSpec(),
      movers,
    );
    expect(flags.map((f) => f.id)).toContain('fee_opacity');
  });

  it('does not flag fees the company volunteered', () => {
    const volunteered = [
      { name: 'stairs', amount: 175, disclosed_at_s: 100, volunteered: true },
      { name: 'long_carry', amount: 120, disclosed_at_s: 120, volunteered: true },
      { name: 'fuel_surcharge', amount: 195, disclosed_at_s: 140, volunteered: true },
    ];
    const flags = redFlagsFor(
      quote({ opening_total: 2840, fees: volunteered }),
      demoSpec(),
      movers,
    );
    expect(flags.map((f) => f.id)).not.toContain('fee_opacity');
  });

  it('reports the benchmark and ratio so a judge can check the arithmetic', () => {
    const flags = redFlagsFor(
      quote({ opening_total: 1410, binding: false }),
      demoSpec(),
      movers,
    );
    const lowball = flags.find((f) => f.id === 'lowball');
    expect(lowball?.benchmark).toBe(2958);
    expect(lowball?.ratio).toBeCloseTo(0.477, 2);
  });
});
