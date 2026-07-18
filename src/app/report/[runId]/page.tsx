import Link from 'next/link';
import { notFound } from 'next/navigation';
import { assembleReport } from '@/lib/report/load';
import { FeeBreakdown } from '@/components/report/FeeBreakdown';
import { Receipts } from '@/components/report/Receipts';
import { SIMULATED_TAG_LONG } from '@/components/common/constants';
import { concessions, allInTotal } from '@/lib/types/quote';

export const dynamic = 'force-dynamic';

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

export default async function ReportPage({
  params,
}: {
  params: Promise<{ runId: string }>;
}) {
  const { runId } = await params;
  const report = await assembleReport(runId).catch(() => null);
  if (!report) notFound();

  const winner = report.ranked.find((r) => r.recommended);

  return (
    <main className="mx-auto max-w-measure px-5 pb-20 pt-12">
      <Link href="/" className="cite font-sans text-xs">
        ← back
      </Link>

      <p className="mt-6 font-sans text-[10px] uppercase tracking-[0.2em] text-accent">
        Ranked comparison · run {runId}
      </p>
      <h1 className="mt-3 font-serif text-4xl leading-tight tracking-tight">
        Three companies, one identical job spec.
      </h1>
      <p className="mt-4 font-serif text-lg italic leading-relaxed text-muted">
        Every company below heard the same description, generated once from the confirmed
        job spec and read verbatim on each call. That is the only way these numbers are
        comparable at all.
      </p>

      <p className="mt-5 font-sans text-sm text-muted">
        Fair-market benchmark for this job:{' '}
        <span className="tnum text-ink">{money(report.benchmark)}</span>{' '}
        <span className="text-faint">(FMCSA + moveBuddha rate tables)</span>
      </p>

      {/* ── ranked quotes ─────────────────────────────────────────────── */}
      <section className="mt-12 space-y-10">
        {report.ranked.map((r) => {
          const wins = concessions(r.quote);
          const allIn = allInTotal(r.quote);
          const flagged = r.quote.red_flags.length > 0;

          return (
            <article
              key={r.quote.quote_id}
              className={`border-t pt-6 ${r.recommended ? 'border-accent border-t-2' : 'border-rule'}`}
            >
              <header className="flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <h2 className="font-serif text-2xl tracking-tight">
                    {r.counterparty.name}
                  </h2>
                  <p className="mt-1 font-sans text-[10px] uppercase tracking-[0.14em] text-faint">
                    {SIMULATED_TAG_LONG} · {r.counterparty.persona.replace(/_/g, ' ')}
                  </p>
                </div>
                <div className="text-right">
                  {wins.length > 0 && r.quote.opening_total !== null && (
                    <div className="font-sans text-sm text-faint tnum line-through decoration-accent decoration-2">
                      {money(r.quote.opening_total)}
                    </div>
                  )}
                  <div
                    className={`font-serif text-3xl tnum ${flagged ? 'text-accent' : 'text-ink'}`}
                  >
                    {allIn !== null ? money(allIn) : '—'}
                  </div>
                  <div className="font-sans text-[10px] uppercase tracking-wider text-faint">
                    all-in · rank {r.rank}
                    {r.recommended && (
                      <span className="ml-2 text-accent underline">recommended</span>
                    )}
                  </div>
                </div>
              </header>

              {flagged && (
                <div className="mt-4 border-l-2 border-accent bg-accent/[0.05] py-3 pl-4">
                  {r.quote.red_flags.map((f) => (
                    <p key={f.id} className="font-sans text-sm leading-relaxed">
                      <span className="text-[10px] uppercase tracking-wider text-accent underline">
                        ⚠ {f.id.replace(/_/g, ' ')}
                      </span>
                      <br />
                      {f.message}{' '}
                      <span className="text-faint tnum">
                        ({Math.round(f.ratio * 100)}% of benchmark)
                      </span>
                    </p>
                  ))}
                </div>
              )}

              <div className="mt-5">
                <FeeBreakdown quote={r.quote} />
              </div>

              {/* Concessions and refusals are given equal prominence. */}
              <div className="mt-5 font-sans text-sm leading-relaxed">
                {wins.length > 0 ? (
                  wins.map((m, i) => (
                    <p key={i} className="text-ink">
                      <span className="text-accent">Price moved</span> {money(m.from)} →{' '}
                      <span className="tnum">{money(m.to)}</span> at {clock(m.at_s)} —{' '}
                      trigger <code className="font-mono text-xs">{m.trigger}</code>
                      {m.cited_quote_id && (
                        <> , citing <code className="font-mono text-xs">{m.cited_quote_id}</code></>
                      )}
                      .
                    </p>
                  ))
                ) : (
                  <p className="text-muted">
                    <span className="text-accent underline">Held.</span> No movement across
                    the whole call. We are showing this because a demo where every price
                    drops is a screenplay, not a negotiation.
                  </p>
                )}
              </div>

              {/* Hidden floor reveal — read back from config, including where we lost. */}
              <p className="mt-4 border-t border-rule/60 pt-3 font-sans text-xs leading-relaxed text-faint">
                Its hidden floor was{' '}
                <span className="tnum text-muted">
                  {money(r.counterparty.hidden_reservation_price)}
                </span>
                .{' '}
                {r.leftOnTable && r.leftOnTable > 0 ? (
                  <span className="text-accent">
                    We stopped {money(r.leftOnTable)} above it — we left that on the table.
                  </span>
                ) : (
                  <span>We reached it. There was nothing further to win.</span>
                )}{' '}
                This number is stored in{' '}
                <code className="font-mono">
                  config/counterparties/{r.counterparty.company_id}.yaml
                </code>{' '}
                and read back from there, never authored after the run.
              </p>
            </article>
          );
        })}
      </section>

      {/* ── recommendation ────────────────────────────────────────────── */}
      {winner && (
        <section className="mt-14 border-t-2 border-ink pt-7">
          <h2 className="font-serif text-2xl tracking-tight">Why this one</h2>
          <p className="mt-3 font-serif text-lg leading-relaxed">
            {winner.counterparty.name} at{' '}
            <span className="tnum">{money(allInTotal(winner.quote) ?? 0)}</span> all-in.
            It disclosed {winner.quote.fees.length} charges,{' '}
            {winner.quote.binding ? 'committed to a binding estimate' : 'would not commit to a binding estimate'},
            and carries no red flags. The cheapest headline number on this list is not the
            cheapest job — it is the one with the most hidden behind it.
          </p>
        </section>
      )}

      <Receipts quotes={report.ranked.map((r) => r.quote)} />

      <section className="mt-14 border-t border-rule pt-7">
        <h2 className="font-sans text-[10px] uppercase tracking-[0.2em] text-faint">
          The job spec every call read from
        </h2>
        <pre className="mt-4 overflow-x-auto rounded border border-rule bg-surface p-4 font-mono text-xs leading-relaxed">
          {JSON.stringify(
            { ...report.spec, walk_away_ceiling: '‹withheld — never sent to a mover›' },
            null,
            2,
          )}
        </pre>
      </section>
    </main>
  );
}
