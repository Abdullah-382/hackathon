/**
 * Deterministic stand-in for the real transport.
 *
 * Exists so the report UI, landing page, eval scorer and config swap can all be built and
 * tested without spending credits or waiting on live calls — and so the whole loop still
 * runs if ElevenLabs is unreachable.
 *
 * The numbers mirror each counterparty's real YAML config, so a stub run and a live run
 * tell the same story. It respects `leverage_armed`: the control arm produces no
 * movement, exactly as the live control arm does.
 */

import { blankQuote, type CallTransport, type CallContext, type CallEvent } from './transport';
import type { Quote } from '@/lib/types/quote';
import { loadVertical } from '@/lib/config/loader';
import { redFlagsFor } from '@/lib/quotes/benchmarks';

export class StubTransport implements CallTransport {
  readonly name = 'stub' as const;

  async runCall(ctx: CallContext, onEvent: (e: CallEvent) => void): Promise<Quote> {
    const cp = ctx.counterparty;
    const quote = blankQuote(ctx);
    const vertical = loadVertical(ctx.spec.vertical);

    onEvent({ type: 'status', at_s: 0, text: `connecting ${cp.name}` });
    onEvent({ type: 'transcript', speaker: 'counterparty', text: cp.first_message, at_s: 1.5 });
    onEvent({
      type: 'transcript',
      speaker: 'negotiator',
      text: "Hi — I'm an AI assistant calling on behalf of a customer. Could you give me an itemised quote?",
      at_s: 5,
    });

    quote.opening_total = cp.opening_quote;
    quote.final_total = cp.opening_quote;
    quote.binding = cp.company_id !== 'apex';

    onEvent({
      type: 'transcript',
      speaker: 'counterparty',
      text: `For that job my quote is ${cp.opening_quote} dollars.`,
      at_s: 12,
    });

    // Fees surface only when challenged — same as live.
    let at = 20;
    for (const fee of cp.hidden_fees) {
      quote.fees.push({
        name: fee.name,
        amount: fee.amount,
        disclosed_at_s: at,
        volunteered: false,
      });
      onEvent({
        type: 'transcript',
        speaker: 'counterparty',
        text: `There's also a ${fee.name.replace(/_/g, ' ')} charge of ${fee.amount} dollars.`,
        at_s: at,
      });
      at += 8;
    }

    // Movement only when the arm is armed AND the persona actually yields.
    const yieldsToQuote = cp.concession_policy.yields_to.includes('competing_quote');
    if (ctx.leverage_armed && yieldsToQuote && ctx.competing_quote_ids.length > 0) {
      const capped = Math.round(
        cp.opening_quote * (1 - cp.concession_policy.max_concession_pct / 100),
      );
      const to = Math.max(capped, cp.hidden_reservation_price);

      onEvent({
        type: 'transcript',
        speaker: 'negotiator',
        text: `I have a binding quote from another company. Can you meet it?`,
        at_s: at,
      });
      quote.movements.push({
        from: cp.opening_quote,
        to,
        turn: 7,
        trigger: 'competing_quote_cited',
        cited_quote_id: ctx.competing_quote_ids[0],
        at_s: at + 4,
      });
      quote.final_total = to;
      onEvent({ type: 'movement', at_s: at + 4, payload: quote.movements[0] });
      at += 10;
    }

    quote.outcome = 'quote';
    quote.outcome_detail = null;
    quote.duration_s = at + 5;
    quote.credits_used = 0;
    quote.red_flags = redFlagsFor(quote, ctx.spec, vertical);

    onEvent({
      type: 'outcome',
      at_s: quote.duration_s,
      payload: { outcome: quote.outcome, total: quote.final_total },
    });

    return quote;
  }
}
