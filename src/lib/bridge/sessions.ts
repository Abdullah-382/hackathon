/**
 * Registry of in-flight negotiator legs, so a judge can steer a call that is happening
 * right now.
 *
 * This is what makes INTERJECT possible: the bridge already holds the negotiator's
 * socket, so an HTTP request can reach into the live conversation. Without a registry the
 * socket is trapped inside whichever function opened it.
 *
 * Process-local by design. A single Render instance runs the bridge; if that ever becomes
 * two instances this needs a shared channel, and the interject route will simply report
 * that the call is not on this node rather than silently doing nothing.
 */

import type { ElevenLabsLeg } from './leg';

export interface LiveSession {
  runId: string;
  companyId: string;
  negotiator: ElevenLabsLeg;
  startedAt: number;
  interjections: number;
}

const sessions = new Map<string, LiveSession>();

const key = (runId: string, companyId: string) => `${runId}::${companyId}`;

export function registerSession(s: Omit<LiveSession, 'interjections'>): void {
  sessions.set(key(s.runId, s.companyId), { ...s, interjections: 0 });
}

export function unregisterSession(runId: string, companyId: string): void {
  sessions.delete(key(runId, companyId));
}

export function getSession(runId: string, companyId: string): LiveSession | null {
  return sessions.get(key(runId, companyId)) ?? null;
}

/** The call currently on air for a run, if any. */
export function activeSessionForRun(runId: string): LiveSession | null {
  for (const s of sessions.values()) {
    if (s.runId === runId && s.negotiator.isOpen) return s;
  }
  return null;
}

/**
 * Capped at 2 per run.
 *
 * Not a technical limit — an unbounded steering channel turns the negotiation into a
 * puppet show, and the claim we are making is that the agent negotiates on its own. Two
 * is enough for a judge to prove the call is live and not enough to drive it.
 */
export const INTERJECT_CAP: number = 2;

export type InterjectResult =
  | { ok: true; remaining: number; companyId: string }
  | { ok: false; reason: 'no_active_call' | 'cap_reached' | 'send_failed'; remaining: number };

export function interject(runId: string, text: string): InterjectResult {
  const session = activeSessionForRun(runId);
  if (!session) return { ok: false, reason: 'no_active_call', remaining: INTERJECT_CAP };

  if (session.interjections >= INTERJECT_CAP) {
    return { ok: false, reason: 'cap_reached', remaining: 0 };
  }

  try {
    // A contextual update, NOT a user message: it colours the agent's next turn without
    // interrupting the counterparty mid-sentence. The agent folds the instruction into
    // its own plan rather than abandoning it.
    session.negotiator.sendContextualUpdate(
      `The customer you are representing just told you: "${text}". ` +
        `Work this into your next turn naturally. Do not abandon your current line of ` +
        `questioning — fold it in.`,
    );
  } catch {
    return { ok: false, reason: 'send_failed', remaining: INTERJECT_CAP - session.interjections };
  }

  session.interjections += 1;
  return {
    ok: true,
    remaining: INTERJECT_CAP - session.interjections,
    companyId: session.companyId,
  };
}
