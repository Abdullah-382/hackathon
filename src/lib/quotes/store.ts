/**
 * Persistence for specs, runs, quotes and transcript lines.
 *
 * Not `server-only`: scripts/eval/* and scripts/run-negotiation.ts import this under tsx,
 * outside the react-server condition. The service-role key it uses is read from the
 * environment at call time, never bundled.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { JobSpec } from '@/lib/types/job-spec';
import type { Quote } from '@/lib/types/quote';
import type { Run, CallState, TranscriptLine, DegradationStage, RunMode } from '@/lib/types/run';

let client: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase URL and service role key are required');
  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}

// ─── job specs ────────────────────────────────────────────────────────────────

export async function saveJobSpec(spec: JobSpec): Promise<void> {
  const { error } = await db()
    .from('job_specs')
    .upsert({
      job_id: spec.job_id,
      vertical: spec.vertical,
      spec,
      confirmed_by_user: spec.confirmed_by_user,
      confirmed_at: spec.confirmed_at,
    });
  if (error) throw new Error(`saveJobSpec: ${error.message}`);
}

export async function getJobSpec(jobId: string): Promise<JobSpec | null> {
  const { data, error } = await db()
    .from('job_specs')
    .select('spec')
    .eq('job_id', jobId)
    .maybeSingle();
  if (error) throw new Error(`getJobSpec: ${error.message}`);
  return (data?.spec as JobSpec) ?? null;
}

// ─── runs ─────────────────────────────────────────────────────────────────────

export async function createRun(args: {
  run_id: string;
  job_id: string;
  mode: RunMode;
  degradation_stage: DegradationStage;
  calls: CallState[];
}): Promise<void> {
  const { error } = await db().from('runs').insert({
    run_id: args.run_id,
    job_id: args.job_id,
    mode: args.mode,
    status: 'pending',
    degradation_stage: args.degradation_stage,
    calls: args.calls,
  });
  if (error) throw new Error(`createRun: ${error.message}`);
}

export async function setRunStatus(
  runId: string,
  status: Run['status'],
  completed = false,
): Promise<void> {
  const { error } = await db()
    .from('runs')
    .update({
      status,
      ...(completed ? { completed_at: new Date().toISOString() } : {}),
    })
    .eq('run_id', runId);
  if (error) throw new Error(`setRunStatus: ${error.message}`);
}

/**
 * Patches one call inside the run's `calls` array.
 *
 * Goes through the `patch_run_call` Postgres function rather than read-modify-write from
 * here: three calls run concurrently and each patches on every status transition, so
 * overlapping read-modify-writes would silently lose updates and leave a call stuck at
 * "connecting" forever.
 */
export async function patchCall(
  runId: string,
  companyId: string,
  patch: Partial<CallState>,
): Promise<void> {
  const { error } = await db().rpc('patch_run_call', {
    p_run_id: runId,
    p_company_id: companyId,
    p_patch: patch,
  });
  if (error) throw new Error(`patchCall: ${error.message}`);
}

export async function getRun(runId: string): Promise<Run | null> {
  const { data, error } = await db().from('runs').select('*').eq('run_id', runId).maybeSingle();
  if (error) throw new Error(`getRun: ${error.message}`);
  return (data as Run) ?? null;
}

// ─── quotes ───────────────────────────────────────────────────────────────────

export async function saveQuote(quote: Quote): Promise<void> {
  const { error } = await db().from('quotes').upsert({
    quote_id: quote.quote_id,
    run_id: quote.run_id,
    job_id: quote.job_id,
    company_id: quote.company_id,
    opening_total: quote.opening_total,
    final_total: quote.final_total,
    binding: quote.binding,
    fees: quote.fees,
    outcome: quote.outcome,
    outcome_detail: quote.outcome_detail,
    red_flags: quote.red_flags,
    movements: quote.movements,
    leverage_armed: quote.leverage_armed,
    transcript_url: quote.transcript_url,
    audio_url: quote.audio_url,
    duration_s: quote.duration_s,
    credits_used: quote.credits_used,
  });
  if (error) throw new Error(`saveQuote: ${error.message}`);
}

export async function getQuotesForRun(runId: string): Promise<Quote[]> {
  const { data, error } = await db().from('quotes').select('*').eq('run_id', runId);
  if (error) throw new Error(`getQuotesForRun: ${error.message}`);
  return (data ?? []) as Quote[];
}

export async function getQuotesForJob(jobId: string): Promise<Quote[]> {
  const { data, error } = await db().from('quotes').select('*').eq('job_id', jobId);
  if (error) throw new Error(`getQuotesForJob: ${error.message}`);
  return (data ?? []) as Quote[];
}

// ─── transcripts ──────────────────────────────────────────────────────────────

export async function appendTranscript(
  line: Omit<TranscriptLine, 'id'>,
): Promise<void> {
  const { error } = await db().from('transcript_lines').insert({
    run_id: line.run_id,
    company_id: line.company_id,
    speaker: line.speaker,
    text: line.text,
    at_s: line.at_s,
  });
  if (error) throw new Error(`appendTranscript: ${error.message}`);
}

export async function getTranscript(
  runId: string,
  companyId?: string,
): Promise<TranscriptLine[]> {
  let q = db().from('transcript_lines').select('*').eq('run_id', runId);
  if (companyId) q = q.eq('company_id', companyId);
  const { data, error } = await q.order('at_s', { ascending: true });
  if (error) throw new Error(`getTranscript: ${error.message}`);
  return (data ?? []) as TranscriptLine[];
}

// ─── credit ledger ────────────────────────────────────────────────────────────

export async function recordCredits(args: {
  bucket: string;
  label: string;
  delta: number;
  run_id?: string | null;
}): Promise<void> {
  const { error } = await db().from('credit_ledger').insert({
    bucket: args.bucket,
    label: args.label,
    delta: args.delta,
    run_id: args.run_id ?? null,
  });
  if (error) throw new Error(`recordCredits: ${error.message}`);
}
