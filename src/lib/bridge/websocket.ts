/**
 * WebSocketTransport — two live ElevenLabs agents negotiating through our own relay.
 *
 * Audio flows: negotiator ⇄ [referee] ⇄ counterparty. We hold both sockets, so transcript
 * ordering is ours and correct (the /monitor endpoint is enterprise-gated, text-only, and
 * delivers events out of order), and the negotiator's client tools execute in this
 * process rather than over a webhook.
 */

import { ElevenLabsLeg } from './leg';
import { TurnReferee, type Side } from './referee';
import { registerSession, unregisterSession } from './sessions';
import { CallRecorder, uploadRecording, uploadTape } from './recorder';
import { publishFrame } from './broadcast';
import { blankQuote, type CallTransport, type CallContext, type CallEvent } from './transport';
import { handleToolCall, type LedgerContext } from '@/lib/quotes/honesty';
import { loadVertical } from '@/lib/config/loader';
import type { Quote } from '@/lib/types/quote';
import { describeJob } from '@/lib/types/job-spec';

export interface WebSocketTransportOptions {
  negotiatorAgentId: string;
  counterpartyAgentIds: Record<string, string>;
  /** Quotes already gathered this run — the leverage pool. */
  siblingQuotes?: () => Quote[];
  /** Hard stop. Both legs are also capped at 180s at provision time. */
  maxCallMs?: number;
  onAudio?: (side: Side, base64: string) => void;
}

export class WebSocketTransport implements CallTransport {
  readonly name = 'websocket' as const;

  constructor(private readonly opts: WebSocketTransportOptions) {}

