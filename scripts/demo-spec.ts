/**
 * The demo job spec, in its own module with NO top-level side effects.
 *
 * It previously lived in run-negotiation.ts, and importing it from the eval harness
 * re-ran that script's `main()` — the second time an import side effect has bitten this
 * project. Script entrypoints stay entrypoints; shared values live here.
 */

import { emptyJobSpec, type JobSpec } from '../src/lib/types/job-spec';

export const DEMO_JOB_ID = 'job_cambridge_brooklyn';

export function demoSpec(jobId = DEMO_JOB_ID): JobSpec {
  const s = emptyJobSpec(jobId, 'movers');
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
  s.field_provenance = {
    origin: 'speech',
    destination: 'speech',
    bedrooms: 'speech',
    stairs_flights: 'speech',
    large_items: 'speech',
    distance_mi: 'document',
    long_carry_ft: 'document',
    parking: 'document',
    date: 'speech',
  };
  s.confirmed_by_user = true;
  s.confirmed_at = new Date().toISOString();
  return s;
}
