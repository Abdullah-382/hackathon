'use client';

import type { JobSpec, Provenance } from '@/lib/types/job-spec';

/**
 * The payoff beat: the spec fills itself, field by field, as the judge speaks.
 *
 * This is where they decide it is real — the page mutates from inside the conversation,
 * so they see causation rather than a poll. Each landed field gets a brief wash then a
 * RECORDED stamp.
 */

const FIELD_LABELS: Array<[keyof JobSpec, string]> = [
  ['origin', 'Moving from'],
  ['destination', 'Moving to'],
  ['bedrooms', 'Bedrooms'],
  ['stairs_flights', 'Stairs'],
  ['long_carry_ft', 'Long carry'],
  ['large_items', 'Large items'],
  ['parking', 'Parking'],
  ['date', 'Date'],
];

function render(spec: JobSpec, key: keyof JobSpec): string | null {
  const v = spec[key];
  if (v === null || v === undefined) return null;
  if (Array.isArray(v)) return v.length ? v.join(', ') : null;
  if (typeof v === 'object') {
    const loc = v as { city: string; state: string; floor: number; elevator: boolean };
    if (!loc.city) return null;
    const access = loc.elevator ? 'elevator' : loc.floor > 1 ? `floor ${loc.floor}, walk-up` : 'ground floor';
    return `${loc.city}, ${loc.state} · ${access}`;
  }
  if (key === 'stairs_flights') return `${v} flights`;
  if (key === 'long_carry_ft') return `${v} ft`;
  return String(v);
}

const PROV_LABEL: Record<Provenance, string> = {
  speech: 'from the interview',
  document: 'from your document',
  default: 'assumed',
};

export function SpecCard({
  spec,
  justLanded,
  required,
}: {
  spec: JobSpec;
  justLanded: Set<string>;
  required: string[];
}) {
  const missing = required.filter((f) => render(spec, f as keyof JobSpec) === null);

  return (
    <div className="border border-rule bg-surface p-5">
      <div className="flex items-baseline justify-between border-b border-rule pb-3">
        <h2 className="font-sans text-[10px] uppercase tracking-[0.16em] text-faint">
          The job spec
        </h2>
        <span className="font-mono text-[10px] text-faint">{spec.job_id}</span>
      </div>

      <dl className="mt-4 space-y-3">
        {FIELD_LABELS.map(([key, label]) => {
          const value = render(spec, key);
          const landed = justLanded.has(key as string);
          const prov = spec.field_provenance[key as string];
          const isRequired = required.includes(key as string);

          return (
            <div
              key={key as string}
              className={`flex items-baseline justify-between gap-4 ${landed ? 'animate-wash' : ''}`}
            >
              <dt className="font-sans text-xs text-faint">
                {label}
                {isRequired && value === null && (
                  <span className="ml-1 text-accent" aria-label="required">
                    *
                  </span>
                )}
              </dt>
              <dd className="text-right font-sans text-sm">
                {value === null ? (
                  <span className="text-rule">—</span>
                ) : (
                  <>
                    <span className={prov === 'document' ? 'italic underline decoration-dotted decoration-accent' : ''}>
                      {value}
                    </span>
                    <span className="ml-2 text-[9px] uppercase tracking-wider text-faint">
                      {prov ? PROV_LABEL[prov] : 'recorded'}
                    </span>
                  </>
                )}
              </dd>
            </div>
          );
        })}
      </dl>

      {/* Deliberate information control, shown rather than hidden. */}
      <div className="mt-5 border-t border-rule pt-3">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="font-sans text-xs text-faint line-through">Your walk-away ceiling</dt>
          <dd className="text-right font-sans text-sm text-faint line-through">
            {spec.walk_away_ceiling ? `$${spec.walk_away_ceiling}` : 'not set'}
          </dd>
        </div>
        <p className="mt-1 font-sans text-[10px] leading-relaxed text-accent">
          Withheld — your ceiling is never sent to a mover.
        </p>
      </div>

      {missing.length > 0 && (
        <p className="mt-4 font-sans text-xs text-muted">
          Still needed: {missing.map((m) => m.replace(/_/g, ' ')).join(', ')}
        </p>
      )}
    </div>
  );
}
