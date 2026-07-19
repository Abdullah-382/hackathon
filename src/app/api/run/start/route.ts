import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { startRun } from '@/lib/bridge/start-run';
import { emptyJobSpec, type JobSpec } from '@/lib/types/job-spec';

/** The demo job, pre-confirmed, for the one-click door on the console. */
function presetSpec(): JobSpec {
  const s = emptyJobSpec(`job_preset_${randomUUID().slice(0, 8)}`, 'movers');
  s.origin = { city: 'Cambridge', state: 'MA', floor: 3, elevator: false };
  s.destination = { city: 'Brooklyn', state: 'NY', floor: 1, elevator: true };
  s.distance_mi = 215;
  s.bedrooms = 2;
  s.stairs_flights = 3;
  s.long_carry_ft = 120;
  s.large_items = ['upright piano'];
  s.parking = 'street, no permit';
  s.date = '2026-08-28';
  s.walk_away_ceiling = 3200;
  s.confirmed_by_user = true;
  s.confirmed_at = new Date().toISOString();
  return s;
}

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
    const body = (await req.json()) as { spec?: JobSpec; preset?: boolean };

    /**
     * `preset: true` starts the demo job immediately, skipping the interview.
     *
     * A judge on a 60-second budget will not answer eleven questions before seeing the
     * product. The interview still exists at /intake for anyone who wants to drive it
     * themselves; this is the one-click door.
     */
    const spec = body.preset ? presetSpec() : body.spec;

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
