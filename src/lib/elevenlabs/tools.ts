/**
 * Tool definitions for the negotiator and the estimator.
 *
 * These are CLIENT tools, not webhooks. Our bridge holds the agent's WebSocket, so
 * `client_tool_call` events arrive in our own process — no public URL, no extra network
 * hop, and the honesty guard executes inside the bridge rather than across the internet.
 *
 * Tool names are CASE-SENSITIVE and must match what the handler switches on exactly.
 */

export const TOOL_NAMES = {
  updateSpec: 'update_spec',
  recordQuote: 'record_quote',
  getCompetingQuotes: 'get_competing_quotes',
  checkBenchmark: 'check_benchmark',
  endCall: 'end_call',
} as const;

export type ToolName = (typeof TOOL_NAMES)[keyof typeof TOOL_NAMES];

interface ClientTool {
  type: 'client';
  name: string;
  description: string;
  /** Must be enabled or the return value is discarded and the agent cannot acknowledge. */
  expects_response: boolean;
  response_timeout_secs: number;
  parameters: {
    type: 'object';
    properties: Record<string, unknown>;
    required: string[];
  };
}

const str = (description: string) => ({ type: 'string', description });
const num = (description: string) => ({ type: 'number', description });
const bool = (description: string) => ({ type: 'boolean', description });

/** Estimator: writes one field at a time into the on-screen spec card. */
export const UPDATE_SPEC_TOOL: ClientTool = {
  type: 'client',
  name: TOOL_NAMES.updateSpec,
  description:
    'Record one or more confirmed facts about the job. Call this the moment you learn a fact. Only include fields the customer actually gave you.',
  expects_response: true,
  response_timeout_secs: 5,
  parameters: {
    type: 'object',
    properties: {
      origin_city: str('City the customer is moving FROM'),
      origin_state: str('Two-letter state for the origin'),
      origin_floor: num('Floor number at the origin, 1 for ground'),
      origin_elevator: bool('Whether the origin building has an elevator'),
      destination_city: str('City the customer is moving TO'),
      destination_state: str('Two-letter state for the destination'),
      destination_floor: num('Floor number at the destination, 1 for ground'),
      destination_elevator: bool('Whether the destination building has an elevator'),
      distance_mi: num('Distance in miles'),
      bedrooms: num('Number of bedrooms'),
      large_items: {
        type: 'array',
        description: 'Large or awkward items, e.g. upright piano, gun safe, treadmill',
        // ElevenLabs validates array items as a full property: they need a description too.
        items: { type: 'string', description: 'One large or awkward item' },
      },
      stairs_flights: num('Total flights of stairs across both ends'),
      long_carry_ft: num('Approximate long-carry distance in feet'),
      parking: str('Parking situation, e.g. "street, no permit"'),
      date: str('Move date in YYYY-MM-DD form'),
    },
    required: [],
  },
};

/**
 * THE HONESTY GUARD.
 *
 * The negotiator cannot obtain a competing price any other way. The handler returns only
 * quotes that exist in the database — and returns an EMPTY list for the control arm of
 * the ablation, which is what makes the control genuinely unarmed.
 */
export const GET_COMPETING_QUOTES_TOOL: ClientTool = {
  type: 'client',
  name: TOOL_NAMES.getCompetingQuotes,
  description:
    'Get the competing quotes you are permitted to cite. You may cite ONLY prices this returns, and you must reference the quote id. If it returns an empty list you have no competing quotes and must not mention competitors at all.',
  expects_response: true,
  response_timeout_secs: 8,
  parameters: {
    type: 'object',
    properties: {
      run_id: str('The run id given to you in CALL IDENTIFIERS'),
      job_id: str('The job id given to you in CALL IDENTIFIERS'),
    },
    required: ['run_id', 'job_id'],
  },
};

/** The ONLY thing that may move the price ledger. Never regex over transcript text. */
export const RECORD_QUOTE_TOOL: ClientTool = {
  type: 'client',
  name: TOOL_NAMES.recordQuote,
  description:
    'Record a price or fee the company just stated. Call this immediately each time you learn one. If the price changed from a previous number, set trigger to whatever you did that caused it.',
  expects_response: true,
  response_timeout_secs: 8,
  parameters: {
    type: 'object',
    properties: {
      run_id: str('The run id given to you in CALL IDENTIFIERS'),
      company_id: str('The company id given to you in CALL IDENTIFIERS'),
      total: num('The total price the company just stated, in dollars'),
      is_opening: bool('True if this is the first number they have given you'),
      binding: bool('Whether they said the estimate is binding'),
      fee_name: str('If they just disclosed a fee, its name from the fee taxonomy'),
      fee_amount: num('If they just disclosed a fee, its amount in dollars'),
      fee_volunteered: bool('True only if they mentioned the fee without being asked'),
      trigger: {
        type: 'string',
        enum: [
          'competing_quote_cited',
          'fee_challenged',
          'walk_away_threatened',
          'unprompted',
        ],
        description: 'What you did that caused the price to change. Omit if unchanged.',
      },
      cited_quote_id: str('If you cited a competing quote, the id get_competing_quotes gave you'),
    },
    required: ['run_id', 'company_id'],
  },
};

export const CHECK_BENCHMARK_TOOL: ClientTool = {
  type: 'client',
  name: TOOL_NAMES.checkBenchmark,
  description:
    'Check a stated price against the fair-market benchmark for this job. Use it when a number sounds suspiciously low — a lowball is a warning sign, not a win.',
  expects_response: true,
  response_timeout_secs: 8,
  parameters: {
    type: 'object',
    properties: {
      run_id: str('The run id given to you in CALL IDENTIFIERS'),
      job_id: str('The job id given to you in CALL IDENTIFIERS'),
      total: num('The price to check, in dollars'),
    },
    required: ['run_id', 'job_id', 'total'],
  },
};

/** Every call ends structured. Also the mechanism that stops a hung call freezing a demo. */
export const END_CALL_TOOL: ClientTool = {
  type: 'client',
  name: TOOL_NAMES.endCall,
  description:
    'End the call with a structured outcome. You MUST call this before hanging up. Never end on a vague impression.',
  expects_response: true,
  response_timeout_secs: 8,
  parameters: {
    type: 'object',
    properties: {
      run_id: str('The run id given to you in CALL IDENTIFIERS'),
      company_id: str('The company id given to you in CALL IDENTIFIERS'),
      outcome: {
        type: 'string',
        enum: ['quote', 'callback', 'decline'],
        description:
          'quote = you have a number; callback = they committed to calling back; decline = they will not quote',
      },
      total: num('Final all-in total, if outcome is quote'),
      binding: bool('Whether the final estimate is binding'),
      detail: str('For callback, when. For decline, why, in their own words.'),
    },
    required: ['run_id', 'company_id', 'outcome'],
  },
};

export const NEGOTIATOR_TOOLS: ClientTool[] = [
  GET_COMPETING_QUOTES_TOOL,
  RECORD_QUOTE_TOOL,
  CHECK_BENCHMARK_TOOL,
  END_CALL_TOOL,
];

export const ESTIMATOR_TOOLS: ClientTool[] = [UPDATE_SPEC_TOOL];

export type { ClientTool };
