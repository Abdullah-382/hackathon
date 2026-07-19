import { describe, it, expect } from 'vitest';
import {
  emptyJobSpec,
  toCounterpartyBrief,
  describeJob,
  type JobSpec,
} from './job-spec';

function fullSpec(): JobSpec {
  return {
    job_id: 'job_7f2a',
    vertical: 'movers',
    origin: { city: 'Cambridge', state: 'MA', floor: 3, elevator: false },
    destination: { city: 'Brooklyn', state: 'NY', floor: 1, elevator: true },
    distance_mi: 215,
    bedrooms: 2,
    large_items: ['upright piano', 'gun safe'],
    stairs_flights: 3,
    long_carry_ft: 120,
    parking: 'street, no permit',
    date: '2026-08-28',
    field_provenance: { large_items: 'speech', distance_mi: 'document' },
    walk_away_ceiling: 3200,
    confirmed_by_user: true,
    confirmed_at: '2026-08-01T14:02:00Z',
  };
}

describe('emptyJobSpec', () => {
  it('starts unconfirmed with no fields claimed', () => {
    const s = emptyJobSpec('job_1', 'movers');
    expect(s.job_id).toBe('job_1');
    expect(s.vertical).toBe('movers');
    expect(s.confirmed_by_user).toBe(false);
    expect(s.confirmed_at).toBeNull();
    expect(s.large_items).toEqual([]);
    expect(s.field_provenance).toEqual({});
    expect(s.walk_away_ceiling).toBeNull();
  });
});

describe('toCounterpartyBrief', () => {
  it('strips the walk-away ceiling', () => {
    const brief = toCounterpartyBrief(fullSpec());
    expect('walk_away_ceiling' in brief).toBe(false);
  });

  it('strips internal metadata but keeps the job facts', () => {
    const brief = toCounterpartyBrief(fullSpec());
    expect('field_provenance' in brief).toBe(false);
    expect('confirmed_by_user' in brief).toBe(false);
    expect('confirmed_at' in brief).toBe(false);
    expect(brief.bedrooms).toBe(2);
    expect(brief.stairs_flights).toBe(3);
    expect(brief.large_items).toEqual(['upright piano', 'gun safe']);
  });

  it('never leaks the ceiling through JSON serialisation', () => {
    const json = JSON.stringify(toCounterpartyBrief(fullSpec()));
    expect(json).not.toContain('3200');
    expect(json).not.toContain('walk_away');
  });
});

describe('describeJob — determinism is success criterion 2', () => {
  it('produces identical prose for identical input', () => {
    expect(describeJob(fullSpec())).toBe(describeJob(fullSpec()));
  });

  it('is unaffected by large_items array ordering', () => {
    const a = fullSpec();
    const b = fullSpec();
    b.large_items = ['gun safe', 'upright piano'];
    expect(describeJob(b)).toBe(describeJob(a));
  });

  it('is unaffected by the walk-away ceiling changing', () => {
    const a = fullSpec();
    const b = { ...fullSpec(), walk_away_ceiling: 9999 };
    expect(describeJob(b)).toBe(describeJob(a));
  });

  it('never mentions the ceiling', () => {
    expect(describeJob(fullSpec())).not.toContain('3200');
  });

  it('states the facts a mover needs to quote, in speakable form', () => {
    const text = describeJob(fullSpec());
    expect(text).toContain('Cambridge, Massachusetts');
    expect(text).toContain('Brooklyn, New York');
    expect(text).toContain('215 miles');
    expect(text).toContain('2-bedroom');
    expect(text).toContain('3 flights of stairs');
    expect(text).toContain('120 feet');
    expect(text).toContain('upright piano');
    // Never the ISO string — an ISO date read aloud is the loudest robot tell there is.
    expect(text).toContain('August 28th');
    expect(text).not.toContain('2026-08-28');
    expect(text).not.toMatch(/, MA|, NY/);
  });

  it('describes a walk-up and an elevator differently', () => {
    const text = describeJob(fullSpec());
    expect(text).toContain('third-floor walk-up');
    expect(text).toContain('elevator at that end');
  });

  it('omits absent optional facts rather than inventing them', () => {
    const sparse = emptyJobSpec('job_2', 'movers');
    sparse.bedrooms = 1;
    const text = describeJob(sparse);
    expect(text).toContain('1-bedroom');
    expect(text).not.toContain('flights of stairs');
    expect(text).not.toContain('Large or awkward items');
    expect(text).not.toContain('null');
    expect(text).not.toContain('undefined');
  });

  it('omits a zero-stairs job rather than saying "0 flights"', () => {
    const s = fullSpec();
    s.stairs_flights = 0;
    expect(describeJob(s)).not.toContain('0 flights');
  });
});
