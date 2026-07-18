-- The Negotiator — initial schema.
--
-- RLS: anon may SELECT everything (the evidence pages read Supabase directly, so they
-- survive a backend crash — only the live-run button degrades). All writes are
-- service_role only.

create extension if not exists "pgcrypto";

-- ── job_specs ─────────────────────────────────────────────────────────────────
create table if not exists public.job_specs (
  job_id            text primary key,
  vertical          text not null,
  spec              jsonb not null,
  confirmed_by_user boolean not null default false,
  confirmed_at      timestamptz,
  created_at        timestamptz not null default now()
);

-- ── runs ──────────────────────────────────────────────────────────────────────
create table if not exists public.runs (
  run_id            text primary key,
  job_id            text not null references public.job_specs(job_id) on delete cascade,
  mode              text not null check (mode in ('live','replay')),
  status            text not null check (status in ('pending','calling','complete','failed')),
  degradation_stage smallint not null check (degradation_stage between 1 and 4),
  calls             jsonb not null default '[]'::jsonb,
  started_at        timestamptz not null default now(),
  completed_at      timestamptz
);
create index if not exists runs_job_id_idx on public.runs(job_id);

-- Serialises concurrent per-call status writes. Three calls run at once and each patches
-- `calls` on every status transition; a read-modify-write of the whole array would lose
-- updates. Contract fix for the audit's lost-update finding.
create or replace function public.patch_run_call(
  p_run_id text,
  p_company_id text,
  p_patch jsonb
) returns jsonb
language plpgsql
as $$
declare
  updated jsonb;
begin
  update public.runs r
     set calls = (
       select jsonb_agg(
         case when elem->>'company_id' = p_company_id then elem || p_patch else elem end
       )
       from jsonb_array_elements(r.calls) elem
     )
   where r.run_id = p_run_id
  returning r.calls into updated;

  return updated;
end;
$$;

-- ── quotes ────────────────────────────────────────────────────────────────────
create table if not exists public.quotes (
  quote_id       text primary key,
  run_id         text not null references public.runs(run_id) on delete cascade,
  job_id         text not null,
  company_id     text not null,
  opening_total  numeric,
  final_total    numeric,
  binding        boolean not null default false,
  fees           jsonb not null default '[]'::jsonb,
  outcome        text check (outcome in ('quote','callback','decline')),
  outcome_detail text,
  red_flags      jsonb not null default '[]'::jsonb,
  movements      jsonb not null default '[]'::jsonb,
  leverage_armed boolean not null default true,
  transcript_url text,
  audio_url      text,
  duration_s     numeric,
  credits_used   numeric,
  started_at     timestamptz not null default now(),
  created_at     timestamptz not null default now()
);
create index if not exists quotes_run_id_idx on public.quotes(run_id);
create index if not exists quotes_job_id_idx on public.quotes(job_id);

-- ── transcript_lines ──────────────────────────────────────────────────────────
create table if not exists public.transcript_lines (
  id         text primary key default gen_random_uuid()::text,
  run_id     text not null,
  company_id text not null,
  speaker    text not null check (speaker in ('negotiator','counterparty')),
  text       text not null,
  at_s       numeric not null,
  created_at timestamptz not null default now()
);
create index if not exists transcript_lines_run_company_idx
  on public.transcript_lines(run_id, company_id, at_s);

-- ── credit_ledger ─────────────────────────────────────────────────────────────
-- Contract A3: id is TEXT to match CreditLedgerEntry.id: string.
create table if not exists public.credit_ledger (
  id         text primary key default gen_random_uuid()::text,
  bucket     text not null check (bucket in ('development','eval','demo','judge')),
  label      text not null,
  delta      numeric not null,
  run_id     text,
  created_at timestamptz not null default now()
);
create index if not exists credit_ledger_bucket_idx on public.credit_ledger(bucket);

-- ── RLS ───────────────────────────────────────────────────────────────────────
alter table public.job_specs        enable row level security;
alter table public.runs             enable row level security;
alter table public.quotes           enable row level security;
alter table public.transcript_lines enable row level security;
alter table public.credit_ledger    enable row level security;

drop policy if exists anon_read_job_specs        on public.job_specs;
drop policy if exists anon_read_runs             on public.runs;
drop policy if exists anon_read_quotes           on public.quotes;
drop policy if exists anon_read_transcript_lines on public.transcript_lines;
drop policy if exists anon_read_credit_ledger    on public.credit_ledger;

create policy anon_read_job_specs        on public.job_specs        for select using (true);
create policy anon_read_runs             on public.runs             for select using (true);
create policy anon_read_quotes           on public.quotes           for select using (true);
create policy anon_read_transcript_lines on public.transcript_lines for select using (true);
create policy anon_read_credit_ledger    on public.credit_ledger    for select using (true);

-- ── realtime ──────────────────────────────────────────────────────────────────
-- The live floor subscribes to these so the transcript streams from our own bridge.
do $$
begin
  begin
    alter publication supabase_realtime add table public.runs;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.transcript_lines;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.quotes;
  exception when duplicate_object then null;
  end;
end $$;

-- ── storage ───────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public)
values ('recordings', 'recordings', true)
on conflict (id) do nothing;

drop policy if exists anon_read_recordings on storage.objects;
create policy anon_read_recordings on storage.objects
  for select using (bucket_id = 'recordings');