  async runCall(ctx: CallContext, onEvent: (e: CallEvent) => void): Promise<Quote> {
    const counterpartyAgentId = this.opts.counterpartyAgentIds[ctx.counterparty.company_id];
    if (!counterpartyAgentId) {
      throw new Error(`No provisioned agent for counterparty "${ctx.counterparty.company_id}"`);
    }

    const quote = blankQuote(ctx);
    const vertical = loadVertical(ctx.spec.vertical);
    const t0 = Date.now();
    const elapsed = () => Number(((Date.now() - t0) / 1000).toFixed(1));

    const ledger: LedgerContext = {
      spec: ctx.spec,
      vertical,
      siblings: this.opts.siblingQuotes ?? (() => []),
      leverageArmed: ctx.leverage_armed,
      elapsed,
    };

    const jobDescription = describeJob(ctx.spec);

    const negotiator = new ElevenLabsLeg('negotiator', this.opts.negotiatorAgentId, {
      run_id: ctx.run_id,
      job_id: ctx.spec.job_id,
      company_id: ctx.counterparty.company_id,
      job_description: jobDescription,
    });

    const counterparty = new ElevenLabsLeg('counterparty', counterpartyAgentId, {
      run_id: ctx.run_id,
      company_id: ctx.counterparty.company_id,
    });

    const legs: Record<Side, ElevenLabsLeg> = { negotiator, counterparty };

    let giveUp = false;
    const referee = new TurnReferee({
      onNudge: (target, reason) => {
        onEvent({ type: 'status', at_s: elapsed(), text: `watchdog nudge → ${target}` });
        legs[target].sendUserMessage(reason);
      },
      onGiveUp: () => {
        giveUp = true;
        onEvent({ type: 'status', at_s: elapsed(), text: 'watchdog: conversation is dead' });
      },
    });

    /**
     * Relay one side's audio into the other. ALWAYS relays.
     *
     * An earlier version gated this on the referee's speaking token and dropped audio
     * from whichever side did not hold it. That was wrong and it broke the first live
     * call completely: the counterparty's greeting was discarded because the negotiator
     * had claimed the floor, so the negotiator never heard a reply and monologued into
     * a wall for 75 seconds.
     *
     * Turn-taking is what ElevenLabs' VAD and our asymmetric turn_timeout are FOR.
     * Dropping frames does not arbitrate a turn, it deletes half the conversation. The
     * referee now only observes, to detect true mutual silence.
     */
    const lastRelayAt: Record<Side, number> = { negotiator: 0, counterparty: 0 };
    const recorder = new CallRecorder();
    /** The exact frames a live listener hears — archived playback replays these. */
    const tape: Array<{ side: Side; audio: string; at_s: number }> = [];

    const wire = (from: Side, to: Side) => {
      legs[from].on('audio', (chunk) => {
        referee.observe(from);
        lastRelayAt[to] = Date.now();
        // Capture before relaying — the bridge already has the audio in hand, so a
        // recording costs one buffer append rather than a second stream.
        recorder.add(from, chunk);
        tape.push({ side: from, audio: chunk, at_s: elapsed() });
        // Fan out to any browser listening to this run, so the negotiation is audible
        // AS IT HAPPENS rather than only once the recording is written.
        publishFrame(ctx.run_id, { side: from, audio: chunk, at_s: elapsed() });
        this.opts.onAudio?.(from, chunk);
        legs[to].sendAudio(chunk);
      });
    };

    /**
     * Keeps each agent's VAD clock running during gaps.
     *
     * Spec 14.3 flagged this as an open question; the answer is that it is REQUIRED. A
     * real microphone never stops producing samples — it produces silence. When we
     * relayed only speech, the receiving agent's endpointing never fired, so it sat
     * waiting forever and only ever responded to injected text. Feeding real silence
     * between turns is what makes the handoff work.
     *
     * pcm_16000 mono 16-bit = 32000 B/s, so 200ms = 6400 zero bytes.
     */
    const SILENCE_MS = 200;
    const SILENCE_CHUNK = Buffer.alloc(6400).toString('base64');
    const silencePump = setInterval(() => {
      const now = Date.now();
      for (const side of ['negotiator', 'counterparty'] as Side[]) {
        if (legs[side].isOpen && now - lastRelayAt[side] >= SILENCE_MS) {
          legs[side].sendAudio(SILENCE_CHUNK);
          lastRelayAt[side] = now;
        }
      }
    }, SILENCE_MS);

    // Transcript comes from each leg's OWN agent_response — that is what it actually
    // said, rather than the other side's ASR guess at it.
    const transcribe = (side: Side) => {
      legs[side].on('agentText', (text) => {
        onEvent({ type: 'transcript', speaker: side, text, at_s: elapsed() });
      });
      legs[side].on('interruption', () => {
        // Suppress the last partial line rather than render words never finished.
        onEvent({ type: 'status', at_s: elapsed(), text: `interruption:${side}` });
        // Close the interrupted turn so its already-generated tail is not treated as
        // continuous speech — it was sent, but nobody heard it.
        recorder.endTurn(side);
      });
    };

    negotiator.on('toolCall', (call) => {
      const { result, isError } = handleToolCall(call, quote, ledger);
      negotiator.respondToTool(call.tool_call_id, result, isError);
      onEvent({
        type: 'tool',
        at_s: elapsed(),
        text: call.tool_name,
        payload: { parameters: call.parameters, result },
      });
      if (call.tool_name === 'record_quote' && quote.movements.length > 0) {
        const last = quote.movements[quote.movements.length - 1];
        onEvent({ type: 'movement', at_s: elapsed(), payload: last });
      }
    });

    wire('negotiator', 'counterparty');
    wire('counterparty', 'negotiator');
    transcribe('negotiator');
    transcribe('counterparty');

    const done = new Promise<void>((resolve) => {
      let settled = false;
      const finish = (why: string) => {
        if (settled) return;
        settled = true;
        onEvent({ type: 'status', at_s: elapsed(), text: `ending: ${why}` });
        resolve();
      };

      negotiator.on('toolCall', (call) => {
        if (call.tool_name === 'end_call') setTimeout(() => finish('end_call'), 1_500);
      });
      negotiator.on('closed', () => finish('negotiator socket closed'));
      counterparty.on('closed', () => finish('counterparty socket closed'));
      negotiator.on('error', (e) => onEvent({ type: 'error', at_s: elapsed(), text: e.message }));
      counterparty.on('error', (e) => onEvent({ type: 'error', at_s: elapsed(), text: e.message }));

      const watchdog = setInterval(() => {
        if (giveUp) {
          clearInterval(watchdog);
          finish('watchdog gave up');
        }
      }, 1_000);

      setTimeout(() => {
        clearInterval(watchdog);
        finish('max duration');
      }, this.opts.maxCallMs ?? 190_000);
    });

    onEvent({ type: 'status', at_s: 0, text: `connecting ${ctx.counterparty.name}` });

    // Counterparty first: it answers its own phone and speaks the greeting. If both legs
    // opened with a first_message they would greet simultaneously and both ASRs would
    // hear a collision from second zero.
    await counterparty.connect();
    await negotiator.connect();
    referee.start();

    // Expose the live negotiator leg so a judge can steer this call while it is happening
    // — the only unfakeable proof that the negotiation is real rather than an animation.
    registerSession({
      runId: ctx.run_id,
      companyId: ctx.counterparty.company_id,
      negotiator,
      startedAt: t0,
    });

    onEvent({ type: 'status', at_s: elapsed(), text: 'on_air' });

    await done;

    unregisterSession(ctx.run_id, ctx.counterparty.company_id);
    clearInterval(silencePump);
    referee.stop();
    negotiator.close();
    counterparty.close();

    if (!recorder.isEmpty) {
      const url = await uploadRecording(
        ctx.run_id,
        ctx.counterparty.company_id,
        recorder.toWav(),
      );
      quote.audio_url = url;
      // The tape sits beside the WAV at a derivable path — no schema change needed.
      await uploadTape(ctx.run_id, ctx.counterparty.company_id, tape);
      onEvent({
        type: 'status',
        at_s: elapsed(),
        text: url
          ? `recording saved (${recorder.durationSeconds}s stereo)`
          : 'recording upload failed — transcript citations still stand',
      });
    }

    if (quote.duration_s === null) quote.duration_s = elapsed();
    if (quote.outcome === null) {
      // A call that never invoked end_call is still a structured outcome, not a shrug.
      quote.outcome = quote.final_total !== null ? 'quote' : 'decline';
      quote.outcome_detail =
        quote.final_total !== null
          ? 'Call ended without an explicit close; last recorded price used.'
          : 'Call ended without a price being given.';
    }

    onEvent({
      type: 'outcome',
      at_s: elapsed(),
      payload: { outcome: quote.outcome, total: quote.final_total, referee: referee.stats },
    });

    return quote;
  }
}
