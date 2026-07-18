/**
 * The Job Spec is the spine of the whole system.
 *
 * Intake creates it (voice OR document, both producing this identical shape), the user
 * confirms it, and every call reads it VERBATIM. That last part is the point: real quotes
 * aren't comparable because a human describes the job differently on call 6 than call 1 —
 * they forget the stairs. Our agent structurally cannot, because describeJob() is
 * deterministic.
 *
 * Success criterion 2: "One structured job spec, built by voice interview and at least one
 * document type, is confirmed by the user and reused verbatim across every call."
 */

export type Provenance = 'speech' | 'document' | 'default';

export interface Location {
  city: string;
  state: string;
  floor: number;
  elevator: boolean;
}

export interface JobSpec {
  job_id: string;
  vertical: string;
  origin: Location | null;
  destination: Location | null;
  distance_mi: number | null;
  bedrooms: number | null;
  large_items: string[];
  stairs_flights: number | null;
  long_carry_ft: number | null;
  parking: string | null;
  /** ISO date, e.g. "2026-08-28" */
  date: string | null;
  field_provenance: Record<string, Provenance>;
  /** NEVER sent to a counterparty. See toCounterpartyBrief(). */
  walk_away_ceiling: number | null;
  confirmed_by_user: boolean;
  /** ISO datetime */
  confirmed_at: string | null;
}

/** Fields the counterparty is allowed to hear. Strips our ceiling and internal metadata. */
export type CounterpartyBrief = Omit<
  JobSpec,
  'walk_away_ceiling' | 'field_provenance' | 'confirmed_by_user' | 'confirmed_at'
>;

export function emptyJobSpec(jobId: string, vertical: string): JobSpec {
  return {
    job_id: jobId,
    vertical,
    origin: null,
    destination: null,
    distance_mi: null,
    bedrooms: null,
    large_items: [],
    stairs_flights: null,
    long_carry_ft: null,
    parking: null,
    date: null,
    field_provenance: {},
    walk_away_ceiling: null,
    confirmed_by_user: false,
    confirmed_at: null,
  };
}

/**
 * Strips the walk-away ceiling before anything crosses the wire to a counterparty.
 * The UI shows this field struck through with "WITHHELD — your ceiling is never sent to
 * a mover", which demonstrates deliberate information control.
 */
export function toCounterpartyBrief(spec: JobSpec): CounterpartyBrief {
  const {
    walk_away_ceiling: _ceiling,
    field_provenance: _prov,
    confirmed_by_user: _confirmed,
    confirmed_at: _confirmedAt,
    ...brief
  } = spec;
  return brief;
}

function describeLocation(loc: Location | null): string {
  if (!loc) return 'an unspecified address';
  const access = loc.elevator
    ? 'with elevator access'
    : loc.floor > 1
      ? `on floor ${loc.floor}, no elevator`
      : 'on the ground floor';
  return `${loc.city}, ${loc.state} ${access}`;
}

/**
 * Deterministic. Identical spec in, identical prose out — this is what makes quotes
 * comparable, and it is directly testable.
 *
 * Deliberately does NOT include walk_away_ceiling.
 */
export function describeJob(spec: JobSpec): string {
  const parts: string[] = [];

  parts.push(`Moving from ${describeLocation(spec.origin)} to ${describeLocation(spec.destination)}.`);

  if (spec.distance_mi !== null) parts.push(`The distance is ${spec.distance_mi} miles.`);
  if (spec.bedrooms !== null) parts.push(`It is a ${spec.bedrooms}-bedroom home.`);
  if (spec.stairs_flights !== null && spec.stairs_flights > 0) {
    parts.push(`There are ${spec.stairs_flights} flights of stairs.`);
  }
  if (spec.long_carry_ft !== null && spec.long_carry_ft > 0) {
    parts.push(`There is a long carry of about ${spec.long_carry_ft} feet.`);
  }
  if (spec.large_items.length > 0) {
    // Sorted so array ordering can never change the prose.
    const items = [...spec.large_items].sort().join(', ');
    parts.push(`Large or awkward items: ${items}.`);
  }
  if (spec.parking) parts.push(`Parking: ${spec.parking}.`);
  if (spec.date) parts.push(`The move date is ${spec.date}.`);

  return parts.join(' ');
}
