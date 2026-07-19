/**
 * The cast.
 *
 * These are not decoration bolted on afterwards — Dana, Marcus and Ray already existed
 * as authored personas with voices, agendas and hidden floors. Drawing them just makes
 * visible what was always true: this product is a negotiation between characters.
 *
 * Honesty note: every portrait is captioned as the persona we wrote, never presented as
 * a real employee of a real company.
 */

import { AgentPortrait } from './Agent';
import { DanaPortrait } from './Dana';
import { MarcusPortrait } from './Marcus';
import { RayPortrait } from './Ray';

export { AgentPortrait, DanaPortrait, MarcusPortrait, RayPortrait };

export interface PortraitProps {
  talking?: boolean;
  frame?: boolean;
  dimmed?: boolean;
}

const CAST: Record<string, { Component: (p: PortraitProps) => React.ReactNode; person: string }> = {
  redline: { Component: DanaPortrait, person: 'Dana' },
  apex: { Component: MarcusPortrait, person: 'Marcus' },
  harbor: { Component: RayPortrait, person: 'Ray' },
};

/** The character who answers the phone for a company, or null for an unknown vertical. */
export function castFor(companyId: string): { Component: (p: PortraitProps) => React.ReactNode; person: string } | null {
  return CAST[companyId] ?? null;
}

export function PortraitFor({
  companyId,
  ...props
}: PortraitProps & { companyId: string }) {
  const member = castFor(companyId);
  if (!member) return null;
  const { Component } = member;
  return <Component {...props} />;
}
