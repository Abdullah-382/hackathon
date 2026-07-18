/**
 * A run is one job spec taken to market: three concurrent calls on the backend, with one
 * on air at a time in the UI (one voice at a time is guaranteed BY LAYOUT, not by a mute
 * rule).
 */

export type RunMode = 'live' | 'replay';
export type RunStatus = 'pending' | 'calling' | 'complete' | 'failed';
export type CallStatus = 'waiting' | 'connecting' | 'on_air' | 'done' | 'failed';

/** See credits/budget.ts. Stage 2 is the important one — see spec 7.3. */
export type DegradationStage = 1 | 2 | 3 | 4;

export interface CallState {
  company_id: string;
  company_name: string;
  persona: string;
  status: CallStatus;
  current_total: number | null;
  quote_id: string | null;
}

export interface Run {
  run_id: string;
  job_id: string;
  mode: RunMode;
  status: RunStatus;
  degradation_stage: DegradationStage;
  calls: CallState[];
  started_at: string;
  completed_at: string | null;
}

export interface TranscriptLine {
  id: string;
  run_id: string;
  company_id: string;
  speaker: 'negotiator' | 'counterparty';
  text: string;
  at_s: number;
}
