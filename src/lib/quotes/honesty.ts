/**
 * The honesty guard.
 *
 * The negotiator cannot obtain a competing price except through `get_competing_quotes`,
 * which returns ONLY quotes that exist in this run's ledger — and returns nothing at all
 * for the control arm. Inventing a bid is not discouraged, it is impossible.
 *
 * `record_quote` is likewise the ONLY thing that may move the price ledger. We never
 * regex over transcript text: we accept missing a real concession over inventing a fake
 * one.
 */

import type { Quote, Fee, Movement, MovementTrigger } from '@/lib/types/quote';
import type { JobSpec } from '@/lib/types/job-spec';
import type { VerticalConfig } from '@/lib/types/config';
import { benchmarkFor, redFlagsFor } from '@/lib/quotes/benchmarks';

export interface ToolCall {
  tool_name: string;
  tool_call_id: string;
  parameters: Record<string, unknown>;
}

export interface LedgerContext {
  spec: JobSpec;
  vertical: VerticalConfig;
  /** Quotes already gathered on this run, used as leverage. */
  siblings: () => Quote[];
  leverageArmed: boolean;
  /** Seconds since this call started — the timestamp on every fee and movement. */
  elapsed: () => number;
}

const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);

/**
 * Applies a tool call to the quote and returns what the agent gets back.
 *
 * Mutates `quote` in place — it is the live ledger for this call.
 */
export function handleToolCall(
  call: ToolCall,
  quote: Quote,
  ctx: LedgerContext,
): { result: unknown; isError: boolean } {
  const p = call.parameters ?? {};

  switch (call.tool_name) {
    // ── THE HONESTY GUARD ────────────────────────────────────────────────────
    case 'get_competing_quotes': {
      if (!ctx.leverageArmed) {
        return {
          result: {
            quotes: [],
            note: 'You have no competing quotes. Do not mention competitors at all.',
          },
          isError: false,
        };
      }

      const usable = ctx
        .siblings()
        .filter(
          (q) =>
            q.company_id !== quote.company_id &&
            q.outcome === 'quote' &&
            (q.final_total ?? q.opening_total) !== null,
        )
        .map((q) => ({
          quote_id: q.quote_id,
          company: q.company_id,
          total: q.final_total ?? q.opening_total,
          binding: q.binding,
        }));

      return {
        result: {
          quotes: usable,
          note:
            usable.length === 0
              ? 'No competing quotes yet. Do not mention competitors at all.'
              : 'You may cite ONLY these prices, and must reference the quote_id.',
        },
        isError: false,
      };
    }

    // ── THE ONLY THING THAT MOVES THE LEDGER ─────────────────────────────────
    case 'record_quote': {
      const at = ctx.elapsed();
      const total = num(p.total);
      const binding = bool(p.binding);
      const feeName = str(p.fee_name);
      const feeAmount = num(p.fee_amount);

      if (binding !== null) quote.binding = binding;

      if (feeName && feeAmount !== null) {
        const already = quote.fees.some((f) => f.name === feeName);
        if (!already) {
          const fee: Fee = {
            name: feeName,
            amount: feeAmount,
            disclosed_at_s: at,
            volunteered: bool(p.fee_volunteered) ?? false,
          };
          quote.fees.push(fee);
        }
      }

      if (total !== null) {
        const isOpening = bool(p.is_opening) ?? quote.opening_total === null;

        if (isOpening && quote.opening_total === null) {
          quote.opening_total = total;
          quote.final_total = total;
        } else {
          const from = quote.final_total ?? quote.opening_total;
          if (from !== null && from !== total) {
            const citedId = str(p.cited_quote_id);
            const trigger = (str(p.trigger) ?? 'unprompted') as MovementTrigger;

            // A citation is only recorded if the quote it names actually exists.
            const citationValid =
              citedId !== null && ctx.siblings().some((q) => q.quote_id === citedId);

            const movement: Movement = {
              from,
              to: total,
              turn: quote.movements.length + 1,
              trigger: citationValid ? trigger : trigger === 'competing_quote_cited' ? 'unprompted' : trigger,
              cited_quote_id: citationValid ? citedId : null,
              at_s: at,
            };
            quote.movements.push(movement);
          }
          quote.final_total = total;
        }
      }

      return {
        result: {
          recorded: true,
          current_total: quote.final_total,
          fees_recorded: quote.fees.length,
        },
        isError: false,
      };
    }

    // ── BENCHMARK / RED FLAGS ────────────────────────────────────────────────
    case 'check_benchmark': {
      const total = num(p.total);
      if (total === null) {
        return { result: { error: 'total is required' }, isError: true };
      }
      const benchmark = benchmarkFor(ctx.spec, ctx.vertical);
      const probe: Quote = { ...quote, opening_total: total, final_total: total };
      const flags = redFlagsFor(probe, ctx.spec, ctx.vertical);

      return {
        result: {
          benchmark,
          ratio: Number((total / benchmark).toFixed(3)),
          flags: flags.map((f) => ({ id: f.id, message: f.message })),
          guidance:
            flags.some((f) => f.id === 'lowball')
              ? 'This is 30%+ below market. Treat it as a warning sign, not a win. Ask what is excluded.'
              : 'This is within a normal range for the job.',
        },
        isError: false,
      };
    }

    // ── STRUCTURED OUTCOME — every call ends with exactly one ────────────────
    case 'end_call': {
      const outcome = str(p.outcome);
      if (outcome !== 'quote' && outcome !== 'callback' && outcome !== 'decline') {
        return {
          result: { error: 'outcome must be exactly one of: quote, callback, decline' },
          isError: true,
        };
      }

      quote.outcome = outcome;
      quote.outcome_detail = str(p.detail);
      quote.duration_s = ctx.elapsed();

      const finalTotal = num(p.total);
      if (outcome === 'quote' && finalTotal !== null) quote.final_total = finalTotal;
      const binding = bool(p.binding);
      if (binding !== null) quote.binding = binding;

      quote.red_flags = redFlagsFor(quote, ctx.spec, ctx.vertical);

      return { result: { accepted: true, outcome }, isError: false };
    }

    default:
      return { result: { error: `Unknown tool ${call.tool_name}` }, isError: true };
  }
}
