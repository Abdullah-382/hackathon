import { NextResponse } from 'next/server';
import { startRun } from '@/lib/bridge/start-run';
import type { JobSpec } from '@/lib/types/job-spec';

/**
 * Starts a negotiation from a confirmed spec.
 *
 * Only `dynamic` and `POST` are exported — Next 15 rejects any other value export from a
 * route module, and it only surfaces at build time.
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const { spec } = (await req.json()) as { spec?: JobSpec };

    if (!spec || typeof spec !== 'object') {
      return NextResponse.json({ error: 'A job spec is required.' }, { status: 400 });
    }
    if (!spec.confirmed_by_user) {
      return NextResponse.json(
        { error: 'Confirm the spec before starting calls.' },
        { status: 409 },
      );
    }

    const result = await startRun(spec);
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Could not start the run.' },
      { status: 500 },
    );
  }
}
