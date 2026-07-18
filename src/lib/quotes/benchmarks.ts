/**
 * Benchmark pricing and red-flag evaluation — both driven entirely by vertical config.
 *
 * Nothing here may branch on the vertical name. Adding auto-repair must mean adding a
 * YAML file, not editing this module.
 */

import type { JobSpec } from '@/lib/types/job-spec';
import type { VerticalConfig, RedFlagRule } from '@/lib/types/config';
import type { RedFlag, Quote } from '@/lib/types/quote';

/**
 * Fair-market estimate for a job, from the vertical's benchmark params.
 *
 * `base_per_mile_plus_volume` is the only model implemented; an unknown model throws
 * rather than silently returning a wrong number, because every red flag is measured
 * against this value.
 */
export function benchmarkFor(spec: JobSpec, config: VerticalConfig): number {
  const { model, params } = config.benchmarks;

  if (model !== 'base_per_mile_plus_volume') {
    throw new Error(`Unknown benchmark model "${model}" in vertical "${config.vertical}"`);
  }

  const p = (key: string): number => params[key] ?? 0;

  let total = p('base');
  total += (spec.distance_mi ?? 0) * p('per_mile');
  total += (spec.bedrooms ?? 0) * p('per_bedroom');
  total += (spec.stairs_flights ?? 0) * p('stairs_flight');
  total += ((spec.long_carry_ft ?? 0) / 100) * p('long_carry_per_100ft');

  return Math.round(total);
}

interface RuleContext {
  quote: number;
  benchmark: number;
  binding: boolean;
  hidden_fee_count: number;
}

/**
 * Evaluates one config rule expression against the context.
 *
 * Supports exactly the grammar the YAML uses — comparison of a known identifier against
 * a literal or a `benchmark * factor` product. Deliberately NOT eval(): config files are
 * committed, but a rules engine that can execute arbitrary code is a bad habit to ship.
 */
export function evaluateRule(rule: string, ctx: RuleContext): boolean {
  const normalised = rule.trim();

  const product = normalised.match(
    /^(\w+)\s*(<|<=|>|>=|==|!=)\s*benchmark\s*\*\s*([0-9.]+)$/,
  );
  if (product) {
    const [, lhs, op, factorRaw] = product;
    return compare(numericField(lhs, ctx), op, ctx.benchmark * Number(factorRaw));
  }

  const literal = normalised.match(/^(\w+)\s*(<|<=|>|>=|==|!=)\s*(true|false|[0-9.]+)$/);
  if (literal) {
    const [, lhs, op, rhsRaw] = literal;
    if (rhsRaw === 'true' || rhsRaw === 'false') {
      const lhsValue = lhs === 'binding' ? ctx.binding : Boolean(numericField(lhs, ctx));
      const rhsValue = rhsRaw === 'true';
      return op === '==' ? lhsValue === rhsValue : lhsValue !== rhsValue;
    }
    return compare(numericField(lhs, ctx), op, Number(rhsRaw));
  }

  throw new Error(`Unparseable red-flag rule: "${rule}"`);
}

function numericField(name: string, ctx: RuleContext): number {
  switch (name) {
    case 'quote':
      return ctx.quote;
    case 'benchmark':
      return ctx.benchmark;
    case 'hidden_fee_count':
      return ctx.hidden_fee_count;
    case 'binding':
      return ctx.binding ? 1 : 0;
    default:
      throw new Error(`Unknown field "${name}" in red-flag rule`);
  }
}

function compare(lhs: number, op: string, rhs: number): boolean {
  switch (op) {
    case '<':
      return lhs < rhs;
    case '<=':
      return lhs <= rhs;
    case '>':
      return lhs > rhs;
    case '>=':
      return lhs >= rhs;
    case '==':
      return lhs === rhs;
    case '!=':
      return lhs !== rhs;
    default:
      throw new Error(`Unknown operator "${op}"`);
  }
}

/**
 * Red flags for a quote. Evaluated against the ALL-IN price (opening plus disclosed
 * fees), because a lowball headline with $690 of fees behind it is exactly the pattern
 * the rule exists to catch.
 */
export function redFlagsFor(
  quote: Quote,
  spec: JobSpec,
  config: VerticalConfig,
): RedFlag[] {
  const benchmark = benchmarkFor(spec, config);
  const base = quote.final_total ?? quote.opening_total;
  if (base === null) return [];

  const ctx: RuleContext = {
    quote: base,
    benchmark,
    binding: quote.binding,
    hidden_fee_count: quote.fees.filter((f) => !f.volunteered).length,
  };

  const flags: RedFlag[] = [];
  for (const rule of config.red_flags as RedFlagRule[]) {
    if (evaluateRule(rule.rule, ctx)) {
      flags.push({
        id: rule.id,
        message: rule.message.trim(),
        benchmark,
        ratio: Number((base / benchmark).toFixed(3)),
      });
    }
  }
  return flags;
}
