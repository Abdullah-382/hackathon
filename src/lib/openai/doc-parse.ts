import 'server-only';

/**
 * Document intake — the second door into the same job spec.
 *
 * Challenge brief p3, a REQUIREMENT: "Intake must offer a voice interview built on
 * ElevenLabs Agents plus at least one document type; both paths must produce the same
 * structured job spec (e.g. JSON), confirmed by the user and reused verbatim across every
 * call."
 *
 * So this deliberately returns a partial `JobSpec` shaped exactly like the one the voice
 * lane produces. Two very different inputs, one identical artifact.
 *
 * Everything it extracts lands PROVISIONAL: phone photographs of quotes produce garbage
 * numbers often enough that a human read-back before any call is placed is not optional.
 */

import OpenAI from 'openai';
import type { JobSpec } from '@/lib/types/job-spec';
import type { VerticalConfig } from '@/lib/types/config';

/** Latency here is off the conversational hot path, so we use the stronger model. */
const PARSE_MODEL = 'gpt-5.5';

export interface ParsedDocument {
  patch: Partial<JobSpec> & Record<string, unknown>;
  /** Fields the model claims it actually read, as opposed to inferred. */
  found: string[];
  /** Anything the document did not say — the agent asks about these next. */
  missing: string[];
  /** One line the agent can read back aloud. */
  summary: string;
  warnings: string[];
}

function client(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OPENAI_API_KEY is not set');
  return new OpenAI({ apiKey });
}

function buildInstructions(config: VerticalConfig): string {
  return [
    `You are reading a document a customer already has about their ${config.job_noun} —`,
    'an existing quote, an estimate, an invoice, or a photo of one.',
    '',
    'Extract ONLY what the document actually states. This is the entire job:',
    '',
    'RULES — these matter more than completeness:',
    '- Never infer, never estimate, never fill a plausible value. An empty field is fine;',
    '  a wrong field becomes a wrong description repeated on every single call afterwards.',
    '- If a number is blurry, cropped, or ambiguous, leave it out and say so in warnings.',
    '- Dates must be YYYY-MM-DD. If the year is absent, leave the date out entirely.',
    '- States are two-letter codes.',
    '- Floors are 1-indexed: "ground floor" and "first floor" are both 1, never 0.',
    '- `found` lists only fields you genuinely read off the document.',
    '- `missing` lists the fields below that the document does not state.',
    '- `summary` is ONE sentence a person could read aloud back to the customer.',
    '',
    'Fields you may return (omit any you did not read):',
    '  origin_city, origin_state, origin_floor, origin_elevator,',
    '  destination_city, destination_state, destination_floor, destination_elevator,',
    '  distance_mi, bedrooms, large_items (array of strings),',
    '  stairs_flights, long_carry_ft, parking, date',
    '',
    'If the document also states a PRICE, do not put it in the spec — we are gathering the',
    'job, not the quote. Mention it in the summary instead so the customer can confirm it.',
  ].join('\n');
}

const RESPONSE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['fields', 'found', 'missing', 'summary', 'warnings'],
  properties: {
    fields: {
      type: 'object',
      additionalProperties: false,
      properties: {
        origin_city: { type: ['string', 'null'] },
        origin_state: { type: ['string', 'null'] },
        origin_floor: { type: ['number', 'null'] },
        origin_elevator: { type: ['boolean', 'null'] },
        destination_city: { type: ['string', 'null'] },
        destination_state: { type: ['string', 'null'] },
        destination_floor: { type: ['number', 'null'] },
        destination_elevator: { type: ['boolean', 'null'] },
        distance_mi: { type: ['number', 'null'] },
        bedrooms: { type: ['number', 'null'] },
        large_items: { type: ['array', 'null'], items: { type: 'string' } },
        stairs_flights: { type: ['number', 'null'] },
        long_carry_ft: { type: ['number', 'null'] },
        parking: { type: ['string', 'null'] },
        date: { type: ['string', 'null'] },
      },
      required: [
        'origin_city',
        'origin_state',
        'origin_floor',
        'origin_elevator',
        'destination_city',
        'destination_state',
        'destination_floor',
        'destination_elevator',
        'distance_mi',
        'bedrooms',
        'large_items',
        'stairs_flights',
        'long_carry_ft',
        'parking',
        'date',
      ],
    },
    found: { type: 'array', items: { type: 'string' } },
    missing: { type: 'array', items: { type: 'string' } },
    summary: { type: 'string' },
    warnings: { type: 'array', items: { type: 'string' } },
  },
} as const;

export async function parseDocument(
  dataUrl: string,
  mimeType: string,
  config: VerticalConfig,
): Promise<ParsedDocument> {
  const isPdf = mimeType === 'application/pdf';

  const content = isPdf
    ? [{ type: 'input_file' as const, filename: 'quote.pdf', file_data: dataUrl }]
    : [{ type: 'input_image' as const, image_url: dataUrl, detail: 'high' as const }];

  const res = await client().responses.create({
    model: PARSE_MODEL,
    instructions: buildInstructions(config),
    input: [
      {
        role: 'user',
        content: [
          ...content,
          {
            type: 'input_text' as const,
            text: 'Extract the job details from this document. Omit anything it does not state.',
          },
        ],
      },
    ],
    text: {
      format: {
        type: 'json_schema',
        name: 'job_spec_extract',
        strict: true,
        schema: RESPONSE_SCHEMA,
      },
    },
  });

  const raw = JSON.parse(res.output_text) as {
    fields: Record<string, unknown>;
    found: string[];
    missing: string[];
    summary: string;
    warnings: string[];
  };

  // Strip nulls so a field the model declined to read never overwrites one the interview
  // already established.
  const patch: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw.fields ?? {})) {
    if (v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0)) patch[k] = v;
  }

  // Floors are 1-indexed in JobSpec. Documents say "ground floor" and models reasonably
  // read that as 0; normalise rather than let a 0 reach describeJob and render as
  // "floor 0, no elevator" on every call.
  for (const key of ['origin_floor', 'destination_floor']) {
    if (patch[key] === 0) patch[key] = 1;
  }

  return {
    patch,
    found: raw.found ?? [],
    missing: raw.missing ?? [],
    summary: raw.summary ?? '',
    warnings: raw.warnings ?? [],
  };
}
