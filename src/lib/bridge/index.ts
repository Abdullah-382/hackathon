/**
 * Transport factory and run orchestration.
 *
 * ORDERING NOTE — the design spec said the three calls run concurrently. Building it
 * proved that wrong: leverage is sequential by nature. Call 2's leverage IS call 1's
 * quote. Run them concurrently and no call has anything to cite, which collapses the
 * whole negotiation into three independent price requests and makes the ablation
 * meaningless.
 *
 * So calls run in series, and the order is deliberate:
 *   1. Apex    — lowballer, gives us a first number to carry
 *   2. Harbor  — stonewaller, refuses even with a quote in hand (the advertised failure)
 *   3. Redline — concedes once we can cite two real competing bids (the winner)
 */

import { StubTransport } from './stub';
import { WebSocketTransport } from './websocket';
import type { CallTransport, CallContext, CallEvent } from './transport';
import type { Quote } from '@/lib/types/quote';
import type { JobSpec } from '@/lib/types/job-spec';
import type { CounterpartyConfig } from '@/lib/types/config';
import { loadAgentIds } from '@/lib/elevenlabs/agent-ids';

export function createTransport(): CallTransport {
  if (process.env.USE_STUB_TRANSPORT === '1') return new StubTransport();

  const ids = loadAgentIds();
  return new WebSocketTransport({
    negotiatorAgentId: ids.negotiator,
    counterpartyAgentIds: ids.counterparties,
  });
}

/** The order calls are placed in. Earlier calls become later calls' leverage. */
export const CALL_ORDER = ['apex', 'harbor', 'redline'] as const;

export function orderCounterparties(cps: CounterpartyConfig[]): CounterpartyConfig[] {
  const rank = (id: string) => {
    const i = (CALL_ORDER as readonly string[]).indexOf(id);
    return i === -1 ? CALL_ORDER.length : i;
  };
  return [...cps].sort((a, b) => rank(a.company_id) - rank(b.company_id));
}

export interface RunOptions {
  runId: string;
  spec: JobSpec;
  counterparties: CounterpartyConfig[];
  /** false = control arm: get_competing_quotes returns [] on every call. */
  leverageArmed: boolean;
  transport?: CallTransport;
  onEvent?: (companyId: string, e: CallEvent) => void;
  onQuote?: (q: Quote) => void | Promise<void>;
}

export interface RunResult {
  run_id: string;
  quotes: Quote[];
  leverage_armed: boolean;
}

export async function runNegotiation(opts: RunOptions): Promise<RunResult> {
  const transport = opts.transport ?? createTransport();
  const ordered = orderCounterparties(opts.counterparties);
  const gathered: Quote[] = [];

  for (const cp of ordered) {
    const ctx: CallContext = {
      run_id: opts.runId,
      spec: opts.spec,
      counterparty: cp,
      leverage_armed: opts.leverageArmed,
      competing_quote_ids: gathered.map((q) => q.quote_id),
    };

    // Sibling quotes are read live, so a call placed third sees both earlier results.
    const withSiblings =
      transport instanceof WebSocketTransport
        ? new WebSocketTransport({
            negotiatorAgentId: loadAgentIds().negotiator,
            counterpartyAgentIds: loadAgentIds().counterparties,
            siblingQuotes: () => gathered,
          })
        : transport;

    try {
      const quote = await withSiblings.runCall(ctx, (e) => opts.onEvent?.(cp.company_id, e));
      gathered.push(quote);
      await opts.onQuote?.(quote);
    } catch (err) {
      opts.onEvent?.(cp.company_id, {
        type: 'error',
        at_s: 0,
        text: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { run_id: opts.runId, quotes: gathered, leverage_armed: opts.leverageArmed };
}

export { StubTransport, WebSocketTransport };
export type { CallTransport, CallContext, CallEvent };
