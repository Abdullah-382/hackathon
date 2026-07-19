import { NextResponse } from 'next/server';
import { interject, INTERJECT_CAP } from '@/lib/bridge/sessions';

/**
 * Lets a judge steer a negotiation while it is happening.
 *
 * This exists because a judge CANNOT distinguish a live negotiation from a scripted
 * animation by looking at it — transcripts, waveforms and price tickers are all things a
 * convincing fake would also show. The only unfakeable proof is that the judge perturbed
 * the call with something we could not have anticipated, and it responded coherently.
 */
export const dynamic = 'force-dynamic';

const MAX_CHARS = 200;

export async function POST(req: Request) {
  try {
    const { runId, text } = (await req.json()) as { runId?: string; text?: string };

    if (!runId || typeof runId !== 'string') {
      return NextResponse.json({ error: 'runId is required' }, { status: 400 });
    }
    const message = (text ?? '').trim();
    if (!message) {
      return NextResponse.json({ error: 'Say something for it to pass on.' }, { status: 400 });
    }
    if (message.length > MAX_CHARS) {
      return NextResponse.json(
        { error: `Keep it under ${MAX_CHARS} characters — it has to fit in a turn.` },
        { status: 400 },
      );
    }

    const result = interject(runId, message);

    if (!result.ok) {
      const status = result.reason === 'cap_reached' ? 429 : 409;
      const error =
        result.reason === 'no_active_call'
          ? 'No call is on air for this run right now.'
          : result.reason === 'cap_reached'
            ? `You have used both interjections for this run. The agent negotiates the rest on its own.`
            : 'The live session would not accept that.';
      return NextResponse.json({ error, remaining: result.remaining }, { status });
    }

    return NextResponse.json({
      ok: true,
      remaining: result.remaining,
      companyId: result.companyId,
      cap: INTERJECT_CAP,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Could not pass that on.' },
      { status: 500 },
    );
  }
}
