'use client';

import Link from 'next/link';
import { ScrollStage, Step } from './ScrollStage';
import { SpreadChart } from './SpreadChart';
import { CallReplay, MomentButton } from './CallReplay';
import { ArchitectureReplay, stagesFor } from './ArchitectureReplay';
import { AblationChart } from '@/components/landing/AblationChart';
import type { Story as StoryData } from '@/lib/report/story';

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

/**
 * The whole submission as one scroll.
 *
 * Nothing here asks the reader to know what to click. They scroll, and the problem, the
 * calls, the system and the proof arrive in order. The only interactive choices come at
 * the very end, once they already understand what they would be choosing.
 */
export function Story({ story }: { story: StoryData }) {
  const { calls, winner, bestSaving, totals, ablation } = story;
  const lowball = calls.find((c) => c.flags.some((f) => f.id === 'lowball'));
  const holdout = calls.find((c) => !c.conceded);
  const mover = calls.find((c) => c.conceded && c.keyMoment) ?? calls.find((c) => c.conceded);

  return (
    <main className="mx-auto max-w-6xl px-5 pb-32">
      {/* ── OPENING ─────────────────────────────────────────────── */}
      <header className="flex min-h-[78vh] max-w-3xl flex-col justify-center">
        <p className="font-sans text-[10px] uppercase tracking-[0.24em] text-accent">
          Hack-Nation 2026 · ElevenLabs
        </p>
        <h1 className="mt-5 font-serif text-[2.9rem] leading-[1.08] tracking-tight sm:text-6xl">
          We built an AI that phones moving companies and haggles.
        </h1>
        <p className="mt-6 max-w-[46ch] font-serif text-xl italic leading-relaxed text-muted">
          {bestSaving
            ? `It called ${totals.companies}, uncovered ${totals.fees} hidden charges, and talked ${bestSaving.company} down ${money(bestSaving.saved)}. One of them refused to move at all — we kept that in.`
            : `It calls the market, extracts itemised quotes, and reports back with evidence.`}
        </p>
        <p className="mt-8 font-sans text-xs text-faint">Scroll — the whole story is below.</p>
        <div className="mt-3 h-8 w-px bg-rule" />
      </header>

      {/* ── ACT 1 · THE PROBLEM ─────────────────────────────────── */}
      <ActLabel n="01" title="The problem" />
      <ScrollStage
        graphic={(active) => <SpreadChart active={active} />}
        steps={[
          <Step key="a" kicker="Twelve real quotes, one identical move">
            Movers were asked to price the same 45-mile, two-bedroom job. These are the
            numbers that came back.
          </Step>,
          <Step key="b" kicker="A 5.6× spread">
            The cheapest was <strong>$1,158</strong>. The dearest, <strong>$6,506</strong>.
            Same apartment, same distance, same work.
          </Step>,
          <Step key="c" kicker="A fair price exists">
            It sits around <strong>$2,958</strong>. The only way to find it is to call six
            to eight companies and describe the identical apartment every time.
          </Step>,
          <Step key="d" kicker="Almost nobody does that">
            Most people call two, take the friendlier quote, and hope. Sight-unseen
            estimates are <strong>40% more likely</strong> to end above the quote.
          </Step>,
        ]}
      />

      {/* ── ACT 2 · THE SPEC ────────────────────────────────────── */}
      <ActLabel n="02" title="One description, read verbatim" />
      <div className="grid gap-10 py-16 md:grid-cols-2">
        <div className="max-w-[38ch]">
          <p className="font-serif text-2xl leading-[1.5]">
            Quotes aren&rsquo;t comparable because <em>people</em> aren&rsquo;t consistent.
            You mention the stairs on call one and forget them on call six.
          </p>
          <p className="mt-5 font-sans text-sm leading-relaxed text-muted">
            So the interview produces one frozen object, and every call reads it word for
            word. You can build it by talking, or by photographing a quote you already
            have — both doors produce this exact JSON.
          </p>
        </div>
        <pre className="overflow-x-auto border border-rule bg-surface p-4 font-mono text-[11px] leading-relaxed">
          {JSON.stringify(
            {
              origin: story.spec.origin,
              destination: story.spec.destination,
              distance_mi: story.spec.distance_mi,
              bedrooms: story.spec.bedrooms,
              stairs_flights: story.spec.stairs_flights,
              large_items: story.spec.large_items,
              date: story.spec.date,
              walk_away_ceiling: '‹withheld — never sent to a mover›',
            },
            null,
            2,
          )}
        </pre>
      </div>

      {/* ── ACT 3 · THE CALLS ───────────────────────────────────── */}
      <ActLabel n="03" title="The calls" />

      {lowball && (
        <ScrollStage
          side="left"
          graphic={(active) => <CallReplay call={lowball} active={active} />}
          steps={[
            <Step key="a" kicker={`Call one · ${lowball.companyName}`}>
              It opens cheap. That&rsquo;s the whole strategy.
            </Step>,
            <Step key="b" kicker="Name the fee or you won't hear about it">
              A general &ldquo;is that everything?&rdquo; gets a useless answer, so our
              agent asks about each charge by name.
            </Step>,
            <Step key="c" kicker="Watch the total climb">
              {lowball.fees.length} charges surface, worth{' '}
              <strong>{money(lowball.fees.reduce((s, f) => s + f.amount, 0))}</strong>.
            </Step>,
            <Step key="d" kicker="Not a win — a warning">
              At {Math.round((lowball.flags[0]?.ratio ?? 0) * 100)}% of market, this is the
              pattern the whole product exists to expose. And it isn&rsquo;t binding.
            </Step>,
          ]}
        />
      )}

      {holdout && (
        <ScrollStage
          graphic={(active) => <CallReplay call={holdout} active={active} />}
          steps={[
            <Step key="a" kicker={`Call two · ${holdout.companyName}`}>
              This one refuses.
            </Step>,
            <Step key="b" kicker="No movement, at all">
              Competing quotes, fee challenges, a walk-away — none of it shifts the price a
              single dollar.
            </Step>,
            <Step key="c" kicker="We kept it in on purpose">
              A demo where every price drops is a screenplay. This is what a real market
              does, so it stays in the headline numbers.
            </Step>,
          ]}
        />
      )}

      {mover && (
        <>
          <ScrollStage
            side="left"
            graphic={(active) => <CallReplay call={mover} active={active} />}
            steps={[
              <Step key="a" kicker={`Call three · ${mover.companyName}`}>
                Now our agent is carrying two real quotes.
              </Step>,
              <Step key="b" kicker="It has to earn the right to cite one">
                To name a rival price it must call a tool that returns only quotes that
                genuinely exist. It cannot invent a bid.
              </Step>,
              <Step key="c" kicker="The moment">
                {mover.keyMoment ? (
                  <>
                    <span className="tnum text-faint line-through decoration-accent">
                      {money(mover.keyMoment.from)}
                    </span>{' '}
                    <span className="tnum text-accent">{money(mover.keyMoment.to)}</span> —
                    because of what it said, not because we scripted it.
                  </>
                ) : (
                  <>The price moves.</>
                )}
              </Step>,
              <Step key="d" kicker="And where we stopped short">
                {mover.leftOnTable > 0 ? (
                  <>
                    Its hidden floor was {money(mover.hiddenFloor)}. We stopped{' '}
                    {money(mover.leftOnTable)} above it — we left that on the table.
                  </>
                ) : (
                  <>
                    Its hidden floor was {money(mover.hiddenFloor)}. We reached it exactly.
                    There was nothing further to win.
                  </>
                )}
              </Step>,
            ]}
          />
          <div className="max-w-[46ch] pb-20">
            <MomentButton call={mover} />
          </div>
        </>
      )}

      {/* ── ACT 4 · THE SYSTEM ──────────────────────────────────── */}
      {mover && (
        <>
          <ActLabel n="04" title="How it actually works" />
          <ScrollStage
            graphic={(active) => (
              <ArchitectureReplay stages={stagesFor(mover)} active={active} />
            )}
            steps={stagesFor(mover).map((s) => (
              <Step key={s.id} kicker={s.label}>
                {s.detail}
              </Step>
            ))}
          />
        </>
      )}

      {/* ── ACT 5 · THE PROOF ───────────────────────────────────── */}
      {ablation && (
        <>
          <ActLabel n="05" title="How we know it's real" />
          <div className="grid gap-10 py-10 md:grid-cols-2">
            <div className="max-w-[38ch]">
              <p className="font-serif text-2xl leading-[1.5]">
                Anyone can show you one call where a number went down. You can&rsquo;t tell
                that apart from an animation.
              </p>
              <p className="mt-5 font-sans text-sm leading-relaxed text-muted">
                So we ran the same job against {ablation.company} twice and changed exactly
                one thing: whether the agent had real competing quotes to cite.
              </p>
              <p className="mt-5 font-serif text-xl leading-relaxed">
                Without leverage, {money(ablation.control)}. With it,{' '}
                <span className="text-accent">{money(ablation.armed)}</span>.{' '}
                <strong>That {money(ablation.delta)} gap is the negotiation, isolated.</strong>
              </p>
            </div>
            <AblationChart
              control={{ label: 'no leverage', points: [{ turn: 0, total: ablation.control }, { turn: 3, total: ablation.control }] }}
              leveraged={{ label: 'armed', points: [{ turn: 0, total: ablation.control }, { turn: 2, total: ablation.armed }, { turn: 3, total: ablation.armed }] }}
              floor={ablation.floor}
            />
          </div>
        </>
      )}

      {/* ── ACT 6 · THE VERDICT + DOORS ─────────────────────────── */}
      <ActLabel n="06" title="The verdict" />
      <div className="max-w-[52ch] py-10">
        {winner && (
          <p className="font-serif text-2xl leading-[1.5]">
            We recommend <strong>{winner.companyName}</strong> at{' '}
            <span className="tnum">{money(winner.allIn ?? 0)}</span> all-in
            {winner.binding ? ', binding' : ''}.{' '}
            {lowball && (
              <>
                It isn&rsquo;t the cheapest headline on the list — that one carries{' '}
                {lowball.fees.length} charges behind it and isn&rsquo;t binding.
              </>
            )}
          </p>
        )}

        <dl className="mt-10 grid grid-cols-2 gap-6 sm:grid-cols-4">
          <Stat label="Companies called" value={totals.companies} />
          <Stat label="Charges uncovered" value={totals.fees} />
          <Stat label="Prices moved" value={totals.moved} />
          <Stat label="Refused to move" value={totals.held} accent />
        </dl>

        <div className="mt-12 flex flex-wrap gap-3">
          <Link
            href="/intake"
            className="border-2 border-accent px-6 py-4 font-sans text-sm transition-colors hover:bg-accent hover:text-paper"
          >
            Negotiate your own move — talk or type
          </Link>
          <Link
            href={`/report/${story.runId}`}
            className="border-2 border-ink px-6 py-4 font-sans text-sm transition-colors hover:bg-ink hover:text-paper"
          >
            Read the full evidence report
          </Link>
        </div>
        <p className="mt-4 font-sans text-xs text-faint">
          Every price above is clickable in the report — it plays the second it was said.
        </p>
      </div>
    </main>
  );
}

function ActLabel({ n, title }: { n: string; title: string }) {
  return (
    <div className="border-t border-rule pt-4">
      <p className="font-sans text-[10px] uppercase tracking-[0.24em] text-faint">
        <span className="text-accent">{n}</span> · {title}
      </p>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <div>
      <dt className={`font-sans text-xs ${accent ? 'text-accent' : 'text-faint'}`}>{label}</dt>
      <dd className={`font-serif text-4xl tnum ${accent ? 'text-accent' : ''}`}>{value}</dd>
    </div>
  );
}
