/**
 * Single source of truth for the disclosure copy.
 *
 * Stored SENTENCE CASE. Visual uppercasing is CSS only (`uppercase`), so tests match the
 * real DOM text rather than a styling choice.
 */

export const DISCLOSURE_TEXT =
  'Every voice here is an AI agent — including the movers. We built the market. All prices are simulated.';

export const SIMULATED_TAG = 'Simulated counterparty';

export const SIMULATED_TAG_LONG =
  'Simulated counterparty — persona prompt and reservation price published below';

/** Shown whenever a negotiation is replayed rather than run live. */
export const REPLAY_NOTICE =
  'This negotiation was recorded earlier. It is a replay, not a live call.';
