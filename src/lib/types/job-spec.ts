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

/** Spoken state names — TTS reads "MA" as em-ay, which no dispatcher says. */
const STATE_NAMES: Record<string, string> = {
  MA: 'Massachusetts', NY: 'New York', NC: 'North Carolina', SC: 'South Carolina',
  CA: 'California', TX: 'Texas', FL: 'Florida', NJ: 'New Jersey', PA: 'Pennsylvania',
  CT: 'Connecticut', IL: 'Illinois', WA: 'Washington', OR: 'Oregon', GA: 'Georgia',
};

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

/** "2026-08-28" → "August 28th". An ISO date read aloud is the loudest robot tell there is. */
export function spokenDate(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const day = Number(m[3]);
  const suffix =
    day % 10 === 1 && day !== 11 ? 'st'
    : day % 10 === 2 && day !== 12 ? 'nd'
    : day % 10 === 3 && day !== 13 ? 'rd'
    : 'th';
  return `${MONTHS[Number(m[2]) - 1]} ${day}${suffix}`;
}

function spokenPlace(loc: Location): string {
  return `${loc.city}, ${STATE_NAMES[loc.state] ?? loc.state}`;
}

/**
 * Deterministic — identical spec in, identical prose out. That is what makes the quotes
 * comparable, and it is directly tested.
 *
 * Also written to be SAID. The first version read like a form ("The distance is 215
 * miles. It is a 2-bedroom home.") and the agent duly sounded like a robot reading a
 * form. Determinism never required stilted prose — only stable templates.
 *
 * Deliberately does NOT include walk_away_ceiling.
 */
export function describeJob(spec: JobSpec): string {
  const bits: string[] = [];

  if (spec.origin && spec.destination) {
    const originAccess = spec.origin.elevator
      ? 'elevator building'
      : spec.origin.floor > 1
        ? `${ordinalFloor(spec.origin.floor)}-floor walk-up`
        : 'ground floor';
    const destAccess = spec.destination.elevator
      ? "there's an elevator at that end"
      : spec.destination.floor > 1
        ? `${ordinalFloor(spec.destination.floor)} floor, no elevator there`
        : 'ground floor there';
    bits.push(
      `They're going from ${spokenPlace(spec.origin)} — ${originAccess} — over to ${spokenPlace(spec.destination)}, and ${destAccess}`,
    );
  } else if (spec.origin) {
    bits.push(`They're moving out of ${spokenPlace(spec.origin)}`);
  }

  if (spec.bedrooms !== null && spec.distance_mi !== null) {
    bits.push(`it's a ${spec.bedrooms}-bedroom place, about ${spec.distance_mi} miles door to door`);
  } else if (spec.bedrooms !== null) {
    bits.push(`it's a ${spec.bedrooms}-bedroom place`);
  } else if (spec.distance_mi !== null) {
    bits.push(`about ${spec.distance_mi} miles door to door`);
  }

  const extras: string[] = [];
  if (spec.stairs_flights !== null && spec.stairs_flights > 0) {
    extras.push(`${spec.stairs_flights} flights of stairs all told`);
  }
  if (spec.long_carry_ft !== null && spec.long_carry_ft > 0) {
    extras.push(`a long carry, maybe ${spec.long_carry_ft} feet to the truck`);
  }
  if (spec.large_items.length > 0) {
    const items = [...spec.large_items].sort();
    extras.push(items.length === 1 ? `an ${items[0]}` : items.join(' and a '));
  }
  if (spec.parking) extras.push(`parking is ${spec.parking}`);
  if (extras.length > 0) bits.push(`heads up on ${extras.join(', ')}`);

  if (spec.date) bits.push(`they're hoping for ${spokenDate(spec.date)}`);

  return bits.join('. ') + '.';
}

function ordinalFloor(n: number): string {
  const words = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'];
  return words[n] ?? `${n}th`;
}
