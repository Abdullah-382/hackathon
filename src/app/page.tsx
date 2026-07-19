import Link from 'next/link';
import { assembleReport } from '@/lib/report/load';
import { buildAblation } from '@/lib/report/ablation';
import { AblationChart } from '@/components/landing/AblationChart';
import { HearTheMoment } from '@/components/landing/HearTheMoment';
import { concessions, allInTotal } from '@/lib/types/quote';

export const dynamic = 'force-dynamic';

/** The armed run also carries stereo recordings, so citations play rather than just quote. */
const ARMED_RUN = process.env.DEMO_ARMED_RUN_ID ?? 'run_demo_audio3';
const CONTROL_RUN = process.env.DEMO_CONTROL_RUN_ID ?? 'run_demo_control';

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

export default async function LandingPage() {
  const [report, ablation] = await Promise.all([
    assembleReport(ARMED_RUN).catch(() => null),
    buildAblation(CONTROL_RUN, ARMED_RUN).catch(() => null),
  ]);

  const winner = report?.ranked.find((r) => r.recommended) ?? null;
  const movers = report?.ranked.filter((r) => concessions(r.quote).length > 0) ?? [];
  const held = report?.ranked.filter((r) => concessions(r.quote).length === 0) ?? [];
  const totalFees = report?.headline.feesUncovered ?? 0;

  /**
   * The best genuine saving: opening number to final number, only where it actually fell.
   *
   * Measured against the OPENING price rather than the largest single concession,
   * because a company that revises upward mid-call and then comes back down has not
   * saved anyone anything. An earlier version took the first mover in the list and
   * printed "the best price fell $-85".
   */
  const bestSaving = (report?.ranked ?? [])
    .map((r) => ({
      opened: r.quote.opening_total,
      closed: r.quote.final_total,
      saved:
        r.quote.opening_total !== null && r.quote.final_total !== null
          ? r.quote.opening_total - r.quote.final_total
          : 0,
    }))
    .filter((x) => x.saved > 0)
    .sort((a, b) => b.saved - a.saved)[0];

  const opened = bestSaving?.opened ?? null;
  const closed = bestSaving?.closed ?? null;

  return (
    <main className="mx-auto max-w-measure px-5 pb-20 pt-14">
      <p className="font-sans text-[10px] uppercase tracking-[0.2em] text-accent">
        The Negotiator · Case 0041
      </p>

      <h1 className="mt-4 font-serif text-[2.6rem] leading-[1.12] tracking-tight sm:text-5xl">
        {opened !== null && closed !== null ? (
          <>
            We called {report?.headline.companiesCalled ?? 3} movers on one job. The best
            price fell {money(opened - closed)} because the agent had something to cite.
          </>
        ) : (
          <>An AI that phones moving companies, haggles, and shows its working.</>
        )}
      </h1>

      <p className="mt-5 font-serif text-lg italic leading-relaxed text-muted">
        Cambridge to Brooklyn · 215 miles · two bedrooms · third-floor walk-up · one upright
        piano. Real quotes for a move this size range more than fivefold. The only way to
        find the fair price is to call six companies and describe the same apartment
        identically each time. Almost nobody does that.
      </p>

      {ablation && (
        <section className="mt-10 border-t border-rule pt-8">
          <h2 className="font-sans text-[10px] uppercase tracking-[0.2em] text-faint">
            The same company, negotiated twice
          </h2>
          <AblationChart
            control={ablation.control}
            leveraged={ablation.leveraged}
            floor={ablation.floor}
          />
          {ablation.delta > 0 && (
            <p className="font-serif text-xl leading-relaxed">
              {ablation.companyName} settled at {money(ablation.leveragedFinal)} when our
              agent could cite real competing bids, and {money(ablation.controlFinal)} when
              it could not.{' '}
              <strong className="text-accent">
                That {money(ablation.delta)} gap is the leverage, isolated.
              </strong>
            </p>
          )}
        </section>
      )}

      <div className="mt-10 border-t border-rule pt-8">
        <HearTheMoment runId={ARMED_RUN} />

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Link
            href="/intake"
            className="inline-block border border-ink px-6 py-3 font-sans text-sm transition-colors hover:bg-ink hover:text-paper"
          >
            Negotiate your own move — talk or type
          </Link>
          {report && (
            <Link href={`/report/${ARMED_RUN}`} className="cite font-sans text-sm">
              Read the full case file →
            </Link>
          )}
        </div>
        <p className="mt-3 font-sans text-xs text-faint">
          Audio is optional. Everything on this page is readable with the sound off.
        </p>
      </div>

      {report && (
        <section className="mt-14 border-t border-rule pt-8">
          <h2 className="font-sans text-[10px] uppercase tracking-[0.2em] text-faint">
            What the calls found
          </h2>

          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
            <div>
              <dt className="font-sans text-xs text-faint">Companies called</dt>
              <dd className="font-serif text-3xl tnum">{report.headline.companiesCalled}</dd>
            </div>
            <div>
              <dt className="font-sans text-xs text-faint">Fees uncovered</dt>
              <dd className="font-serif text-3xl tnum">{totalFees}</dd>
            </div>
            <div>
              <dt className="font-sans text-xs text-faint">Prices moved</dt>
              <dd className="font-serif text-3xl tnum">{movers.length}</dd>
            </div>
            <div>
              {/* An advertised failure. A run where every price drops is a screenplay. */}
              <dt className="font-sans text-xs text-accent">Refused to move</dt>
              <dd className="font-serif text-3xl tnum text-accent">{held.length}</dd>
            </div>
          </dl>

          {winner && (
            <p className="mt-7 font-serif text-lg leading-relaxed">
              We recommend <strong>{winner.counterparty.name}</strong> at{' '}
              <span className="tnum">{money(allInTotal(winner.quote) ?? 0)}</span> all-in
              {winner.quote.binding ? ', binding' : ''}. It is not the cheapest headline
              number on the list — that one carries {report.ranked.find((r) => r.quote.red_flags.length > 0)?.quote.fees.length ?? 0}{' '}
              charges behind it and is{' '}
              <span className="underline decoration-accent decoration-dotted">not binding</span>.
            </p>
          )}
        </section>
      )}

      {!report && (
        <p className="mt-14 border-t border-rule pt-8 font-sans text-sm text-muted">
          No completed run is loaded yet. Run{' '}
          <code className="font-mono text-xs">npx tsx scripts/run-negotiation.ts</code> to
          populate this page with real negotiation data.
        </p>
      )}
    </main>
  );
}
